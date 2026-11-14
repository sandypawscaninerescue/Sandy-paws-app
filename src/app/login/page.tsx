import type { Metadata } from "next";
import Link from "next/link";
import { signIn } from "@/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { DEMO_ADOPTER, DEMO_STAFF } from "@/lib/demo-accounts";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next = "" } = await searchParams;
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_0.8fr]">
      <div>
        <h1 className="text-4xl">Sign in</h1>
        <p className="mt-2 text-muted-foreground">
          Adopters see their own dog, application, contract, and records. Staff see the whole rescue.
        </p>
        <ActionForm action={signIn} className="mt-6 grid max-w-md gap-4">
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
      <aside className="rounded-3xl bg-card p-5 ring-1 ring-foreground/10">
        <h2 className="text-2xl">Sample logins</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          These accounts are part of the preview data. Replace them before the rescue uses this for real.
        </p>
        <dl className="mt-4 grid gap-4 text-sm">
          <div>
            <dt className="font-medium">Staff · {DEMO_STAFF.name}</dt>
            <dd className="mt-1 text-muted-foreground">{DEMO_STAFF.email}</dd>
            <dd className="text-muted-foreground">{DEMO_STAFF.password}</dd>
          </div>
          <div>
            <dt className="font-medium">Adopter · {DEMO_ADOPTER.name}</dt>
            <dd className="mt-1 text-muted-foreground">{DEMO_ADOPTER.email}</dd>
            <dd className="text-muted-foreground">{DEMO_ADOPTER.password}</dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}
