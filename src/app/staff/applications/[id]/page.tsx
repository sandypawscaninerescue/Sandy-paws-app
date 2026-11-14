import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { saveApplication } from "@/actions/applications";
import { ActionForm } from "@/components/action-form";
import { Field, NativeSelect } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { answerForList, readAnswers } from "@/lib/applications/answers";
import { prisma } from "@/lib/db";
import { matchSigner } from "@/lib/docusign/match";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const application = await prisma.application.findUnique({ where: { id } });
  return { title: application?.adopterName ?? "Application" };
}

export default async function ApplicationDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; duplicate?: string }>;
}) {
  const { id } = await params;
  const { saved, duplicate } = await searchParams;
  const [application, dogs, contracts, account] = await Promise.all([
    prisma.application.findUnique({ where: { id }, include: { dog: true } }),
    prisma.dog.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, status: true } }),
    prisma.contract.findMany(),
    prisma.application.findUnique({ where: { id } }).then(async (row) => {
      if (!row) return null;
      return prisma.user.findUnique({ where: { email: row.adopterEmail } });
    }),
  ]);
  if (!application) notFound();
  const answers = readAnswers(application.answersJson, application.extraJson);
  const sensitive = answers.filter((answer) => answer.sensitive);
  const contractMatches = contracts.filter((contract) =>
    matchSigner(
      { name: contract.signerName, email: contract.signerEmail },
      { name: application.adopterName, email: application.adopterEmail },
    ).matched,
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
      <div>
        <Link href="/staff/applications" className="text-sm text-lagoon underline underline-offset-4">
          All applications
        </Link>
        <h1 className="mt-2 text-4xl">{application.adopterName}</h1>
        {application.formName ? (
          <p className="mt-1 text-sm text-muted-foreground">Form: {application.formName}</p>
        ) : null}
        {saved === "1" ? <p className="mt-3 rounded-xl bg-secondary px-3 py-2 text-sm">Saved.</p> : null}
        {duplicate === "1" ? (
          <p className="mt-3 rounded-xl bg-[#f8ebd4] px-3 py-2 text-sm">This email was already imported. Showing the existing application.</p>
        ) : null}
        {application.warnings ? (
          <p className="mt-3 rounded-xl bg-[#f8ebd4] px-3 py-2 text-sm whitespace-pre-wrap">{application.warnings}</p>
        ) : null}
        <ActionForm action={saveApplication} className="mt-5 grid gap-3">
          <input type="hidden" name="id" value={application.id} />
          <Field label="Name">
            <Input name="adopterName" defaultValue={application.adopterName} required />
          </Field>
          <Field label="Email">
            <Input name="adopterEmail" type="email" defaultValue={application.adopterEmail} required />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Phone">
              <Input name="phone" defaultValue={application.phone} />
            </Field>
            <Field label="Status">
              <NativeSelect name="status" defaultValue={application.status}>
                <option value="NEW">New</option>
                <option value="REVIEWING">Reviewing</option>
                <option value="APPROVED">Approved</option>
                <option value="DECLINED">Declined</option>
              </NativeSelect>
            </Field>
          </div>
          <Field label="Address">
            <Input name="address" defaultValue={application.address} />
          </Field>
          <Field label="Dog they named">
            <Input name="dogInterest" defaultValue={application.dogInterest} />
          </Field>
          <Field label="Linked dog" hint="Approving does not mark the dog adopted. Add the contract when they sign.">
            <NativeSelect name="dogId" defaultValue={application.dogId ?? ""}>
              <option value="">Not linked</option>
              {dogs.map((dog) => (
                <option key={dog.id} value={dog.id}>
                  {dog.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Home">
            <Textarea name="household" defaultValue={application.household} />
          </Field>
          <Field label="Other pets">
            <Textarea name="otherPets" defaultValue={application.otherPets} />
          </Field>
          <Field label="Experience">
            <Textarea name="experience" defaultValue={application.experience} />
          </Field>
          <Field label="Message">
            <Textarea name="message" defaultValue={application.message} />
          </Field>
          <SubmitButton>Save application</SubmitButton>
        </ActionForm>
      </div>
      <aside className="space-y-4">
        <section className="rounded-3xl bg-card p-5 ring-1 ring-foreground/10">
          <h2 className="text-2xl">Match</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Contracts match when the signer name and email both agree with this application.
          </p>
          <dl className="mt-3 grid gap-2 text-sm">
            <div>
              <dt className="text-muted-foreground">Account</dt>
              <dd>{account ? `${account.name} (${account.role === "ADMIN" ? "staff" : "adopter"})` : "No login with this email yet."}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Contract</dt>
              <dd>
                {contractMatches.length === 0
                  ? "No signed contract matches this name and email."
                  : contractMatches.map((contract) => (
                      <Link key={contract.id} href={`/staff/dogs/${contract.dogId}#contract`} className="block text-lagoon underline underline-offset-4">
                        {contract.signerName} · open dog
                      </Link>
                    ))}
              </dd>
            </div>
          </dl>
        </section>
        {answers.length > 0 ? (
          <section className="rounded-3xl bg-card p-5 text-sm ring-1 ring-foreground/10">
            <h2 className="text-xl">All form answers</h2>
            <p className="mt-1 text-muted-foreground">
              License and Social Security answers are masked here. The full number is in the staff-only box.
            </p>
            <dl className="mt-3 grid gap-2">
              {answers.map((answer) => (
                <div key={answer.label}>
                  <dt className="font-medium">{answer.label}</dt>
                  <dd className="text-muted-foreground">{answerForList(answer)}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
        {sensitive.length > 0 ? (
          <section className="rounded-3xl bg-[#f8e4e0] p-5 text-sm ring-1 ring-[#e7c4bc]">
            <h2 className="text-xl">Staff only</h2>
            <p className="mt-1 text-muted-foreground">
              Adopters never see this. Do not copy it into a message, a photo update, or a public note.
            </p>
            <dl className="mt-3 grid gap-2">
              {sensitive.map((answer) => (
                <div key={answer.label}>
                  <dt className="font-medium">{answer.label}</dt>
                  <dd className="break-all font-mono">{answer.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
        {application.rawEmail ? (
          <details className="rounded-3xl bg-card p-5 text-sm ring-1 ring-foreground/10">
            <summary className="cursor-pointer font-medium">Original email</summary>
            <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap text-xs">{application.rawEmail}</pre>
          </details>
        ) : null}
      </aside>
    </div>
  );
}
