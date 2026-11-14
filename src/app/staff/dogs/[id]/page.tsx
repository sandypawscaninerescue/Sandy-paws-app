import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  deleteDog,
  deletePhoto,
  deleteRecord,
  postUpdate,
  saveContract,
  saveDog,
  setPrimaryPhoto,
  uploadPhotos,
  uploadRecord,
} from "@/actions/dogs";
import { ActionForm } from "@/components/action-form";
import { DogFields } from "@/components/dog-fields";
import { Field, NativeSelect } from "@/components/field";
import { StatusPill } from "@/components/status-pill";
import { SubmitButton } from "@/components/submit-button";
import { UpdateFeed } from "@/components/update-feed";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getDogProfile } from "@/lib/dogs";
import { formatBytes, formatDate, toDateInput } from "@/lib/format";
import { recordCategoryLabel } from "@/lib/labels";
import { requireStaff } from "@/lib/session";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const dog = await getDogProfile(id);
  return { title: dog ? dog.name : "Dog" };
}

export default async function StaffDogPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  await requireStaff();
  const { id } = await params;
  const { saved } = await searchParams;
  const dog = await getDogProfile(id);
  if (!dog) notFound();
  const user = await requireStaff();

  return (
    <div className="space-y-10">
      <div>
        <Link href="/staff/dogs" className="text-sm text-lagoon underline underline-offset-4">
          All dogs
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-4xl">{dog.name}</h1>
          <StatusPill status={dog.status} />
          {dog.isSample ? <span className="text-xs text-muted-foreground">Sample</span> : null}
        </div>
        {saved === "1" ? <p className="mt-3 rounded-xl bg-secondary px-3 py-2 text-sm">Saved.</p> : null}
      </div>

      <section id="photos" className="space-y-3">
        <h2 className="text-2xl">Photos</h2>
        {dog.photos.length === 0 ? <p className="text-sm text-muted-foreground">No photos yet.</p> : null}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {dog.photos.map((photo) => (
            <figure key={photo.id} className="overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
              <img src={`/api/files/${photo.file.id}`} alt={photo.caption} className="aspect-square w-full object-cover" />
              <figcaption className="space-y-2 p-2 text-xs">
                <p>{photo.isPrimary ? "Main photo" : photo.isPublic ? "Public" : "Private"}</p>
                {!photo.isPrimary ? (
                  <form action={setPrimaryPhoto}>
                    <input type="hidden" name="dogId" value={dog.id} />
                    <input type="hidden" name="photoId" value={photo.id} />
                    <button type="submit" className="underline">
                      Make main photo
                    </button>
                  </form>
                ) : null}
                <form action={deletePhoto}>
                  <input type="hidden" name="dogId" value={dog.id} />
                  <input type="hidden" name="photoId" value={photo.id} />
                  <button type="submit" className="text-destructive underline">
                    Remove
                  </button>
                </form>
              </figcaption>
            </figure>
          ))}
        </div>
        <ActionForm action={uploadPhotos} className="grid gap-3 rounded-3xl bg-card p-4 ring-1 ring-foreground/10 sm:grid-cols-2">
          <input type="hidden" name="dogId" value={dog.id} />
          <Field label="Add photos">
            <Input name="photos" type="file" accept="image/*" multiple required />
          </Field>
          <Field label="Caption">
            <Input name="caption" />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="isPublic" defaultChecked className="size-4" />
            Show on the public profile
          </label>
          <SubmitButton>Upload photos</SubmitButton>
        </ActionForm>
      </section>

      <section id="details">
        <h2 className="text-2xl">Details</h2>
        <ActionForm action={saveDog} className="mt-3 grid gap-4">
          <DogFields dog={dog} />
          <SubmitButton>Save changes</SubmitButton>
        </ActionForm>
      </section>

      <section id="records" className="space-y-3">
        <h2 className="text-2xl">Records</h2>
        {dog.records.length === 0 ? <p className="text-sm text-muted-foreground">No records yet.</p> : null}
        <ul className="grid gap-2">
          {dog.records.map((record) => (
            <li key={record.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-card px-4 py-3 ring-1 ring-foreground/10">
              <div>
                <p className="font-medium">{record.title}</p>
                <p className="text-xs text-muted-foreground">
                  {recordCategoryLabel(record.category)} · {formatDate(record.recordDate)} · {formatBytes(record.file.sizeBytes)}
                  {record.notes ? ` · ${record.notes}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <a className="font-medium text-lagoon underline underline-offset-4" href={`/api/files/${record.file.id}`}>
                  Open
                </a>
                <form action={deleteRecord}>
                  <input type="hidden" name="dogId" value={dog.id} />
                  <input type="hidden" name="recordId" value={record.id} />
                  <button type="submit" className="text-destructive underline">
                    Remove
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
        <ActionForm action={uploadRecord} className="grid gap-3 rounded-3xl bg-card p-4 ring-1 ring-foreground/10">
          <input type="hidden" name="dogId" value={dog.id} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Title">
              <Input name="title" required placeholder="Intake exam" />
            </Field>
            <Field label="Type">
              <NativeSelect name="category" defaultValue="VET">
                <option value="VET">Vet visit</option>
                <option value="VACCINE">Vaccines</option>
                <option value="OTHER">Other</option>
              </NativeSelect>
            </Field>
            <Field label="Date">
              <Input name="recordDate" type="date" />
            </Field>
            <Field label="File">
              <Input name="file" type="file" accept="application/pdf,image/*" required />
            </Field>
          </div>
          <Field label="Notes">
            <Input name="notes" />
          </Field>
          <SubmitButton>Upload record</SubmitButton>
        </ActionForm>
      </section>

      <section id="contract" className="space-y-3">
        <h2 className="text-2xl">Adoption contract</h2>
        <p className="text-sm leading-6 text-muted-foreground">
          Signed contracts stay in DocuSign. Upload the completed PDF here, or pull envelopes from the DocuSign page. A pull attaches the PDF when the signer name and email both match an adopter.
        </p>
        {dog.contract ? (
          <div className="rounded-2xl bg-secondary px-4 py-3 text-sm">
            <p>
              On file for {dog.contract.signerName} ({dog.contract.signerEmail}), signed {formatDate(dog.contract.signedAt)}.
            </p>
            {dog.contract.file ? (
              <a className="mt-1 inline-block font-medium text-lagoon underline underline-offset-4" href={`/api/files/${dog.contract.file.id}`}>
                Open PDF
              </a>
            ) : (
              <p>No PDF is attached yet.</p>
            )}
            {dog.contract.docusignEnvelopeId ? <p>Envelope {dog.contract.docusignEnvelopeId}</p> : null}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No contract on this profile yet.</p>
        )}
        <ActionForm action={saveContract} className="grid gap-3 rounded-3xl bg-card p-4 ring-1 ring-foreground/10">
          <input type="hidden" name="dogId" value={dog.id} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Signer name">
              <Input name="signerName" required defaultValue={dog.contract?.signerName ?? ""} />
            </Field>
            <Field label="Signer email">
              <Input name="signerEmail" type="email" required defaultValue={dog.contract?.signerEmail ?? dog.adopterEmail ?? ""} />
            </Field>
            <Field label="Signed on">
              <Input name="signedAt" type="date" defaultValue={dog.contract?.signedAt ? toDateInput(dog.contract.signedAt) : ""} />
            </Field>
            <Field label="Signed PDF" hint={dog.contract?.file ? "Leave blank to keep the current file." : "Required the first time."}>
              <Input name="file" type="file" accept="application/pdf" />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="markAdopted" defaultChecked={dog.status === "ADOPTED"} className="size-4" />
            Mark {dog.name} adopted
          </label>
          <SubmitButton>Save contract</SubmitButton>
        </ActionForm>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl">Applications</h2>
        {dog.applications.length === 0 ? (
          <p className="text-sm text-muted-foreground">None linked. Import one, or attach it from the application.</p>
        ) : (
          <ul className="grid gap-2">
            {dog.applications.map((application) => (
              <li key={application.id}>
                <Link href={`/staff/applications/${application.id}`} className="flex items-center justify-between rounded-2xl bg-card px-4 py-3 ring-1 ring-foreground/10">
                  <span>
                    <span className="block font-medium">{application.adopterName}</span>
                    <span className="text-xs text-muted-foreground">{application.adopterEmail}</span>
                  </span>
                  <StatusPill status={application.status} kind="application" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="updates" className="space-y-3">
        <h2 className="text-2xl">Updates</h2>
        <ActionForm action={postUpdate} className="grid gap-3 rounded-3xl bg-card p-4 ring-1 ring-foreground/10">
          <input type="hidden" name="dogId" value={dog.id} />
          <Field label="Note">
            <Textarea name="body" required />
          </Field>
          <Field label="Photos">
            <Input name="photos" type="file" accept="image/*" multiple />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="sharePublic" defaultChecked className="size-4" />
            Show on the public profile
          </label>
          <SubmitButton pendingLabel="Posting…">Post update</SubmitButton>
        </ActionForm>
        <UpdateFeed updates={dog.updates} canDeleteIds={new Set(dog.updates.map((update) => update.id))} />
      </section>

      <section className="rounded-3xl border border-dashed border-destructive/40 p-4">
        <h2 className="text-xl">Remove {dog.name}</h2>
        <p className="mt-1 text-sm text-muted-foreground">This deletes the profile, photos, records, and contract file.</p>
        <ActionForm action={deleteDog} className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <input type="hidden" name="id" value={dog.id} />
          <Field label={`Type ${dog.name} to confirm`} className="flex-1">
            <Input name="confirm" />
          </Field>
          <SubmitButton variant="destructive" pendingLabel="Removing…">
            Remove dog
          </SubmitButton>
        </ActionForm>
        <p className="sr-only">Signed in as {user.email}</p>
      </section>
    </div>
  );
}
