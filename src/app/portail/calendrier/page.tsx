import type { Metadata } from "next";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";

import { MonthCalendar, type MonthCell } from "@/components/calendar/month-calendar";
import { AddStudentLink } from "@/components/students/add-student-link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/auth/guards";
import { EXAM_KIND_LABELS, SESSION_MODE_LABELS, SUBJECT_LABELS } from "@/lib/catalog";
import {
  addDaysToDateKey,
  addMonthsToMonthKey,
  formatDateKey,
  formatDuration,
  formatLocalTime,
  formatMonthYear,
  formatTime,
  localMinutesOfDay,
  minutesBetween,
  monthGridDateKeys,
  monthKeyOf,
  toLocalDateKey,
} from "@/lib/datetime";
import { listExamsBetween } from "@/queries/exams";
import { listSessionsInRange } from "@/queries/sessions";
import { listMyStudents } from "@/queries/students";
import { dateKeySchema } from "@/validations/exams";

export const metadata: Metadata = { title: "Calendrier" };

const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
const UPCOMING_DAYS = 60;

type Exam = Awaited<ReturnType<typeof listExamsBetween>>[number];
type Session = Awaited<ReturnType<typeof listSessionsInRange>>[number];

/** 990 → « 16:30 » (sortable). */
function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function calendarHref(monthKey: string, dayKey?: string) {
  return `/portail/calendrier?mois=${monthKey}${dayKey ? `&jour=${dayKey}` : ""}`;
}

function examLine(exam: Exam): string {
  return [
    exam.students?.first_name,
    exam.subject ? SUBJECT_LABELS[exam.subject] : null,
    exam.start_time ? formatLocalTime(exam.start_time) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function ExamItem({ exam, showDate }: { exam: Exam; showDate?: boolean }) {
  return (
    <Link
      href={`/portail/calendrier/examens/${exam.id}`}
      className="grid gap-0.5 rounded-lg border border-amber-300 bg-amber-50 p-3 hover:brightness-95 dark:border-amber-700 dark:bg-amber-950/40"
    >
      {showDate ? <span className="text-sm font-medium first-letter:uppercase">{formatDateKey(exam.exam_date)}</span> : null}
      <span className="text-base font-semibold">
        {EXAM_KIND_LABELS[exam.kind]} : {exam.title}
      </span>
      <span className="text-sm text-muted-foreground">{examLine(exam)}</span>
    </Link>
  );
}

function SessionItem({ session, showDate }: { session: Session; showDate?: boolean }) {
  return (
    <div className="grid gap-0.5 rounded-lg border border-primary/30 bg-primary/5 p-3">
      {showDate ? (
        <span className="text-sm font-medium first-letter:uppercase">{formatDateKey(toLocalDateKey(session.starts_at))}</span>
      ) : null}
      <span className="text-base font-semibold tabular-nums">
        Séance · {formatTime(session.starts_at)} à {formatTime(session.ends_at)}
      </span>
      <span className="text-sm text-muted-foreground">
        {session.students?.first_name} · {formatDuration(minutesBetween(session.starts_at, session.ends_at))} ·{" "}
        {SESSION_MODE_LABELS[session.mode]}
      </span>
    </div>
  );
}

export default async function ParentCalendarPage({ searchParams }: PageProps<"/portail/calendrier">) {
  await requirePortalUser();
  const { mois, jour } = await searchParams;

  const todayKey = toLocalDateKey(new Date());
  const selectedParam = dateKeySchema.safeParse(typeof jour === "string" ? jour : "");
  const monthKey =
    typeof mois === "string" && MONTH_KEY.test(mois)
      ? mois
      : selectedParam.success
        ? monthKeyOf(selectedParam.data)
        : monthKeyOf(todayKey);
  const selectedKey = selectedParam.success
    ? selectedParam.data
    : monthKeyOf(todayKey) === monthKey
      ? todayKey
      : `${monthKey}-01`;

  const gridKeys = monthGridDateKeys(monthKey);
  const upcomingEnd = addDaysToDateKey(todayKey, UPCOMING_DAYS);

  const [students, monthSessions, monthExams, nextSessions, nextExams] = await Promise.all([
    listMyStudents(),
    listSessionsInRange(gridKeys[0], gridKeys[gridKeys.length - 1]),
    listExamsBetween(gridKeys[0], gridKeys[gridKeys.length - 1]),
    listSessionsInRange(todayKey, upcomingEnd),
    listExamsBetween(todayKey, upcomingEnd),
  ]);

  const sessionsByDay = new Map<string, Session[]>();
  for (const session of monthSessions) {
    const key = toLocalDateKey(session.starts_at);
    sessionsByDay.set(key, [...(sessionsByDay.get(key) ?? []), session]);
  }
  const examsByDay = new Map<string, Exam[]>();
  for (const exam of monthExams) {
    examsByDay.set(exam.exam_date, [...(examsByDay.get(exam.exam_date) ?? []), exam]);
  }

  const cells: MonthCell[] = gridKeys.map((dateKey) => ({
    dateKey,
    dayNumber: Number(dateKey.slice(8)),
    inMonth: monthKeyOf(dateKey) === monthKey,
    isToday: dateKey === todayKey,
    isSelected: dateKey === selectedKey,
    sessionCount: sessionsByDay.get(dateKey)?.length ?? 0,
    examCount: examsByDay.get(dateKey)?.length ?? 0,
    href: calendarHref(monthKeyOf(dateKey), dateKey),
  }));

  const daySessions = sessionsByDay.get(selectedKey) ?? [];
  const dayExams = examsByDay.get(selectedKey) ?? [];

  // Upcoming: sessions and exams merged in time order (an exam without time sorts first in its day).
  const upcoming = [
    ...nextSessions.map((s) => ({
      kind: "session" as const,
      sortKey: `${toLocalDateKey(s.starts_at)} ${hhmm(localMinutesOfDay(s.starts_at))}`,
      session: s,
    })),
    ...nextExams.map((e) => ({
      kind: "exam" as const,
      sortKey: `${e.exam_date} ${e.start_time?.slice(0, 5) ?? "00:00"}`,
      exam: e,
    })),
  ]
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .slice(0, 8);

  return (
    <div className="grid gap-6">
      <div className="grid gap-3">
        <h1 className="text-2xl font-semibold tracking-tight first-letter:uppercase">{formatMonthYear(monthKey)}</h1>
        <nav aria-label="Changer de mois" className="grid grid-cols-3 gap-2">
          <Button asChild variant="outline" className="h-12 gap-1 text-base">
            <Link href={calendarHref(addMonthsToMonthKey(monthKey, -1))} scroll={false}>
              <ChevronLeft className="size-5" aria-hidden />
              <span className="sr-only sm:not-sr-only">Précédent</span>
            </Link>
          </Button>
          <Button asChild variant={monthKey === monthKeyOf(todayKey) ? "secondary" : "outline"} className="h-12 text-base">
            <Link href="/portail/calendrier" scroll={false}>
              Aujourd&apos;hui
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-12 gap-1 text-base">
            <Link href={calendarHref(addMonthsToMonthKey(monthKey, 1))} scroll={false}>
              <span className="sr-only sm:not-sr-only">Suivant</span>
              <ChevronRight className="size-5" aria-hidden />
            </Link>
          </Button>
        </nav>
      </div>

      <MonthCalendar cells={cells} />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg first-letter:uppercase">{formatDateKey(selectedKey)}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          {daySessions.length === 0 && dayExams.length === 0 ? (
            <p className="text-base text-muted-foreground">Rien de prévu ce jour-là.</p>
          ) : (
            <ul className="grid gap-2">
              {dayExams.map((exam) => (
                <li key={exam.id}>
                  <ExamItem exam={exam} />
                </li>
              ))}
              {daySessions.map((session) => (
                <li key={session.id}>
                  <SessionItem session={session} />
                </li>
              ))}
            </ul>
          )}
          {students.length > 0 ? (
            <Button asChild variant="outline" className="h-12 w-full gap-2 text-base">
              <Link href={`/portail/calendrier/examens/nouveau?date=${selectedKey}`}>
                <Plus className="size-5" aria-hidden />
                Ajouter un examen ce jour-là
              </Link>
            </Button>
          ) : (
            <div className="grid gap-3">
              <p className="text-sm text-muted-foreground">Ajoutez d&apos;abord le profil de votre enfant pour noter ses examens.</p>
              <AddStudentLink />
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">À venir</CardTitle>
        </CardHeader>
        <CardContent>
          {upcoming.length === 0 ? (
            <p className="text-base text-muted-foreground">Aucune séance ni aucun examen dans les {UPCOMING_DAYS} prochains jours.</p>
          ) : (
            <ul className="grid gap-2">
              {upcoming.map((item) =>
                item.kind === "exam" ? (
                  <li key={`e-${item.exam.id}`}>
                    <ExamItem exam={item.exam} showDate />
                  </li>
                ) : (
                  <li key={`s-${item.session.id}`}>
                    <SessionItem session={item.session} showDate />
                  </li>
                ),
              )}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
