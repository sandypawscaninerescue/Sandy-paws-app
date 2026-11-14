import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { postUpdate, uploadRecord } from "@/actions/dogs";
import { ActionForm } from "@/components/action-form";
import { Field, NativeSelect } from "@/components/field";
import { StatusPill } from "@/components/status-pill";
import { SubmitButton } from "@/components/submit-button";
import { UpdateFeed } from "@/components/update-feed";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { prisma } from "@/lib/db";
import { dogVisibleTo } from "@/lib/dogs";
import { formatBytes, formatDate, formatWeight } from "@/lib/format";
import { alteredLabel, recordCategoryLabel, sexLabel } from "@/lib/labels";
import { requireUser } from "@/lib/session";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const user = await requireUser();
  const dog = await dogVisibleTo(user, id);
  return { title: dog?.name ?? "Your dog" };
}

export default async function AdopterDogPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { id } = await params;
  const { saved } = await searchParams;
  const user = await requireUser();
  const dog = await dogVisibleTo(user, id);
  if (!dog || user.role === "ADMIN") notFound();
  for (const application of dog.applications) {
    application.answersJson = "[]";
    application.extraJson = "{}";
    application.rawEmail = "";
  }
  const applications = await prisma.application.findMany({
    where: {
      dogId: dog.id,
      OR: [{ adopterId: user.id }, { adopterEmail: user.email }],
    },
    select: { id: true, adopterName: true, status: true, address: true, message: true },
  });

  return (
    <div className="space-y-10">
      <div>
        <Link href="/account" className="text-sm text-lagoon underline underline-offset-4">
          Back to your account
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="text-4xl">{dog.name}</h1>
          <StatusPill status={dog.status} />
        </div>
        <p className="mt-2 text-muted-foreground">
          {dog.breed} · {dog.ageLabel} · {sexLabel(dog.sex)}
        </p>
        {saved === "1" ? <p className="mt-3 rounded-xl bg-secondary px-3 py-2 text-sm">Saved.</p> : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {dog.photos.filter((photo) => photo.isPublic || dog.adopterId === user.id).slice(0, 3).map((photo) => (
          <img key={photo.id} src={`/api/files/${photo.file.id}`} alt={photo.caption} className="aspect-[4/3] rounded-2xl object-cover" />
        ))}
      </div>

      <dl className="grid gap-4 rounded-3xl bg-card p-5 text-sm ring-1 ring-foreground/10 sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Weight</dt>
          <dd>{formatWeight(dog.weightLbs)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Spay / neuter</dt>
          <dd>{alteredLabel(dog.altered)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Microchip</dt>
          <dd>{dog.microchip || "Not on file"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Came into care</dt>
          <dd>{formatDate(dog.intakeDate)}</dd>
        </div>
      </dl>
      {dog.publicBio ? <p className="whitespace-pre-wrap leading-7">{dog.publicBio}</p> : null}

      <section id="records" className="space-y-4">
        <h2 className="text-3xl">Records</h2>
        {dog.records.length === 0 ? (
          <p className="text-sm text-muted-foreground">No vet or vaccine records are attached yet.</p>
        ) : (
          <ul className="grid gap-2">
            {dog.records.map((record) => (
              <li key={record.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-card px-4 py-3 ring-1 ring-foreground/10">
                <div>
                  <p className="font-medium">{record.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {recordCategoryLabel(record.category)} · {formatDate(record.recordDate)} · {formatBytes(record.file.sizeBytes)}
                  </p>
                </div>
                <a className="text-sm font-medium text-lagoon underline underline-offset-4" href={`/api/files/${record.file.id}`}>
                  Download
                </a>
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={uploadRecord} className="grid gap-3 rounded-3xl bg-card p-4 ring-1 ring-foreground/10">
          <input type="hidden" name="dogId" value={dog.id} />
          <h3 className="text-xl">Add a record</h3>
          <Field label="What is it?">
            <Input name="title" placeholder="Rabies certificate" required />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Type">
              <NativeSelect name="category" defaultValue="VACCINE">
                <option value="VACCINE">Vaccines</option>
                <option value="VET">Vet visit</option>
                <option value="OTHER">Other</option>
              </NativeSelect>
            </Field>
            <Field label="Date on the record">
              <Input name="recordDate" type="date" />
            </Field>
          </div>
          <Field label="Notes">
            <Input name="notes" />
          </Field>
          <Field label="PDF or photo">
            <Input name="file" type="file" accept="application/pdf,image/*" required />
          </Field>
          <SubmitButton>Upload record</SubmitButton>
        </ActionForm>
      </section>

      <section id="contract" className="space-y-3">
        <h2 className="text-3xl">Adoption contract</h2>
        {dog.contract?.file ? (
          <div className="rounded-3xl bg-card p-5 ring-1 ring-foreground/10">
            <p className="font-medium">Signed by {dog.contract.signerName}</p>
            <p className="text-sm text-muted-foreground">
              {dog.contract.signerEmail} · {formatDate(dog.contract.signedAt)} · {dog.contract.source === "DOCUSIGN" ? "From DocuSign" : "Uploaded PDF"}
            </p>
            <a className="mt-3 inline-block text-sm font-medium text-lagoon underline underline-offset-4" href={`/api/files/${dog.contract.file.id}`}>
              Download signed PDF
            </a>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            The signed contract will show up here after staff upload it or pull it from DocuSign.
          </p>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-3xl">Your application</h2>
        {applications.length === 0 ? (
          <p className="text-sm text-muted-foreground">No application is linked to this dog for your email.</p>
        ) : (
          applications.map((application) => (
            <article key={application.id} className="rounded-3xl bg-card p-5 text-sm leading-6 ring-1 ring-foreground/10">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">{application.adopterName}</p>
                <StatusPill status={application.status} kind="application" />
              </div>
              <p className="mt-2 text-muted-foreground">{application.address}</p>
              <p className="mt-2 whitespace-pre-wrap">{application.message}</p>
            </article>
          ))
        )}
      </section>

      <section id="updates" className="space-y-4">
        <h2 className="text-3xl">Photos and updates</h2>
        <ActionForm action={postUpdate} className="grid gap-3 rounded-3xl bg-card p-4 ring-1 ring-foreground/10">
          <input type="hidden" name="dogId" value={dog.id} />
          <Field label={`How is life with ${dog.name}?`}>
            <Textarea name="body" required placeholder="A short note is plenty." />
          </Field>
          <Field label="Photos">
            <Input name="photos" type="file" accept="image/*" multiple />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="sharePublic" className="size-4" />
            Share this on the public profile
          </label>
          <SubmitButton pendingLabel="Posting…">Post update</SubmitButton>
        </ActionForm>
        <UpdateFeed
          updates={dog.updates}
          canDeleteIds={new Set(dog.updates.filter((update) => update.authorId === user.id).map((update) => update.id))}
        />
      </section>
    </div>
  );
}
