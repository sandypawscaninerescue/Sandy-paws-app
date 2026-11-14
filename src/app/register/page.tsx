import type { Metadata } from "next";
import Link from "next/link";
import { signUp } from "@/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";

export const metadata: Metadata = { title: "Create an account" };

export default function RegisterPage() {
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10 sm:px-6">
      <h1 className="text-4xl">Create an adopter account</h1>
      <p className="mt-2 text-muted-foreground">
        Use the same email that is on your adoption application and your DocuSign contract. That is how your dog, records, and contract find you.
      </p>
      <ActionForm action={signUp} className="mt-6 grid gap-4">
        <Field label="Your name">
          <Input name="name" autoComplete="name" required />
        </Field>
        <Field label="Email">
          <Input name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Phone" hint="Optional. Helpful if a foster needs to reach you.">
          <Input name="phone" type="tel" autoComplete="tel" />
        </Field>
        <Field label="Password" hint="At least 10 characters.">
          <Input name="password" type="password" autoComplete="new-password" minLength={10} required />
        </Field>
        <SubmitButton size="lg" pendingLabel="Creating account…">
          Create account
        </SubmitButton>
      </ActionForm>
      <p className="mt-4 text-sm">
        Already have a login?{" "}
        <Link href="/login" className="font-medium text-lagoon underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </div>
  );
}
