export type DocusignConfig = {
  integrationKey: string;
  userId: string;
  accountId: string;
  rsaPrivateKey: string;
  basePath: string;
  oauthBasePath: string;
};

/**
 * Accept a full PEM, or a one-line base64 body with no headers.
 * A bare body is wrapped as an RSA private key with 64-character lines.
 */
export function normalizeDocuSignPrivateKey(raw: string) {
  const trimmed = raw.trim().replace(/\\n/g, "\n");
  if (trimmed.includes("BEGIN")) return trimmed.endsWith("\n") ? trimmed : `${trimmed}\n`;
  const body = trimmed.replace(/\s+/g, "");
  const lines = body.match(/.{1,64}/g) ?? [];
  return `-----BEGIN RSA PRIVATE KEY-----\n${lines.join("\n")}\n-----END RSA PRIVATE KEY-----\n`;
}

export function getDocusignConfig():
  | { configured: false; missing: string[] }
  | ({ configured: true } & DocusignConfig) {
  const privateKeyRaw = process.env.DOCUSIGN_PRIVATE_KEY?.trim() || process.env.DOCUSIGN_RSA_PRIVATE_KEY?.trim() || "";
  const missing = [
    process.env.DOCUSIGN_INTEGRATION_KEY?.trim() ? "" : "DOCUSIGN_INTEGRATION_KEY",
    process.env.DOCUSIGN_USER_ID?.trim() ? "" : "DOCUSIGN_USER_ID",
    process.env.DOCUSIGN_ACCOUNT_ID?.trim() ? "" : "DOCUSIGN_ACCOUNT_ID",
    privateKeyRaw ? "" : "DOCUSIGN_PRIVATE_KEY",
  ].filter(Boolean);
  if (missing.length > 0) return { configured: false, missing };
  return {
    configured: true,
    integrationKey: process.env.DOCUSIGN_INTEGRATION_KEY!.trim(),
    userId: process.env.DOCUSIGN_USER_ID!.trim(),
    accountId: process.env.DOCUSIGN_ACCOUNT_ID!.trim(),
    rsaPrivateKey: normalizeDocuSignPrivateKey(privateKeyRaw),
    basePath: (process.env.DOCUSIGN_BASE_PATH || "https://demo.docusign.net/restapi").replace(/\/$/, ""),
    oauthBasePath: (process.env.DOCUSIGN_OAUTH_BASE_PATH || "https://account-d.docusign.com").replace(/\/$/, ""),
  };
}

/** One-time consent link for the DocuSign user named in DOCUSIGN_USER_ID. */
export function docusignConsentUrl() {
  const key = process.env.DOCUSIGN_INTEGRATION_KEY?.trim();
  if (!key) return null;
  const oauth = (process.env.DOCUSIGN_OAUTH_BASE_PATH || "https://account-d.docusign.com").replace(/\/$/, "");
  const redirect = process.env.BETTER_AUTH_URL || "http://127.0.0.1:43123";
  const url = new URL("/oauth/auth", oauth);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "signature impersonation");
  url.searchParams.set("client_id", key);
  url.searchParams.set("redirect_uri", redirect);
  return url.toString();
}
