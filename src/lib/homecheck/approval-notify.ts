import { prisma } from "@/lib/db";
import {
  approvalEmailEnabled,
  deliverHomeCheckApprovalEmail,
  type ApprovalEmailResult,
} from "@/lib/homecheck/approval-email";
import { createApprovalMailSender, type MailSender } from "@/lib/homecheck/approval-mailer";

/** Claim, mark sent, and mark failed. Shared by Approve and the one-time backfill. */
export function approvalEmailDelivery(send: MailSender) {
  return {
    claim: async (homeCheckId: string) => {
      const claimed = await prisma.homeCheck.updateMany({
        where: {
          id: homeCheckId,
          approvalEmailSentAt: null,
          approvalEmailStatus: { in: ["", "failed"] },
        },
        data: { approvalEmailStatus: "sending" },
      });
      return claimed.count === 1;
    },
    markSent: async (homeCheckId: string) => {
      await prisma.homeCheck.update({
        where: { id: homeCheckId },
        data: {
          approvalEmailStatus: "sent",
          approvalEmailSentAt: new Date(),
        },
      });
    },
    markFailed: async (homeCheckId: string) => {
      await prisma.homeCheck.updateMany({
        where: {
          id: homeCheckId,
          approvalEmailSentAt: null,
        },
        data: { approvalEmailStatus: "failed" },
      });
    },
    send,
  };
}

export async function notifyHomeCheckApproved(
  id: string,
  send: MailSender = createApprovalMailSender(),
): Promise<ApprovalEmailResult> {
  if (!approvalEmailEnabled()) return "skipped";
  try {
    const row = await prisma.homeCheck.findUnique({
      where: { id },
      select: {
        id: true,
        adopterName: true,
        adopterEmail: true,
        approvalEmailSentAt: true,
        approvalEmailStatus: true,
      },
    });
    if (!row) return "skipped";

    return await deliverHomeCheckApprovalEmail(row, {
      enabled: approvalEmailEnabled(),
      ...approvalEmailDelivery(send),
    });
  } catch (error) {
    console.error("homecheck approval email", id, error instanceof Error ? error.message : error);
    try {
      await prisma.homeCheck.updateMany({
        where: { id, approvalEmailSentAt: null },
        data: { approvalEmailStatus: "failed" },
      });
    } catch (statusError) {
      console.error(
        "homecheck approval email status",
        id,
        statusError instanceof Error ? statusError.message : statusError,
      );
    }
    return "failed";
  }
}
