import type { Metadata } from "next";
import { importGmail, saveApplication } from "@/actions/applications";
import { ActionForm } from "@/components/action-form";
import { Field, NativeSelect } from "@/components/field";
import { ImportEmailForm } from "@/components/import-email-form";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { prisma } from "@/lib/db";
import { gmailRedirectUri, getGmailConfig } from "@/lib/gmail/config";

export const metadata: Metadata = { title: "Import an application" };

export default async function ImportApplicationPage({
  searchParams,
}: {
  searchParams: Promise<{ found?: string; imported?: string; duplicates?: string; errorNote?: string }>;
}) {
  const query = await searchParams;
  const gmail = getGmailConfig();
  const dogs = await prisma.dog.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  return (
    <div className="grid gap-10">
      <section className="rounded-3xl bg-card p-5 ring-1 ring-foreground/10">
        <h1 className="text-3xl">Import from Gmail</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          Optional. When Gmail is connected, this looks for “New job form message” mail from notifications@mail.conversations.godaddy.com and saves the ones we do not already have. The same message is never imported twice.
        </p>
        {query.found ? (
          <p className="mt-3 rounded-xl bg-secondary px-3 py-2 text-sm">
            Found {query.found}. Imported {query.imported ?? "0"}. Already on file {query.duplicates ?? "0"}.
          </p>
        ) : null}
        {query.errorNote ? <p className="mt-3 rounded-xl bg-[#f8e4e0] px-3 py-2 text-sm">{query.errorNote}</p> : null}
        {gmail.configured ? (
          <ActionForm action={importGmail} className="mt-4">
            <SubmitButton pendingLabel="Checking Gmail…">Check Gmail for new applications</SubmitButton>
          </ActionForm>
        ) : (
          <div className="mt-3 text-sm leading-6">
            <p>Still needed: {gmail.missing.join(", ")}.</p>
            {gmail.canConnect ? (
              <p className="mt-2">
                <a className="font-medium text-lagoon underline underline-offset-4" href="/api/gmail/oauth/start">
                  Connect Gmail
                </a>{" "}
                and then put the refresh token in <code>GMAIL_REFRESH_TOKEN</code>. Redirect URI: {gmailRedirectUri()}.
              </p>
            ) : (
              <p className="mt-2 text-muted-foreground">
                Add the Google OAuth client id and secret first. The README has the steps. Paste and the POST endpoint keep working either way.
              </p>
            )}
          </div>
        )}
      </section>
      <div className="grid gap-10 lg:grid-cols-2">
      <section>
        <h2 className="text-3xl">Paste a website email</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          The form answers are in the HTML part of the GoDaddy message, not the short plain-text part. Paste the whole email, or POST it to <code>/api/ingest/applications</code> with <code>Authorization: Bearer $INGEST_SECRET</code>.
        </p>
        <div className="mt-4">
          <ImportEmailForm />
        </div>
      </section>
      <section>
        <h2 className="text-3xl">Or type it in</h2>
        <ActionForm action={saveApplication} className="mt-4 grid gap-3">
          <Field label="Name">
            <Input name="adopterName" required />
          </Field>
          <Field label="Email">
            <Input name="adopterEmail" type="email" required />
          </Field>
          <Field label="Phone">
            <Input name="phone" />
          </Field>
          <Field label="Address">
            <Input name="address" />
          </Field>
          <Field label="Dog they asked about">
            <Input name="dogInterest" />
          </Field>
          <Field label="Link to a dog">
            <NativeSelect name="dogId" defaultValue="">
              <option value="">Not linked yet</option>
              {dogs.map((dog) => (
                <option key={dog.id} value={dog.id}>
                  {dog.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Home">
            <Textarea name="household" />
          </Field>
          <Field label="Other pets">
            <Textarea name="otherPets" />
          </Field>
          <Field label="Experience">
            <Textarea name="experience" />
          </Field>
          <Field label="Message">
            <Textarea name="message" />
          </Field>
          <input type="hidden" name="status" value="NEW" />
          <SubmitButton>Save application</SubmitButton>
        </ActionForm>
      </section>
      </div>
    </div>
  );
}
