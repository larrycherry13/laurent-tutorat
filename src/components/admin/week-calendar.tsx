import Link from "next/link";

import { SESSION_MODE_LABELS, SESSION_STATUS_LABELS, type PaymentStatus, type SessionMode, type SessionStatus } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export type CalendarSession = {
  id: string;
  studentId: string;
  studentName: string;
  startLabel: string;
  endLabel: string;
  durationLabel: string;
  /** Minutes since local midnight. */
  startMinute: number;
  endMinute: number;
  mode: SessionMode;
  status: SessionStatus;
  paymentStatus: PaymentStatus;
};

export type CalendarExam = {
  id: string;
  studentId: string;
  /** « Examen · Emma » */
  label: string;
  /** « Examen chapitre 4 · Mathématiques · 8 h 30 » */
  detail: string;
};

export type CalendarDay = {
  dateKey: string;
  label: string;
  shortLabel: string;
  isToday: boolean;
  sessions: CalendarSession[];
  exams: CalendarExam[];
};

const HOUR_HEIGHT_PX = 56;

function statusClass(status: SessionStatus): string {
  switch (status) {
    case "completed":
      return "border-success/40 bg-success/10";
    case "no_show":
      return "border-destructive/40 bg-destructive/10";
    default:
      return "border-primary/40 bg-primary/10";
  }
}

function PaymentBadge({ session }: { session: CalendarSession }) {
  if (session.paymentStatus === "paid") {
    return <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success">Payée</span>;
  }
  return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">À payer</span>;
}

function ExamChip({ exam, compact }: { exam: CalendarExam; compact?: boolean }) {
  return (
    <Link
      href={`/admin/eleves/${exam.studentId}`}
      title={`${exam.label} · ${exam.detail}`}
      className={cn(
        "block rounded-md border border-amber-300 bg-amber-50 text-amber-950 hover:brightness-95 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100",
        compact ? "truncate px-1.5 py-0.5 text-xs font-medium" : "grid gap-0.5 p-3",
      )}
    >
      {compact ? (
        exam.label
      ) : (
        <>
          <span className="text-base font-semibold">{exam.label}</span>
          <span className="text-sm opacity-80">{exam.detail}</span>
        </>
      )}
    </Link>
  );
}

/** Phone: one stacked list per day. */
function AgendaView({ days }: { days: CalendarDay[] }) {
  return (
    <ol className="grid gap-4 md:hidden">
      {days.map((day) => (
        <li key={day.dateKey} className="grid gap-2">
          <h2 className={cn("text-base font-semibold first-letter:uppercase", day.isToday && "text-primary")}>
            {day.label}
            {day.isToday ? " · aujourd'hui" : ""}
          </h2>
          {day.exams.length > 0 ? (
            <ul className="grid gap-2">
              {day.exams.map((exam) => (
                <li key={exam.id}>
                  <ExamChip exam={exam} />
                </li>
              ))}
            </ul>
          ) : null}
          {day.sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune séance</p>
          ) : (
            <ul className="grid gap-2">
              {day.sessions.map((session) => (
                <li key={session.id}>
                  <Link
                    href={`/admin/seances/${session.id}`}
                    className={cn("grid gap-1 rounded-lg border p-3 hover:brightness-95", statusClass(session.status))}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-semibold tabular-nums">
                        {session.startLabel} à {session.endLabel}
                      </span>
                      <PaymentBadge session={session} />
                    </div>
                    <span className="text-base">{session.studentName}</span>
                    <span className="text-sm text-muted-foreground">
                      {session.durationLabel} · {SESSION_MODE_LABELS[session.mode]}
                      {session.status !== "booked" ? ` · ${SESSION_STATUS_LABELS[session.status]}` : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Larger screens: 7-column timeline where block height follows duration. */
function GridView({ days, firstHour, lastHour }: { days: CalendarDay[]; firstHour: number; lastHour: number }) {
  const hours = Array.from({ length: lastHour - firstHour }, (_, i) => firstHour + i);
  const height = hours.length * HOUR_HEIGHT_PX;
  const toPx = (minute: number) => ((minute - firstHour * 60) / 60) * HOUR_HEIGHT_PX;

  return (
    <div className="hidden md:block">
      <div className="grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] border-b pb-2">
        <div />
        {days.map((day) => (
          <div
            key={day.dateKey}
            className={cn("text-center text-sm font-medium capitalize", day.isToday ? "text-primary" : "text-muted-foreground")}
          >
            {day.shortLabel}
          </div>
        ))}
      </div>

      {days.some((day) => day.exams.length > 0) ? (
        <div className="grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] gap-y-1 border-b py-1">
          <div className="pr-2 text-right text-xs text-muted-foreground">Exam.</div>
          {days.map((day) => (
            <div key={day.dateKey} className="grid gap-1 px-1">
              {day.exams.map((exam) => (
                <ExamChip key={exam.id} exam={exam} compact />
              ))}
            </div>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-[3rem_repeat(7,minmax(0,1fr))]" style={{ height }}>
        <div className="relative">
          {hours.map((hour) => (
            <span
              key={hour}
              className="absolute right-2 -translate-y-1/2 text-xs text-muted-foreground tabular-nums"
              style={{ top: toPx(hour * 60) }}
            >
              {hour} h
            </span>
          ))}
        </div>

        {days.map((day) => (
          <div key={day.dateKey} className={cn("relative border-l", day.isToday && "bg-primary/5")}>
            {hours.map((hour) => (
              <div key={hour} className="absolute inset-x-0 border-t border-dashed" style={{ top: toPx(hour * 60) }} />
            ))}
            {day.sessions.map((session) => (
              <Link
                key={session.id}
                href={`/admin/seances/${session.id}`}
                title={`${session.studentName} · ${session.startLabel} à ${session.endLabel} · ${SESSION_MODE_LABELS[session.mode]}`}
                className={cn(
                  "absolute inset-x-1 overflow-hidden rounded-md border px-1.5 py-1 text-xs leading-tight hover:brightness-95",
                  statusClass(session.status),
                )}
                style={{
                  top: toPx(session.startMinute) + 1,
                  height: toPx(session.endMinute) - toPx(session.startMinute) - 2,
                }}
              >
                <span className="block font-semibold tabular-nums">{session.startLabel}</span>
                <span className="block truncate">{session.studentName}</span>
                <span className="block truncate text-muted-foreground">
                  {SESSION_MODE_LABELS[session.mode]}
                  {session.paymentStatus === "pending" ? " · À payer" : ""}
                </span>
              </Link>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function WeekCalendar({ days }: { days: CalendarDay[] }) {
  const all = days.flatMap((day) => day.sessions);
  const firstHour = Math.min(16, ...all.map((s) => Math.floor(s.startMinute / 60)));
  const lastHour = Math.max(21, ...all.map((s) => Math.ceil(s.endMinute / 60)));

  return (
    <>
      <AgendaView days={days} />
      <GridView days={days} firstHour={firstHour} lastHour={lastHour} />
    </>
  );
}
