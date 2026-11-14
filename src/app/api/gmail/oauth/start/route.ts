import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { gmailAuthUrl } from "@/lib/gmail/config";
import { getCurrentUser } from "@/lib/session";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    const origin = process.env.BETTER_AUTH_URL || new URL(request.url).origin;
    return NextResponse.redirect(new URL("/login?next=/staff/applications/import", origin));
  }
  const state = crypto.randomUUID();
  const url = gmailAuthUrl(state);
  if (!url) {
    return NextResponse.json({ error: "Set GMAIL_CLIENT_ID before connecting Gmail." }, { status: 503 });
  }
  const jar = await cookies();
  jar.set("gmail_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 10 * 60,
    secure: process.env.NODE_ENV === "production",
  });
  return NextResponse.redirect(url);
}
