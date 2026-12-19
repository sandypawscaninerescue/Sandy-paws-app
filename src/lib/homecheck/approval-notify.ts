import { prisma } from "@/lib/db";
import {
  approvalEmailEnabled,
  deliverHomeCheckApprovalEmail,
  type ApprovalEmailResult,
} from "@/lib/homecheck/approval-email";
import { createGmailSmtpSender, type MailSender } from "@/lib/homecheck/approval-mailer";

export async function notifyHomeCheckApproved(
  id: string,
  send: MailSender = createGmailSmtpSender(),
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
      claim: async (homeCheckId) => {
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
      markSent: async (homeCheckId) => {
        await prisma.homeCheck.update({
          where: { id: homeCheckId },
          data: {
            approvalEmailStatus: "sent",
            approvalEmailSentAt: new Date(),
          },
        });
      },
      markFailed: async (homeCheckId) => {
        await prisma.homeCheck.updateMany({
          where: {
            id: homeCheckId,
            approvalEmailSentAt: null,
          },
          data: { approvalEmailStatus: "failed" },
        });
      },
      send,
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
