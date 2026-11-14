"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { safeNextPath } from "@/lib/format";
import { linkRecordsForUser } from "@/lib/link-adopter";
import { getCurrentUser } from "@/lib/session";
import { createStaffAccount } from "@/lib/staff-account";
import { type ActionState, textField } from "@/lib/validators";

function authMessage(error: unknown, fallback: string) {
  if (error instanceof APIError) return fallback;
  if (error instanceof Error && /already exists/i.test(error.message)) return fallback;
  return null;
}

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const email = textField(formData, "email").trim().toLowerCase();
  const password = textField(formData, "password");
  const next = textField(formData, "next");
  if (!email || !password) return { error: "Enter your email and password." };
  try {
    await auth.api.signInEmail({
      body: { email, password },
      headers: await headers(),
    });
  } catch (error) {
    const message = authMessage(error, "That email and password don't match.");
    if (message) return { error: message };
    throw error;
  }
  const user = await prisma.user.findUnique({ where: { email } });
  if (user) await linkRecordsForUser(user);
  redirect(safeNextPath(next, user?.role ?? "ADOPTER"));
}

export async function createFirstStaff(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const existing = await prisma.user.count();
  if (existing > 0) return { error: "This rescue already has a login. Use the sign-in page." };
  const result = await createStaffAccount({
    name: textField(formData, "name"),
    email: textField(formData, "email"),
    password: textField(formData, "password"),
  });
  if (!result.ok) return { error: result.error };
  await auth.api.signInEmail({
    body: { email: result.email, password: textField(formData, "password") },
    headers: await headers(),
  });
  redirect("/staff");
}

export async function signUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const name = textField(formData, "name").trim();
  const email = textField(formData, "email").trim().toLowerCase();
  const phone = textField(formData, "phone").trim();
  const password = textField(formData, "password");
  if (name.length < 2) return { error: "Add your name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a real email address." };
  if (password.length < 10) return { error: "Use at least 10 characters." };
  try {
    await auth.api.signUpEmail({
      body: { name, email, password },
      headers: await headers(),
    });
  } catch (error) {
    const message = authMessage(error, "An account with that email already exists. Sign in instead.");
    if (message) return { error: message };
    throw error;
  }
  if (phone) {
    await prisma.user.update({ where: { email }, data: { phone } });
  }
  const user = await prisma.user.findUnique({ where: { email } });
  if (user) await linkRecordsForUser(user);
  redirect("/account");
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/");
}

export async function createStaff(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getCurrentUser().then((user) => {
    if (!user || user.role !== "ADMIN") redirect("/login?next=/staff");
  });
  const name = textField(formData, "name").trim();
  const email = textField(formData, "email").trim().toLowerCase();
  const password = textField(formData, "password");
  if (name.length < 2) return { error: "Add the person's name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a real email address." };
  if (password.length < 10) return { error: "Use at least 10 characters." };
  try {
    await auth.api.createUser({
      body: { name, email, password, role: "ADMIN" },
      headers: await headers(),
    });
  } catch (error) {
    const message = authMessage(error, "That email already has a login.");
    if (message) return { error: message };
    throw error;
  }
  redirect("/staff?saved=1");
}
