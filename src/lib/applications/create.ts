import { createHash } from "node:crypto";
import type { ParsedApplication } from "@/lib/applications/parse-godaddy-email";
import { prisma } from "@/lib/db";

export async function createApplicationFromParsed(
  parsed: ParsedApplication,
  raw: string,
  source: string,
  options?: { gmailMessageId?: string | null },
) {
  if (!parsed.adopterEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parsed.adopterEmail)) {
    throw new Error("This note doesn't include an email address. Add one so it can be matched to a contract.");
  }
  const gmailMessageId = options?.gmailMessageId?.trim() || null;
  if (gmailMessageId) {
    const already = await prisma.application.findUnique({ where: { gmailMessageId } });
    if (already) return { application: already, duplicate: true };
  }
  const rawHash = createHash("sha256").update(raw).digest("hex");
  const existing = raw
    ? await prisma.application.findUnique({ where: { rawHash } })
    : null;
  if (existing) return { application: existing, duplicate: true };

  const interest = parsed.dogInterest.trim().toLowerCase();
  let dogId: string | null = null;
  if (interest) {
    const dogs = await prisma.dog.findMany({ select: { id: true, name: true } });
    const exact = dogs.filter((dog) => dog.name.trim().toLowerCase() === interest);
    if (exact.length === 1) dogId = exact[0].id;
  }
  const user = await prisma.user.findUnique({ where: { email: parsed.adopterEmail } });
  const application = await prisma.application.create({
    data: {
      adopterName: parsed.adopterName || "Name not on the form",
      adopterEmail: parsed.adopterEmail,
      phone: parsed.phone,
      address: parsed.address,
      dogInterest: parsed.dogInterest,
      dogId,
      household: parsed.household,
      otherPets: parsed.otherPets,
      experience: parsed.experience,
      message: parsed.message,
      extraJson: JSON.stringify(parsed.extra),
      answersJson: JSON.stringify(parsed.answers),
      formName: parsed.formName,
      gmailMessageId,
      warnings: parsed.warnings.join("\n"),
      rawEmail: raw.slice(0, 500_000),
      rawHash,
      status: "NEW",
      adopterId: user?.id ?? null,
      source,
    },
  });
  return { application, duplicate: false };
}
