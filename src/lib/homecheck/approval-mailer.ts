import nodemailer from "nodemailer";
import { RESCUE_MAILBOX, type ApprovalEmailMessage } from "@/lib/homecheck/approval-email";

export type MailSender = (message: ApprovalEmailMessage) => Promise<void>;

/** Render's free plan blocks SMTP, so the HTTPS request must not wait on a hung socket. */
export const APPS_SCRIPT_MAIL_TIMEOUT_MS = 15_000;

export function gmailSmtpPassword(env: NodeJS.ProcessEnv = process.env) {
  return (env.GMAIL_SMTP_APP_PASSWORD ?? "").replace(/\s+/g, "");
}

export function gmailSmtpUser(env: NodeJS.ProcessEnv = process.env) {
  return env.GMAIL_SMTP_USER?.trim() || RESCUE_MAILBOX;
}

export function gmailSmtpConfigured(env: NodeJS.ProcessEnv = process.env) {
  return gmailSmtpPassword(env).length > 0;
}

export function appsScriptMailUrl(env: NodeJS.ProcessEnv = process.env) {
  return env.APPS_SCRIPT_MAIL_URL?.trim() ?? "";
}

export function appsScriptMailSecret(env: NodeJS.ProcessEnv = process.env) {
  return env.APPS_SCRIPT_MAIL_SECRET?.trim() ?? "";
}

export function appsScriptMailConfigured(env: NodeJS.ProcessEnv = process.env) {
  return appsScriptMailUrl(env).length > 0;
}

/** Apps Script when APPS_SCRIPT_MAIL_URL is set. Otherwise Gmail SMTP. */
export function approvalMailTransport(env: NodeJS.ProcessEnv = process.env): "apps-script" | "smtp" {
  return appsScriptMailConfigured(env) ? "apps-script" : "smtp";
}

export function approvalMailReady(env: NodeJS.ProcessEnv = process.env) {
  if (approvalMailTransport(env) === "apps-script") {
    return appsScriptMailUrl(env).startsWith("https://") && appsScriptMailSecret(env).length > 0;
  }
  return gmailSmtpConfigured(env);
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

type AppsScriptResult = { ok?: unknown; error?: unknown };

function redactSecret(message: string, secret: string) {
  if (secret.length < 8 || !message.includes(secret)) return message;
  return message.replaceAll(secret, "[secret]");
}

/**
 * POSTs the approval email to a Google Apps Script web app.
 * The script answers 302 to script.googleusercontent.com. fetch follows that
 * redirect and switches the replayed request to GET, which is what Apps Script expects.
 * Success is only {"ok":true}. {"ok":false,"error":"..."} and anything else fail.
 */
export function createAppsScriptMailSender(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): MailSender {
  return async (message) => {
    const url = appsScriptMailUrl(env);
    if (!url) throw new Error("APPS_SCRIPT_MAIL_URL is not set.");
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      throw new Error("APPS_SCRIPT_MAIL_URL is not a valid URL.");
    }
    if (parsedUrl.protocol !== "https:") {
      throw new Error("APPS_SCRIPT_MAIL_URL must be an https URL.");
    }
    const secret = appsScriptMailSecret(env);
    if (!secret) throw new Error("APPS_SCRIPT_MAIL_SECRET is not set.");

    const response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret,
        to: message.to,
        subject: message.subject,
        body: message.text,
      }),
      redirect: "follow",
      signal: AbortSignal.timeout(APPS_SCRIPT_MAIL_TIMEOUT_MS),
    });

    const raw = await response.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(`Apps Script mail response was not JSON (${response.status}).`);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error(`Apps Script mail response was not JSON (${response.status}).`);
    }
    const result = parsed as AppsScriptResult;
    if (result.ok !== true) {
      const detail = typeof result.error === "string" ? result.error.trim().slice(0, 300) : "";
      throw new Error(redactSecret(detail, secret) || "Apps Script mail did not accept the message.");
    }
  };
}

export function createApprovalMailSender(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): MailSender {
  if (approvalMailTransport(env) === "apps-script") return createAppsScriptMailSender(env, fetchImpl);
  return createGmailSmtpSender(env);
}
