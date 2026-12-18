import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { homeCheckRedirectPath } from "@/lib/homecheck/host";

export default async function HomePage() {
  if (homeCheckRedirectPath((await headers()).get("host"), "/")) redirect("/homecheck");

  return (
    <div>
      <section className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
        <p className="text-sm font-semibold tracking-wide text-lagoon uppercase">Foster rescue</p>
        <h1 className="mt-3 max-w-xl text-4xl leading-tight sm:text-6xl">A soft landing for dogs who need one.</h1>
        <p className="mt-5 max-w-xl text-lg leading-8 text-muted-foreground">
          Sandy Paws Canine Rescue pulls dogs out of crowded shelters and places them with foster homes. Adoptable dogs are listed on the rescue website.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button size="lg" render={<a href="https://spcrfl.org" />}>
            See adoptable dogs
          </Button>
          <Button size="lg" variant="outline" render={<Link href="/login" />}>
            Adopter sign in
          </Button>
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-6xl gap-4 px-4 sm:px-6 md:grid-cols-3">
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
