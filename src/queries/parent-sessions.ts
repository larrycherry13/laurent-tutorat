import "server-only";

import { createClient } from "@/lib/supabase/server";

// RLS: own sessions only; session_reports rows are visible to the parent only once published.

const LIST_COLUMNS =
  "id, starts_at, ends_at, mode, status, payment_status, amount_due_cents, cancellation_fee_cents, meeting_url, students(first_name), session_reports(id, published_at)" as const;

export async function listMySessions() {
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const [upcoming, past] = await Promise.all([
    supabase
      .from("sessions")
      .select(LIST_COLUMNS)
      .eq("status", "booked")
      .gte("starts_at", nowIso)
      .order("starts_at")
      .limit(50),
    supabase
      .from("sessions")
      .select(LIST_COLUMNS)
      .or(`starts_at.lt.${nowIso},status.neq.booked`)
      .order("starts_at", { ascending: false })
      .limit(50),
  ]);
  if (upcoming.error) throw upcoming.error;
  if (past.error) throw past.error;
  return { upcoming: upcoming.data, past: past.data };
}

export async function getMySessionDetail(sessionId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    .select("*, students(first_name), session_reports(summary, topics_covered, homework, next_steps, published_at)")
    .eq("id", sessionId)
    .maybeSingle();
  if (error) throw error;
  return data;
}
