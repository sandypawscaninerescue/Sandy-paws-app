import { linkRecordsForUser } from "@/lib/link-adopter";
import { requireUser } from "@/lib/session";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (user.role === "ADOPTER") await linkRecordsForUser(user);
  return <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">{children}</div>;
}
