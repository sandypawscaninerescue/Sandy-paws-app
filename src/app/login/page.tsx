import type { Metadata } from "next";
import Link from "next/link";
import { signIn } from "@/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next = "" } = await searchParams;
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 sm:px-6">
      <h1 className="text-4xl">Sign in</h1>
      <p className="mt-2 text-muted-foreground">
        Adopters see their own dog, application, contract, and records. Staff see the whole rescue.
      </p>
      <ActionForm action={signIn} className="mt-6 grid gap-4">
        <input type="hidden" name="next" value={next} />
        <Field label="Email">
          <Input name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Password">
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        <SubmitButton size="lg" pendingLabel="Signing in…">
          Sign in
        </SubmitButton>
      </ActionForm>
      <p className="mt-4 text-sm">
        New adopter?{" "}
        <Link href="/register" className="font-medium text-lagoon underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </div>
  );
}
