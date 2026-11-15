import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { postAuthDestination, safeNextPath } from "@/lib/auth/paths";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_TYPES: readonly EmailOtpType[] = ["email", "signup", "magiclink", "recovery", "email_change"];

/**
 * Landing route for links inside auth emails. Handles both formats:
 *   1. Custom templates: ?token_hash=...&type=email|recovery  (works in any browser)
 *   2. Supabase default templates ({{ .ConfirmationURL }}): ?code=...  (PKCE; needs the
 *      same browser that started the flow). When the exchange fails in another browser,
 *      the email address is already confirmed by Supabase, so the parent can sign in.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  const supabase = await createClient();

  if (tokenHash && type && ALLOWED_TYPES.includes(type)) {
    const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (error || !data.user) {
      return NextResponse.redirect(new URL("/connexion?erreur=lien-expire", origin));
    }
    if (type === "recovery") {
      return NextResponse.redirect(new URL("/nouveau-mot-de-passe", origin));
    }
    return redirectHome(supabase, data.user.id, next, origin);
  }

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user) {
      return NextResponse.redirect(new URL("/connexion?erreur=lien-autre-navigateur", origin));
    }
    if (next === "/nouveau-mot-de-passe") {
      return NextResponse.redirect(new URL("/nouveau-mot-de-passe", origin));
    }
    return redirectHome(supabase, data.user.id, next, origin);
  }

  return NextResponse.redirect(new URL("/connexion?erreur=lien-invalide", origin));
}

async function redirectHome(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  next: string | null,
  origin: string,
) {
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", userId).single();
  return NextResponse.redirect(new URL(postAuthDestination(profile?.role ?? "parent", next), origin));
}
