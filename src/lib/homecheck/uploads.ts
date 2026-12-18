import { prisma } from "@/lib/db";
import { MAX_ID_BYTES, MAX_VIDEO_BYTES } from "@/lib/homecheck/constants";
import { extensionForMime, isIdContentType, isWalkthroughContentType, normalizeContentType } from "@/lib/homecheck/media";
import { createSignedUploadUrl, uploadedObjectStat } from "@/lib/homecheck/storage";
import { createUploadGrant, newSubmissionId, readChallenge, readUploadGrant } from "@/lib/homecheck/token";
import { homeCheckFormSchema, mailDocumentRequirement, priorApplicationConfirmation } from "@/lib/homecheck/validation";
import { storageDriver } from "@/lib/storage";

type UploadTarget = {
  uploadUrl: string;
  method: "PUT";
  headers: { "Content-Type": string };
};

type UploadPlan =
  | { error: string }
  | { grant: string; video: UploadTarget; idDoc: UploadTarget; mail: UploadTarget | null };

export async function planHomeCheckUpload(input: {
  challengeToken: unknown;
  videoType: unknown;
  idDocType: unknown;
  idMatchesAddress: unknown;
  applicationSubmitted: unknown;
  mailDocType: unknown;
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
    return { error: "Use a photo (JPG, PNG, WEBP, HEIC) or a PDF of your photo ID." };
  }
  const application = priorApplicationConfirmation(input.applicationSubmitted);
  if (!application.ok) return { error: application.error };
  if (typeof input.idMatchesAddress !== "boolean") {
    return { error: "Say whether the address on your ID matches the house in your video." };
  }
  const idMatchesAddress = input.idMatchesAddress;
  const mailDocType = idMatchesAddress ? null : normalizeContentType(input.mailDocType);
  if (!idMatchesAddress && !isIdContentType(mailDocType ?? "")) {
    return { error: "Use a photo or PDF of a piece of mail that shows your name and this address." };
  }
  const videoExt = extensionForMime(videoType);
  const idExt = extensionForMime(idDocType);
  const mailExt = mailDocType ? extensionForMime(mailDocType) : null;
  if (!videoExt || !idExt || (!idMatchesAddress && !mailExt)) return { error: "That file type isn't supported." };

  const id = newSubmissionId();
  const videoPath = `${id}/walkthrough.${videoExt}`;
  const idDocPath = `${id}/id-document.${idExt}`;
  const mailDocPath = mailExt ? `${id}/mail-document.${mailExt}` : null;
  const grant = createUploadGrant({
    id,
    code: challenge.code,
    dateLabel: challenge.dateLabel,
    videoPath,
    idDocPath,
    videoType,
    idDocType,
    idMatchesAddress,
    applicationSubmitted: true,
    mailDocPath,
    mailDocType,
  });
  const video: UploadTarget = { uploadUrl: "", method: "PUT", headers: { "Content-Type": videoType } };
  const idDoc: UploadTarget = { uploadUrl: "", method: "PUT", headers: { "Content-Type": idDocType } };
  const mail: UploadTarget | null = mailDocType
    ? { uploadUrl: "", method: "PUT", headers: { "Content-Type": mailDocType } }
    : null;

  if (storageDriver() === "supabase") {
    video.uploadUrl = (await createSignedUploadUrl(videoPath)).uploadUrl;
    idDoc.uploadUrl = (await createSignedUploadUrl(idDocPath)).uploadUrl;
    if (mail && mailDocPath) mail.uploadUrl = (await createSignedUploadUrl(mailDocPath)).uploadUrl;
  } else {
    const token = encodeURIComponent(grant);
    const origin = input.origin.replace(/\/$/, "");
    video.uploadUrl = `${origin}/api/homecheck/local-upload?kind=video&token=${token}`;
    idDoc.uploadUrl = `${origin}/api/homecheck/local-upload?kind=id&token=${token}`;
    if (mail) mail.uploadUrl = `${origin}/api/homecheck/local-upload?kind=mail&token=${token}`;
  }

  return { grant, video, idDoc, mail };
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
  const application = priorApplicationConfirmation(grant.applicationSubmitted);
  if (!application.ok) return { error: application.error };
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
    return { error: "The photo ID didn't upload. Add it again." };
  }
  if (video.size > MAX_VIDEO_BYTES) {
    return { error: "The walkthrough is over the 50 MB limit. Record a shorter video." };
  }
  if (idDoc.size > MAX_ID_BYTES) {
    return { error: "The photo ID is over the 15 MB limit." };
  }
  const mailRule = mailDocumentRequirement({
    idMatchesAddress: grant.idMatchesAddress,
    hasMail: Boolean(grant.mailDocPath),
  });
  if (!mailRule.ok) return { error: mailRule.error };
  let mail: { size: number; contentType: string } | null = null;
  if (!grant.idMatchesAddress && grant.mailDocPath) {
    mail = await uploadedObjectStat(grant.mailDocPath);
    if (!mail || mail.size < 32) {
      return { error: "The piece of mail didn't upload. Add it again." };
    }
    if (mail.size > MAX_ID_BYTES) {
      return { error: "The piece of mail is over the 15 MB limit." };
    }
  }
  if (storageDriver() === "supabase") {
    if (normalizeContentType(video.contentType) !== grant.videoType) {
      return { error: "The walkthrough file type didn't match the live recording." };
    }
    if (normalizeContentType(idDoc.contentType) !== grant.idDocType) {
      return { error: "The photo ID file type wasn't allowed." };
    }
    if (mail && grant.mailDocType && normalizeContentType(mail.contentType) !== grant.mailDocType) {
      return { error: "The mail file type wasn't allowed." };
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
        idMatchesAddress: grant.idMatchesAddress,
        mailDocPath: grant.idMatchesAddress ? null : grant.mailDocPath,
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
