import nodemailer from "nodemailer";
import { RESCUE_MAILBOX, type ApprovalEmailMessage } from "@/lib/homecheck/approval-email";

export type MailSender = (message: ApprovalEmailMessage) => Promise<void>;

export function gmailSmtpPassword(env: NodeJS.ProcessEnv = process.env) {
  return (env.GMAIL_SMTP_APP_PASSWORD ?? "").replace(/\s+/g, "");
}

export function gmailSmtpUser(env: NodeJS.ProcessEnv = process.env) {
  return env.GMAIL_SMTP_USER?.trim() || RESCUE_MAILBOX;
}

export function gmailSmtpConfigured(env: NodeJS.ProcessEnv = process.env) {
  return gmailSmtpPassword(env).length > 0;
}

export function createGmailSmtpSender(env: NodeJS.ProcessEnv = process.env): MailSender {
  return async (message) => {
    const password = gmailSmtpPassword(env);
    if (!password) {
      throw new Error("GMAIL_SMTP_APP_PASSWORD is not set.");
    }
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: gmailSmtpUser(env),
        pass: password,
      },
    });
    await transporter.sendMail({
      from: message.from,
      to: message.to,
      replyTo: message.replyTo,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
  };
}
