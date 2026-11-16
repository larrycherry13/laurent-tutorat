import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

/**
 * Clears a session that has no matching profile (account deleted while signed in), then
 * sends the visitor to the sign-in page. Route Handlers can write the auth cookies.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/connexion", request.url));
}
