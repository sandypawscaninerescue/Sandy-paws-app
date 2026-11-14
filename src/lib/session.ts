import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export type AppUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  phone: string | null;
};

export async function getCurrentUser(): Promise<AppUser | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return null;
  const user = session.user as AppUser & { role?: string | null; phone?: string | null };
  return {
    id: user.id,
    name: user.name,
    email: user.email.toLowerCase(),
    role: user.role || "ADOPTER",
    phone: user.phone ?? null,
  };
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    const path = (await headers()).get("x-pathname") || "/account";
    redirect(`/login?next=${encodeURIComponent(path)}`);
  }
  return user;
}

export async function requireStaff() {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/account");
  return user;
}
