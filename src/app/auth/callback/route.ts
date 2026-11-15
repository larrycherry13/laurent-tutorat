import { NextResponse, type NextRequest } from "next/server";

import { postAuthDestination, safeNextPath } from "@/lib/auth/paths";
import { createClient } from "@/lib/supabase/server";

/**
 * PKCE code exchange, used when Supabase redirects with ?code=
 * (default {{ .ConfirmationURL }} links, email change confirmations).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (!code) {
    return NextResponse.redirect(new URL("/connexion?erreur=lien-invalide", origin));
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    // Typical cause: link opened in a different browser than the one that requested it.
    return NextResponse.redirect(new URL("/connexion?erreur=lien-autre-navigateur", origin));
  }

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).single();
  const destination = postAuthDestination(profile?.role ?? "parent", next);

  return NextResponse.redirect(new URL(destination, origin));
}
