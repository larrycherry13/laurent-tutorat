import { randomBytes } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { requireAdmin } from "@/lib/auth/guards";
import { buildGoogleAuthUrl, OAUTH_STATE_COOKIE } from "@/lib/google/oauth";

/** Admin only: starts the Google consent screen. A random state cookie protects the callback (CSRF). */
export async function GET(request: NextRequest) {
  await requireAdmin();

  const state = randomBytes(24).toString("hex");
  const url = buildGoogleAuthUrl(state);
  if (!url) return NextResponse.redirect(new URL("/admin/parametres?google=configuration", request.url));

  const response = NextResponse.redirect(url);
  response.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/api/google",
    maxAge: 600,
  });
  return response;
}
