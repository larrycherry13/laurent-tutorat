import "server-only";

import { createClient } from "@/lib/supabase/server";

// Admin reads: RLS (is_admin) grants access to every row.

/** One session with the child, the parent's contact details and the report. */
export async function getAdminSession(sessionId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    .select(
      "*, students(id, first_name, last_name, grade_level, math_track, subjects, parent:profiles(full_name, email, phone)), session_reports(*)",
    )
    .eq("id", sessionId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Sessions (and late-cancellation fees) still waiting for an Interac transfer, oldest first. */
export async function listUnpaidSessions() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    .select(
      "id, starts_at, ends_at, status, amount_due_cents, cancellation_fee_cents, students(id, first_name, last_name, parent:profiles(full_name, email))",
    )
    .eq("payment_status", "pending")
    .gt("amount_due_cents", 0)
    .order("starts_at")
    .limit(200);
  if (error) throw error;
  return data;
}

/** Recently paid sessions, newest payment first. */
export async function listRecentlyPaidSessions() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    .select("id, starts_at, paid_at, amount_due_cents, students(first_name, last_name)")
    .eq("payment_status", "paid")
    .order("paid_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  return data;
}

export async function getAppSettings() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("app_settings").select("*").maybeSingle();
  if (error) throw error;
  return data;
}

export async function listAvailability() {
  const supabase = await createClient();
  const [rules, blocks] = await Promise.all([
    supabase.from("availability_rules").select("*").order("weekday").order("start_time"),
    supabase
      .from("availability_blocks")
      .select("*")
      .gte("ends_at", new Date().toISOString())
      .order("starts_at"),
  ]);
  if (rules.error) throw rules.error;
  if (blocks.error) throw blocks.error;
  return { rules: rules.data, blocks: blocks.data };
}
