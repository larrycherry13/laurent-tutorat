import { timingSafeEqual } from "node:crypto";

import { NextResponse, type NextRequest } from "next/server";

import { sendSessionReminder } from "@/emails/session-reminder";
import { addDaysToDateKey, toLocalDateKey } from "@/lib/datetime";
import { getCronSecret } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

// Daily job (vercel.json): emails a reminder for every session booked for tomorrow (local day).
// Triggered by Vercel Cron, not by a user: the service-role client is appropriate here.
export const dynamic = "force-dynamic";

function isAuthorized(request: NextRequest): boolean {
  const secret = getCronSecret();
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();
  const tomorrowKey = addDaysToDateKey(toLocalDateKey(new Date()), 1);

  const [sessionsResult, settingsResult] = await Promise.all([
    supabase
      .from("sessions")
      .select("id, starts_at, ends_at, mode, meeting_url, location, students(first_name, email, parent:profiles(full_name, email))")
      .eq("status", "booked")
      .is("reminder_sent_at", null)
      .gte("starts_at", `${addDaysToDateKey(tomorrowKey, -1)}T00:00:00Z`)
      .lt("starts_at", `${addDaysToDateKey(tomorrowKey, 2)}T00:00:00Z`),
    supabase.from("app_settings").select("online_meeting_url, in_person_address").maybeSingle(),
  ]);

  if (sessionsResult.error) {
    console.error("[cron:rappels] query failed", sessionsResult.error);
    return NextResponse.json({ error: "query_failed" }, { status: 500 });
  }

  const settings = settingsResult.data;
  const due = sessionsResult.data.filter((s) => toLocalDateKey(s.starts_at) === tomorrowKey);
  let sent = 0;

  for (const session of due) {
    const parent = session.students?.parent;
    if (!parent?.email) continue;

    const ok = await sendSessionReminder({
      sessionId: session.id,
      parentEmail: parent.email,
      studentEmail: session.students?.email ?? null,
      parentFirstName: parent.full_name.split(" ")[0] || "bonjour",
      studentFirstName: session.students?.first_name ?? "",
      startsAt: session.starts_at,
      endsAt: session.ends_at,
      mode: session.mode,
      meetingUrl: session.meeting_url ?? settings?.online_meeting_url ?? null,
      address: session.location ?? settings?.in_person_address ?? null,
    });

    if (ok) {
      sent += 1;
      await supabase.from("sessions").update({ reminder_sent_at: new Date().toISOString() }).eq("id", session.id);
    }
  }

  return NextResponse.json({ date: tomorrowKey, due: due.length, sent });
}
