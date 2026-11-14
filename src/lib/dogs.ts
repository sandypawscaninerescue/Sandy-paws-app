import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import type { AppUser } from "@/lib/session";

export const dogProfileInclude = {
  photos: {
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
    include: { file: true },
  },
  records: {
    orderBy: { createdAt: "desc" },
    include: { file: true },
  },
  contract: { include: { file: true } },
  updates: {
    orderBy: { createdAt: "desc" },
    include: {
      author: true,
      photos: { include: { file: true } },
    },
  },
  applications: { orderBy: { createdAt: "desc" } },
  adopter: true,
} satisfies Prisma.DogInclude;

export type DogProfile = Prisma.DogGetPayload<{ include: typeof dogProfileInclude }>;

export function primaryPhoto(dog: { photos: DogProfile["photos"] }) {
  return dog.photos.find((photo) => photo.isPrimary) ?? dog.photos[0] ?? null;
}

export async function getDogProfile(id: string) {
  return prisma.dog.findUnique({ where: { id }, include: dogProfileInclude });
}

export function adopterOwnsDog(user: AppUser, dog: { adopterId: string | null; adopterEmail: string | null; contract: { signerEmail: string } | null }) {
  return (
    dog.adopterId === user.id ||
    dog.adopterEmail === user.email ||
    dog.contract?.signerEmail === user.email
  );
}

export async function dogVisibleTo(user: AppUser, id: string) {
  const dog = await getDogProfile(id);
  if (!dog) return null;
  if (user.role === "ADMIN") return dog;
  if (!adopterOwnsDog(user, dog)) return null;
  return dog;
}
