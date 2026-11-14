import type { Metadata } from "next";
import Link from "next/link";
import { createFirstStaff } from "@/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { prisma } from "@/lib/db";

export const metadata: Metadata = { title: "First staff login" };

export default async function SetupPage() {
  const people = await prisma.user.count();
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10 sm:px-6">
      <h1 className="text-4xl">First staff login</h1>
      {people > 0 ? (
        <>
          <p className="mt-3 text-muted-foreground">
            This rescue already has an account. The setup page closes after the first staff login exists.
          </p>
          <Link href="/login" className="mt-4 inline-block font-medium text-lagoon underline underline-offset-4">
            Sign in
          </Link>
        </>
      ) : (
        <>
          <p className="mt-3 text-muted-foreground">
            Create the first staff login. After this, add other volunteers from the staff desk. Adopters create their own accounts.
          </p>
          <ActionForm action={createFirstStaff} className="mt-6 grid gap-4">
            <Field label="Your name">
              <Input name="name" autoComplete="name" required />
            </Field>
            <Field label="Email">
              <Input name="email" type="email" autoComplete="email" required />
            </Field>
            <Field label="Password" hint="At least 10 characters. Write it down somewhere safe.">
              <Input name="password" type="password" autoComplete="new-password" minLength={10} required />
            </Field>
            <SubmitButton size="lg" pendingLabel="Creating…">
              Create staff login
            </SubmitButton>
          </ActionForm>
        </>
      )}
    </div>
  );
}
