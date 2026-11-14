export type DocusignConfig = {
  integrationKey: string;
  userId: string;
  accountId: string;
  rsaPrivateKey: string;
  basePath: string;
  oauthBasePath: string;
};

const REQUIRED = [
  "DOCUSIGN_INTEGRATION_KEY",
  "DOCUSIGN_USER_ID",
  "DOCUSIGN_ACCOUNT_ID",
  "DOCUSIGN_RSA_PRIVATE_KEY",
] as const;

export function getDocusignConfig():
  | { configured: false; missing: string[] }
  | ({ configured: true } & DocusignConfig) {
  const missing = REQUIRED.filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) return { configured: false, missing };
  return {
    configured: true,
    integrationKey: process.env.DOCUSIGN_INTEGRATION_KEY!.trim(),
    userId: process.env.DOCUSIGN_USER_ID!.trim(),
    accountId: process.env.DOCUSIGN_ACCOUNT_ID!.trim(),
    rsaPrivateKey: process.env.DOCUSIGN_RSA_PRIVATE_KEY!.replace(/\\n/g, "\n"),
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
