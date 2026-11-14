import type { Metadata } from "next";
import { attachEnvelope, pullDocusign } from "@/actions/docusign";
import { ActionForm } from "@/components/action-form";
import { NativeSelect } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { docusignConsentUrl, getDocusignConfig } from "@/lib/docusign/config";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "DocuSign" };

export default async function DocusignPage({
  searchParams,
}: {
  searchParams: Promise<{ pulled?: string; attached?: string; unmatched?: string; errorNote?: string }>;
}) {
  const query = await searchParams;
  const config = getDocusignConfig();
  const consentUrl = docusignConsentUrl();
  const [envelopes, dogs] = await Promise.all([
    prisma.docusignEnvelope.findMany({ orderBy: { updatedAt: "desc" }, include: { dog: true } }),
    prisma.dog.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl">DocuSign</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          Completed adoption envelopes can be pulled from the eSignature API and matched to an adopter by name and email. Until the API credentials are in place, upload the signed PDF on the dog’s profile.
        </p>
      </div>
      {query.pulled ? (
        <p className="rounded-xl bg-secondary px-3 py-2 text-sm">
          Looked at {query.pulled} envelope{query.pulled === "1" ? "" : "s"}. Attached {query.attached ?? "0"}. Left unmatched {query.unmatched ?? "0"}.
        </p>
      ) : null}
      {query.errorNote ? <p className="rounded-xl bg-[#f8e4e0] px-3 py-2 text-sm">{query.errorNote}</p> : null}

      <section className="rounded-3xl bg-card p-5 ring-1 ring-foreground/10">
        <h2 className="text-2xl">{config.configured ? "Connected" : "Not connected yet"}</h2>
        {config.configured ? (
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Account {config.accountId}. Base path {config.basePath}. The service uses JWT grant as user {config.userId}.
          </p>
        ) : (
          <div className="mt-2 text-sm leading-6">
            <p>Add these environment variables:</p>
            <ul className="mt-2 list-disc pl-5">
              {config.missing.map((name) => (
                <li key={name}>
                  <code>{name}</code>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-muted-foreground">
              Optional: DOCUSIGN_BASE_PATH (default demo) and DOCUSIGN_OAUTH_BASE_PATH.
            </p>
          </div>
        )}
        {consentUrl ? (
          <p className="mt-3 text-sm">
            One-time consent:{" "}
            <a className="break-all text-lagoon underline underline-offset-4" href={consentUrl}>
              {consentUrl}
            </a>
          </p>
        ) : null}
        <ActionForm action={pullDocusign} className="mt-4">
          <SubmitButton pendingLabel="Pulling…">Pull completed envelopes</SubmitButton>
        </ActionForm>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl">Envelopes on file</h2>
        {envelopes.length === 0 ? (
          <p className="text-sm text-muted-foreground">None yet. A pull stores what DocuSign returns, including ones that could not be matched.</p>
        ) : (
          <ul className="grid gap-3">
            {envelopes.map((envelope) => (
              <li key={envelope.id} className="rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
                <p className="font-medium">{envelope.signerName || "No signer name"} · {envelope.signerEmail || "no email"}</p>
                <p className="text-sm text-muted-foreground">
                  {envelope.matchStatus} · {envelope.subject || "No subject"} · {formatDate(envelope.completedAt)}
                </p>
                <p className="mt-1 text-sm">{envelope.detail}</p>
                {envelope.dog ? <p className="text-sm">Linked to {envelope.dog.name}</p> : null}
                <ActionForm action={attachEnvelope} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input type="hidden" name="envelopeId" value={envelope.id} />
                  <NativeSelect name="dogId" aria-label={`Attach ${envelope.signerName} to a dog`} defaultValue={envelope.dogId ?? ""}>
                    <option value="">Choose a dog</option>
                    {dogs.map((dog) => (
                      <option key={dog.id} value={dog.id}>
                        {dog.name}
                      </option>
                    ))}
                  </NativeSelect>
                  <SubmitButton pendingLabel="Attaching…">Attach and download PDF</SubmitButton>
                </ActionForm>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
