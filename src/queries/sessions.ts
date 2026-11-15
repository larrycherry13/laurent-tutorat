import "server-only";

import { addDaysToDateKey, toLocalDateKey } from "@/lib/datetime";
import { createClient } from "@/lib/supabase/server";

/**
 * Non-cancelled sessions whose local (America/Toronto) day is in [fromKey, toKey] (inclusive).
 * RLS: a parent gets their own sessions, the admin gets everyone's.
 * Queries a slightly wider UTC window, then filters by local day, so no offset arithmetic is needed.
 */
export async function listSessionsInRange(fromKey: string, toKey: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    .select("id, starts_at, ends_at, mode, status, payment_status, students(id, first_name, last_name)")
    .neq("status", "cancelled")
    .gte("starts_at", `${addDaysToDateKey(fromKey, -1)}T00:00:00Z`)
    .lt("starts_at", `${addDaysToDateKey(toKey, 2)}T00:00:00Z`)
    .order("starts_at");
  if (error) throw error;

  return data.filter((session) => {
    const key = toLocalDateKey(session.starts_at);
    return key >= fromKey && key <= toKey;
  });
}

/** Admin week view: the 7 days starting at mondayKey. */
export function listWeekSessions(mondayKey: string) {
  return listSessionsInRange(mondayKey, addDaysToDateKey(mondayKey, 6));
}
