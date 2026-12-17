import Link from "next/link";
import { requireStaff } from "@/lib/session";

const links = [
  ["/staff", "Desk"],
  ["/staff/dogs", "Dogs"],
  ["/staff/dogs/new", "Add a dog"],
  ["/staff/applications", "Applications"],
  ["/staff/applications/import", "Import email"],
  ["/staff/homechecks", "Home checks"],
  ["/staff/docusign", "DocuSign"],
];

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  await requireStaff();
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <nav className="mb-6 flex gap-2 overflow-x-auto pb-1">
        {links.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="shrink-0 rounded-full bg-card px-3 py-2 text-sm font-medium ring-1 ring-foreground/10"
          >
            {label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
