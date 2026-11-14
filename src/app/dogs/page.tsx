import type { Metadata } from "next";
import { DogCard } from "@/components/dog-card";
import { prisma } from "@/lib/db";

export const metadata: Metadata = { title: "Dogs" };

export default async function DogsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const query = q.trim().toLowerCase();
  const dogs = (
    await prisma.dog.findMany({
      where: { status: { in: ["AVAILABLE", "FOSTERED"] } },
      include: { photos: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }], include: { file: true }, take: 1 } },
      orderBy: { name: "asc" },
    })
  ).filter((dog) => {
    if (!query) return true;
    return `${dog.name} ${dog.breed}`.toLowerCase().includes(query);
  });

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-4xl">Dogs looking for a next chapter</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Available dogs can meet adopters now. Dogs in foster are spoken for day to day, and still need a home.
          </p>
        </div>
        <form action="/dogs" className="flex gap-2">
          <input
            name="q"
            defaultValue={query}
            placeholder="Search by name or breed"
            aria-label="Search dogs"
            className="h-11 w-full rounded-lg border border-input bg-white px-3 sm:w-64"
          />
          <button type="submit" className="h-11 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
            Search
          </button>
        </form>
      </div>
      {dogs.length === 0 ? (
        <p className="mt-10 rounded-3xl bg-card p-8 text-muted-foreground ring-1 ring-foreground/10">
          {query ? `No dogs match “${query}”.` : "No dogs are listed right now."}
        </p>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {dogs.map((dog) => (
            <DogCard
              key={dog.id}
              href={`/dogs/${dog.id}`}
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
