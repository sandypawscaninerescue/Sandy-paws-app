export const HOME_CHECK_BUCKET = "home-checks";

/** 4 minutes. A walkthrough is cut off here so the file stays small. */
export const MAX_RECORDING_MS = 4 * 60 * 1000;

/** Middle of the 700–900 kbps target. With 64 kbps audio, 4 minutes is about 26 MB. */
export const VIDEO_BITS_PER_SECOND = 800_000;
export const AUDIO_BITS_PER_SECOND = 64_000;

/** Supabase free tier per-file cap. */
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const MAX_ID_BYTES = 15 * 1024 * 1024;

export const SIGNED_DOWNLOAD_SECONDS = 20 * 60;
export const CHALLENGE_TTL_MS = 3 * 60 * 60 * 1000;
export const UPLOAD_GRANT_TTL_MS = 30 * 60 * 1000;

export const WALKTHROUGH_MIME_CANDIDATES = [
  "video/mp4",
  "video/webm;codecs=vp8,opus",
  "video/webm",
] as const;

export const WALKTHROUGH_CONTENT_TYPES = new Set(["video/mp4", "video/webm"]);

export const ID_CONTENT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
]);
