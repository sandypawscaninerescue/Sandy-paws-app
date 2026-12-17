import { prisma } from "@/lib/db";
import { MAX_ID_BYTES, MAX_VIDEO_BYTES } from "@/lib/homecheck/constants";
import { extensionForMime, isIdContentType, isWalkthroughContentType, normalizeContentType } from "@/lib/homecheck/media";
import { createSignedUploadUrl, uploadedObjectStat } from "@/lib/homecheck/storage";
import { createUploadGrant, newSubmissionId, readChallenge, readUploadGrant } from "@/lib/homecheck/token";
import { homeCheckFormSchema } from "@/lib/homecheck/validation";
import { storageDriver } from "@/lib/storage";

type UploadTarget = {
  uploadUrl: string;
  method: "PUT";
  headers: { "Content-Type": string };
};

type UploadPlan =
  | { error: string }
  | { grant: string; video: UploadTarget; idDoc: UploadTarget };

export async function planHomeCheckUpload(input: {
  challengeToken: unknown;
  videoType: unknown;
  idDocType: unknown;
  origin: string;
}): Promise<UploadPlan> {
  const challenge = readChallenge(input.challengeToken);
  if (!challenge) {
    return {
      error: "This home check session expired. Refresh the page for a new code, then record again.",
    };
  }
  const videoType = normalizeContentType(input.videoType);
  const idDocType = normalizeContentType(input.idDocType);
  if (!isWalkthroughContentType(videoType)) {
    return { error: "Record the walkthrough live in the browser. That video type isn't supported." };
  }
  if (!isIdContentType(idDocType)) {
    return { error: "Use a photo (JPG, PNG, WEBP, HEIC) or a PDF for the ID or mail." };
  }
  const videoExt = extensionForMime(videoType);
  const idExt = extensionForMime(idDocType);
  if (!videoExt || !idExt) return { error: "That file type isn't supported." };

  const id = newSubmissionId();
  const videoPath = `${id}/walkthrough.${videoExt}`;
  const idDocPath = `${id}/id-document.${idExt}`;
  const grant = createUploadGrant({
    id,
    code: challenge.code,
    dateLabel: challenge.dateLabel,
    videoPath,
    idDocPath,
    videoType,
    idDocType,
  });
  const video: UploadTarget = { uploadUrl: "", method: "PUT", headers: { "Content-Type": videoType } };
  const idDoc: UploadTarget = { uploadUrl: "", method: "PUT", headers: { "Content-Type": idDocType } };

  if (storageDriver() === "supabase") {
    video.uploadUrl = (await createSignedUploadUrl(videoPath)).uploadUrl;
    idDoc.uploadUrl = (await createSignedUploadUrl(idDocPath)).uploadUrl;
  } else {
    const token = encodeURIComponent(grant);
    const origin = input.origin.replace(/\/$/, "");
    video.uploadUrl = `${origin}/api/homecheck/local-upload?kind=video&token=${token}`;
    idDoc.uploadUrl = `${origin}/api/homecheck/local-upload?kind=id&token=${token}`;
  }

  return { grant, video, idDoc };
}

type SaveResult = { error: string } | { ok: true; id: string };

export async function saveHomeCheck(input: {
  grantToken: unknown;
  adopterName: unknown;
  adopterEmail: unknown;
  adopterPhone: unknown;
  streetAddress: unknown;
  petName: unknown;
}): Promise<SaveResult> {
  const grant = readUploadGrant(input.grantToken);
  if (!grant) return { error: "This upload expired. Record the walkthrough again and resubmit." };
  const parsed = homeCheckFormSchema.safeParse({
    adopterName: input.adopterName,
    adopterEmail: input.adopterEmail,
    adopterPhone: input.adopterPhone,
    streetAddress: input.streetAddress,
    petName: input.petName,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const existing = await prisma.homeCheck.findUnique({ where: { id: grant.id } });
  if (existing) return { ok: true as const, id: existing.id };

  const [video, idDoc] = await Promise.all([
    uploadedObjectStat(grant.videoPath),
    uploadedObjectStat(grant.idDocPath),
  ]);
  if (!video || video.size < 1024) {
    return { error: "The walkthrough video didn't upload. Record it live and try again." };
  }
  if (!idDoc || idDoc.size < 32) {
    return { error: "The ID or mail didn't upload. Add it again." };
  }
  if (video.size > MAX_VIDEO_BYTES) {
    return { error: "The walkthrough is over the 50 MB limit. Record a shorter video." };
  }
  if (idDoc.size > MAX_ID_BYTES) {
    return { error: "The ID or mail is over the 15 MB limit." };
  }
  if (storageDriver() === "supabase") {
    if (normalizeContentType(video.contentType) !== grant.videoType) {
      return { error: "The walkthrough file type didn't match the live recording." };
    }
    if (normalizeContentType(idDoc.contentType) !== grant.idDocType) {
      return { error: "The ID or mail file type wasn't allowed." };
    }
  }

  try {
    await prisma.homeCheck.create({
      data: {
        id: grant.id,
        adopterName: parsed.data.adopterName,
        adopterEmail: parsed.data.adopterEmail,
        adopterPhone: parsed.data.adopterPhone,
        streetAddress: parsed.data.streetAddress,
        petName: parsed.data.petName,
        verificationCode: grant.code,
        videoPath: grant.videoPath,
        idDocPath: grant.idDocPath,
        status: "pending",
      },
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return { ok: true, id: grant.id };
    }
    throw error;
  }
  return { ok: true, id: grant.id };
}
