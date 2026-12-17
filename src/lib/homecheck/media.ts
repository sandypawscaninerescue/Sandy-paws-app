import {
  AUDIO_BITS_PER_SECOND,
  ID_CONTENT_TYPES,
  MAX_RECORDING_MS,
  VIDEO_BITS_PER_SECOND,
  WALKTHROUGH_CONTENT_TYPES,
  WALKTHROUGH_MIME_CANDIDATES,
} from "@/lib/homecheck/constants";

export type CameraFacing = "environment" | "user";

export function walkthroughCameraConstraints(facing: CameraFacing) {
  return {
    video: {
      facingMode: { ideal: facing },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
    audio: true as const,
  };
}

export function chooseWalkthroughMime(isSupported: (type: string) => boolean) {
  return WALKTHROUGH_MIME_CANDIDATES.find((type) => isSupported(type)) ?? null;
}

export function recorderOptions(mimeType: string): MediaRecorderOptions[] {
  return [
    {
      mimeType,
      videoBitsPerSecond: VIDEO_BITS_PER_SECOND,
      audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
    },
    { mimeType },
  ];
}

export function baseMime(mime: string) {
  return mime.split(";")[0]?.trim().toLowerCase() ?? "";
}

export function normalizeContentType(value: unknown) {
  if (typeof value !== "string") return "";
  const base = baseMime(value);
  if (base === "image/jpg") return "image/jpeg";
  return base;
}

export function extensionForMime(mime: string) {
  switch (normalizeContentType(mime)) {
    case "video/mp4":
      return "mp4";
    case "video/webm":
      return "webm";
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/heic":
      return "heic";
    case "image/heif":
      return "heif";
    case "application/pdf":
      return "pdf";
    default:
      return null;
  }
}

export function contentTypeForPath(path: string) {
  const extension = path.split(".").pop()?.toLowerCase() ?? "";
  switch (extension) {
    case "mp4":
      return "video/mp4";
    case "webm":
      return "video/webm";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "heic":
      return "image/heic";
    case "heif":
      return "image/heif";
    case "pdf":
      return "application/pdf";
    default:
      return "application/octet-stream";
  }
}

export function contentTypeForIdFile(file: { type: string; name: string }) {
  const fromType = normalizeContentType(file.type);
  if (ID_CONTENT_TYPES.has(fromType)) return fromType;
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) return "application/pdf";
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".webp")) return "image/webp";
  if (name.endsWith(".heic")) return "image/heic";
  if (name.endsWith(".heif")) return "image/heif";
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
  return "";
}

export function isWalkthroughContentType(mime: string) {
  return WALKTHROUGH_CONTENT_TYPES.has(normalizeContentType(mime));
}

export function isIdContentType(mime: string) {
  return ID_CONTENT_TYPES.has(normalizeContentType(mime));
}

export function formatRecordingClock(ms: number) {
  const capped = Math.min(MAX_RECORDING_MS, Math.max(0, ms));
  const totalSeconds = Math.floor(capped / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function easternDateLabel(now: Date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(now);
}
