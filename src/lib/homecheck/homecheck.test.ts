import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { NextRequest } from "next/server";
import { proxy } from "../../proxy.ts";
import {
  AUDIO_BITS_PER_SECOND,
  MAX_RECORDING_MS,
  MAX_VIDEO_BYTES,
  VIDEO_BITS_PER_SECOND,
} from "./constants.ts";
import { homeCheckRedirectPath, isHomeCheckHost } from "./host.ts";
import {
  chooseWalkthroughMime,
  easternDateLabel,
  extensionForMime,
  formatRecordingClock,
  walkthroughCameraConstraints,
} from "./media.ts";
import {
  createSignedDownloadUrl,
  createSignedUploadUrl,
  resetHomeCheckBucketCache,
  signedUploadPutUrl,
} from "./storage.ts";
import { createChallenge, createUploadGrant, readChallenge, readUploadGrant } from "./token.ts";
import { HOME_CHECK_PRIVACY_NOTE, HOME_CHECK_REASSURANCE, ID_ADDRESS_QUESTION, PRIOR_APPLICATION_CONFIRMATION, PRIOR_APPLICATION_NOTE, homeCheckFormSchema, mailDocumentRequirement, priorApplicationConfirmation } from "./validation.ts";

process.env.BETTER_AUTH_SECRET ||= "home-check-test-secret";

test("homecheck hosts redirect only the site root", () => {
  assert.equal(isHomeCheckHost("homecheck.sandy-paws.onrender.com"), true);
  assert.equal(isHomeCheckHost("Homecheck.Example.com:443"), true);
  assert.equal(isHomeCheckHost("sandy-paws.onrender.com"), false);
  assert.equal(isHomeCheckHost("homecheck"), false);
  assert.equal(isHomeCheckHost("nothomecheck.example.com"), false);
  assert.equal(isHomeCheckHost(null), false);
  assert.equal(homeCheckRedirectPath("homecheck.sandy-paws.onrender.com", "/"), "/homecheck");
  assert.equal(homeCheckRedirectPath("homecheck.sandy-paws.onrender.com", "/dogs"), null);
  assert.equal(homeCheckRedirectPath("sandy-paws.onrender.com", "/"), null);
});

test("proxy redirects a homecheck host and still protects staff", () => {
  const redirected = proxy(
    new NextRequest("https://homecheck.sandy-paws.onrender.com/", {
      headers: { host: "homecheck.sandy-paws.onrender.com" },
    }),
  );
  assert.equal(redirected.status, 307);
  assert.equal(redirected.headers.get("location"), "https://homecheck.sandy-paws.onrender.com/homecheck");

  const untouched = proxy(
    new NextRequest("https://sandy-paws.onrender.com/", {
      headers: { host: "sandy-paws.onrender.com" },
    }),
  );
  assert.equal(untouched.headers.get("location"), null);

  const dogs = proxy(
    new NextRequest("https://homecheck.sandy-paws.onrender.com/dogs", {
      headers: { host: "homecheck.sandy-paws.onrender.com" },
    }),
  );
  assert.equal(dogs.headers.get("location"), null);

  const staff = proxy(new NextRequest("https://sandy-paws.onrender.com/staff/homechecks"));
  assert.equal(new URL(staff.headers.get("location") ?? "").pathname, "/login");
});

test("walkthrough capture settings stay within the storage budget", () => {
  assert.deepEqual(walkthroughCameraConstraints("environment"), {
    video: {
      facingMode: { ideal: "environment" },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
    audio: true,
  });
  assert.equal(chooseWalkthroughMime(() => true), "video/mp4");
  assert.equal(
    chooseWalkthroughMime((type) => type !== "video/mp4"),
    "video/webm;codecs=vp8,opus",
  );
  assert.equal(chooseWalkthroughMime((type) => type === "video/webm"), "video/webm");
  assert.equal(chooseWalkthroughMime(() => false), null);
  assert.ok(VIDEO_BITS_PER_SECOND >= 700_000 && VIDEO_BITS_PER_SECOND <= 900_000);
  assert.equal(AUDIO_BITS_PER_SECOND, 64_000);
  assert.equal(MAX_RECORDING_MS, 4 * 60 * 1000);
  assert.equal(MAX_VIDEO_BYTES, 50 * 1024 * 1024);
  assert.equal(formatRecordingClock(65_000), "1:05");
  assert.equal(formatRecordingClock(MAX_RECORDING_MS + 5_000), "4:00");
  assert.equal(extensionForMime("video/webm;codecs=vp8,opus"), "webm");
  assert.equal(easternDateLabel(new Date("2026-12-18T03:30:00Z")), "Thursday, December 17, 2026");
  assert.equal(easternDateLabel(new Date("2026-12-18T05:30:00Z")), "Friday, December 18, 2026");
});

test("the verification code is signed and cannot be swapped", () => {
  const challenge = createChallenge(Date.parse("2026-12-17T18:00:00Z"));
  assert.match(challenge.code, /^[0-9]{4}$/);
  assert.equal(challenge.dateLabel, "Thursday, December 17, 2026");
  const read = readChallenge(challenge.token, Date.parse("2026-12-17T18:00:00Z"));
  assert.equal(read?.code, challenge.code);
  assert.equal(readChallenge(`${challenge.token}x`, Date.parse("2026-12-17T18:00:00Z")), null);
  assert.equal(readChallenge(challenge.token, Date.parse("2026-12-18T22:00:00Z")), null);

  const grant = createUploadGrant(
    {
      id: "11111111-1111-4111-8111-111111111111",
      code: challenge.code,
      dateLabel: challenge.dateLabel,
      videoPath: "11111111-1111-4111-8111-111111111111/walkthrough.mp4",
      idDocPath: "11111111-1111-4111-8111-111111111111/id-document.jpg",
      videoType: "video/mp4",
      idDocType: "image/jpeg",
      idMatchesAddress: true,
      applicationSubmitted: true,
      mailDocPath: null,
      mailDocType: null,
    },
    Date.parse("2026-12-17T18:00:00Z"),
  );
  const parsed = readUploadGrant(grant, Date.parse("2026-12-17T18:00:00Z"));
  assert.equal(parsed?.code, challenge.code);
  assert.equal(parsed?.idMatchesAddress, true);
  assert.equal(parsed?.mailDocPath, null);

  const mailGrant = createUploadGrant(
    {
      id: "11111111-1111-4111-8111-111111111111",
      code: challenge.code,
      dateLabel: challenge.dateLabel,
      videoPath: "11111111-1111-4111-8111-111111111111/walkthrough.mp4",
      idDocPath: "11111111-1111-4111-8111-111111111111/id-document.jpg",
      videoType: "video/mp4",
      idDocType: "image/jpeg",
      idMatchesAddress: false,
      applicationSubmitted: true,
      mailDocPath: "11111111-1111-4111-8111-111111111111/mail-document.pdf",
      mailDocType: "application/pdf",
    },
    Date.parse("2026-12-17T18:00:00Z"),
  );
  assert.equal(readUploadGrant(mailGrant, Date.parse("2026-12-17T18:00:00Z"))?.mailDocPath?.endsWith("/mail-document.pdf"), true);
  const missingMail = createUploadGrant(
    {
      id: "11111111-1111-4111-8111-111111111111",
      code: challenge.code,
      dateLabel: challenge.dateLabel,
      videoPath: "11111111-1111-4111-8111-111111111111/walkthrough.mp4",
      idDocPath: "11111111-1111-4111-8111-111111111111/id-document.jpg",
      videoType: "video/mp4",
      idDocType: "image/jpeg",
      idMatchesAddress: false,
      applicationSubmitted: true,
      mailDocPath: null,
      mailDocType: null,
    },
    Date.parse("2026-12-17T18:00:00Z"),
  );
  assert.equal(readUploadGrant(missingMail, Date.parse("2026-12-17T18:00:00Z")), null);
  const unconfirmed = createUploadGrant(
    {
      id: "11111111-1111-4111-8111-111111111111",
      code: challenge.code,
      dateLabel: challenge.dateLabel,
      videoPath: "11111111-1111-4111-8111-111111111111/walkthrough.mp4",
      idDocPath: "11111111-1111-4111-8111-111111111111/id-document.jpg",
      videoType: "video/mp4",
      idDocType: "image/jpeg",
      idMatchesAddress: true,
      applicationSubmitted: false,
      mailDocPath: null,
      mailDocType: null,
    },
    Date.parse("2026-12-17T18:00:00Z"),
  );
  assert.equal(readUploadGrant(unconfirmed, Date.parse("2026-12-17T18:00:00Z")), null);
  const dot = grant.lastIndexOf(".");
  const flipped = `${grant.slice(0, dot - 1)}${grant[dot - 1] === "a" ? "b" : "a"}${grant.slice(dot)}`;
  assert.equal(readUploadGrant(flipped, Date.parse("2026-12-17T18:00:00Z")), null);
});

test("adopter details are checked before upload", () => {
  const parsed = homeCheckFormSchema.safeParse({
    adopterName: "Ada Lovelace",
    adopterEmail: "Ada@Example.com",
    adopterPhone: "(954) 555-0198",
    streetAddress: "4180 SW 64th Avenue",
    petName: "Mango",
  });
  assert.equal(parsed.success, true);
  if (parsed.success) assert.equal(parsed.data.adopterEmail, "ada@example.com");
  const missing = homeCheckFormSchema.safeParse({
    adopterName: "A",
    adopterEmail: "not-an-email",
    adopterPhone: "12",
    streetAddress: "1",
    petName: "",
  });
  assert.equal(missing.success, false);
});

test("a home check requires a prior adoption application", () => {
  assert.equal(priorApplicationConfirmation(true).ok, true);
  const missing = priorApplicationConfirmation(false);
  assert.equal(missing.ok, false);
  assert.equal(priorApplicationConfirmation(undefined).ok, false);
  assert.equal(
    PRIOR_APPLICATION_NOTE,
    "You need to have already submitted an adoption application before doing a home check.",
  );
  assert.equal(
    PRIOR_APPLICATION_CONFIRMATION,
    "I have already submitted an adoption application to Sandy Paws Canine Rescue.",
  );
});

test("mail is required only when the ID address does not match", () => {
  assert.equal(mailDocumentRequirement({ idMatchesAddress: true, hasMail: false }).ok, true);
  assert.equal(mailDocumentRequirement({ idMatchesAddress: false, hasMail: true }).ok, true);
  const blocked = mailDocumentRequirement({ idMatchesAddress: false, hasMail: false });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.match(blocked.error, /piece of mail/);
});

test("signed upload and download URLs stay on the service role", async () => {
  const calls: { url: string; method: string; headers: Headers; body?: string }[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const headers = new Headers(init?.headers);
    calls.push({
      url: String(input),
      method: init?.method ?? "GET",
      headers,
      body: typeof init?.body === "string" ? init.body : undefined,
    });
    if (String(input).endsWith("/storage/v1/bucket")) return new Response("{}", { status: 200 });
    if (String(input).includes("/object/upload/sign/")) {
      return Response.json({ token: "upload-token", url: "/object/upload/sign/home-checks/id/walkthrough.mp4?token=upload-token" });
    }
    if (String(input).includes("/object/sign/")) {
      return Response.json({ signedURL: "/object/sign/home-checks/id/walkthrough.mp4?token=download-token" });
    }
    return new Response("unexpected", { status: 500 });
  };
  resetHomeCheckBucketCache();
  const auth = { url: "https://example.supabase.co", serviceRoleKey: "service-role-test", fetchImpl };
  const uploaded = await createSignedUploadUrl("id/walkthrough.mp4", auth);
  assert.equal(uploaded.uploadUrl, signedUploadPutUrl(auth.url, "id/walkthrough.mp4", "upload-token"));
  assert.equal(uploaded.uploadUrl.includes("service-role-test"), false);
  const bucket = calls.find((call) => call.url.endsWith("/storage/v1/bucket"));
  assert.equal(JSON.parse(bucket?.body ?? "{}").public, false);
  assert.equal(JSON.parse(bucket?.body ?? "{}").file_size_limit, 50 * 1024 * 1024);
  assert.equal(bucket?.headers.get("authorization"), "Bearer service-role-test");
  const sign = calls.find((call) => call.url.includes("/object/upload/sign/"));
  assert.equal(sign?.headers.get("x-upsert"), "true");

  const download = await createSignedDownloadUrl("id/walkthrough.mp4", 1200, auth);
  assert.match(download, /^https:\/\/example\.supabase\.co\/storage\/v1\/object\/sign\//);
  const downloadCall = calls.find((call) => call.url.includes("/object/sign/"));
  assert.equal(JSON.parse(downloadCall?.body ?? "{}").expiresIn, 1200);
});

test("the walkthrough recorder has no file input", () => {
  const recorder = readFileSync(path.join(import.meta.dirname, "../../components/walkthrough-recorder.tsx"), "utf8");
  assert.doesNotMatch(recorder, /type=["']file["']/);
  const flow = readFileSync(path.join(import.meta.dirname, "../../components/home-check-flow.tsx"), "utf8");
  assert.match(flow, /type="file"/);
  assert.doesNotMatch(flow, /accept="[^"]*video/);
  assert.match(flow, /PRIOR_APPLICATION_NOTE/);
  assert.match(flow, /PRIOR_APPLICATION_CONFIRMATION/);
  assert.match(flow, /HOME_CHECK_PRIVACY_NOTE/);
  assert.match(flow, /ID_ADDRESS_QUESTION/);
  assert.match(HOME_CHECK_PRIVACY_NOTE, /photo ID are stored privately/);
  assert.match(ID_ADDRESS_QUESTION, /address on your ID match the address you're verifying/);
  assert.match(recorder, /HOME_CHECK_REASSURANCE/);
  assert.match(
    recorder,
    /Go room by room — we need to see the entire house, not just the common areas\./,
  );
  assert.doesNotMatch(recorder, /main living areas/);
  assert.equal(
    HOME_CHECK_REASSURANCE,
    "Don't worry about a messy house — we don't care about mess. We're only looking for animals in poor condition, infestations, and extreme hoarding.",
  );
});

test("home check SQL enables RLS and a private bucket", () => {
  const supabaseSql = readFileSync(
    path.join(import.meta.dirname, "../../../supabase/migrations/20261217_home_checks.sql"),
    "utf8",
  );
  const prismaSql = readFileSync(
    path.join(import.meta.dirname, "../../../prisma/migrations/20261217120000_home_checks/migration.sql"),
    "utf8",
  );
  assert.equal(supabaseSql, prismaSql);
  assert.match(supabaseSql, /CREATE TABLE IF NOT EXISTS public\.home_checks/);
  assert.match(supabaseSql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(supabaseSql, /'pending', 'approved', 'rejected'/);
  assert.match(supabaseSql, /home-checks', false, 52428800/);
  assert.doesNotMatch(supabaseSql, /CREATE POLICY/i);
  assert.match(supabaseSql, /REVOKE ALL ON TABLE public\.home_checks FROM anon/);
  const mailSql = readFileSync(
    path.join(import.meta.dirname, "../../../supabase/migrations/20261218_home_check_address_mail.sql"),
    "utf8",
  );
  const mailPrismaSql = readFileSync(
    path.join(import.meta.dirname, "../../../prisma/migrations/20261218051000_home_check_address_mail/migration.sql"),
    "utf8",
  );
  assert.equal(mailSql, mailPrismaSql);
  assert.match(mailSql, /ADD COLUMN IF NOT EXISTS id_matches_address boolean NOT NULL DEFAULT true/);
  assert.match(mailSql, /ADD COLUMN IF NOT EXISTS mail_doc_path text/);
  assert.match(mailSql, /id_matches_address OR mail_doc_path IS NOT NULL/);
  const emailSql = readFileSync(
    path.join(import.meta.dirname, "../../../supabase/migrations/20261219_home_check_approval_email.sql"),
    "utf8",
  );
  const emailPrismaSql = readFileSync(
    path.join(import.meta.dirname, "../../../prisma/migrations/20261219060000_home_check_approval_email/migration.sql"),
    "utf8",
  );
  assert.equal(emailSql, emailPrismaSql);
  assert.match(emailSql, /ADD COLUMN IF NOT EXISTS approval_email_sent_at timestamp\(6\) with time zone/);
  assert.match(emailSql, /ADD COLUMN IF NOT EXISTS approval_email_status text NOT NULL DEFAULT ''/);
  assert.match(emailSql, /approval_email_status IN \('', 'sending', 'sent', 'failed'\)/);
});
