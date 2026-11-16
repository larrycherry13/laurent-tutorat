import type { Metadata } from "next";
import { CalendarDays, CalendarPlus, CalendarRange, ChevronRight, CircleCheck, GraduationCap, Wallet } from "lucide-react";
import Link from "next/link";

import { CancelSessionButton } from "@/components/sessions/cancel-session-button";
import { AddStudentLink } from "@/components/students/add-student-link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/auth/guards";
import { sessionLateFeeCents } from "@/lib/booking";
import { EXAM_KIND_LABELS, SESSION_MODE_LABELS } from "@/lib/catalog";
import { addDaysToDateKey, formatDateKey, formatDateTime, formatDuration, minutesBetween, toLocalDateKey } from "@/lib/datetime";
import { formatCents } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { listExamsBetween } from "@/queries/exams";

export const metadata: Metadata = { title: "Mon portail" };

export default async function ParentHomePage({ searchParams }: PageProps<"/portail">) {
  const user = await requirePortalUser();
  const { annulation, bienvenue } = await searchParams;
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const todayKey = toLocalDateKey(nowIso);

  // RLS restricts every query below to this parent's own rows.
  const [studentsResult, upcomingResult, unpaidResult, settingsResult, upcomingExams] = await Promise.all([
    supabase.from("students").select("id, first_name").is("archived_at", null).order("first_name"),
    supabase
      .from("sessions")
      .select("id, starts_at, ends_at, mode, price_cents, travel_fee_cents, students(first_name)")
      .eq("status", "booked")
      .gte("starts_at", nowIso)
      .order("starts_at")
      .limit(10),
    supabase.from("sessions").select("amount_due_cents, status").eq("payment_status", "pending").gt("amount_due_cents", 0),
    supabase.from("app_settings").select("interac_email, cancellation_window_hours, late_cancellation_fee_percent").maybeSingle(),
    listExamsBetween(todayKey, addDaysToDateKey(todayKey, 60)),
  ]);

  const students = studentsResult.data ?? [];
  const upcoming = upcomingResult.data ?? [];
  const unpaidRows = unpaidResult.data ?? [];
  const unpaidTotal = unpaidRows.reduce((sum, row) => sum + row.amount_due_cents, 0);
  const lateFeesTotal = unpaidRows
    .filter((row) => row.status === "cancelled")
    .reduce((sum, row) => sum + row.amount_due_cents, 0);
  const firstName = user.profile.full_name.split(" ")[0] || "bonjour";
  const windowHours = settingsResult.data?.cancellation_window_hours ?? 24;
  const feePercent = settingsResult.data?.late_cancellation_fee_percent ?? 50;
  const interacEmail = settingsResult.data?.interac_email ?? null;
  // Same rule as cancel_session: free until windowHours before the start, then a fee applies.
  const cancelDeadlineMs = Date.parse(nowIso) + windowHours * 3600000;

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Bonjour {firstName} 👋</h1>

      {bienvenue === "1" && user.student ? (
        <Alert className="border-success/30 bg-success/10 text-success" role="status">
          <CircleCheck aria-hidden />
          <AlertDescription className="text-success">
            Votre accès est activé ! Vous pouvez maintenant réserver vos séances et déposer vos documents. Votre parent
            reçoit toujours les confirmations.
          </AlertDescription>
        </Alert>
      ) : null}

      {annulation === "ok" || annulation === "tardive" ? (
        <Alert className="border-success/30 bg-success/10 text-success" role="status">
          <CircleCheck aria-hidden />
          <AlertDescription className="text-success">
            {annulation === "tardive"
              ? "La séance a été annulée. Les frais d'annulation tardive sont ajoutés au paiement en attente ci-dessous."
              : "La séance a été annulée et la plage est de nouveau libre."}
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <CalendarDays className="size-5 text-primary" aria-hidden />
            Prochaines séances
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {upcoming.length === 0 ? (
            <p className="text-base text-muted-foreground">Aucune séance à venir pour le moment.</p>
          ) : (
            <ul className="grid gap-3">
              {upcoming.map((session) => (
                <li key={session.id} className="grid gap-3 rounded-lg border p-4">
                  <Link href={`/portail/seances/${session.id}`} className="group grid">
                    <p className="text-base font-medium group-hover:underline first-letter:uppercase">
                      {formatDateTime(session.starts_at)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {session.students?.first_name} ·{" "}
                      {formatDuration(minutesBetween(session.starts_at, session.ends_at))} ·{" "}
                      {SESSION_MODE_LABELS[session.mode]}
                    </p>
                    <span className="text-sm font-medium text-primary">Détails, lien et déplacement →</span>
                  </Link>
                  <CancelSessionButton
                    sessionId={session.id}
                    label={formatDateTime(session.starts_at)}
                    studentAccount={user.student !== null}
                    lateFee={
                      Date.parse(session.starts_at) < cancelDeadlineMs && feePercent > 0
                        ? {
                            amount: formatCents(sessionLateFeeCents(session, feePercent)),
                            percent: feePercent,
                            interacEmail,
                          }
                        : undefined
                    }
                  />
                </li>
              ))}
            </ul>
          )}
          {students.length > 0 ? (
            <Button asChild className="h-12 w-full gap-2 text-base">
              <Link href="/portail/reserver">
                <CalendarPlus className="size-5" aria-hidden />
                Réserver une séance
              </Link>
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">Ajoutez le profil de votre enfant pour réserver une séance.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <CalendarRange className="size-5 text-primary" aria-hidden />
            Examens à venir
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {upcomingExams.length === 0 ? (
            <p className="text-base text-muted-foreground">
              {user.student
                ? "Notez vos examens dans le calendrier : je pourrai mieux préparer les séances."
                : "Notez les examens de votre enfant dans le calendrier : je pourrai mieux préparer les séances."}
            </p>
          ) : (
            <ul className="grid gap-2">
              {upcomingExams.slice(0, 3).map((exam) => (
                <li key={exam.id}>
                  <Link
                    href={`/portail/calendrier/examens/${exam.id}`}
                    className="grid gap-0.5 rounded-lg border p-3 hover:bg-accent"
                  >
                    <span className="text-base font-medium first-letter:uppercase">{formatDateKey(exam.exam_date)}</span>
                    <span className="text-sm text-muted-foreground">
                      {EXAM_KIND_LABELS[exam.kind]} : {exam.title} · {exam.students?.first_name}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Button asChild variant="outline" className="h-12 w-full gap-2 text-base">
            <Link href="/portail/calendrier">
              <CalendarRange className="size-5" aria-hidden />
              Ouvrir le calendrier
            </Link>
          </Button>
        </CardContent>
      </Card>

      {user.student ? null : (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <GraduationCap className="size-5 text-primary" aria-hidden />
            Mes enfants
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {students.length === 0 ? (
            <p className="text-base text-muted-foreground">
              Aucun profil d&apos;élève pour l&apos;instant. Ajoutez votre enfant pour pouvoir réserver une séance.
            </p>
          ) : (
            <ul className="grid gap-2">
              {students.map((student) => (
                <li key={student.id}>
                  <Link
                    href={`/portail/eleves/${student.id}`}
                    className="flex h-12 items-center justify-between rounded-lg border px-4 text-base hover:bg-accent"
                  >
                    <span className="truncate">{student.first_name}</span>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <AddStudentLink />
        </CardContent>
      </Card>
      )}

      {unpaidTotal > 0 && !user.student ? (
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Wallet className="size-5 text-primary" aria-hidden />
              Paiement en attente
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-base">
            <p>
              Montant à payer : <strong>{formatCents(unpaidTotal)}</strong>
            </p>
            {lateFeesTotal > 0 ? (
              <p className="text-sm text-muted-foreground">
                Dont {formatCents(lateFeesTotal)} de frais d&apos;annulation tardive.
              </p>
            ) : null}
            {settingsResult.data?.interac_email ? (
              <p>
                Virement Interac à : <strong className="break-all">{settingsResult.data.interac_email}</strong>
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
