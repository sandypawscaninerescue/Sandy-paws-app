import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  deliverHomeCheckApprovalEmail,
  type ApprovalEmailMessage,
  type ApprovalEmailRow,
} from "./approval-email.ts";
import { runApprovalEmailBackfill } from "./approval-backfill.ts";

const jordan: ApprovalEmailRow = {
  id: "hc_jordan",
  adopterName: "Jordan Lee",
  adopterEmail: "jordan.lee@example.com",
  approvalEmailSentAt: null,
  approvalEmailStatus: "",
};

test("dry-run prints the count and first names only", async () => {
  const lines: string[] = [];
  let delivered = 0;
  const result = await runApprovalEmailBackfill({
    dryRun: true,
    enabled: false,
    list: async () => [
      jordan,
      {
        ...jordan,
        id: "hc_blank",
        adopterName: "   ",
        adopterEmail: "pat@example.com",
      },
    ],
    recheck: async () => {
      throw new Error("dry-run rechecked a row");
    },
    releaseStuckSending: async () => {
      throw new Error("dry-run released a row");
    },
    deliver: async () => {
      delivered += 1;
      return "sent";
    },
    write: (line) => lines.push(line),
  });

  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.count, 2);
  assert.deepEqual(lines, ["2", "Jordan", "(no first name)"]);
  assert.equal(lines.join("\n").includes("@"), false);
  assert.equal(lines.join("\n").includes("Lee"), false);
  assert.equal(lines.join("\n").includes("pat"), false);
  assert.equal(delivered, 0);
});

test("a real backfill does nothing when the approval email flag is off", async () => {
  const result = await runApprovalEmailBackfill({
    dryRun: false,
    enabled: false,
    list: async () => {
      throw new Error("list");
    },
    recheck: async () => {
      throw new Error("recheck");
    },
    releaseStuckSending: async () => {
      throw new Error("release");
    },
    deliver: async () => {
      throw new Error("deliver");
    },
    write: () => {
      throw new Error("write");
    },
  });
  assert.deepEqual(result, { ok: false, error: "HOME_CHECK_APPROVAL_EMAIL is not on. No emails were sent." });
});

test("a backfill skips a row whose sent timestamp was set after the list", async () => {
  const lines: string[] = [];
  let delivered = 0;
  const result = await runApprovalEmailBackfill({
    dryRun: false,
    enabled: true,
    list: async () => [jordan],
    recheck: async () => null,
    releaseStuckSending: async () => {
      throw new Error("release");
    },
    deliver: async () => {
      delivered += 1;
      return "sent";
    },
    write: (line) => lines.push(line),
  });
  assert.equal(delivered, 0);
  assert.deepEqual(lines, ["sent 0", "failed 0", "skipped 1"]);
  assert.equal(result.ok && result.skipped, 1);
});

test("a stuck sending row is released before the shared send, and a second pass does not send again", async () => {
  let status = "sending";
  let sentAt: Date | null = null;
  const mailbox: ApprovalEmailMessage[] = [];
  const order: string[] = [];
  const row = (): ApprovalEmailRow => ({
    ...jordan,
    approvalEmailSentAt: sentAt,
    approvalEmailStatus: status,
  });
  const deliver = (current: ApprovalEmailRow) =>
    deliverHomeCheckApprovalEmail(
      { ...current, approvalEmailSentAt: sentAt, approvalEmailStatus: status },
      {
        enabled: true,
        claim: async () => {
          if (sentAt || (status !== "" && status !== "failed")) return false;
          status = "sending";
          return true;
        },
        markSent: async () => {
          status = "sent";
          sentAt = new Date();
        },
        markFailed: async () => {
          status = "failed";
        },
        send: async (message) => {
          mailbox.push(message);
        },
      },
    );

  const first = await runApprovalEmailBackfill({
    dryRun: false,
    enabled: true,
    list: async () => [row()],
    recheck: async () => (sentAt ? null : row()),
    releaseStuckSending: async () => {
      order.push("release");
      if (status === "sending" && !sentAt) status = "failed";
    },
    deliver: async (current) => {
      order.push("deliver");
      return deliver(current);
    },
    write: () => undefined,
  });

  const second = await runApprovalEmailBackfill({
    dryRun: false,
    enabled: true,
    list: async () => (sentAt ? [] : [row()]),
    recheck: async () => (sentAt ? null : row()),
    releaseStuckSending: async () => {
      order.push("release-2");
    },
    deliver,
    write: () => undefined,
  });

  assert.deepEqual(order, ["release", "deliver"]);
  assert.equal(first.ok && first.sent, 1);
  assert.equal(second.ok && second.count, 0);
  assert.equal(mailbox.length, 1);
  assert.equal(mailbox[0]?.subject, "Your home check was approved");
  assert.match(mailbox[0]?.text ?? "", /Hi Jordan,/);
  assert.equal(status, "sent");
  assert.ok(sentAt);
});

test("a send failure records failed and leaves the sent timestamp empty", async () => {
  let status = "";
  let sentAt: Date | null = null;
  const lines: string[] = [];
  const result = await runApprovalEmailBackfill({
    dryRun: false,
    enabled: true,
    list: async () => [jordan],
    recheck: async () => jordan,
    releaseStuckSending: async () => {
      throw new Error("release");
    },
    deliver: (current) =>
      deliverHomeCheckApprovalEmail(current, {
        enabled: true,
        claim: async () => {
          status = "sending";
          return true;
        },
        markSent: async () => {
          status = "sent";
          sentAt = new Date();
        },
        markFailed: async () => {
          status = "failed";
        },
        send: async () => {
          throw new Error("apps script down");
        },
      }),
    write: (line) => lines.push(line),
  });
  assert.equal(result.ok && result.failed, 1);
  assert.equal(status, "failed");
  assert.equal(sentAt, null);
  assert.deepEqual(lines, ["sent 0", "failed 1", "skipped 0"]);
  assert.equal(lines.join("\n").includes("jordan.lee"), false);
});

test("the backfill script queries unsent approvals and uses the shared sender", () => {
  const script = readFileSync(path.join(import.meta.dirname, "../../../scripts/backfill-approval-emails.ts"), "utf8");
  assert.match(script, /--dry-run/);
  assert.match(script, /status: "approved"/);
  assert.match(script, /approvalEmailSentAt: null/);
  assert.match(script, /createApprovalMailSender\(\)/);
  assert.match(script, /approvalEmailDelivery\(send\)/);
  assert.match(script, /approvalEmailStatus: "sending"/);
  assert.match(script, /approvalEmailStatus: "failed"/);
  assert.match(script, /DATABASE_URL/);
  assert.doesNotMatch(script, /console\.log\(row/);
  assert.doesNotMatch(script, /console\.log\(.*email/i);
});
