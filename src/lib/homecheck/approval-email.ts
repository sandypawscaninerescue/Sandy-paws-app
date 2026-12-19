export const APPROVAL_EMAIL_FLAG = "HOME_CHECK_APPROVAL_EMAIL";
export const RESCUE_MAILBOX = "sandypawscaninerescue@gmail.com";
export const APPROVAL_EMAIL_FROM_NAME = "Sandy Paws Canine Rescue";
export const APPROVAL_EMAIL_SUBJECT = "Your home check was approved";

export type ApprovalEmailMessage = {
  to: string;
  from: string;
  replyTo: string;
  subject: string;
  text: string;
  html: string;
};

export type ApprovalEmailRow = {
  id: string;
  adopterName: string;
  adopterEmail: string;
  approvalEmailSentAt: Date | null;
  approvalEmailStatus: string;
};

export type ApprovalEmailResult = "skipped" | "sent" | "failed";

const FROM_ADDRESS = `${APPROVAL_EMAIL_FROM_NAME} <${RESCUE_MAILBOX}>`;

/** Auto-send stays off unless the owner sets the flag after approving the wording. */
export function approvalEmailEnabled(env: NodeJS.ProcessEnv = process.env) {
  const value = env[APPROVAL_EMAIL_FLAG]?.trim().toLowerCase() ?? "";
  return value === "1" || value === "true" || value === "yes" || value === "on";
}

export function adopterFirstName(fullName: string) {
  const token = fullName.trim().split(/\s+/)[0] ?? "";
  const cleaned = token.replace(/[^\p{L}'’-]/gu, "");
  return cleaned || null;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function greeting(firstName: string | null) {
  return firstName ? `Hi ${firstName},` : "Hi,";
}

/**
 * Builds the adopter approval email.
 * Only the first name and destination address are used. The street address,
 * verification code, file paths, and ID images stay out of the message.
 */
export function buildHomeCheckApprovalEmail(input: { adopterName: string; adopterEmail: string }): ApprovalEmailMessage {
  const firstName = adopterFirstName(input.adopterName);
  const hello = greeting(firstName);
  const text = [
    hello,
    "",
    "Thank you for completing your home check with Sandy Paws Canine Rescue. We're happy to let you know that it was approved!",
    "",
    "To pick up your new pet, please contact us at (754) 610-8684 or sandypawscaninerescue@gmail.com, or visit us at one of our upcoming events: https://spcrfl.org/events-1",
    "",
    "Warmly,",
    "Desiree Remington",
    "Sandy Paws Canine Rescue",
    "spcrfl.org",
    "(754) 610-8684",
  ].join("\n");
  const html = [
    `<p>${escapeHtml(hello)}</p>`,
    "<p>Thank you for completing your home check with Sandy Paws Canine Rescue. We're happy to let you know that it was approved!</p>",
    `<p>To pick up your new pet, please contact us at (754) 610-8684 or ${RESCUE_MAILBOX}, or visit us at one of our upcoming events: <a href="https://spcrfl.org/events-1">https://spcrfl.org/events-1</a></p>`,
    "<p>Warmly,<br>Desiree Remington<br>Sandy Paws Canine Rescue<br>spcrfl.org<br>(754) 610-8684</p>",
  ].join("");

  return {
    to: input.adopterEmail.trim().toLowerCase(),
    from: FROM_ADDRESS,
    replyTo: RESCUE_MAILBOX,
    subject: APPROVAL_EMAIL_SUBJECT,
    text,
    html,
  };
}

export function approvalEmailContainsPrivateDetail(message: ApprovalEmailMessage, privateValues: string[]) {
  const haystack = `${message.subject}\n${message.text}\n${message.html}`.toLowerCase();
  return privateValues.some((value) => {
    const needle = value.trim().toLowerCase();
    return needle.length > 0 && haystack.includes(needle);
  });
}

export async function deliverHomeCheckApprovalEmail(
  row: ApprovalEmailRow,
  deps: {
    enabled: boolean;
    claim: (id: string) => Promise<boolean>;
    markSent: (id: string) => Promise<void>;
    markFailed: (id: string) => Promise<void>;
    send: (message: ApprovalEmailMessage) => Promise<void>;
  },
): Promise<ApprovalEmailResult> {
  if (!deps.enabled) return "skipped";
  if (row.approvalEmailSentAt || row.approvalEmailStatus === "sent") return "skipped";
  if (!row.adopterEmail.trim()) {
    await deps.markFailed(row.id);
    return "failed";
  }

  const claimed = await deps.claim(row.id);
  if (!claimed) return "skipped";

  const message = buildHomeCheckApprovalEmail({
    adopterName: row.adopterName,
    adopterEmail: row.adopterEmail,
  });

  try {
    await deps.send(message);
  } catch (error) {
    console.error("homecheck approval email", row.id, error instanceof Error ? error.message : error);
    try {
      await deps.markFailed(row.id);
    } catch (statusError) {
      console.error(
        "homecheck approval email status",
        row.id,
        statusError instanceof Error ? statusError.message : statusError,
      );
    }
    return "failed";
  }

  try {
    await deps.markSent(row.id);
  } catch (error) {
    // The message already went out. Leave the row claimed so a later Approve cannot send it again.
    console.error("homecheck approval email status", row.id, error instanceof Error ? error.message : error);
  }
  return "sent";
}
