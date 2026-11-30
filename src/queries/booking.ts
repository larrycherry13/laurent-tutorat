import "server-only";

import { MAX_SESSION_MINUTES, MIN_SESSION_MINUTES, SESSION_MINUTES_STEP, type StartOption } from "@/lib/booking";
import { addDaysToDateKey, minutesBetween, toLocalDateKey } from "@/lib/datetime";
import { getGoogleBusyIntervals, overlapsBusy } from "@/lib/google/calendar";
import { createClient } from "@/lib/supabase/server";

/** Public booking settings (hourly price, Interac address, delays). Null until app_settings is seeded. */
export async function getBookingSettings() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select("interac_email, session_price_cents, in_person_address, travel_fee_cents, in_person_postal_prefixes, booking_horizon_days, cancellation_window_hours, travel_buffer_minutes, daily_limit_minutes, late_cancellation_fee_percent, booking_min_notice_hours, online_meeting_url")
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Bookable starts from today through the booking horizon, with the longest session that fits
 * at each one, per mode. get_available_starts only exposes times and lengths: never who booked
 * what. ignoreSessionId (the parent's own session being moved) may overlap its own old time.
 */
export async function getAvailableStarts(horizonDays: number, ignoreSessionId?: string): Promise<StartOption[]> {
  const supabase = await createClient();
  const today = toLocalDateKey(new Date());
  const { data, error } = await supabase.rpc("get_available_starts", {
    p_from: today,
    p_to: addDaysToDateKey(today, horizonDays),
    p_ignore_session: ignoreSessionId ?? null,
  });
  if (error) throw error;
  if (data.length === 0) return [];

  const options = data.map((row) => ({
    start: row.slot_start,
    maxOnline: row.max_minutes_online,
    maxInPerson: row.max_minutes_in_person,
  }));

  // Shorten what the tutor's Google Calendar makes impossible (personal appointments).
  // Without a connected agenda (or if Google is unreachable), the database availability is shown as is.
  const lastEnd = Date.parse(options[options.length - 1].start) + MAX_SESSION_MINUTES * 60000;
  const busy = await getGoogleBusyIntervals(options[0].start, new Date(lastEnd).toISOString());
  if (!busy || busy.length === 0) return options;

  const fit = (startMs: number, max: number) => {
    let minutes = max;
    while (minutes >= MIN_SESSION_MINUTES && overlapsBusy(startMs, startMs + minutes * 60000, busy)) {
      minutes -= SESSION_MINUTES_STEP;
    }
    return minutes >= MIN_SESSION_MINUTES ? minutes : 0;
  };
  return options
    .map((option) => {
      const at = Date.parse(option.start);
      return { ...option, maxOnline: fit(at, option.maxOnline), maxInPerson: fit(at, option.maxInPerson) };
    })
    .filter((option) => option.maxOnline > 0 || option.maxInPerson > 0);
}

/** The family's parent (self, or the parent of a student account): contact and address. */
export async function getMyFamily() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_family");
  if (error) throw error;
  return data[0] ?? null;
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
    .select("id, starts_at, ends_at, mode, status, price_cents, travel_fee_cents, location, payment_status, students(first_name)")
    .in("id", sessionIds)
    .order("starts_at");
  if (error) throw error;
  return data;
}
