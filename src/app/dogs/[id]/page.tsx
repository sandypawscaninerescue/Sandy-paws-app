import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { formatWeight } from "@/lib/format";
import { alteredLabel, sexLabel } from "@/lib/labels";
import { getDogProfile, primaryPhoto } from "@/lib/dogs";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const dog = await getDogProfile(id);
  return { title: dog?.name ?? "Dog" };
}

export default async function PublicDogPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const dog = await getDogProfile(id);
  if (!dog) notFound();
  const photos = dog.photos.filter((photo) => photo.isPublic);
  const hero = primaryPhoto({ photos }) ?? photos[0];
  const publicUpdates = dog.updates.filter((update) => update.visibility === "PUBLIC");

  return (
    <article className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-3">
          {hero ? (
            <img src={`/api/files/${hero.file.id}`} alt="" className="aspect-[4/3] w-full rounded-3xl object-cover ring-1 ring-foreground/10" />
          ) : (
            <div className="flex aspect-[4/3] items-center justify-center rounded-3xl bg-card font-heading text-5xl text-clay">
              {dog.name.slice(0, 1)}
            </div>
          )}
          {photos.length > 1 ? (
            <div className="grid grid-cols-4 gap-2">
              {photos.slice(0, 4).map((photo) => (
                <img key={photo.id} src={`/api/files/${photo.file.id}`} alt={photo.caption} className="aspect-square rounded-xl object-cover" />
              ))}
            </div>
          ) : null}
        </div>
        <div>
          <StatusPill status={dog.status} />
          <h1 className="mt-3 text-5xl">{dog.name}</h1>
          <p className="mt-2 text-lg text-muted-foreground">{dog.breed}</p>
          <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-muted-foreground">Age</dt>
              <dd className="font-medium">{dog.ageLabel}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Sex</dt>
              <dd className="font-medium">{sexLabel(dog.sex)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Weight</dt>
              <dd className="font-medium">{formatWeight(dog.weightLbs)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Spay / neuter</dt>
              <dd className="font-medium">{alteredLabel(dog.altered)}</dd>
            </div>
          </dl>
          <p className="mt-6 whitespace-pre-wrap leading-7">{dog.publicBio || "Staff have not written a public story yet."}</p>
          {dog.status === "ADOPTED" ? (
            <p className="mt-6 rounded-2xl bg-secondary px-4 py-3 text-sm text-secondary-foreground">
              {dog.name} has been adopted. Records and the contract stay with the adopter login.
            </p>
          ) : (
            <div className="mt-6 flex flex-wrap gap-3">
              <Button size="lg" render={<Link href="/register" />}>
                I adopted {dog.name}
              </Button>
              <Button size="lg" variant="outline" render={<Link href="/login" />}>
                Sign in
              </Button>
            </div>
          )}
          <p className="mt-3 text-sm text-muted-foreground">
            Applications come in from the rescue website. Use the same email on the form when you create an account.
          </p>
        </div>
      </div>
      {publicUpdates.length > 0 ? (
        <section className="mt-12">
          <h2 className="text-3xl">Updates</h2>
          <div className="mt-4 grid gap-4">
            {publicUpdates.map((update) => (
              <article key={update.id} className="rounded-3xl bg-card p-5 ring-1 ring-foreground/10">
                <p className="text-sm text-muted-foreground">{update.author.name}</p>
                <p className="mt-2 whitespace-pre-wrap leading-7">{update.body}</p>
                {update.photos.length > 0 ? (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {update.photos.map((photo) => (
                      <img key={photo.id} src={`/api/files/${photo.file.id}`} alt="" className="aspect-square rounded-2xl object-cover" />
                    ))}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </article>
  );
}
