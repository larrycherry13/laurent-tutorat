import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { BackLink } from "@/components/layout/back-link";
import { RescheduleForm } from "@/components/sessions/reschedule-form";
import { requirePortalUser } from "@/lib/auth/guards";
import { buildStartDays } from "@/lib/booking-days";
import { formatDateTime, formatDuration, minutesBetween } from "@/lib/datetime";
import { getAvailableStarts, getBookingSettings } from "@/queries/booking";
import { getMySessionDetail } from "@/queries/parent-sessions";
import { sessionIdSchema } from "@/validations/booking";

export const metadata: Metadata = { title: "Déplacer la séance" };

export default async function RescheduleSessionPage({ params }: PageProps<"/portail/seances/[sessionId]/deplacer">) {
  await requirePortalUser();
  const { sessionId } = await params;
  const id = sessionIdSchema.safeParse(sessionId);
  if (!id.success) notFound();

  const [session, settings] = await Promise.all([getMySessionDetail(id.data), getBookingSettings()]);
  if (!session || !settings) notFound();

  const nowMs = Date.parse(new Date().toISOString());
  const tooLate = Date.parse(session.starts_at) < nowMs + settings.cancellation_window_hours * 3600000;
  if (session.status !== "booked" || tooLate) redirect(`/portail/seances/${session.id}`);

  const minutes = minutesBetween(session.starts_at, session.ends_at);
  const starts = await getAvailableStarts(settings.booking_horizon_days, session.id);
  const days = buildStartDays(starts);

  return (
    <div className="grid gap-4">
      <BackLink href={`/portail/seances/${session.id}`}>Retour à la séance</BackLink>
      <h1 className="text-2xl font-semibold tracking-tight">Déplacer la séance</h1>
      <p className="text-base text-muted-foreground">
        Actuellement : <span className="first-letter:uppercase">{formatDateTime(session.starts_at)}</span> (
        {formatDuration(minutes)}, {session.students?.first_name}). La durée reste la même. Maximum{" "}
        {formatDuration(settings.daily_limit_minutes)} par jour.
      </p>
      <RescheduleForm
        sessionId={session.id}
        currentStart={session.starts_at}
        durationMinutes={minutes}
        mode={session.mode}
        days={days}
      />
    </div>
  );
}
