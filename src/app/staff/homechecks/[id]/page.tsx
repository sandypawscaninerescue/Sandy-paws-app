import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HomeCheckReview } from "@/components/home-check-review";
import { AddressMatchBadge, ApprovalEmailStatus, HomeCheckStatus } from "@/components/home-check-status";
import { prisma } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { SIGNED_DOWNLOAD_SECONDS } from "@/lib/homecheck/constants";
import { contentTypeForPath, easternDateLabel } from "@/lib/homecheck/media";
import { createSignedDownloadUrl } from "@/lib/homecheck/storage";
import { storageDriver } from "@/lib/storage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Home check" };

function isPdf(path: string) {
  return contentTypeForPath(path) === "application/pdf";
}

async function openFile(id: string, path: string, kind: "video" | "id" | "mail") {
  if (storageDriver() !== "supabase") {
    return `/api/homecheck/file?id=${encodeURIComponent(id)}&kind=${kind}`;
  }
  return createSignedDownloadUrl(path, SIGNED_DOWNLOAD_SECONDS);
}

export default async function HomeCheckDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { id } = await params;
  const { saved } = await searchParams;
  const row = await prisma.homeCheck.findUnique({ where: { id } });
  if (!row) notFound();

  let videoUrl: string | null = null;
  let idUrl: string | null = null;
  let mailUrl: string | null = null;
  let mediaError: string | null = null;
  if (!row.filesDeletedAt) {
    try {
      [videoUrl, idUrl, mailUrl] = await Promise.all([
        openFile(row.id, row.videoPath, "video"),
        openFile(row.id, row.idDocPath, "id"),
        row.mailDocPath ? openFile(row.id, row.mailDocPath, "mail") : Promise.resolve(null),
      ]);
    } catch (error) {
      mediaError = error instanceof Error ? error.message : "Could not open the files.";
    }
  }

  return (
    <div className="grid gap-6">
      <div>
        <Link href="/staff/homechecks" className="text-sm font-medium text-lagoon underline underline-offset-4">
          All home checks
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="text-4xl">{row.adopterName}</h1>
          <HomeCheckStatus status={row.status} />
          <ApprovalEmailStatus status={row.approvalEmailStatus} />
          <AddressMatchBadge matches={row.idMatchesAddress} hasMail={Boolean(row.mailDocPath)} />
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{row.adopterEmail} · {row.adopterPhone}</p>
      </div>
      {saved === "1" ? <p className="rounded-xl bg-secondary px-3 py-2 text-sm">Saved.</p> : null}
      <section className="grid gap-4 rounded-3xl bg-card p-5 ring-1 ring-foreground/10 sm:grid-cols-2">
        <div>
          <p className="text-sm text-muted-foreground">Address being verified</p>
          <p className="mt-1 font-medium">{row.streetAddress}</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Dog or cat</p>
          <p className="mt-1 font-medium">{row.petName}</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Submitted</p>
          <p className="mt-1 font-medium">{formatWhen(row.createdAt)}</p>
          <p className="text-sm text-muted-foreground">{easternDateLabel(row.createdAt)} Eastern</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Live verification code</p>
          <p className="font-heading text-4xl tracking-[0.18em]">{row.verificationCode}</p>
          <p className="text-sm text-muted-foreground">They were asked to say this code and the date aloud.</p>
        </div>
      </section>

      {row.filesDeletedAt ? (
        <p className="rounded-3xl bg-card p-5 text-sm ring-1 ring-foreground/10">
          {row.mailDocPath ? "Photo ID, mail, and video" : "Photo ID and video"} deleted {formatWhen(row.filesDeletedAt)}.
        </p>
      ) : mediaError ? (
        <p role="alert" className="rounded-xl bg-[#f8e4e0] px-3 py-2 text-sm text-[#8d3328]">
          {mediaError}
        </p>
      ) : (
        <div className={`grid gap-4 ${mailUrl ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
          <section className="rounded-3xl bg-card p-4 ring-1 ring-foreground/10">
            <h2 className="text-2xl">Walkthrough</h2>
            {videoUrl ? (
              <video
                controls
                playsInline
                preload="metadata"
                src={videoUrl}
                className="mt-3 aspect-video w-full rounded-2xl bg-black"
              />
            ) : null}
          </section>
          <DocumentPanel title="Photo ID" url={idUrl} path={row.idDocPath} />
          {mailUrl && row.mailDocPath ? <DocumentPanel title="Piece of mail" url={mailUrl} path={row.mailDocPath} /> : null}
        </div>
      )}

      <section className="rounded-3xl bg-card p-5 ring-1 ring-foreground/10">
        <h2 className="text-2xl">Review</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Adopters are told the video, photo ID, and any mail are deleted once the home check is approved. Delete ID &
          Video also removes the mail file when one was uploaded. Use Approve & delete files when you approve.
        </p>
        <div className="mt-4">
          <HomeCheckReview id={row.id} notes={row.reviewerNotes} filesDeleted={Boolean(row.filesDeletedAt)} />
        </div>
      </section>
    </div>
  );
}

function DocumentPanel({ title, url, path }: { title: string; url: string | null; path: string }) {
  return (
    <section className="rounded-3xl bg-card p-4 ring-1 ring-foreground/10">
      <h2 className="text-2xl">{title}</h2>
      {url && isPdf(path) ? <iframe title={title} src={url} className="mt-3 h-96 w-full rounded-2xl bg-white" /> : null}
      {url && !isPdf(path) ? <img src={url} alt={title} className="mt-3 max-h-[32rem] w-full rounded-2xl object-contain" /> : null}
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-medium text-lagoon underline underline-offset-4">
          Open {title.toLowerCase()}
        </a>
      ) : null}
    </section>
  );
}
