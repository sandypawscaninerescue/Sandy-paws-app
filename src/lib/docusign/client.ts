import { createPrivateKey } from "node:crypto";
import { importPKCS8, SignJWT } from "jose";
import type { DocusignConfig } from "@/lib/docusign/config";

export type EnvelopeSummary = {
  envelopeId: string;
  emailSubject: string;
  status: string;
  completedDateTime?: string;
};

export type EnvelopeSigner = {
  name: string;
  email: string;
  status: string;
};

/**
 * DocuSign eSignature REST client using JWT grant (service integration).
 * Nothing here runs until the env vars in `getDocusignConfig` are set.
 */
export class DocusignClient {
  constructor(private readonly config: DocusignConfig) {}

  async getAccessToken() {
    const pkcs8 = createPrivateKey(this.config.rsaPrivateKey).export({ type: "pkcs8", format: "pem" }).toString();
    const key = await importPKCS8(pkcs8, "RS256");
    const audience = new URL(this.config.oauthBasePath).host;
    const assertion = await new SignJWT({ scope: "signature impersonation" })
      .setProtectedHeader({ alg: "RS256", typ: "JWT" })
      .setIssuer(this.config.integrationKey)
      .setSubject(this.config.userId)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(key);

    const response = await fetch(`${this.config.oauthBasePath}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`DocuSign token request failed (${response.status}): ${text.slice(0, 500)}`);
    }
    const json = JSON.parse(text) as { access_token?: string };
    if (!json.access_token) throw new Error("DocuSign did not return an access token.");
    return json.access_token;
  }

  async listCompletedEnvelopes(fromDate = new Date(Date.now() - 1000 * 60 * 60 * 24 * 120)) {
    const token = await this.getAccessToken();
    const url = new URL(`${this.config.basePath}/v2.1/accounts/${this.config.accountId}/envelopes`);
    url.searchParams.set("from_date", fromDate.toISOString());
    url.searchParams.set("status", "completed");
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`DocuSign envelope list failed (${response.status}): ${text.slice(0, 500)}`);
    }
    const json = JSON.parse(text) as { envelopes?: EnvelopeSummary[] };
    return { token, envelopes: json.envelopes ?? [] };
  }

  async getSigners(token: string, envelopeId: string): Promise<EnvelopeSigner[]> {
    const response = await fetch(
      `${this.config.basePath}/v2.1/accounts/${this.config.accountId}/envelopes/${envelopeId}/recipients`,
      {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        signal: AbortSignal.timeout(20_000),
      },
    );
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`DocuSign recipients failed (${response.status}): ${text.slice(0, 400)}`);
    }
    const json = JSON.parse(text) as { signers?: EnvelopeSigner[] };
    return (json.signers ?? []).map((signer) => ({
      name: signer.name ?? "",
      email: signer.email ?? "",
      status: signer.status ?? "",
    }));
  }

  async downloadCombinedPdf(token: string, envelopeId: string) {
    const response = await fetch(
      `${this.config.basePath}/v2.1/accounts/${this.config.accountId}/envelopes/${envelopeId}/documents/combined`,
      {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/pdf" },
        signal: AbortSignal.timeout(30_000),
      },
    );
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`DocuSign document download failed (${response.status}): ${text.slice(0, 400)}`);
    }
    return Buffer.from(await response.arrayBuffer());
  }
}

export function friendlyDocusignError(error: unknown) {
  const message = error instanceof Error ? error.message : "DocuSign request failed.";
  if (/consent_required/i.test(message)) {
    return "DocuSign needs one-time consent. Open the consent link on this page, sign in as the user in DOCUSIGN_USER_ID, and accept access. Then pull envelopes again.";
  }
  return message.slice(0, 500);
}
