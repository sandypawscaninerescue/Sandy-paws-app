import type { Metadata } from "next";
import Link from "next/link";
import { AddressMatchBadge, ApprovalEmailStatus, HomeCheckStatus } from "@/components/home-check-status";
import { prisma } from "@/lib/db";
import { formatWhen } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Home checks" };

const filters = [
  ["pending", "Pending"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
  ["all", "All"],
] as const;

export default async function HomeChecksPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const filter = status === "approved" || status === "rejected" || status === "all" ? status : "pending";
  const rows = await prisma.homeCheck.findMany({
    where: filter === "all" ? {} : { status: filter },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div>
      <h1 className="text-4xl">Home checks</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
        Live walkthroughs and photo IDs. Mail is included only when the ID address does not match the house. Files stay in the private home-checks bucket until you delete them.
      </p>
      <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
        {filters.map(([value, label]) => (
          <Link
            key={value}
            href={value === "pending" ? "/staff/homechecks" : `/staff/homechecks?status=${value}`}
            className={`shrink-0 rounded-full px-3 py-2 text-sm font-medium ring-1 ring-foreground/10 ${
              filter === value ? "bg-[#8f4030] text-[#fff8f4]" : "bg-card"
            }`}
          >
            {label}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="mt-6 rounded-3xl bg-card p-8 text-muted-foreground ring-1 ring-foreground/10">
          No {filter === "all" ? "" : `${filter} `}home checks.
        </p>
      ) : (
        <ul className="mt-6 grid gap-3">
          {rows.map((row) => (
            <li key={row.id}>
              <Link
                href={`/staff/homechecks/${row.id}`}
                className="block rounded-3xl bg-card px-4 py-4 ring-1 ring-foreground/10"
              >
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{row.adopterName}</span>
                  <span className="flex flex-wrap items-center gap-2">
                    <HomeCheckStatus status={row.status} />
                    <ApprovalEmailStatus status={row.approvalEmailStatus} />
                  </span>
                </span>
                <span className="mt-1 block text-sm text-muted-foreground">
                  {row.petName} · {row.streetAddress}
                </span>
                <span className="mt-2 flex flex-wrap items-center gap-2">
                  <AddressMatchBadge matches={row.idMatchesAddress} hasMail={Boolean(row.mailDocPath)} />
                </span>
                <span className="mt-1 block text-sm text-muted-foreground">
                  Code {row.verificationCode} · {formatWhen(row.createdAt)}
                  {row.filesDeletedAt ? " · files deleted" : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
