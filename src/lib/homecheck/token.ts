import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { CHALLENGE_TTL_MS, UPLOAD_GRANT_TTL_MS } from "@/lib/homecheck/constants";
import { easternDateLabel } from "@/lib/homecheck/media";

export type ChallengePayload = {
  purpose: "homecheck-challenge";
  code: string;
  dateLabel: string;
  exp: number;
};

export type UploadGrantPayload = {
  purpose: "homecheck-upload";
  id: string;
  code: string;
  dateLabel: string;
  videoPath: string;
  idDocPath: string;
  videoType: string;
  idDocType: string;
  idMatchesAddress: boolean;
  applicationSubmitted: boolean;
  mailDocPath: string | null;
  mailDocType: string | null;
  exp: number;
};

function secret() {
  const value = process.env.BETTER_AUTH_SECRET?.trim();
  if (!value) throw new Error("BETTER_AUTH_SECRET is required to sign home checks.");
  return value;
}

export function createVerificationCode() {
  return randomInt(0, 10000).toString().padStart(4, "0");
}

export function signHomeCheckToken(payload: ChallengePayload | UploadGrantPayload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${signature}`;
}

export function readHomeCheckToken(token: string): ChallengePayload | UploadGrantPayload | null {
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  const expected = createHmac("sha256", secret()).update(body).digest("base64url");
  const given = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as ChallengePayload | UploadGrantPayload;
  } catch {
    return null;
  }
}

export function createChallenge(now = Date.now()) {
  const code = createVerificationCode();
  const dateLabel = easternDateLabel(new Date(now));
  const token = signHomeCheckToken({
    purpose: "homecheck-challenge",
    code,
    dateLabel,
    exp: now + CHALLENGE_TTL_MS,
  });
  return { code, dateLabel, token };
}

export function readChallenge(token: unknown, now = Date.now()): ChallengePayload | null {
  if (typeof token !== "string" || token.length > 2000) return null;
  const payload = readHomeCheckToken(token);
  if (!payload || payload.purpose !== "homecheck-challenge") return null;
  if (!Number.isFinite(payload.exp) || payload.exp < now) return null;
  if (!/^[0-9]{4}$/.test(payload.code)) return null;
  if (!payload.dateLabel || payload.dateLabel.length > 80) return null;
  return payload;
}

export function createUploadGrant(input: Omit<UploadGrantPayload, "purpose" | "exp">, now = Date.now()) {
  return signHomeCheckToken({
    ...input,
    purpose: "homecheck-upload",
    exp: now + UPLOAD_GRANT_TTL_MS,
  });
}

export function readUploadGrant(token: unknown, now = Date.now()): UploadGrantPayload | null {
  if (typeof token !== "string" || token.length > 4000) return null;
  const payload = readHomeCheckToken(token);
  if (!payload || payload.purpose !== "homecheck-upload") return null;
  if (!Number.isFinite(payload.exp) || payload.exp < now) return null;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.id)) return null;
  if (!/^[0-9]{4}$/.test(payload.code)) return null;
  if (!isOwnedStoragePath(payload.id, payload.videoPath) || !payload.videoPath.includes("/walkthrough.")) return null;
  if (!isOwnedStoragePath(payload.id, payload.idDocPath) || !payload.idDocPath.includes("/id-document.")) return null;
  if (typeof payload.idMatchesAddress !== "boolean") return null;
  if (payload.applicationSubmitted !== true) return null;
  if (payload.idMatchesAddress) {
    if (payload.mailDocPath !== null || payload.mailDocType !== null) return null;
    return payload;
  }
  if (!payload.mailDocPath || !payload.mailDocType) return null;
  if (!isOwnedStoragePath(payload.id, payload.mailDocPath) || !payload.mailDocPath.includes("/mail-document.")) return null;
  return payload;
}

export function isOwnedStoragePath(id: string, path: string) {
  return (
    path.startsWith(`${id}/`) &&
    !path.includes("..") &&
    !path.includes("\\") &&
    /^[a-zA-Z0-9/._-]+$/.test(path)
  );
}

export function newSubmissionId() {
  return randomUUID();
}
