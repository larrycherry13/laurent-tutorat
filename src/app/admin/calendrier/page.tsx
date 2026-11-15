import type { Metadata } from "next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { WeekCalendar, type CalendarDay } from "@/components/admin/week-calendar";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/guards";
import { EXAM_KIND_LABELS, SUBJECT_LABELS } from "@/lib/catalog";
import {
  addDaysToDateKey,
  formatDateKey,
  formatDayMonth,
  formatDuration,
  formatLocalTime,
  formatShortDay,
  formatTime,
  localMinutesOfDay,
  minutesBetween,
  mondayOf,
  toLocalDateKey,
} from "@/lib/datetime";
import { listExamsBetween } from "@/queries/exams";
import { listWeekSessions } from "@/queries/sessions";

export const metadata: Metadata = { title: "Calendrier" };

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateKey(value: unknown): value is string {
  return typeof value === "string" && DATE_KEY.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`));
}

export default async function AdminCalendarPage({ searchParams }: PageProps<"/admin/calendrier">) {
  await requireAdmin();
  const { semaine } = await searchParams;

  const todayKey = toLocalDateKey(new Date());
  const monday = mondayOf(isValidDateKey(semaine) ? semaine : todayKey);
  const sunday = addDaysToDateKey(monday, 6);
  const [sessions, exams] = await Promise.all([listWeekSessions(monday), listExamsBetween(monday, sunday)]);

  const days: CalendarDay[] = Array.from({ length: 7 }, (_, i) => {
    const dateKey = addDaysToDateKey(monday, i);
    return {
      dateKey,
      label: formatDateKey(dateKey),
      shortLabel: formatShortDay(dateKey),
      isToday: dateKey === todayKey,
      exams: exams
        .filter((e) => e.exam_date === dateKey)
        .map((e) => ({
          id: e.id,
          studentId: e.students?.id ?? "",
          label: `${EXAM_KIND_LABELS[e.kind]} · ${e.students?.first_name ?? "Élève"}`,
          detail: [e.title, e.subject ? SUBJECT_LABELS[e.subject] : null, e.start_time ? formatLocalTime(e.start_time) : null]
            .filter(Boolean)
            .join(" · "),
        })),
      sessions: sessions
        .filter((s) => toLocalDateKey(s.starts_at) === dateKey)
        .map((s) => {
          const minutes = minutesBetween(s.starts_at, s.ends_at);
          const startMinute = localMinutesOfDay(s.starts_at);
          return {
            id: s.id,
            studentId: s.students?.id ?? "",
            studentName: s.students ? `${s.students.first_name} ${s.students.last_name}` : "Élève",
            startLabel: formatTime(s.starts_at),
            endLabel: formatTime(s.ends_at),
            durationLabel: formatDuration(minutes),
            startMinute,
            endMinute: startMinute + minutes,
            mode: s.mode,
            status: s.status,
            paymentStatus: s.payment_status,
          };
        }),
    };
  });

  const totalMinutes = sessions.reduce((sum, s) => sum + minutesBetween(s.starts_at, s.ends_at), 0);
  const title = monday.slice(0, 7) === sunday.slice(0, 7)
    ? `Semaine du ${formatDayMonth(monday).split(" ")[0]} au ${formatDayMonth(sunday)}`
    : `Semaine du ${formatDayMonth(monday)} au ${formatDayMonth(sunday)}`;

  return (
    <div className="grid gap-5">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-base text-muted-foreground">
          {sessions.length === 0
            ? "Aucune séance cette semaine."
            : `${sessions.length} séance${sessions.length > 1 ? "s" : ""} · ${formatDuration(totalMinutes)} de tutorat`}
          {exams.length > 0 ? ` · ${exams.length} examen${exams.length > 1 ? "s" : ""}` : ""}
        </p>
      </div>

      <nav aria-label="Changer de semaine" className="grid grid-cols-3 gap-2">
        <Button asChild variant="outline" className="h-12 gap-1 text-base">
          <Link href={`/admin/calendrier?semaine=${addDaysToDateKey(monday, -7)}`}>
            <ChevronLeft className="size-5" aria-hidden />
            <span className="sr-only sm:not-sr-only">Précédente</span>
          </Link>
        </Button>
        <Button asChild variant={monday === mondayOf(todayKey) ? "secondary" : "outline"} className="h-12 text-base">
          <Link href="/admin/calendrier">Aujourd&apos;hui</Link>
        </Button>
        <Button asChild variant="outline" className="h-12 gap-1 text-base">
          <Link href={`/admin/calendrier?semaine=${addDaysToDateKey(monday, 7)}`}>
            <span className="sr-only sm:not-sr-only">Suivante</span>
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        </Button>
      </nav>

      <WeekCalendar days={days} />
    </div>
  );
}
