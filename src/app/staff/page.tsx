import type { Metadata } from "next";
import Link from "next/link";
import { createStaff } from "@/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { StatusPill } from "@/components/status-pill";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { getDocusignConfig } from "@/lib/docusign/config";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Staff desk" };

export default async function StaffHome({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const user = await requireStaff();
  const { saved } = await searchParams;
  const [dogs, applications, docusign, pendingHomeChecks] = await Promise.all([
    prisma.dog.groupBy({ by: ["status"], _count: true }),
    prisma.application.findMany({ orderBy: { createdAt: "desc" }, take: 5, include: { dog: true } }),
    Promise.resolve(getDocusignConfig()),
    prisma.homeCheck.count({ where: { status: "pending" } }),
  ]);
  const count = (status: string) => dogs.find((row) => row.status === status)?._count ?? 0;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-4xl">Hello, {user.name.split(" ")[0]}</h1>
        <p className="mt-2 text-muted-foreground">Dogs, applications, records, and contracts.</p>
        {saved === "1" ? <p className="mt-3 rounded-xl bg-secondary px-3 py-2 text-sm">Staff login created.</p> : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Available", count("AVAILABLE")],
          ["In foster", count("FOSTERED")],
          ["Adopted", count("ADOPTED")],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-3xl bg-card p-5 ring-1 ring-foreground/10">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="font-heading text-4xl">{value}</p>
          </div>
        ))}
        <Link href="/staff/homechecks" className="rounded-3xl bg-card p-5 ring-1 ring-foreground/10">
          <p className="text-sm text-muted-foreground">Home checks</p>
          <p className="font-heading text-4xl">{pendingHomeChecks}</p>
          <p className="text-sm text-muted-foreground">pending review</p>
        </Link>
      </div>
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-3xl bg-card p-5 ring-1 ring-foreground/10">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl">Recent applications</h2>
            <Link href="/staff/applications" className="text-sm text-lagoon underline underline-offset-4">
              All
            </Link>
          </div>
          {applications.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">None yet. Import a website-form email to start.</p>
          ) : (
            <ul className="mt-3 grid gap-3">
              {applications.map((application) => (
                <li key={application.id}>
                  <Link href={`/staff/applications/${application.id}`} className="flex items-center justify-between gap-3">
                    <span>
                      <span className="block font-medium">{application.adopterName}</span>
                      <span className="text-xs text-muted-foreground">
                        {application.dog?.name ?? (application.dogInterest || "No dog named")} · {formatDate(application.createdAt)}
                      </span>
                    </span>
                    <StatusPill status={application.status} kind="application" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-3xl bg-card p-5 ring-1 ring-foreground/10">
          <h2 className="text-2xl">DocuSign</h2>
          {docusign.configured ? (
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Connected to account {docusign.accountId}. Pull completed envelopes when a contract is signed.
            </p>
          ) : (
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Not connected yet. Signed PDFs can still be uploaded on each dog. To pull envelopes later, set {docusign.missing.join(", ")}.
            </p>
          )}
          <Link href="/staff/docusign" className="mt-3 inline-block text-sm font-medium text-lagoon underline underline-offset-4">
            Open DocuSign
          </Link>
        </div>
      </section>
      <section className="rounded-3xl bg-card p-5 ring-1 ring-foreground/10">
        <h2 className="text-2xl">Add a staff login</h2>
        <p className="mt-1 text-sm text-muted-foreground">For another volunteer who should see every dog and document.</p>
        <ActionForm action={createStaff} className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Name">
            <Input name="name" required />
          </Field>
          <Field label="Email">
            <Input name="email" type="email" required />
          </Field>
          <Field label="Temporary password" hint="At least 10 characters. They can keep it or you can make them a new one later.">
            <Input name="password" type="text" required minLength={10} />
          </Field>
          <div className="flex items-end">
            <SubmitButton>Create staff login</SubmitButton>
          </div>
        </ActionForm>
      </section>
    </div>
  );
}
