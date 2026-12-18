import { z } from "zod";

export const homeCheckFormSchema = z.object({
  adopterName: z.string().trim().min(2, "Add your full name.").max(120, "That name is too long."),
  adopterEmail: z
    .string()
    .trim()
    .toLowerCase()
    .max(160)
    .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "Enter a real email address."),
  adopterPhone: z
    .string()
    .trim()
    .min(7, "Add a phone number.")
    .max(40, "That phone number is too long.")
    .refine((value) => (value.match(/\d/g) ?? []).length >= 7, "Add a phone number with at least 7 digits."),
  streetAddress: z
    .string()
    .trim()
    .min(5, "Add the street address this video should show.")
    .max(240, "That address is too long."),
  petName: z.string().trim().min(1, "Add the dog or cat you are applying for.").max(80, "That name is too long."),
});

export type HomeCheckForm = z.infer<typeof homeCheckFormSchema>;

export const HOME_CHECK_PRIVACY_NOTE =
  "Your video and photo ID are stored privately for Sandy Paws staff verification only and deleted once your home check is approved. A piece of mail is stored the same way when the address on your ID does not match the house in your video.";

export const PRIOR_APPLICATION_NOTE =
  "You need to have already submitted an adoption application before doing a home check.";

export const PRIOR_APPLICATION_CONFIRMATION =
  "I have already submitted an adoption application to Sandy Paws Canine Rescue.";

export function priorApplicationConfirmation(confirmed: unknown) {
  if (confirmed === true) return { ok: true as const };
  return {
    ok: false as const,
    error: "Confirm that you have already submitted an adoption application.",
  };
}

export const HOME_CHECK_REASSURANCE =
  "Don't worry about a messy house — we don't care about mess. We're only looking for animals in poor condition, infestations, and extreme hoarding.";

export const ID_ADDRESS_QUESTION =
  "Does the address on your ID match the address you're verifying (the house number shown in your video)?";

/** Mail is required only when the adopter says the ID address does not match the house. */
export function mailDocumentRequirement(input: { idMatchesAddress: boolean; hasMail: boolean }) {
  if (input.idMatchesAddress || input.hasMail) return { ok: true as const };
  return {
    ok: false as const,
    error: "Add a piece of mail that shows your name and the address being verified.",
  };
}
