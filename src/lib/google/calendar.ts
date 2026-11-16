import "server-only";

import { SESSION_MODE_LABELS } from "@/lib/catalog";
import { APP_TIME_ZONE, formatDuration, minutesBetween } from "@/lib/datetime";
import { publicEnv } from "@/lib/env";
import { refreshAccessToken } from "@/lib/google/oauth";
import { createAdminClient } from "@/lib/supabase/admin";

// Tutor's Google Calendar: push sessions as events, read busy times.
//
// The refresh token lives in public.google_integration, readable by the service role only.
// This module is the single place that reads it. It runs on the server, as a side effect of
// actions already authorized under RLS (booking, cancelling…) or from admin-only routes, and it
// never returns the token. Every function fails soft: Google trouble never breaks the site.

type Integration = { refreshToken: string; calendarId: string };

let cachedAccess: { token: string; expiresAt: number; refreshToken: string } | null = null;

async function loadIntegration(): Promise<Integration | null> {
  const { data, error } = await createAdminClient()
    .from("google_integration")
    .select("refresh_token, calendar_id")
    .maybeSingle();
  if (error || !data) return null;
  return { refreshToken: data.refresh_token, calendarId: data.calendar_id };
}

async function getAccess(): Promise<{ token: string; calendarId: string } | null> {
  const integration = await loadIntegration();
  if (!integration) return null;

  if (cachedAccess && cachedAccess.refreshToken === integration.refreshToken && cachedAccess.expiresAt > Date.now() + 60_000) {
    return { token: cachedAccess.token, calendarId: integration.calendarId };
  }

  const result = await refreshAccessToken(integration.refreshToken);
  if ("error" in result) {
    console.error("[google] token refresh failed:", result.error);
    return null;
  }
  cachedAccess = {
    token: result.access_token,
    expiresAt: Date.now() + result.expires_in * 1000,
    refreshToken: integration.refreshToken,
  };
  return { token: result.access_token, calendarId: integration.calendarId };
}

async function googleFetch(token: string, path: string, init?: RequestInit): Promise<Response> {
  return fetch(`https://www.googleapis.com/calendar/v3${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  });
}

/** Deterministic event id (Google allows [a-v0-9]{5,1024}; a UUID without dashes is hex). */
export function eventIdForSession(sessionId: string): string {
  return `lt${sessionId.replace(/-/g, "").toLowerCase()}`;
}

/**
 * Creates, updates or removes the Google event of one session, from the session's current state.
 * Idempotent: safe to call after any change.
 */
export async function syncSessionToGoogle(sessionId: string): Promise<void> {
  try {
    const access = await getAccess();
    if (!access) return;
    const calendar = encodeURIComponent(access.calendarId);
    const eventId = eventIdForSession(sessionId);

    const supabase = createAdminClient();
    const [{ data: session }, { data: settings }] = await Promise.all([
      supabase
        .from("sessions")
        .select(
          "id, starts_at, ends_at, mode, status, meeting_url, location, travel_fee_cents, parent_message, students(first_name, last_name, parent:profiles(full_name, email, phone))",
        )
        .eq("id", sessionId)
        .maybeSingle(),
      supabase.from("app_settings").select("online_meeting_url, in_person_address").maybeSingle(),
    ]);
    if (!session) return;

    if (session.status === "cancelled") {
      const response = await googleFetch(access.token, `/calendars/${calendar}/events/${eventId}`, { method: "DELETE" });
      if (!response.ok && response.status !== 404 && response.status !== 410) {
        console.error("[google] delete event failed", response.status, await response.text());
      }
      return;
    }

    const student = session.students;
    const parent = student?.parent;
    const studentName = student ? `${student.first_name} ${student.last_name}` : "Élève";
    const meetingUrl = session.meeting_url ?? settings?.online_meeting_url ?? null;
    const duration = formatDuration(minutesBetween(session.starts_at, session.ends_at));

    const description = [
      `${SESSION_MODE_LABELS[session.mode]} · ${duration}`,
      session.mode === "online" && meetingUrl ? `Lien : ${meetingUrl}` : null,
      parent ? `Parent : ${parent.full_name || "—"} · ${parent.email}${parent.phone ? ` · ${parent.phone}` : ""}` : null,
      session.parent_message ? `Message du parent : ${session.parent_message}` : null,
      `Fiche : ${publicEnv.NEXT_PUBLIC_SITE_URL}/admin/seances/${session.id}`,
    ]
      .filter(Boolean)
      .join("\n");

    const body = {
      summary: `Tutorat · ${studentName}`,
      description,
      location: session.mode === "online" ? (meetingUrl ?? undefined) : (session.location ?? settings?.in_person_address ?? undefined),
      start: { dateTime: session.starts_at, timeZone: APP_TIME_ZONE },
      end: { dateTime: session.ends_at, timeZone: APP_TIME_ZONE },
      status: "confirmed",
      reminders: { useDefault: true },
    };

    // PATCH also revives an event previously deleted (Google keeps it as "cancelled").
    let response = await googleFetch(access.token, `/calendars/${calendar}/events/${eventId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
    if (response.status === 404) {
      response = await googleFetch(access.token, `/calendars/${calendar}/events`, {
        method: "POST",
        body: JSON.stringify({ id: eventId, ...body }),
      });
    }
    if (!response.ok) console.error("[google] upsert event failed", response.status, await response.text());
  } catch (error) {
    console.error("[google] sync failed", error);
  }
}

export async function syncSessionsToGoogle(sessionIds: string[]): Promise<void> {
  for (const id of sessionIds) await syncSessionToGoogle(id);
}

export type BusyInterval = { start: number; end: number };

/**
 * Busy intervals of the tutor's calendar between two instants, or null when the agenda is not
 * connected or Google is unreachable (callers then show the database availability unchanged).
 * The site's own session events are included, which is harmless: those times are already booked.
 */
export async function getGoogleBusyIntervals(fromIso: string, toIso: string): Promise<BusyInterval[] | null> {
  try {
    const access = await getAccess();
    if (!access) return null;

    // Queried in 30-day windows so a long booking horizon never exceeds Google's range limits.
    const WINDOW_MS = 30 * 24 * 3600 * 1000;
    const endMs = Date.parse(toIso);
    const intervals: BusyInterval[] = [];
    for (let startMs = Date.parse(fromIso); startMs < endMs; startMs += WINDOW_MS) {
      const response = await googleFetch(access.token, "/freeBusy", {
        method: "POST",
        body: JSON.stringify({
          timeMin: new Date(startMs).toISOString(),
          timeMax: new Date(Math.min(startMs + WINDOW_MS, endMs)).toISOString(),
          timeZone: APP_TIME_ZONE,
          items: [{ id: access.calendarId }],
        }),
      });
      if (!response.ok) {
        console.error("[google] freeBusy failed", response.status, await response.text());
        return null;
      }
      const json = (await response.json()) as { calendars?: Record<string, { busy?: { start: string; end: string }[] }> };
      for (const b of Object.values(json.calendars ?? {})[0]?.busy ?? []) {
        intervals.push({ start: Date.parse(b.start), end: Date.parse(b.end) });
      }
    }
    return intervals;
  } catch (error) {
    console.error("[google] freeBusy error", error);
    return null;
  }
}

export function overlapsBusy(startMs: number, endMs: number, busy: readonly BusyInterval[]): boolean {
  return busy.some((b) => b.start < endMs && b.end > startMs);
}
