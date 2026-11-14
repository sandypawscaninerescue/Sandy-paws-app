"use server";

import { redirect } from "next/navigation";
import { createApplicationFromParsed } from "@/lib/applications/create";
import { parseGodaddyFormEmail } from "@/lib/applications/parse-godaddy-email";
import { syncGmailApplications } from "@/lib/gmail/sync";
import { prisma } from "@/lib/db";
import { linkRecordsForUser } from "@/lib/link-adopter";
import { revalidateApplications, revalidateDog } from "@/lib/revalidate";
import { requireStaff } from "@/lib/session";
import { applicationFormSchema, firstIssue, textField, type ActionState } from "@/lib/validators";

export async function importEmail(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff();
  const raw = textField(formData, "raw").trim();
  if (raw.length < 10) return { error: "Paste the email first." };
  if (raw.length > 500_000) return { error: "That paste is too long to store." };
  const parsed = parseGodaddyFormEmail(raw);
  try {
    const { application, duplicate } = await createApplicationFromParsed(parsed, raw, "godaddy-email");
    revalidateApplications();
    if (application.dogId) revalidateDog(application.dogId);
    redirect(`/staff/applications/${application.id}?saved=1${duplicate ? "&duplicate=1" : ""}`);
  } catch (error) {
    const warnings = parsed.warnings.filter(Boolean).join(" ");
    const message = error instanceof Error ? error.message : "Could not save that email.";
    return { error: warnings ? `${message} ${warnings}` : message };
  }
}

export async function importGmail(previous: ActionState, formData: FormData): Promise<ActionState> {
  void previous;
  void formData;
  await requireStaff();
  const result = await syncGmailApplications();
  if (!result.configured) {
    return { error: `Gmail is not connected yet. Add ${result.missing.join(", ")}.` };
  }
  if (result.errors.length > 0 && result.imported === 0 && result.found === 0) {
    return { error: result.errors[0] };
  }
  const note = result.errors[0] ? `&errorNote=${encodeURIComponent(result.errors[0])}` : "";
  revalidateApplications();
  redirect(
    `/staff/applications/import?found=${result.found}&imported=${result.imported}&duplicates=${result.duplicates}${note}`,
  );
}

export async function saveApplication(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff();
  const parsed = applicationFormSchema.safeParse({
    id: textField(formData, "id"),
    adopterName: textField(formData, "adopterName"),
    adopterEmail: textField(formData, "adopterEmail"),
    phone: textField(formData, "phone"),
    address: textField(formData, "address"),
    dogInterest: textField(formData, "dogInterest"),
    dogId: textField(formData, "dogId"),
    household: textField(formData, "household"),
    otherPets: textField(formData, "otherPets"),
    experience: textField(formData, "experience"),
    message: textField(formData, "message"),
    status: textField(formData, "status"),
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const data = parsed.data;
  if (data.dogId) {
    const dog = await prisma.dog.findUnique({ where: { id: data.dogId } });
    if (!dog) return { error: "Pick a dog that is still on file." };
  }
  const user = await prisma.user.findUnique({ where: { email: data.adopterEmail } });
  const payload = {
    adopterName: data.adopterName,
    adopterEmail: data.adopterEmail,
    phone: data.phone,
    address: data.address,
    dogInterest: data.dogInterest,
    dogId: data.dogId,
    household: data.household,
    otherPets: data.otherPets,
    experience: data.experience,
    message: data.message,
    status: data.status,
    adopterId: user?.id ?? null,
  };
  const id = data.id?.trim();
  const application = id
    ? await prisma.application.update({ where: { id }, data: payload })
    : await prisma.application.create({ data: { ...payload, source: "manual" } });
  if (user) await linkRecordsForUser(user);
  revalidateApplications();
  if (application.dogId) revalidateDog(application.dogId);
  redirect(`/staff/applications/${application.id}?saved=1`);
}
