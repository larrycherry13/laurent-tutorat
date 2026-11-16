import "server-only";

import { createClient } from "@/lib/supabase/server";

// Every query uses the session-bound server client: RLS limits parents to their
// own children and lets the admin read everything.

const SUMMARY_COLUMNS = "id, first_name, last_name, grade_level, math_track, subjects" as const;

/** Active children of the signed-in parent. */
export async function listMyStudents() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("students")
    .select(SUMMARY_COLUMNS)
    .is("archived_at", null)
    .order("first_name");
  if (error) throw error;
  return data;
}

/** One active child of the signed-in parent, or null (other parents' rows are invisible through RLS). */
export async function getMyStudent(studentId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("students")
    .select("*")
    .eq("id", studentId)
    .is("archived_at", null)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Keeps letters, digits, spaces, apostrophes and hyphens: safe inside a PostgREST or() filter. */
function searchTerms(search: string): string[] {
  return search
    .slice(0, 80)
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4);
}

/** Admin: every active student with the parent's name, optionally filtered by student name. */
/** Latest invitation of a child still waiting to be accepted (RLS: the parent's own children). */
export async function getPendingStudentInvite(studentId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("student_invites")
    .select("created_at, expires_at")
    .eq("student_id", studentId)
    .is("accepted_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? { createdAt: data.created_at, expired: Date.parse(data.expires_at) <= Date.now() } : null;
}

export async function listAllStudents(search: string) {
  const supabase = await createClient();
  let query = supabase
    .from("students")
    .select(`${SUMMARY_COLUMNS}, parent:profiles(full_name)`)
    .is("archived_at", null);

  // Each word must match the first or last name ("emma trem" finds Emma Tremblay).
  for (const term of searchTerms(search)) {
    query = query.or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%`);
  }

  const { data, error } = await query.order("last_name").order("first_name").limit(200);
  if (error) throw error;
  return data;
}

/** Admin: full student record, parent contact details and the 10 most recent sessions. */
export async function getStudentDetail(studentId: string) {
  const supabase = await createClient();
  const [studentResult, sessionsResult] = await Promise.all([
    supabase
      .from("students")
      .select("*, parent:profiles(full_name, email, phone, referral_source)")
      .eq("id", studentId)
      .maybeSingle(),
    supabase
      .from("sessions")
      .select("id, starts_at, ends_at, mode, status, payment_status, price_cents, amount_due_cents, cancellation_fee_cents")
      .eq("student_id", studentId)
      .order("starts_at", { ascending: false })
      .limit(10),
  ]);
  if (studentResult.error) throw studentResult.error;
  if (sessionsResult.error) throw sessionsResult.error;
  if (!studentResult.data) return null;
  return { student: studentResult.data, sessions: sessionsResult.data };
}
