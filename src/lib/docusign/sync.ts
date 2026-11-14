import { DocusignClient, friendlyDocusignError, type EnvelopeSigner } from "@/lib/docusign/client";
import { getDocusignConfig } from "@/lib/docusign/config";
import { matchSigner } from "@/lib/docusign/match";
import { prisma } from "@/lib/db";
import { storeBytes } from "@/lib/files";
import { linkRecordsForUser } from "@/lib/link-adopter";

export type SyncResult =
  | { configured: false; missing: string[] }
  | {
      configured: true;
      pulled: number;
      attached: number;
      unmatched: number;
      errors: string[];
    };

type Candidate = { name: string; email: string; dogId: string | null };

async function candidates(): Promise<Candidate[]> {
  const [applications, users] = await Promise.all([
    prisma.application.findMany({
      select: { adopterName: true, adopterEmail: true, dogId: true },
    }),
    prisma.user.findMany({
      select: { name: true, email: true, dogs: { select: { id: true } } },
    }),
  ]);
  const rows: Candidate[] = applications.map((application) => ({
    name: application.adopterName,
    email: application.adopterEmail,
    dogId: application.dogId,
  }));
  for (const user of users) {
    rows.push({
      name: user.name,
      email: user.email,
      dogId: user.dogs.length === 1 ? user.dogs[0].id : null,
    });
  }
  return rows.sort((a, b) => Number(b.dogId !== null) - Number(a.dogId !== null));
}

function pickMatch(signers: EnvelopeSigner[], people: Candidate[]) {
  let emailOnly: { signer: EnvelopeSigner; candidate: Candidate } | null = null;
  for (const signer of signers) {
    if (!signer.email) continue;
    for (const candidate of people) {
      const result = matchSigner(signer, candidate);
      if (result.matched) return { kind: "full" as const, signer, candidate };
      if (result.emailMatch && !emailOnly) emailOnly = { signer, candidate };
    }
  }
  if (emailOnly) return { kind: "email-only" as const, ...emailOnly };
  return { kind: "none" as const, signer: signers[0] };
}

/**
 * Pull completed envelopes and attach a contract when the signer name and email
 * match an application or an account, and that match points at one dog.
 */
export async function syncCompletedContracts(): Promise<SyncResult> {
  const config = getDocusignConfig();
  if (!config.configured) return config;

  const client = new DocusignClient(config);
  let token = "";
  let envelopes;
  try {
    const listed = await client.listCompletedEnvelopes();
    token = listed.token;
    envelopes = listed.envelopes;
  } catch (error) {
    return { configured: true, pulled: 0, attached: 0, unmatched: 0, errors: [friendlyDocusignError(error)] };
  }

  const people = await candidates();
  const recent = [...envelopes]
    .sort((a, b) => (b.completedDateTime ?? "").localeCompare(a.completedDateTime ?? ""))
    .slice(0, 25);

  let attached = 0;
  let unmatched = 0;
  const errors: string[] = [];

  for (const envelope of recent) {
    try {
      const signers = await client.getSigners(token, envelope.envelopeId);
      const match = pickMatch(signers, people);
      const signer = match.signer;
      const completedAt = envelope.completedDateTime ? new Date(envelope.completedDateTime) : null;

      if (match.kind !== "full" || !match.candidate.dogId) {
        unmatched += 1;
        const detail =
          match.kind === "email-only"
            ? `Email matches ${match.candidate.name}, but the names differ, so the contract was not attached.`
            : match.kind === "full"
              ? `Name and email match ${match.candidate.name}, but no single dog is linked yet.`
              : "No adopter with this name and email is on file yet.";
        await prisma.docusignEnvelope.upsert({
          where: { envelopeId: envelope.envelopeId },
          create: {
            envelopeId: envelope.envelopeId,
            subject: envelope.emailSubject ?? "",
            signerName: signer?.name ?? "",
            signerEmail: (signer?.email ?? "").toLowerCase(),
            completedAt,
            matchStatus: "UNMATCHED",
            detail,
          },
          update: {
            subject: envelope.emailSubject ?? "",
            signerName: signer?.name ?? "",
            signerEmail: (signer?.email ?? "").toLowerCase(),
            completedAt,
            matchStatus: "UNMATCHED",
            detail,
          },
        });
        continue;
      }

      const dogId = match.candidate.dogId;
      const existing = await prisma.contract.findUnique({ where: { dogId } });
      if (existing?.fileId && existing.docusignEnvelopeId !== envelope.envelopeId) {
        await prisma.docusignEnvelope.upsert({
          where: { envelopeId: envelope.envelopeId },
          create: {
            envelopeId: envelope.envelopeId,
            subject: envelope.emailSubject ?? "",
            signerName: signer?.name ?? match.candidate.name,
            signerEmail: match.candidate.email.toLowerCase(),
            completedAt,
            matchStatus: "ALREADY_HAS_CONTRACT",
            dogId,
            detail: "This dog already has a contract file. The envelope was recorded and the file was left as-is.",
          },
          update: {
            matchStatus: "ALREADY_HAS_CONTRACT",
            dogId,
            detail: "This dog already has a contract file. The envelope was recorded and the file was left as-is.",
          },
        });
        continue;
      }

      const pdf = await client.downloadCombinedPdf(token, envelope.envelopeId);
      const stored = await storeBytes({
        bytes: pdf,
        originalName: `${match.candidate.name} adoption contract.pdf`,
        mimeType: "application/pdf",
        bucket: "contracts",
      });
      const previousFileId = existing?.fileId ?? null;
      await prisma.contract.upsert({
        where: { dogId },
        create: {
          dogId,
          fileId: stored.id,
          signerName: signer?.name || match.candidate.name,
          signerEmail: match.candidate.email.toLowerCase(),
          source: "DOCUSIGN",
          docusignEnvelopeId: envelope.envelopeId,
          signedAt: completedAt,
        },
        update: {
          fileId: stored.id,
          signerName: signer?.name || match.candidate.name,
          signerEmail: match.candidate.email.toLowerCase(),
          source: "DOCUSIGN",
          docusignEnvelopeId: envelope.envelopeId,
          signedAt: completedAt,
        },
      });
      if (previousFileId) {
        await prisma.storedFile.delete({ where: { id: previousFileId } }).catch(() => undefined);
      }
      await prisma.dog.update({
        where: { id: dogId },
        data: {
          status: "ADOPTED",
          adopterEmail: match.candidate.email.toLowerCase(),
        },
      });
      const user = await prisma.user.findUnique({
        where: { email: match.candidate.email.toLowerCase() },
      });
      if (user) await linkRecordsForUser(user);
      await prisma.docusignEnvelope.upsert({
        where: { envelopeId: envelope.envelopeId },
        create: {
          envelopeId: envelope.envelopeId,
          subject: envelope.emailSubject ?? "",
          signerName: signer?.name || match.candidate.name,
          signerEmail: match.candidate.email.toLowerCase(),
          completedAt,
          matchStatus: "MATCHED",
          dogId,
          detail: `Attached to the dog and saved the signed PDF for ${match.candidate.name}.`,
        },
        update: {
          subject: envelope.emailSubject ?? "",
          signerName: signer?.name || match.candidate.name,
          signerEmail: match.candidate.email.toLowerCase(),
          completedAt,
          matchStatus: "MATCHED",
          dogId,
          detail: `Attached to the dog and saved the signed PDF for ${match.candidate.name}.`,
        },
      });
      attached += 1;
    } catch (error) {
      errors.push(friendlyDocusignError(error));
    }
  }

  return { configured: true, pulled: recent.length, attached, unmatched, errors };
}
