/**
 * One-time send for approved home checks that never recorded an approval email.
 *
 * Uses DATABASE_URL (the Supabase Postgres connection the app already uses)
 * plus HOME_CHECK_APPROVAL_EMAIL and the mail env vars. No new credentials.
 *
 *   npx tsx scripts/backfill-approval-emails.ts --dry-run
 *   npx tsx scripts/backfill-approval-emails.ts
 *
 * --dry-run prints a count and first names only. A real run re-checks that
 * approval_email_sent_at is still null, sends with the same mailer as Approve,
 * then sets approval_email_sent_at and approval_email_status.
 *
 * Run it when staff are not clicking Approve, so a send already in flight
 * is not started a second time.
 */
import "dotenv/config";
import { prisma } from "../src/lib/db";
import { runApprovalEmailBackfill } from "../src/lib/homecheck/approval-backfill";
import {
  approvalEmailEnabled,
  deliverHomeCheckApprovalEmail,
  type ApprovalEmailRow,
} from "../src/lib/homecheck/approval-email";
import { approvalMailReady, createApprovalMailSender } from "../src/lib/homecheck/approval-mailer";
import { approvalEmailDelivery } from "../src/lib/homecheck/approval-notify";

const dryRun = process.argv.includes("--dry-run");

const approvalEmailSelect = {
  id: true,
  adopterName: true,
  adopterEmail: true,
  approvalEmailSentAt: true,
  approvalEmailStatus: true,
} as const;

async function main() {
  if (!dryRun && !approvalEmailEnabled()) {
    console.error("HOME_CHECK_APPROVAL_EMAIL is not on. No emails were sent.");
    process.exitCode = 1;
    return;
  }
  if (!dryRun && !approvalMailReady()) {
    console.error(
      "Set APPS_SCRIPT_MAIL_URL and APPS_SCRIPT_MAIL_SECRET, or leave the URL unset and set GMAIL_SMTP_APP_PASSWORD. No emails were sent.",
    );
    process.exitCode = 1;
    return;
  }

  const send = dryRun ? null : createApprovalMailSender();
  const result = await runApprovalEmailBackfill({
    dryRun,
    enabled: approvalEmailEnabled(),
    list: () =>
      prisma.homeCheck.findMany({
        where: { status: "approved", approvalEmailSentAt: null },
        select: approvalEmailSelect,
        orderBy: { createdAt: "asc" },
      }),
    recheck: (id) =>
      prisma.homeCheck.findFirst({
        where: { id, status: "approved", approvalEmailSentAt: null },
        select: approvalEmailSelect,
      }),
    releaseStuckSending: async (id) => {
      // A killed SMTP attempt can sit on "sending" forever. Only release a row
      // whose sent timestamp is still null, then the shared claim takes it.
      await prisma.homeCheck.updateMany({
        where: {
          id,
          status: "approved",
          approvalEmailSentAt: null,
          approvalEmailStatus: "sending",
        },
        data: { approvalEmailStatus: "failed" },
      });
    },
    deliver: (row: ApprovalEmailRow) => {
      if (!send) return Promise.reject(new Error("dry-run tried to send"));
      return deliverHomeCheckApprovalEmail(row, {
        enabled: true,
        ...approvalEmailDelivery(send),
      });
    },
    write: (line) => {
      console.log(line);
    },
  });

  if (!result.ok) {
    console.error(result.error);
    process.exitCode = 1;
    return;
  }
  if (!dryRun && result.failed > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
