import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { BackLink } from "@/components/layout/back-link";
import { RescheduleForm } from "@/components/sessions/reschedule-form";
import { requireParent } from "@/lib/auth/guards";
import { buildBookingDays } from "@/lib/booking-grid";
import { formatDateTime, formatDuration, minutesBetween } from "@/lib/datetime";
import { getAvailableSlots, getBookingSettings } from "@/queries/booking";
import { getMySessionDetail } from "@/queries/parent-sessions";
import { sessionIdSchema } from "@/validations/booking";

export const metadata: Metadata = { title: "Déplacer la séance" };

export default async function RescheduleSessionPage({ params }: PageProps<"/portail/seances/[sessionId]/deplacer">) {
  await requireParent();
  const { sessionId } = await params;
  const id = sessionIdSchema.safeParse(sessionId);
  if (!id.success) notFound();

  const [session, settings] = await Promise.all([getMySessionDetail(id.data), getBookingSettings()]);
  if (!session || !settings) notFound();

  const nowMs = Date.parse(new Date().toISOString());
  const tooLate = Date.parse(session.starts_at) < nowMs + settings.cancellation_window_hours * 3600000;
  if (session.status !== "booked" || tooLate) redirect(`/portail/seances/${session.id}`);

  const minutes = minutesBetween(session.starts_at, session.ends_at);
  const slots = await getAvailableSlots(settings.booking_horizon_days);
  const days = buildBookingDays(slots, settings.slot_step_minutes);

  return (
    <div className="grid gap-4">
      <BackLink href={`/portail/seances/${session.id}`}>Retour à la séance</BackLink>
      <h1 className="text-2xl font-semibold tracking-tight">Déplacer la séance</h1>
      <p className="text-base text-muted-foreground">
        Actuellement : <span className="first-letter:uppercase">{formatDateTime(session.starts_at)}</span> (
        {formatDuration(minutes)}, {session.students?.first_name}). La durée reste la même. Maximum{" "}
        {formatDuration(settings.daily_limit_minutes)} par jour.
      </p>
      {days.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-base text-muted-foreground">
          Aucune autre plage n&apos;est libre pour le moment.
        </p>
      ) : (
        <RescheduleForm
          sessionId={session.id}
          durationMinutes={minutes}
          stepMinutes={settings.slot_step_minutes}
          days={days}
        />
      )}
    </div>
  );
}
