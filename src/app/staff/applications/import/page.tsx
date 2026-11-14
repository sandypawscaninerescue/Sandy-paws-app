import type { Metadata } from "next";
import { saveApplication } from "@/actions/applications";
import { ActionForm } from "@/components/action-form";
import { Field, NativeSelect } from "@/components/field";
import { ImportEmailForm } from "@/components/import-email-form";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { prisma } from "@/lib/db";

export const metadata: Metadata = { title: "Import an application" };

export default async function ImportApplicationPage() {
  const dogs = await prisma.dog.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <section>
        <h1 className="text-4xl">Paste a website email</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          GoDaddy sends each adoption form as a “New job form” email. Paste it here, or POST the raw message to <code>/api/ingest/applications</code> with <code>Authorization: Bearer $INGEST_SECRET</code>.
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
  );
}
