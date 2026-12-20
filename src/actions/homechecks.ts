"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { notifyHomeCheckApproved } from "@/lib/homecheck/approval-notify";
import { deleteHomeCheckFiles } from "@/lib/homecheck/storage";
import { requireStaff } from "@/lib/session";
import { type ActionState, textField } from "@/lib/validators";

export async function reviewHomeCheck(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff();
  const id = textField(formData, "id");
  const intent = textField(formData, "intent");
  const notes = textField(formData, "notes").trim().slice(0, 4000);
  if (!id) return { error: "Missing home check." };
  const row = await prisma.homeCheck.findUnique({ where: { id } });
  if (!row) return { error: "That home check is no longer here." };

  const approving = intent === "approve" || intent === "approve-delete";
  const rejecting = intent === "reject";
  const deleting = intent === "delete" || intent === "approve-delete";
  if (!approving && !rejecting && !deleting) return { error: "Choose an action." };

  if (deleting && !row.filesDeletedAt) {
    try {
      await deleteHomeCheckFiles(row.videoPath, row.idDocPath, row.mailDocPath);
    } catch (error) {
      console.error("homecheck delete", error instanceof Error ? error.message : error);
      return { error: "The files could not be deleted from storage. Nothing was marked deleted." };
    }
  }

  await prisma.homeCheck.update({
    where: { id },
    data: {
      ...(approving ? { status: "approved" } : {}),
      ...(rejecting ? { status: "rejected" } : {}),
      ...((approving || rejecting) ? { reviewerNotes: notes } : {}),
      ...(deleting && !row.filesDeletedAt ? { filesDeletedAt: new Date() } : {}),
    },
  });

  if (approving) {
    try {
      await notifyHomeCheckApproved(id);
    } catch (error) {
      console.error("homecheck approval email", error instanceof Error ? error.message : error);
    }
  }

  revalidatePath("/staff");
  revalidatePath("/staff/homechecks");
  revalidatePath(`/staff/homechecks/${id}`);
  redirect(`/staff/homechecks/${id}?saved=1`);
}
