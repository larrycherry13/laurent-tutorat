import "server-only";

import { addDaysToDateKey, minutesBetween, toLocalDateKey } from "@/lib/datetime";
import { createClient } from "@/lib/supabase/server";

/** Public booking settings (hourly price, Interac address, delays). Null until app_settings is seeded. */
export async function getBookingSettings() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select("interac_email, session_price_cents, in_person_address, booking_horizon_days, cancellation_window_hours, slot_step_minutes, daily_limit_minutes, late_cancellation_fee_percent, booking_min_notice_hours, online_meeting_url")
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Free 30-minute cells from today through the booking horizon.
 * get_available_slots only exposes times and allowed modes: never who booked what.
 */
export async function getAvailableSlots(horizonDays: number) {
  const supabase = await createClient();
  const today = toLocalDateKey(new Date());
  const { data, error } = await supabase.rpc("get_available_slots", {
    p_from: today,
    p_to: addDaysToDateKey(today, horizonDays),
  });
  if (error) throw error;
  return data;
}

/**
 * Minutes already booked by the signed-in parent (RLS: own sessions only), per local day,
 * from today on. Feeds the daily limit shown in the booking grid; book_sessions enforces it.
 */
export async function getMyBookedMinutesByDay(): Promise<Record<string, number>> {
  const supabase = await createClient();
  const today = toLocalDateKey(new Date());
  const { data, error } = await supabase
    .from("sessions")
    .select("starts_at, ends_at")
    .neq("status", "cancelled")
    .gte("starts_at", `${addDaysToDateKey(today, -1)}T00:00:00Z`);
  if (error) throw error;

  const byDay: Record<string, number> = {};
  for (const session of data) {
    const key = toLocalDateKey(session.starts_at);
    byDay[key] = (byDay[key] ?? 0) + minutesBetween(session.starts_at, session.ends_at);
  }
  return byDay;
}

/** Sessions of the signed-in parent (RLS) by id, with the child's first name, in time order. */
export async function getMySessions(sessionIds: string[]) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    .select("id, starts_at, ends_at, mode, status, price_cents, payment_status, students(first_name)")
    .in("id", sessionIds)
    .order("starts_at");
  if (error) throw error;
  return data;
}
