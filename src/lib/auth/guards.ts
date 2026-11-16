import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database.types";

export type CurrentUser = {
  id: string;
  email: string;
  profile: Tables<"profiles">;
};

/**
 * Returns the signed-in user with their profile, or null.
 * Deduplicated per request with React cache() so layouts and pages share one lookup.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) return null;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();

  if (error || !profile) return null;

  return { id: userId, email: profile.email, profile };
});

export async function requireUser(nextPath?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    // A valid session whose profile no longer exists (account deleted while signed in) would loop:
    // /connexion sends signed-in users back to /portail. Clear that session first.
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    if (data?.claims?.sub) redirect("/auth/deconnexion");

    redirect(nextPath ? `/connexion?next=${encodeURIComponent(nextPath)}` : "/connexion");
  }
  return user;
}

export async function requireParent(): Promise<CurrentUser> {
  const user = await requireUser("/portail");
  if (user.profile.role === "admin") redirect("/admin");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser("/admin");
  if (user.profile.role !== "admin") redirect("/portail");
  return user;
}
