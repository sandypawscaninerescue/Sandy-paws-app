"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { dogVisibleTo } from "@/lib/dogs";
import { deleteStoredFile, filesFromForm, storeUploadedFile } from "@/lib/files";
import { linkRecordsForUser } from "@/lib/link-adopter";
import { revalidateDog } from "@/lib/revalidate";
import { requireStaff, requireUser } from "@/lib/session";
import { dogFormSchema, firstIssue, textField, type ActionState } from "@/lib/validators";

export async function saveDog(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff();
  const parsed = dogFormSchema.safeParse({
    id: textField(formData, "id"),
    name: textField(formData, "name"),
    breed: textField(formData, "breed"),
    ageLabel: textField(formData, "ageLabel"),
    sex: textField(formData, "sex"),
    weightLbs: textField(formData, "weightLbs"),
    altered: textField(formData, "altered"),
    microchip: textField(formData, "microchip"),
    intakeDate: textField(formData, "intakeDate"),
    status: textField(formData, "status"),
    fosterName: textField(formData, "fosterName"),
    fosterPhone: textField(formData, "fosterPhone"),
    publicBio: textField(formData, "publicBio"),
    staffNotes: textField(formData, "staffNotes"),
    adopterEmail: textField(formData, "adopterEmail"),
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const data = parsed.data;
  const adopter = data.adopterEmail
    ? await prisma.user.findUnique({ where: { email: data.adopterEmail } })
    : null;
  const payload = {
    name: data.name,
    breed: data.breed,
    ageLabel: data.ageLabel,
    sex: data.sex,
    weightLbs: data.weightLbs,
    altered: data.altered,
    microchip: data.microchip,
    intakeDate: new Date(`${data.intakeDate}T12:00:00.000Z`),
    status: data.status,
    fosterName: data.fosterName,
    fosterPhone: data.fosterPhone,
    publicBio: data.publicBio,
    staffNotes: data.staffNotes,
    adopterEmail: data.adopterEmail,
    adopterId: adopter?.id ?? null,
  };
  const id = data.id?.trim();
  if (id) {
    const existing = await prisma.dog.findUnique({ where: { id } });
    if (!existing) return { error: "That dog is no longer on file." };
    await prisma.dog.update({ where: { id }, data: payload });
    if (adopter) await linkRecordsForUser(adopter);
    revalidateDog(id);
    redirect(`/staff/dogs/${id}?saved=1`);
  }
  const dog = await prisma.dog.create({ data: payload });
  if (adopter) await linkRecordsForUser(adopter);
  revalidateDog(dog.id);
  redirect(`/staff/dogs/${dog.id}?saved=1`);
}

export async function deleteDog(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff();
  const id = textField(formData, "id");
  const confirm = textField(formData, "confirm").trim().toLowerCase();
  const dog = await prisma.dog.findUnique({
    where: { id },
    include: { photos: true, records: true, contract: true, updates: { include: { photos: true } } },
  });
  if (!dog) return { error: "That dog is already gone." };
  if (confirm !== dog.name.trim().toLowerCase()) {
    return { error: `Type ${dog.name} to confirm.` };
  }
  const fileIds = [
    ...dog.photos.map((photo) => photo.fileId),
    ...dog.records.map((record) => record.fileId),
    ...(dog.contract?.fileId ? [dog.contract.fileId] : []),
    ...dog.updates.flatMap((update) => update.photos.map((photo) => photo.fileId)),
  ];
  await prisma.dog.delete({ where: { id } });
  for (const fileId of fileIds) {
    await deleteStoredFile(fileId).catch(() => undefined);
  }
  revalidateDog(id);
  redirect("/staff/dogs?saved=1");
}

export async function uploadPhotos(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const dogId = textField(formData, "dogId");
  const dog = await prisma.dog.findUnique({ where: { id: dogId } });
  if (!dog) return { error: "That dog is no longer on file." };
  const files = filesFromForm(formData, "photos");
  if (files.length === 0) return { error: "Choose at least one photo." };
  if (files.length > 6) return { error: "Upload up to 6 photos at a time." };
  const caption = textField(formData, "caption").trim().slice(0, 160);
  const isPublic = formData.get("isPublic") === "on";
  const hasPrimary = await prisma.dogPhoto.findFirst({ where: { dogId, isPrimary: true } });
  try {
    for (const [index, file] of files.entries()) {
      if (!file.type.startsWith("image/")) return { error: "Profile photos need to be images." };
      const stored = await storeUploadedFile(file, user.id, "photos");
      await prisma.dogPhoto.create({
        data: {
          dogId,
          fileId: stored.id,
          caption,
          isPublic,
          isPrimary: !hasPrimary && index === 0,
        },
      });
    }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The photo didn't upload." };
  }
  revalidateDog(dogId);
  redirect(`/staff/dogs/${dogId}?saved=1#photos`);
}

export async function setPrimaryPhoto(formData: FormData) {
  await requireStaff();
  const dogId = textField(formData, "dogId");
  const photoId = textField(formData, "photoId");
  await prisma.dogPhoto.updateMany({ where: { dogId }, data: { isPrimary: false } });
  await prisma.dogPhoto.update({ where: { id: photoId }, data: { isPrimary: true } });
  revalidateDog(dogId);
  redirect(`/staff/dogs/${dogId}#photos`);
}

export async function deletePhoto(formData: FormData) {
  await requireStaff();
  const dogId = textField(formData, "dogId");
  const photo = await prisma.dogPhoto.findUnique({ where: { id: textField(formData, "photoId") } });
  if (!photo || photo.dogId !== dogId) redirect(`/staff/dogs/${dogId}`);
  await deleteStoredFile(photo.fileId);
  const next = await prisma.dogPhoto.findFirst({ where: { dogId }, orderBy: { createdAt: "asc" } });
  if (next && photo.isPrimary) {
    await prisma.dogPhoto.update({ where: { id: next.id }, data: { isPrimary: true } });
  }
  revalidateDog(dogId);
  redirect(`/staff/dogs/${dogId}#photos`);
}

export async function uploadRecord(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const dogId = textField(formData, "dogId");
  const dog = await dogVisibleTo(user, dogId);
  if (!dog) return { error: "You can't add records for this dog." };
  const title = textField(formData, "title").trim();
  const category = textField(formData, "category");
  const notes = textField(formData, "notes").trim();
  const recordDate = textField(formData, "recordDate");
  if (!title) return { error: "Name this record. For example, Rabies certificate." };
  if (!["VET", "VACCINE", "OTHER"].includes(category)) return { error: "Choose a record type." };
  const file = filesFromForm(formData, "file")[0];
  if (!file) return { error: "Choose a PDF or a photo of the record." };
  try {
    const stored = await storeUploadedFile(file, user.id, "records");
    await prisma.medicalRecord.create({
      data: {
        dogId,
        fileId: stored.id,
        title,
        category,
        notes,
        recordDate: recordDate ? new Date(`${recordDate}T12:00:00.000Z`) : null,
      },
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The record didn't upload." };
  }
  revalidateDog(dogId);
  const back = user.role === "ADMIN" ? `/staff/dogs/${dogId}?saved=1#records` : `/account/dogs/${dogId}?saved=1#records`;
  redirect(back);
}

export async function deleteRecord(formData: FormData) {
  await requireStaff();
  const dogId = textField(formData, "dogId");
  const record = await prisma.medicalRecord.findUnique({ where: { id: textField(formData, "recordId") } });
  if (!record || record.dogId !== dogId) redirect(`/staff/dogs/${dogId}`);
  await deleteStoredFile(record.fileId);
  revalidateDog(dogId);
  redirect(`/staff/dogs/${dogId}#records`);
}

export async function saveContract(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const dogId = textField(formData, "dogId");
  const dog = await prisma.dog.findUnique({ where: { id: dogId }, include: { contract: true } });
  if (!dog) return { error: "That dog is no longer on file." };
  const signerName = textField(formData, "signerName").trim();
  const signerEmail = textField(formData, "signerEmail").trim().toLowerCase();
  const signedAt = textField(formData, "signedAt");
  const markAdopted = formData.get("markAdopted") === "on";
  if (signerName.length < 2) return { error: "Add the adopter's name as it appears on the contract." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(signerEmail)) return { error: "Add the adopter's email from the contract." };
  const file = filesFromForm(formData, "file")[0];
  if (!file && !dog.contract?.fileId) return { error: "Upload the signed PDF." };
  if (file && file.type !== "application/pdf") return { error: "The signed contract needs to be a PDF." };
  try {
    const previousFileId = dog.contract?.fileId ?? null;
    let fileId = previousFileId;
    if (file) {
      const stored = await storeUploadedFile(file, user.id, "contracts");
      fileId = stored.id;
    }
    const contractData = {
      signerName,
      signerEmail,
      source: "MANUAL",
      signedAt: signedAt ? new Date(`${signedAt}T12:00:00.000Z`) : new Date(),
      fileId,
      docusignEnvelopeId: dog.contract?.docusignEnvelopeId ?? null,
    };
    if (dog.contract) {
      await prisma.contract.update({ where: { dogId }, data: contractData });
    } else {
      await prisma.contract.create({ data: { dogId, ...contractData } });
    }
    if (file && previousFileId) await deleteStoredFile(previousFileId).catch(() => undefined);
    const adopter = await prisma.user.findUnique({ where: { email: signerEmail } });
    await prisma.dog.update({
      where: { id: dogId },
      data: {
        adopterEmail: signerEmail,
        adopterId: adopter?.id ?? dog.adopterId,
        status: markAdopted ? "ADOPTED" : dog.status,
      },
    });
    if (adopter) await linkRecordsForUser(adopter);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The contract didn't save." };
  }
  revalidateDog(dogId);
  redirect(`/staff/dogs/${dogId}?saved=1#contract`);
}

export async function postUpdate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const dogId = textField(formData, "dogId");
  const dog = await dogVisibleTo(user, dogId);
  if (!dog) return { error: "You can't post on this dog's profile." };
  const body = textField(formData, "body").trim();
  if (!body) return { error: "Write a short update." };
  if (body.length > 1000) return { error: "Keep the update under 1,000 characters." };
  const photos = filesFromForm(formData, "photos");
  if (photos.length > 4) return { error: "You can add up to 4 photos." };
  const visibility = formData.get("sharePublic") === "on" ? "PUBLIC" : "PRIVATE";
  try {
    const update = await prisma.dogUpdate.create({
      data: { dogId, authorId: user.id, body, visibility },
    });
    for (const photo of photos) {
      if (!photo.type.startsWith("image/")) return { error: "Updates can include image files." };
      const stored = await storeUploadedFile(photo, user.id, "photos");
      await prisma.updatePhoto.create({ data: { updateId: update.id, fileId: stored.id } });
    }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The update didn't post." };
  }
  revalidateDog(dogId);
  const back = user.role === "ADMIN" ? `/staff/dogs/${dogId}?saved=1#updates` : `/account/dogs/${dogId}?saved=1#updates`;
  redirect(back);
}

export async function deleteUpdate(formData: FormData) {
  const user = await requireUser();
  const dogId = textField(formData, "dogId");
  const update = await prisma.dogUpdate.findUnique({
    where: { id: textField(formData, "updateId") },
    include: { photos: true },
  });
  if (!update || update.dogId !== dogId) redirect("/");
  if (user.role !== "ADMIN" && update.authorId !== user.id) redirect(`/account/dogs/${dogId}`);
  for (const photo of update.photos) {
    await deleteStoredFile(photo.fileId).catch(() => undefined);
  }
  await prisma.dogUpdate.delete({ where: { id: update.id } });
  revalidateDog(dogId);
  redirect(user.role === "ADMIN" ? `/staff/dogs/${dogId}#updates` : `/account/dogs/${dogId}#updates`);
}
