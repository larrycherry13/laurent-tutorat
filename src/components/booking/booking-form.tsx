"use client";

import { useActionState, useMemo, useState } from "react";

import { bookSessions } from "@/actions/booking";
import { BookingCart, type CartLine } from "@/components/booking/booking-cart";
import { SlotGrid, type BookingDay } from "@/components/booking/slot-grid";
import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextareaField } from "@/components/forms/textarea-field";
import {
  commonModes,
  groupSelectedCells,
  MAX_SESSION_MINUTES,
  MAX_SESSIONS_PER_BOOKING,
  MIN_SESSION_MINUTES,
  removeSession,
  sessionIssue,
  toggleCell,
  type FreeCell,
  type PlannedSession,
} from "@/lib/booking";
import { SESSION_MODE_DESCRIPTIONS, SESSION_MODE_LABELS, type SessionMode } from "@/lib/catalog";
import { formatDuration } from "@/lib/datetime";
import { initialFormState } from "@/lib/forms";
import { cn } from "@/lib/utils";

export type BookingStudent = { id: string; firstName: string };

type BookingFormProps = {
  students: BookingStudent[];
  days: BookingDay[];
  hourlyCents: number;
  stepMinutes: number;
  /** Max minutes a family may book per local day (book_sessions enforces it too). */
  dailyLimitMinutes: number;
  /** Bookings must start at least this many hours from now. */
  minNoticeHours: number;
  /** Minutes this family already booked, by local date key. */
  bookedMinutesByDay: Record<string, number>;
  inPersonAddress: string | null;
  /** Cancellation policy sentence, shown before the parent confirms. */
  cancellationPolicy: string;
};

/** Native radio styled as a large tappable option. */
const optionClass = cn(
  "flex min-h-12 cursor-pointer items-center rounded-md border px-3 text-base transition-colors",
  "has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground",
  "has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
);

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="text-sm font-medium text-destructive">
      {message}
    </p>
  ) : null;
}

/** Rebuilds the selected cells from the echoed « [{start, minutes}] » after a failed submission. */
function restoreSelection(echo: string | undefined, cells: readonly FreeCell[]): Set<string> {
  const selected = new Set<string>();
  if (!echo) return selected;
  try {
    const sessions = JSON.parse(echo) as { start: string; minutes: number }[];
    for (const { start, minutes } of sessions) {
      const from = Date.parse(start);
      const to = from + minutes * 60000;
      for (const cell of cells) {
        const at = Date.parse(cell.start);
        if (at >= from && at < to) selected.add(cell.start);
      }
    }
  } catch {
    return new Set();
  }
  return selected;
}

export function BookingForm(props: BookingFormProps) {
  const [state, action] = useActionState(bookSessions, initialFormState);

  return (
    // key remounts the fields with the echoed values after each submission
    <form key={JSON.stringify(state.values ?? {})} action={action} className="grid gap-6" noValidate>
      <FormAlert state={state} />
      <BookingFields {...props} values={state.values ?? {}} errors={state.fieldErrors ?? {}} />
    </form>
  );
}

function BookingFields({
  students,
  days,
  hourlyCents,
  stepMinutes,
  dailyLimitMinutes,
  minNoticeHours,
  bookedMinutesByDay,
  inPersonAddress,
  cancellationPolicy,
  values,
  errors,
}: BookingFormProps & { values: Record<string, string>; errors: Record<string, string | undefined> }) {
  const freeCells = useMemo<FreeCell[]>(
    () => days.flatMap((day) => day.cells.filter((cell) => cell.free)),
    [days],
  );
  const cellIndex = useMemo(() => {
    const index = new Map<string, { dateKey: string; dayLabel: string; timeLabel: string; endLabel: string }>();
    for (const day of days) {
      for (const cell of day.cells) {
        index.set(cell.start, {
          dateKey: day.dateKey,
          dayLabel: day.label,
          timeLabel: cell.timeLabel,
          endLabel: cell.endLabel,
        });
      }
    }
    return index;
  }, [days]);

  const [selected, setSelected] = useState(() => restoreSelection(values.sessions, freeCells));
  const [studentId, setStudentId] = useState(
    students.some((s) => s.id === values.studentId) ? values.studentId : students.length === 1 ? students[0].id : "",
  );
  const [dateKey, setDateKey] = useState(() => {
    const firstSelected = [...selected][0];
    const withSelection = firstSelected ? days.find((d) => d.cells.some((c) => c.start === firstSelected)) : undefined;
    return withSelection?.dateKey ?? days[0]?.dateKey ?? "";
  });
  const [mode, setMode] = useState<SessionMode | "">(
    values.mode === "online" || values.mode === "in_person" ? values.mode : "",
  );
  const [notice, setNotice] = useState<string | null>(null);

  const planned = useMemo(() => groupSelectedCells(freeCells, selected), [freeCells, selected]);
  const modes = commonModes(planned);
  const day = days.find((d) => d.dateKey === dateKey);
  const allValid = planned.length > 0 && planned.every((session) => sessionIssue(session) === null);
  const effectiveMode: SessionMode | "" = modes.length === 1 ? modes[0] : modes.some((m) => m === mode) ? mode : "";

  const lines: CartLine[] = planned.map((session) => ({
    session,
    dayLabel: cellIndex.get(session.start)?.dayLabel ?? "",
    startLabel: cellIndex.get(session.start)?.timeLabel ?? "",
    endLabel: cellIndex.get(session.cellStarts.at(-1) ?? "")?.endLabel ?? "",
  }));

  function applySelection(next: Set<string>) {
    const sessions = groupSelectedCells(freeCells, next);

    const minutesByDay = new Map<string, number>();
    for (const session of sessions) {
      const key = cellIndex.get(session.start)?.dateKey ?? "";
      minutesByDay.set(key, (minutesByDay.get(key) ?? 0) + session.minutes);
    }
    for (const [key, minutes] of minutesByDay) {
      const already = bookedMinutesByDay[key] ?? 0;
      if (already + minutes > dailyLimitMinutes) {
        setNotice(
          `Maximum ${formatDuration(dailyLimitMinutes)} de tutorat par jour.` +
            (already > 0 ? ` Vous avez déjà ${formatDuration(already)} réservée(s) ce jour-là.` : ""),
        );
        return;
      }
    }

    if (sessions.some((s) => s.minutes > MAX_SESSION_MINUTES)) {
      setNotice(`Une séance dure au plus ${formatDuration(MAX_SESSION_MINUTES)}. Commencez une nouvelle séance plus loin.`);
      return;
    }
    if (sessions.length > MAX_SESSIONS_PER_BOOKING) {
      setNotice(`Vous pouvez réserver au plus ${MAX_SESSIONS_PER_BOOKING} séances à la fois.`);
      return;
    }
    setNotice(null);
    setSelected(next);
  }

  function selectedHoursOn(d: BookingDay): number {
    return d.cells.filter((c) => selected.has(c.start)).length * stepMinutes;
  }

  return (
    <>
      {/* 1. Child */}
      {students.length === 1 ? (
        <input type="hidden" name="studentId" value={students[0].id} />
      ) : (
        <fieldset className="grid gap-2" aria-describedby={errors.studentId ? "studentId-error" : undefined}>
          <legend className="mb-2 text-lg font-semibold">Pour quel enfant ?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {students.map((s) => (
              <label key={s.id} className={optionClass}>
                <input
                  type="radio"
                  name="studentId"
                  value={s.id}
                  checked={studentId === s.id}
                  onChange={() => setStudentId(s.id)}
                  className="sr-only"
                />
                {s.firstName}
              </label>
            ))}
          </div>
          <FieldError id="studentId-error" message={errors.studentId} />
        </fieldset>
      )}

      {/* 2. Day + 30-minute cells */}
      <div className="grid gap-3">
        <SelectField name="day" label="Quel jour ?" value={dateKey} onChange={(event) => setDateKey(event.target.value)}>
          {days.map((d) => {
            const free = d.cells.filter((c) => c.free).length * stepMinutes;
            const chosen = selectedHoursOn(d);
            const remaining = dailyLimitMinutes - (bookedMinutesByDay[d.dateKey] ?? 0);
            const detail =
              chosen > 0
                ? `sélection : ${formatDuration(chosen)}`
                : remaining < MIN_SESSION_MINUTES
                  ? "limite quotidienne atteinte"
                  : `libre : ${formatDuration(free)}`;
            return (
              <option key={d.dateKey} value={d.dateKey}>
                {d.label} · {detail}
              </option>
            );
          })}
        </SelectField>

        <fieldset className="grid gap-2" aria-describedby={errors.sessions ? "sessions-error" : undefined}>
          <legend className="mb-1 text-base font-medium">Quelles heures ?</legend>
          <p className="text-sm text-muted-foreground">
            {day && (bookedMinutesByDay[day.dateKey] ?? 0) > 0
              ? `Vous avez déjà ${formatDuration(bookedMinutesByDay[day.dateKey])} réservée(s) ce jour-là. Maximum ${formatDuration(dailyLimitMinutes)} par jour.`
              : `Maximum ${formatDuration(dailyLimitMinutes)} de tutorat par jour.`}
          </p>
          {day ? <SlotGrid day={day} selected={selected} onToggle={(start) => applySelection(toggleCell(freeCells, selected, start))} /> : null}
          {day?.cells.some((c) => !c.free) ? (
            <p className="text-sm text-muted-foreground">
              Les heures barrées sont déjà prises ou trop proches : on réserve au moins {minNoticeHours} h à
              l&apos;avance.
            </p>
          ) : null}
          {notice ? (
            <p role="status" className="text-sm font-medium text-destructive">
              {notice}
            </p>
          ) : null}
          <FieldError id="sessions-error" message={errors.sessions} />
        </fieldset>
      </div>

      {/* 3. Cart */}
      <section className="grid gap-3 rounded-xl border bg-muted/40 p-4" aria-live="polite">
        <h2 className="text-lg font-semibold">
          {planned.length > 1 ? `Vos séances (${planned.length})` : "Votre séance"}
        </h2>
        <BookingCart lines={lines} hourlyCents={hourlyCents} onRemove={(s: PlannedSession) => applySelection(removeSession(selected, s))} />
      </section>

      {/* 4. Format, shared by every session of this booking */}
      {planned.length > 0 ? (
        modes.length === 0 ? (
          <p className="text-base font-medium text-destructive">
            Ces séances n&apos;ont aucun format en commun. Réservez-les séparément.
          </p>
        ) : (
          <fieldset className="grid gap-2" aria-describedby={errors.mode ? "mode-error" : undefined}>
            <legend className="mb-2 text-base font-medium">En ligne ou en personne ?</legend>
            <div className="grid gap-2">
              {modes.map((m) => (
                <label key={m} className={cn(optionClass, "grid gap-0.5 py-3")}>
                  <input
                    type="radio"
                    name="mode"
                    value={m}
                    checked={effectiveMode === m}
                    onChange={() => setMode(m)}
                    className="sr-only"
                  />
                  <span className="font-medium">{SESSION_MODE_LABELS[m]}</span>
                  <span className="text-sm opacity-80">
                    {m === "in_person" && inPersonAddress ? `Lieu : ${inPersonAddress}` : SESSION_MODE_DESCRIPTIONS[m]}
                  </span>
                </label>
              ))}
            </div>
            {modes.length === 1 ? (
              <p className="text-sm text-muted-foreground">Seul ce format est offert pour ces plages.</p>
            ) : null}
            <FieldError id="mode-error" message={errors.mode} />
          </fieldset>
        )
      ) : null}

      {/* 5. Message */}
      <TextareaField
        name="message"
        label="Un message pour Laurent (facultatif)"
        hint="Ex. : chapitre à revoir, date du prochain examen…"
        maxLength={1000}
        defaultValue={values.message}
        error={errors.message}
      />

      <input
        type="hidden"
        name="sessions"
        value={JSON.stringify(planned.map((s) => ({ start: s.start, minutes: s.minutes })))}
      />

      <div className="grid gap-2">
        <SubmitButton
          pendingLabel="Réservation en cours…"
          disabled={!allValid || !effectiveMode || !studentId}
        >
          {planned.length > 1 ? `Confirmer les ${planned.length} séances` : "Confirmer la réservation"}
        </SubmitButton>
        <p className="text-sm text-muted-foreground">
          Paiement par virement Interac. Les instructions s&apos;affichent après la réservation.
        </p>
        <p className="text-sm text-muted-foreground">{cancellationPolicy}</p>
      </div>
    </>
  );
}
