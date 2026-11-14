import { z } from "zod";

export type ActionState = { error?: string };

export function firstIssue(error: { issues?: { message: string }[] }) {
  return error.issues?.[0]?.message ?? "Check the form and try again.";
}

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .refine((value) => value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "Enter a real email address.")
  .transform((value) => (value === "" ? null : value));

export const dogFormSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().trim().min(1, "Add the dog's name.").max(80),
    breed: z.string().trim().min(1, "Add a breed or mix.").max(120),
    ageLabel: z.string().trim().min(1, "Add an age, even if it is a guess.").max(40),
    sex: z.enum(["FEMALE", "MALE", "UNKNOWN"], { error: "Choose female, male, or unknown." }),
    weightLbs: z.string().trim().transform((value, ctx) => {
      if (!value) return null;
      const number = Number(value);
      if (!Number.isFinite(number) || number <= 0 || number > 250) {
        ctx.addIssue({ code: "custom", message: "Weight should be in pounds, between 1 and 250." });
        return z.NEVER;
      }
      return Math.round(number * 10) / 10;
    }),
    altered: z.enum(["YES", "NO", "UNKNOWN"], { error: "Choose a spay/neuter status." }),
    microchip: z.string().trim().max(40).transform((value) => value || null),
    intakeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the intake date."),
    status: z.enum(["AVAILABLE", "FOSTERED", "ADOPTED"], { error: "Choose a status." }),
    fosterName: z.string().trim().max(80).transform((value) => value || null),
    fosterPhone: z.string().trim().max(40).transform((value) => value || null),
    publicBio: z.string().trim().max(5000),
    staffNotes: z.string().trim().max(5000),
    adopterEmail: optionalEmail,
  })
  .superRefine((value, ctx) => {
    if (value.status === "ADOPTED" && !value.adopterEmail) {
      ctx.addIssue({
        code: "custom",
        path: ["adopterEmail"],
        message: "Add the adopter's email when the status is Adopted, so their login can find this dog.",
      });
    }
  });

export const applicationFormSchema = z.object({
  id: z.string().optional(),
  adopterName: z.string().trim().min(1, "Add the applicant's name.").max(120),
  adopterEmail: z
    .string()
    .trim()
    .toLowerCase()
    .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "Enter a real email address."),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(240),
  dogInterest: z.string().trim().max(80),
  dogId: z.string().trim().transform((value) => value || null),
  household: z.string().trim().max(2000),
  otherPets: z.string().trim().max(2000),
  experience: z.string().trim().max(4000),
  message: z.string().trim().max(4000),
  status: z.enum(["NEW", "REVIEWING", "APPROVED", "DECLINED"]),
});

export function textField(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
