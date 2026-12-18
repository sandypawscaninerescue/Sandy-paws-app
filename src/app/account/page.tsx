import type { Metadata } from "next";
import Link from "next/link";
import { DogCard } from "@/components/dog-card";
import { StatusPill } from "@/components/status-pill";
import { prisma } from "@/lib/db";
import { primaryPhoto } from "@/lib/dogs";
import { formatDate } from "@/lib/format";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage() {
  const user = await requireUser();
  if (user.role === "ADMIN") {
    return (
      <div>
        <h1 className="text-4xl">This login is for staff</h1>
        <p className="mt-2 text-muted-foreground">Staff work from the desk, not the adopter page.</p>
        <Link href="/staff" className="mt-4 inline-block font-medium text-lagoon underline underline-offset-4">
          Open the staff desk
        </Link>
      </div>
    );
  }
  const [dogs, applications] = await Promise.all([
    prisma.dog.findMany({
      where: {
        OR: [
          { adopterId: user.id },
          { adopterEmail: user.email },
          { contract: { is: { signerEmail: user.email } } },
        ],
      },
      include: { photos: { orderBy: [{ isPrimary: "desc" }], include: { file: true }, take: 1 } },
    }),
    prisma.application.findMany({
      where: { OR: [{ adopterId: user.id }, { adopterEmail: user.email }] },
      select: {
        id: true,
        adopterName: true,
        dogInterest: true,
        status: true,
        createdAt: true,
        dog: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-4xl">Hello, {user.name.split(" ")[0]}</h1>
        <p className="mt-2 text-muted-foreground">Your dog, application, contract, and vet records live here.</p>
      </div>
      {dogs.length === 0 ? (
        <div className="rounded-3xl bg-card p-6 ring-1 ring-foreground/10">
          <h2 className="text-2xl">No dog is linked to this email yet</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            We match on the email from your application and your signed contract. If you used a different address, write{" "}
            <a href="mailto:sandypawscaninerescue@gmail.com" className="font-medium text-lagoon underline underline-offset-4">
              sandypawscaninerescue@gmail.com
            </a>{" "}
            and staff can connect them.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {dogs.map((dog) => (
            <DogCard
              key={dog.id}
              href={`/account/dogs/${dog.id}`}
              name={dog.name}
              breed={dog.breed}
              ageLabel={dog.ageLabel}
              sex={dog.sex}
              status={dog.status}
              photoId={primaryPhoto(dog)?.file.id}
            />
          ))}
        </div>
      )}
      <section>
        <h2 className="text-2xl">Applications</h2>
        {applications.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No application is saved under {user.email}.</p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {applications.map((application) => (
              <li key={application.id} className="rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">
                    {application.dog?.name ?? (application.dogInterest || "Adoption application")}
                  </p>
                  <StatusPill status={application.status} kind="application" />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">Received {formatDate(application.createdAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
