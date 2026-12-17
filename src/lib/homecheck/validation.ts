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
