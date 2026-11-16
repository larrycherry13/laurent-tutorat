import type { Metadata } from "next";
import { CircleCheck, Video } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/layout/back-link";
import { CancelSessionButton } from "@/components/sessions/cancel-session-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/auth/guards";
import { sessionLateFeeCents } from "@/lib/booking";
import { PAYMENT_STATUS_LABELS, SESSION_MODE_LABELS, sessionStatusLabel } from "@/lib/catalog";
import { formatDateTime, formatDuration, formatTime, minutesBetween } from "@/lib/datetime";
import { formatCents } from "@/lib/money";
import { getBookingSettings } from "@/queries/booking";
import { getMySessionDetail } from "@/queries/parent-sessions";
import { sessionIdSchema } from "@/validations/booking";

export const metadata: Metadata = { title: "Séance" };

function ReportBlock({ title, text }: { title: string; text: string | null }) {
  if (!text) return null;
  return (
    <div className="grid gap-1">
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="text-base whitespace-pre-line">{text}</p>
    </div>
  );
}

export default async function ParentSessionPage({ params, searchParams }: PageProps<"/portail/seances/[sessionId]">) {
  const user = await requirePortalUser();
  const [{ sessionId }, { deplacee }] = await Promise.all([params, searchParams]);
  const id = sessionIdSchema.safeParse(sessionId);
  if (!id.success) notFound();

  // RLS: another family's session is invisible, hence a 404.
  const [session, settings] = await Promise.all([getMySessionDetail(id.data), getBookingSettings()]);
  if (!session) notFound();

  const nowMs = Date.parse(new Date().toISOString());
  const startsMs = Date.parse(session.starts_at);
  const windowHours = settings?.cancellation_window_hours ?? 24;
  const feePercent = settings?.late_cancellation_fee_percent ?? 50;
  const isUpcoming = session.status === "booked" && startsMs > nowMs;
  const isLate = startsMs < nowMs + windowHours * 3600000;
  const meetingUrl = session.meeting_url ?? settings?.online_meeting_url ?? null;
  const report = session.session_reports;

  return (
    <div className="grid gap-6">
      <BackLink href="/portail/seances">Mes séances</BackLink>

      {deplacee === "1" ? (
        <Alert className="border-success/30 bg-success/10 text-success" role="status">
          <CircleCheck aria-hidden />
          <AlertDescription className="text-success">La séance a été déplacée. Laurent en est avisé.</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight first-letter:uppercase">{formatDateTime(session.starts_at)}</h1>
        <p className="text-base text-muted-foreground">
          {session.students?.first_name} · {formatTime(session.starts_at)} à {formatTime(session.ends_at)} ·{" "}
          {formatDuration(minutesBetween(session.starts_at, session.ends_at))} · {SESSION_MODE_LABELS[session.mode]}
        </p>
        <p className="text-base font-medium">
          {sessionStatusLabel(session.status, session.cancellation_fee_cents)}
          {session.amount_due_cents > 0 && !user.student
            ? ` · ${formatCents(session.amount_due_cents)} · ${PAYMENT_STATUS_LABELS[session.payment_status]}`
            : ""}
        </p>
      </div>

      {isUpcoming ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{session.mode === "online" ? "Rejoindre la séance" : "Lieu"}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-base">
            {session.mode === "online" ? (
              meetingUrl ? (
                <Button asChild className="h-12 gap-2 text-base">
                  <a href={meetingUrl} target="_blank" rel="noopener noreferrer">
                    <Video className="size-5" aria-hidden />
                    Ouvrir le lien de la rencontre
                  </a>
                </Button>
              ) : (
                <p className="text-muted-foreground">Le lien de la rencontre vous sera envoyé avant la séance.</p>
              )
            ) : (
              <p>{session.location ?? settings?.in_person_address ?? "L'adresse vous sera confirmée par courriel."}</p>
            )}
          </CardContent>
        </Card>
      ) : null}

      {report?.published_at ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Compte-rendu de Laurent</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <ReportBlock title="Résumé" text={report.summary} />
            <ReportBlock title="Notions travaillées" text={report.topics_covered} />
            <ReportBlock title="Exercices à faire" text={report.homework} />
            <ReportBlock title="Prochaines étapes" text={report.next_steps} />
          </CardContent>
        </Card>
      ) : null}

      {isUpcoming ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Modifier</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            {!isLate ? (
              <Button asChild variant="outline" className="h-12 text-base">
                <Link href={`/portail/seances/${session.id}/deplacer`}>Déplacer la séance</Link>
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">
                Moins de {windowHours} h avant la séance : elle ne peut plus être déplacée en ligne.
              </p>
            )}
            <CancelSessionButton
              sessionId={session.id}
              label={formatDateTime(session.starts_at)}
              studentAccount={user.student !== null}
              lateFee={
                isLate && feePercent > 0
                  ? {
                      amount: formatCents(sessionLateFeeCents(session, feePercent)),
                      percent: feePercent,
                      interacEmail: settings?.interac_email ?? null,
                    }
                  : undefined
              }
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
