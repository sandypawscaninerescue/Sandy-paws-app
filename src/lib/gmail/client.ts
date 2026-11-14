import { gmailRedirectUri, type GmailConfig } from "@/lib/gmail/config";

type GmailHeader = { name: string; value: string };
type GmailPart = {
  mimeType?: string;
  filename?: string;
  body?: { data?: string; size?: number };
  parts?: GmailPart[];
  headers?: GmailHeader[];
};

export type GmailMessageSummary = { id: string; threadId?: string };

function decodeBase64Url(data: string) {
  const padded = data.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(padded, "base64").toString("utf8");
}

function collectBodies(part: GmailPart | undefined, found: { html: string; text: string }) {
  if (!part) return;
  const type = (part.mimeType ?? "").toLowerCase();
  const data = part.body?.data;
  if (data && type.includes("text/html") && !found.html) found.html = decodeBase64Url(data);
  else if (data && type.includes("text/plain") && !found.text) found.text = decodeBase64Url(data);
  for (const child of part.parts ?? []) collectBodies(child, found);
}

export class GmailClient {
  constructor(private readonly config: GmailConfig) {}

  async getAccessToken() {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        refresh_token: this.config.refreshToken,
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`Gmail token request failed (${response.status}): ${text.slice(0, 300)}`);
    }
    const json = JSON.parse(text) as { access_token?: string };
    if (!json.access_token) throw new Error("Gmail did not return an access token.");
    return json.access_token;
  }

  async listMessageIds(token: string, maxPages = 3) {
    const ids: GmailMessageSummary[] = [];
    let pageToken = "";
    for (let page = 0; page < maxPages; page += 1) {
      const url = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
      url.searchParams.set("q", this.config.query);
      url.searchParams.set("maxResults", "25");
      if (pageToken) url.searchParams.set("pageToken", pageToken);
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(20_000),
      });
      const text = await response.text();
      if (!response.ok) {
        throw new Error(`Gmail search failed (${response.status}): ${text.slice(0, 300)}`);
      }
      const json = JSON.parse(text) as { messages?: GmailMessageSummary[]; nextPageToken?: string };
      ids.push(...(json.messages ?? []));
      if (!json.nextPageToken) break;
      pageToken = json.nextPageToken;
    }
    return ids;
  }

  async getMessage(token: string, id: string) {
    const url = new URL(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}`);
    url.searchParams.set("format", "full");
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(20_000),
    });
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`Gmail message ${id} failed (${response.status}): ${text.slice(0, 300)}`);
    }
    const json = JSON.parse(text) as {
      id: string;
      snippet?: string;
      payload?: GmailPart & { headers?: GmailHeader[] };
    };
    const headers = json.payload?.headers ?? [];
    const subject = headers.find((header) => header.name.toLowerCase() === "subject")?.value ?? "";
    const bodies = { html: "", text: "" };
    collectBodies(json.payload, bodies);
    return { id: json.id, subject, html: bodies.html, text: bodies.text };
  }
}

export async function exchangeGmailCode(code: string) {
  const clientId = process.env.GMAIL_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.GMAIL_CLIENT_SECRET?.trim() ?? "";
  const redirectUri = gmailRedirectUri();
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Gmail authorization failed (${response.status}): ${text.slice(0, 300)}`);
  }
  return JSON.parse(text) as { refresh_token?: string; access_token?: string };
}
