import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { homeCheckRedirectPath } from "@/lib/homecheck/host";

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (homeCheckRedirectPath(request.headers.get("host"), path)) {
    const url = request.nextUrl.clone();
    url.pathname = "/homecheck";
    return NextResponse.redirect(url);
  }
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", path);
  const needsAuth = path.startsWith("/staff") || path.startsWith("/account");
  if (needsAuth && !getSessionCookie(request)) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/", "/staff/:path*", "/account/:path*"],
};
