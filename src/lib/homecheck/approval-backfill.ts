import {
  adopterFirstName,
  type ApprovalEmailResult,
  type ApprovalEmailRow,
} from "@/lib/homecheck/approval-email";

export type ApprovalEmailBackfillDeps = {
  dryRun: boolean;
  enabled: boolean;
  list: () => Promise<ApprovalEmailRow[]>;
  /** Returns the row only when it is still approved and approval_email_sent_at is null. */
  recheck: (id: string) => Promise<ApprovalEmailRow | null>;
  /**
   * A timed-out send can leave status "sending" with no sent timestamp.
   * Move that row back to "failed" so the normal claim can take it.
   * The update itself must still require approval_email_sent_at to be null.
   */
  releaseStuckSending: (id: string) => Promise<void>;
  deliver: (row: ApprovalEmailRow) => Promise<ApprovalEmailResult>;
  write: (line: string) => void;
};

export type ApprovalEmailBackfillResult =
  | { ok: true; count: number; sent: number; failed: number; skipped: number }
  | { ok: false; error: string };

export function approvalBackfillFirstName(adopterName: string) {
  return adopterFirstName(adopterName) ?? "(no first name)";
}

/**
 * Emails adopters whose home check is approved and has never recorded a send.
 * Dry-run writes the count, then one first name per row, and does not send.
 */
export async function runApprovalEmailBackfill(
  deps: ApprovalEmailBackfillDeps,
): Promise<ApprovalEmailBackfillResult> {
  if (!deps.dryRun && !deps.enabled) {
    return { ok: false, error: "HOME_CHECK_APPROVAL_EMAIL is not on. No emails were sent." };
  }
  const rows = await deps.list();
  if (deps.dryRun) {
    deps.write(String(rows.length));
    for (const row of rows) deps.write(approvalBackfillFirstName(row.adopterName));
    return { ok: true, count: rows.length, sent: 0, failed: 0, skipped: 0 };
  }

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const row of rows) {
    const fresh = await deps.recheck(row.id);
    if (!fresh || fresh.approvalEmailSentAt) {
      skipped += 1;
      continue;
    }
    if (fresh.approvalEmailStatus === "sending") {
      await deps.releaseStuckSending(fresh.id);
    }
    const result = await deps.deliver(fresh);
    if (result === "sent") sent += 1;
    else if (result === "failed") failed += 1;
    else skipped += 1;
  }

  deps.write(`sent ${sent}`);
  deps.write(`failed ${failed}`);
  deps.write(`skipped ${skipped}`);
  return { ok: true, count: rows.length, sent, failed, skipped };
}
