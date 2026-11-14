import { createApplicationFromParsed } from "@/lib/applications/create";
import { parseGodaddyFormEmail } from "@/lib/applications/parse-godaddy-email";
import { prisma } from "@/lib/db";
import { GmailClient } from "@/lib/gmail/client";
import { getGmailConfig } from "@/lib/gmail/config";

export type GmailSyncResult =
  | { configured: false; missing: string[] }
  | { configured: true; found: number; imported: number; duplicates: number; errors: string[] };

/**
 * Search the rescue mailbox for GoDaddy "New job form message" notifications
 * and store any application we have not already imported. Dedup is the Gmail message id.
 */
export async function syncGmailApplications(): Promise<GmailSyncResult> {
  const config = getGmailConfig();
  if (!config.configured) return { configured: false, missing: config.missing };

  const client = new GmailClient(config);
  let token = "";
  let messages;
  try {
    token = await client.getAccessToken();
    messages = await client.listMessageIds(token);
  } catch (error) {
    return {
      configured: true,
      found: 0,
      imported: 0,
      duplicates: 0,
      errors: [error instanceof Error ? error.message : "Gmail request failed."],
    };
  }

  const knownRows = await prisma.application.findMany({
    where: { gmailMessageId: { not: null } },
    select: { gmailMessageId: true },
  });
  const known = new Set(knownRows.map((row) => row.gmailMessageId));
  let imported = 0;
  let duplicates = 0;
  const errors: string[] = [];

  for (const message of messages) {
    if (known.has(message.id)) {
      duplicates += 1;
      continue;
    }
    try {
      const full = await client.getMessage(token, message.id);
      const raw = [
        `Subject: ${full.subject}`,
        "",
        full.text,
        full.html ? `\n\n${full.html}` : "",
      ].join("\n");
      const parsed = parseGodaddyFormEmail(full.html || full.text, { subject: full.subject });
      const saved = await createApplicationFromParsed(parsed, raw, "gmail", { gmailMessageId: full.id });
      if (saved.duplicate) duplicates += 1;
      else imported += 1;
      known.add(full.id);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : `Could not import ${message.id}.`);
    }
  }

  return { configured: true, found: messages.length, imported, duplicates, errors };
}
