import type { Metadata } from "next";
import Link from "next/link";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Applications" };

export default async function ApplicationsPage() {
  const applications = await prisma.application.findMany({
    include: { dog: true },
    orderBy: { createdAt: "desc" },
  });
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-4xl">Applications</h1>
          <p className="mt-1 text-sm text-muted-foreground">From the website form, or typed in by hand.</p>
        </div>
        <Button render={<Link href="/staff/applications/import" />}>Import an email</Button>
      </div>
      {applications.length === 0 ? (
        <p className="mt-8 rounded-3xl bg-card p-8 text-muted-foreground ring-1 ring-foreground/10">
          No applications yet.
        </p>
      ) : (
        <ul className="mt-6 grid gap-3">
          {applications.map((application) => (
            <li key={application.id}>
              <Link
                href={`/staff/applications/${application.id}`}
                className="flex flex-col gap-2 rounded-2xl bg-card px-4 py-3 ring-1 ring-foreground/10 sm:flex-row sm:items-center sm:justify-between"
              >
                <span>
                  <span className="block font-medium">{application.adopterName}</span>
                  <span className="text-sm text-muted-foreground">
                    {application.adopterEmail} · {application.dog?.name ?? (application.dogInterest || "No dog named")} · {formatDate(application.createdAt)}
                  </span>
                </span>
                <StatusPill status={application.status} kind="application" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
