import { revalidatePath } from "next/cache";

export function revalidateDog(id: string) {
  revalidatePath("/");
  revalidatePath("/dogs");
  revalidatePath(`/dogs/${id}`);
  revalidatePath("/staff");
  revalidatePath("/staff/dogs");
  revalidatePath(`/staff/dogs/${id}`);
  revalidatePath("/account");
  revalidatePath(`/account/dogs/${id}`);
}

export function revalidateApplications() {
  revalidatePath("/staff");
  revalidatePath("/staff/applications");
  revalidatePath("/account");
}
