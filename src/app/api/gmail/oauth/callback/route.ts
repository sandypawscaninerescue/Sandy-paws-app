import { cookies } from "next/headers";
import { exchangeGmailCode } from "@/lib/gmail/client";
import { getCurrentUser } from "@/lib/session";

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function page(title: string, body: string) {
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head><body style="font-family: Georgia, serif; max-width: 40rem; margin: 3rem auto; padding: 0 1rem;"><h1>${title}</h1>${body}<p><a href="/staff/applications/import">Back to import</a></p></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return page("Staff only", "<p>Sign in as staff, then connect Gmail again.</p>");
  }
  const url = new URL(request.url);
  const error = url.searchParams.get("error");
  if (error) return page("Gmail was not connected", `<p>Google returned ${error}.</p>`);
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  const jar = await cookies();
  const expected = jar.get("gmail_oauth_state")?.value ?? "";
  jar.delete("gmail_oauth_state");
  if (!code || !state || state !== expected) {
    return page("Gmail was not connected", "<p>The sign-in attempt did not match the one this app started. Try Connect Gmail again.</p>");
  }
  try {
    const token = await exchangeGmailCode(code);
    if (!token.refresh_token) {
      return page(
        "No refresh token",
        "<p>Google did not return a refresh token. Remove Sandy Paws from the Google account's third-party access, then connect again.</p>",
      );
    }
    process.env.GMAIL_REFRESH_TOKEN = token.refresh_token;
    return page(
      "Gmail is connected for this server",
      `<p>Add this to <code>GMAIL_REFRESH_TOKEN</code> and restart the app so it survives a reboot. It is shown once and is not stored in the database.</p><pre style="white-space: pre-wrap; word-break: break-all; background: #f6f1e8; padding: 1rem;">${escapeHtml(token.refresh_token)}</pre>`,
    );
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Authorization failed.";
    return page("Gmail was not connected", `<p>${message.replace(/[<>]/g, "")}</p>`);
  }
}
