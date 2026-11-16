import { timingSafeEqual } from "node:crypto";

import { after, NextResponse, type NextRequest } from "next/server";

import { requireAdmin } from "@/lib/auth/guards";
import { syncSessionsToGoogle } from "@/lib/google/calendar";
import { emailFromIdToken, exchangeCodeForTokens, OAUTH_STATE_COOKIE } from "@/lib/google/oauth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

function sameState(a: string | undefined, b: string | null): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** Admin only: Google redirects here after consent. Stores the refresh token (service role only). */
export async function GET(request: NextRequest) {
  await requireAdmin();
  const params = request.nextUrl.searchParams;
  const back = (status: string) => {
    const response = NextResponse.redirect(new URL(`/admin/parametres?google=${status}`, request.url));
    response.cookies.delete({ name: OAUTH_STATE_COOKIE, path: "/api/google" });
    return response;
  };

  if (!sameState(request.cookies.get(OAUTH_STATE_COOKIE)?.value, params.get("state"))) return back("erreur");
  if (params.get("error")) return back("refuse");
  const code = params.get("code");
  if (!code) return back("erreur");

  const tokens = await exchangeCodeForTokens(code);
  if ("error" in tokens || !tokens.refresh_token) {
    console.error("[google] code exchange failed", "error" in tokens ? tokens.error : "no refresh_token");
    return back("erreur");
  }

  // google_integration is readable/writable by the service role only (see migration 008).
  const { error } = await createAdminClient()
    .from("google_integration")
    .upsert({
      id: true,
      refresh_token: tokens.refresh_token,
      google_email: emailFromIdToken(tokens.id_token),
      calendar_id: "primary",
      connected_at: new Date().toISOString(),
    });
  if (error) {
    console.error("[google] storing token failed", error);
    return back("erreur");
  }

  // Backfill: put every upcoming booked session in the agenda.
  const supabase = await createClient();
  const { data: upcoming } = await supabase
    .from("sessions")
    .select("id")
    .eq("status", "booked")
    .gte("starts_at", new Date().toISOString());
  const ids = (upcoming ?? []).map((s) => s.id);
  if (ids.length > 0) after(() => syncSessionsToGoogle(ids));

  return back("ok");
}
