export const DEFAULT_GMAIL_QUERY =
  'from:notifications@mail.conversations.godaddy.com subject:"New job form message"';

export type GmailConfig = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  query: string;
};

export function gmailRedirectUri() {
  const origin = (process.env.BETTER_AUTH_URL || "http://127.0.0.1:43123").replace(/\/$/, "");
  return `${origin}/api/gmail/oauth/callback`;
}

/** Client id and secret are enough to start OAuth. The refresh token is what lets the server read mail. */
export function getGmailConfig():
  | { configured: false; missing: string[]; canConnect: boolean }
  | ({ configured: true } & GmailConfig) {
  const clientId = process.env.GMAIL_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.GMAIL_CLIENT_SECRET?.trim() ?? "";
  const refreshToken = process.env.GMAIL_REFRESH_TOKEN?.trim() ?? "";
  const missing = [
    !clientId ? "GMAIL_CLIENT_ID" : "",
    !clientSecret ? "GMAIL_CLIENT_SECRET" : "",
    !refreshToken ? "GMAIL_REFRESH_TOKEN" : "",
  ].filter(Boolean);
  if (missing.length > 0) {
    return { configured: false, missing, canConnect: Boolean(clientId && clientSecret) };
  }
  return {
    configured: true,
    clientId,
    clientSecret,
    refreshToken,
    query: process.env.GMAIL_QUERY?.trim() || DEFAULT_GMAIL_QUERY,
  };
}

export function gmailAuthUrl(state: string) {
  const clientId = process.env.GMAIL_CLIENT_ID?.trim();
  if (!clientId) return null;
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", gmailRedirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "https://www.googleapis.com/auth/gmail.readonly");
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", state);
  return url.toString();
}
