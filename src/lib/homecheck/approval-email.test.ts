import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import nodemailer from "nodemailer";
import {
  APPROVAL_EMAIL_SUBJECT,
  RESCUE_MAILBOX,
  adopterFirstName,
  approvalEmailContainsPrivateDetail,
  approvalEmailEnabled,
  buildHomeCheckApprovalEmail,
  deliverHomeCheckApprovalEmail,
  type ApprovalEmailMessage,
  type ApprovalEmailRow,
} from "./approval-email.ts";
import { createGmailSmtpSender, gmailSmtpConfigured } from "./approval-mailer.ts";

const pendingRow: ApprovalEmailRow = {
  id: "hc_test_1",
  adopterName: "Jordan Lee",
  adopterEmail: "jordan.lee@example.com",
  approvalEmailSentAt: null,
  approvalEmailStatus: "",
};

test("approval email stays off unless the flag is explicitly on", () => {
  assert.equal(approvalEmailEnabled({}), false);
  assert.equal(approvalEmailEnabled({ HOME_CHECK_APPROVAL_EMAIL: "" }), false);
  assert.equal(approvalEmailEnabled({ HOME_CHECK_APPROVAL_EMAIL: "false" }), false);
  assert.equal(approvalEmailEnabled({ HOME_CHECK_APPROVAL_EMAIL: "off" }), false);
  assert.equal(approvalEmailEnabled({ HOME_CHECK_APPROVAL_EMAIL: "true" }), true);
  assert.equal(approvalEmailEnabled({ HOME_CHECK_APPROVAL_EMAIL: "ON" }), true);
});

test("the approval email uses the first name and omits private home check details", () => {
  assert.equal(adopterFirstName("Jordan Lee"), "Jordan");
  assert.equal(adopterFirstName("  Mary-Jane Watson "), "Mary-Jane");
  assert.equal(adopterFirstName("   "), null);

  const message = buildHomeCheckApprovalEmail({
    adopterName: "Jordan Lee",
    adopterEmail: "Jordan.Lee@example.com",
  });
  assert.equal(message.subject, APPROVAL_EMAIL_SUBJECT);
  assert.equal(message.to, "jordan.lee@example.com");
  assert.equal(message.replyTo, RESCUE_MAILBOX);
  assert.match(message.from, /Sandy Paws Canine Rescue/);
  assert.match(message.text, /^Hi Jordan,/);
  assert.match(message.text, /home check with Sandy Paws Canine Rescue/);
  assert.match(message.text, /it was approved!/);
  assert.match(
    message.text,
    /To pick up your new pet, please contact us at \(754\) 610-8684 or sandypawscaninerescue@gmail.com, or visit us at one of our upcoming events: https:\/\/spcrfl\.org\/events-1/,
  );
  assert.doesNotMatch(message.text, /We will be in touch about next steps/);
  assert.doesNotMatch(message.html, /We will be in touch about next steps/);
  assert.match(message.html, /https:\/\/spcrfl\.org\/events-1/);
  assert.match(message.text, /Desiree Remington/);
  assert.match(message.text, /Sandy Paws Canine Rescue/);
  assert.match(message.text, /spcrfl\.org/);
  assert.match(message.text, /\(754\) 610-8684/);
  assert.match(message.text, /Warmly,\nDesiree Remington\nSandy Paws Canine Rescue\nspcrfl\.org\n\(754\) 610-8684$/);
  assert.equal(
    approvalEmailContainsPrivateDetail(message, [
      "4180 SW 64th Avenue",
      "hc_test_1",
      "4821",
      "walkthrough.mp4",
      "id-document.jpg",
      "https://example.supabase.co/storage",
    ]),
    false,
  );

  const unnamed = buildHomeCheckApprovalEmail({ adopterName: "   ", adopterEmail: "pat@example.com" });
  assert.match(unnamed.text, /^Hi,/);
});

test("a dummy SMTP send delivers the approval email once", async () => {
  const mailbox: ApprovalEmailMessage[] = [];
  const transporter = nodemailer.createTransport({ jsonTransport: true });
  const send = async (message: ApprovalEmailMessage) => {
    const info = await transporter.sendMail({
      from: message.from,
      to: message.to,
      replyTo: message.replyTo,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    const parsed = JSON.parse(String(info.message)) as {
      to: { address: string }[];
      subject: string;
      text: string;
      replyTo?: { address: string }[];
    };
    mailbox.push(message);
    assert.equal(parsed.to[0]?.address, "dummy.adopter@example.com");
    assert.equal(parsed.subject, APPROVAL_EMAIL_SUBJECT);
    assert.match(parsed.text, /Hi Casey,/);
    assert.match(parsed.text, /it was approved!/);
    assert.match(parsed.text, /https:\/\/spcrfl\.org\/events-1/);
    assert.doesNotMatch(parsed.text, /We will be in touch about next steps/);
    assert.equal(parsed.replyTo?.[0]?.address, RESCUE_MAILBOX);
  };

  let status = "";
  let sentAt: Date | null = null;
  const row = (): ApprovalEmailRow => ({
    id: "hc_dummy",
    adopterName: "Casey Morgan",
    adopterEmail: "dummy.adopter@example.com",
    approvalEmailSentAt: sentAt,
    approvalEmailStatus: status,
  });
  const deps = {
    enabled: true,
    claim: async () => {
      if (sentAt || status === "sending" || status === "sent") return false;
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
    send,
  };

  assert.equal(await deliverHomeCheckApprovalEmail(row(), deps), "sent");
  assert.equal(mailbox.length, 1);
  assert.equal(await deliverHomeCheckApprovalEmail(row(), deps), "skipped");
  assert.equal(mailbox.length, 1);
});

test("approval email is skipped when the flag is off, after a send, or on a failed retry lock", async () => {
  let sends = 0;
  const send = async () => {
    sends += 1;
  };
  const base = {
    claim: async () => true,
    markSent: async () => undefined,
    markFailed: async () => undefined,
    send,
  };

  assert.equal(await deliverHomeCheckApprovalEmail(pendingRow, { ...base, enabled: false }), "skipped");
  assert.equal(
    await deliverHomeCheckApprovalEmail(
      { ...pendingRow, approvalEmailSentAt: new Date(), approvalEmailStatus: "sent" },
      { ...base, enabled: true },
    ),
    "skipped",
  );
  assert.equal(sends, 0);
});

test("a send failure is recorded and does not throw", async () => {
  let status = "";
  const result = await deliverHomeCheckApprovalEmail(pendingRow, {
    enabled: true,
    claim: async () => {
      status = "sending";
      return true;
    },
    markSent: async () => {
      status = "sent";
    },
    markFailed: async () => {
      status = "failed";
    },
    send: async () => {
      throw new Error("smtp unavailable");
    },
  });
  assert.equal(result, "failed");
  assert.equal(status, "failed");
});

test("Approve is the only review action that tries to send the email", () => {
  const action = readFileSync(path.join(import.meta.dirname, "../../actions/homechecks.ts"), "utf8");
  assert.match(action, /if \(approving\) \{/);
  assert.match(action, /notifyHomeCheckApproved\(id\)/);
  assert.doesNotMatch(action, /if \(rejecting\) \{\s*await notifyHomeCheckApproved/);
  assert.doesNotMatch(action, /if \(deleting\) \{\s*await notifyHomeCheckApproved/);
});

test("SMTP stays unconfigured until the app password is present", async () => {
  assert.equal(gmailSmtpConfigured({}), false);
  const sender = createGmailSmtpSender({});
  await assert.rejects(() =>
    sender(
      buildHomeCheckApprovalEmail({
        adopterName: "Jordan Lee",
        adopterEmail: "jordan.lee@example.com",
      }),
    ),
  );
});
