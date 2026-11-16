import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database.types";

/** The child profile a student account is linked to (students.user_id). */
export type LinkedStudent = { id: string; parentId: string; firstName: string };

export type CurrentUser = {
  id: string;
  email: string;
  profile: Tables<"profiles">;
  /** Set for a student account only. */
  student: LinkedStudent | null;
};

/** A parent, or a student acting for their own child profile. */
export type PortalUser = CurrentUser & {
  /** The parent who owns the family's rows (sessions, documents, exams): self, or the student's parent. */
  familyParentId: string;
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

  let student: LinkedStudent | null = null;
  if (profile.role === "student") {
    // RLS: a student account reads only its own child profile.
    const { data } = await supabase
      .from("students")
      .select("id, parent_id, first_name")
      .eq("user_id", userId)
      .maybeSingle();
    student = data ? { id: data.id, parentId: data.parent_id, firstName: data.first_name } : null;
  }

  return { id: userId, email: profile.email, profile, student };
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

/** Portal pages and actions shared by parents and student accounts. */
export async function requirePortalUser(): Promise<PortalUser> {
  const user = await requireUser("/portail");
  if (user.profile.role === "admin") redirect("/admin");
  if (user.profile.role === "student") {
    // A student account whose link was removed in between: nothing to show, sign out.
    if (!user.student) redirect("/auth/deconnexion");
    return { ...user, familyParentId: user.student.parentId };
  }
  return { ...user, familyParentId: user.id };
}

/** Parent-only pages and actions (children's profiles, invitations, address, account). */
export async function requireParent(): Promise<PortalUser> {
  const user = await requirePortalUser();
  if (user.student) redirect("/portail");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser("/admin");
  if (user.profile.role !== "admin") redirect("/portail");
  return user;
}
