"use server";

import { redirect } from "next/navigation";
import { DocusignClient, friendlyDocusignError } from "@/lib/docusign/client";
import { getDocusignConfig } from "@/lib/docusign/config";
import { syncCompletedContracts } from "@/lib/docusign/sync";
import { prisma } from "@/lib/db";
import { storeBytes } from "@/lib/files";
import { linkRecordsForUser } from "@/lib/link-adopter";
import { revalidateDog } from "@/lib/revalidate";
import { requireStaff } from "@/lib/session";
import { textField, type ActionState } from "@/lib/validators";

export async function pullDocusign(previous: ActionState, formData: FormData): Promise<ActionState> {
  void previous;
  void formData;
  await requireStaff();
  const result = await syncCompletedContracts();
  if (!result.configured) {
    return {
      error: `DocuSign is not connected yet. Add ${result.missing.join(", ")} before pulling envelopes.`,
    };
  }
  if (result.errors.length > 0 && result.attached === 0 && result.pulled === 0) {
    return { error: result.errors[0] };
  }
  const errorNote = result.errors[0] ? `&errorNote=${encodeURIComponent(result.errors[0])}` : "";
  redirect(`/staff/docusign?pulled=${result.pulled}&attached=${result.attached}&unmatched=${result.unmatched}${errorNote}`);
}

export async function attachEnvelope(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const envelopeRowId = textField(formData, "envelopeId");
  const dogId = textField(formData, "dogId");
  const row = await prisma.docusignEnvelope.findUnique({ where: { id: envelopeRowId } });
  const dog = await prisma.dog.findUnique({ where: { id: dogId }, include: { contract: true } });
  if (!row || !dog) return { error: "That envelope or dog is no longer on file." };
  const config = getDocusignConfig();
  if (!config.configured) {
    return { error: "DocuSign is not connected, so the signed PDF can't be downloaded." };
  }
  try {
    const client = new DocusignClient(config);
    const token = await client.getAccessToken();
    const pdf = await client.downloadCombinedPdf(token, row.envelopeId);
    const stored = await storeBytes({
      bytes: pdf,
      originalName: `${row.signerName || dog.name} adoption contract.pdf`,
      mimeType: "application/pdf",
      uploadedById: user.id,
      bucket: "contracts",
    });
    const previousFileId = dog.contract?.fileId ?? null;
    const contractData = {
      fileId: stored.id,
      signerName: row.signerName || "Adopter",
      signerEmail: row.signerEmail,
      source: "DOCUSIGN",
      docusignEnvelopeId: row.envelopeId,
      signedAt: row.completedAt,
    };
    if (dog.contract) await prisma.contract.update({ where: { dogId }, data: contractData });
    else await prisma.contract.create({ data: { dogId, ...contractData } });
    if (previousFileId) await prisma.storedFile.delete({ where: { id: previousFileId } }).catch(() => undefined);
    const adopter = row.signerEmail
      ? await prisma.user.findUnique({ where: { email: row.signerEmail } })
      : null;
    await prisma.dog.update({
      where: { id: dogId },
      data: {
        status: "ADOPTED",
        adopterEmail: row.signerEmail || dog.adopterEmail,
        adopterId: adopter?.id ?? dog.adopterId,
      },
    });
    if (adopter) await linkRecordsForUser(adopter);
    await prisma.docusignEnvelope.update({
      where: { id: row.id },
      data: {
        dogId,
        matchStatus: "MATCHED",
        detail: `Attached by staff to ${dog.name}.`,
      },
    });
  } catch (error) {
    return { error: friendlyDocusignError(error) };
  }
  revalidateDog(dogId);
  redirect(`/staff/dogs/${dogId}?saved=1#contract`);
}
