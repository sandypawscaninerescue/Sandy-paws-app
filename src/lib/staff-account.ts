import { hashPassword } from "better-auth/crypto";
import { prisma } from "@/lib/db";

export async function createStaffAccount(input: { name: string; email: string; password: string }) {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  if (name.length < 2) return { ok: false as const, error: "Add the person's name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false as const, error: "Enter a real email address." };
  if (input.password.length < 10) return { ok: false as const, error: "Use at least 10 characters." };
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return { ok: false as const, error: "That email already has a login." };
  const id = crypto.randomUUID();
  const password = await hashPassword(input.password);
  await prisma.user.create({
    data: {
      id,
      name,
      email,
      emailVerified: true,
      role: "ADMIN",
      accounts: {
        create: {
          id: crypto.randomUUID(),
          accountId: id,
          providerId: "credential",
          password,
        },
      },
    },
  });
  return { ok: true as const, email };
}
