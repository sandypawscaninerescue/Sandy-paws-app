import type { Metadata } from "next";
import Link from "next/link";
import { DogCard } from "@/components/dog-card";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import { DOG_STATUSES } from "@/lib/labels";

export const metadata: Metadata = { title: "Dogs" };

export default async function StaffDogsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; saved?: string }>;
}) {
  const { q = "", status = "", saved } = await searchParams;
  const query = q.trim().toLowerCase();
  const statusFilter = DOG_STATUSES.includes(status as (typeof DOG_STATUSES)[number]) ? status : "";
  const dogs = (
    await prisma.dog.findMany({
      where: statusFilter ? { status: statusFilter } : {},
      include: { photos: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }], include: { file: true }, take: 1 } },
      orderBy: { name: "asc" },
    })
  ).filter((dog) => {
    if (!query) return true;
    return `${dog.name} ${dog.breed} ${dog.microchip ?? ""} ${dog.staffNotes}`.toLowerCase().includes(query);
  });

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-4xl">Dogs</h1>
          <p className="mt-1 text-sm text-muted-foreground">Search by name, breed, microchip, or staff notes.</p>
        </div>
        <Button render={<Link href="/staff/dogs/new" />}>Add a dog</Button>
      </div>
      {saved === "1" ? <p className="mt-4 rounded-xl bg-secondary px-3 py-2 text-sm">Dog removed.</p> : null}
      <form action="/staff/dogs" className="mt-5 flex flex-col gap-2 sm:flex-row">
        <input
          name="q"
          defaultValue={query}
          placeholder="Search"
          aria-label="Search dogs"
          className="h-11 flex-1 rounded-lg border border-input bg-white px-3"
        />
        <select
          name="status"
          defaultValue={statusFilter}
          aria-label="Status"
          className="h-11 rounded-lg border border-input bg-white px-3"
        >
          <option value="">Any status</option>
          <option value="AVAILABLE">Available</option>
          <option value="FOSTERED">In foster</option>
          <option value="ADOPTED">Adopted</option>
        </select>
        <button type="submit" className="h-11 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
          Search
        </button>
      </form>
      {dogs.length === 0 ? (
        <p className="mt-8 rounded-3xl bg-card p-8 text-muted-foreground ring-1 ring-foreground/10">
          No dogs match. Try another search, or add the dog.
        </p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {dogs.map((dog) => (
            <DogCard
              key={dog.id}
              href={`/staff/dogs/${dog.id}`}
              name={dog.name}
              breed={dog.breed}
              ageLabel={dog.ageLabel}
              sex={dog.sex}
              status={dog.status}
              photoId={dog.photos[0]?.file.id}
              sample={dog.isSample}
            />
          ))}
        </div>
      )}
    </div>
  );
}
