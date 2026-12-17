import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { DogCard } from "@/components/dog-card";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import { primaryPhoto } from "@/lib/dogs";
import { homeCheckRedirectPath } from "@/lib/homecheck/host";

export default async function HomePage() {
  if (homeCheckRedirectPath((await headers()).get("host"), "/")) redirect("/homecheck");
  const dogs = await prisma.dog.findMany({
    where: { status: { in: ["AVAILABLE", "FOSTERED"] } },
    include: { photos: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }], include: { file: true }, take: 1 } },
    orderBy: { intakeDate: "desc" },
  });
  const ordered = [...dogs].sort((a, b) => Number(a.status !== "AVAILABLE") - Number(b.status !== "AVAILABLE"));
  const featured = ordered.slice(0, 3);

  return (
    <div>
      <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:py-16">
        <div>
          <p className="text-sm font-semibold tracking-wide text-lagoon uppercase">Broward County foster rescue</p>
          <h1 className="mt-3 max-w-xl text-4xl leading-tight sm:text-6xl">A soft landing for dogs who need one.</h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-muted-foreground">
            Sandy Paws pulls dogs out of crowded shelters and places them with foster homes around Fort Lauderdale and Davie. If you have a leash, a little patience, and room for a dog, there is probably someone here who fits.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button size="lg" render={<Link href="/dogs" />}>
              Meet the dogs
            </Button>
            <Button size="lg" variant="outline" render={<Link href="/login" />}>
              Adopter sign in
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {featured.map((dog, index) => (
            <Link
              key={dog.id}
              href={`/dogs/${dog.id}`}
              className={index === 0 ? "col-span-2" : ""}
            >
              <img
                src={primaryPhoto(dog) ? `/api/files/${primaryPhoto(dog)!.file.id}` : ""}
                alt=""
                className={`w-full rounded-3xl object-cover ring-1 ring-foreground/10 ${index === 0 ? "aspect-[4/3]" : "aspect-square"}`}
              />
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 pb-4 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-3xl">Dogs in care</h2>
          <Link href="/dogs" className="text-sm font-medium text-lagoon underline decoration-border underline-offset-4">
            See everyone
          </Link>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ordered.slice(0, 6).map((dog) => (
            <DogCard
              key={dog.id}
              href={`/dogs/${dog.id}`}
              name={dog.name}
              breed={dog.breed}
              ageLabel={dog.ageLabel}
              sex={dog.sex}
              status={dog.status}
              photoId={primaryPhoto(dog)?.file.id}
              sample={dog.isSample}
            />
          ))}
        </div>
      </section>

      <section className="mx-auto mt-12 grid w-full max-w-6xl gap-4 px-4 sm:px-6 md:grid-cols-3">
        {[
          ["Apply", "The form on the rescue website arrives here as an application, tied to your name and email."],
          ["Meet", "Staff set up a visit with the foster. Notes from that visit stay on the dog record."],
          ["Sign and come back", "The adoption contract is signed in DocuSign. Your login keeps the contract, vet records, and photos."],
        ].map(([title, body]) => (
          <article key={title} className="rounded-3xl bg-card p-5 ring-1 ring-foreground/10">
            <h2 className="text-2xl">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
