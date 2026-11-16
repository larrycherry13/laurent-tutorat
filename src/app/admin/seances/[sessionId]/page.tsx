import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { setPaymentStatus, setSessionStatus } from "@/actions/admin-sessions";
import { AdminCancelForm } from "@/components/admin/admin-cancel-form";
import { MeetingUrlForm } from "@/components/admin/meeting-url-form";
import { SessionReportForm } from "@/components/admin/session-report-form";
import { ActionButton } from "@/components/forms/action-button";
import { BackLink } from "@/components/layout/back-link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth/guards";
import {
  GRADE_LEVEL_LABELS,
  PAYMENT_STATUS_LABELS,
  SESSION_MODE_LABELS,
  formatSubjects,
  sessionStatusLabel,
} from "@/lib/catalog";
import { formatDateTime, formatDuration, formatTime, minutesBetween } from "@/lib/datetime";
import { formatCents } from "@/lib/money";
import { getAdminSession, getAppSettings } from "@/queries/admin";
import { sessionIdSchema } from "@/validations/booking";

export const metadata: Metadata = { title: "Séance" };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-base break-words whitespace-pre-line">{children}</dd>
    </div>
  );
}

export default async function AdminSessionPage({ params }: PageProps<"/admin/seances/[sessionId]">) {
  await requireAdmin();
  const { sessionId } = await params;
  const id = sessionIdSchema.safeParse(sessionId);
  if (!id.success) notFound();

  const [session, settings] = await Promise.all([getAdminSession(id.data), getAppSettings()]);
  if (!session) notFound();

  const student = session.students;
  const parent = student?.parent;
  const report = session.session_reports;
  const minutes = minutesBetween(session.starts_at, session.ends_at);
  const isCancelled = session.status === "cancelled";

  return (
    <div className="grid gap-6">
      <BackLink href="/admin/calendrier">Calendrier</BackLink>

      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight first-letter:uppercase">{formatDateTime(session.starts_at)}</h1>
        <p className="text-base text-muted-foreground">
          {formatTime(session.starts_at)} à {formatTime(session.ends_at)} · {formatDuration(minutes)} ·{" "}
          {SESSION_MODE_LABELS[session.mode]}
        </p>
        <p className="text-base font-medium">
          {sessionStatusLabel(session.status, session.cancellation_fee_cents)}
          {session.amount_due_cents > 0
            ? ` · ${formatCents(session.amount_due_cents)} · ${PAYMENT_STATUS_LABELS[session.payment_status]}`
            : ""}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Élève et parent</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4">
            <Row label="Élève">
              {student ? (
                <Link href={`/admin/eleves/${student.id}`} className="text-primary underline-offset-4 hover:underline">
                  {student.first_name} {student.last_name}
                </Link>
              ) : (
                "Élève"
              )}
              {student ? ` · ${GRADE_LEVEL_LABELS[student.grade_level]} · ${formatSubjects(student.subjects, student.math_track)}` : ""}
            </Row>
            {parent ? (
              <Row label="Parent">
                {parent.full_name || "Non précisé"} ·{" "}
                <a href={`mailto:${parent.email}`} className="text-primary underline-offset-4 hover:underline">
                  {parent.email}
                </a>
                {parent.phone ? (
                  <>
                    {" · "}
                    <a href={`tel:${parent.phone}`} className="text-primary underline-offset-4 hover:underline">
                      {parent.phone}
                    </a>
                  </>
                ) : null}
              </Row>
            ) : null}
            {session.mode === "in_person" && session.location ? (
              <Row label="Adresse">
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(session.location)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {session.location}
                </a>
                {session.travel_fee_cents > 0 ? ` · frais de déplacement ${formatCents(session.travel_fee_cents)} inclus` : ""}
              </Row>
            ) : null}
            {session.parent_message ? <Row label="Message du parent">{session.parent_message}</Row> : null}
            {session.cancellation_reason ? <Row label="Motif d'annulation">{session.cancellation_reason}</Row> : null}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Paiement et statut</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          {session.amount_due_cents > 0 ? (
            session.payment_status === "pending" ? (
              <ActionButton
                action={setPaymentStatus}
                fields={{ sessionId: session.id, paymentStatus: "paid" }}
                variant="default"
                pendingLabel="Enregistrement…"
              >
                Marquer payée ({formatCents(session.amount_due_cents)} reçus)
              </ActionButton>
            ) : (
              <ActionButton
                action={setPaymentStatus}
                fields={{ sessionId: session.id, paymentStatus: "pending" }}
                confirm="Remettre ce paiement en attente ?"
              >
                Annuler le paiement (remettre en attente)
              </ActionButton>
            )
          ) : (
            <p className="text-sm text-muted-foreground">Aucun montant dû pour cette séance.</p>
          )}

          {!isCancelled ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {session.status !== "completed" ? (
                <ActionButton action={setSessionStatus} fields={{ sessionId: session.id, status: "completed" }}>
                  Marquer terminée
                </ActionButton>
              ) : null}
              {session.status !== "no_show" ? (
                <ActionButton
                  action={setSessionStatus}
                  fields={{ sessionId: session.id, status: "no_show" }}
                  confirm="Marquer une absence ? Le montant complet reste dû."
                >
                  Marquer absence
                </ActionButton>
              ) : null}
              {session.status !== "booked" ? (
                <ActionButton action={setSessionStatus} fields={{ sessionId: session.id, status: "booked" }}>
                  Remettre à « réservée »
                </ActionButton>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {session.mode === "online" && !isCancelled ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Lien de la rencontre en ligne</CardTitle>
          </CardHeader>
          <CardContent>
            <MeetingUrlForm
              sessionId={session.id}
              meetingUrl={session.meeting_url}
              defaultUrl={settings?.online_meeting_url ?? null}
            />
          </CardContent>
        </Card>
      ) : null}

      {!isCancelled ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Notes de la rencontre</CardTitle>
          </CardHeader>
          <CardContent>
            <SessionReportForm sessionId={session.id} report={report} />
          </CardContent>
        </Card>
      ) : null}

      {session.status === "booked" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Annuler la séance</CardTitle>
          </CardHeader>
          <CardContent>
            <AdminCancelForm sessionId={session.id} />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
