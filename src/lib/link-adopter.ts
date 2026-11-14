import { prisma } from "@/lib/db";

/** Connect applications, contracts, and dogs that already use this person's email. */
export async function linkRecordsForUser(user: { id: string; email: string }) {
  const email = user.email.trim().toLowerCase();
  await prisma.application.updateMany({
    where: { adopterEmail: email, adopterId: null },
    data: { adopterId: user.id },
  });
  await prisma.dog.updateMany({
    where: {
      adopterId: null,
      OR: [{ adopterEmail: email }, { contract: { is: { signerEmail: email } } }],
    },
    data: { adopterId: user.id, adopterEmail: email },
  });
}
