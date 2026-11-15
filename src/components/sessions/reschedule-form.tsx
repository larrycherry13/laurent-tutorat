"use client";

import { useActionState, useMemo, useState } from "react";

import { rescheduleSession } from "@/actions/sessions";
import { SlotGrid, type BookingDay } from "@/components/booking/slot-grid";
import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { formatDuration } from "@/lib/datetime";
import { initialFormState } from "@/lib/forms";

type RescheduleFormProps = {
  sessionId: string;
  durationMinutes: number;
  stepMinutes: number;
  days: BookingDay[];
};

/** Pick a new start time: the session keeps its duration, so it needs that many free cells in a row. */
export function RescheduleForm({ sessionId, durationMinutes, stepMinutes, days }: RescheduleFormProps) {
  const [state, action] = useActionState(rescheduleSession, initialFormState);
  const [dateKey, setDateKey] = useState(days[0]?.dateKey ?? "");
  const [startIndex, setStartIndex] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const day = days.find((d) => d.dateKey === dateKey);
  const cellsNeeded = Math.ceil(durationMinutes / stepMinutes);

  const selected = useMemo(() => {
    if (!day || startIndex === null) return new Set<string>();
    return new Set(day.cells.slice(startIndex, startIndex + cellsNeeded).map((c) => c.start));
  }, [day, startIndex, cellsNeeded]);

  function choose(cellStart: string) {
    if (!day) return;
    const index = day.cells.findIndex((c) => c.start === cellStart);
    const run = day.cells.slice(index, index + cellsNeeded);
    if (run.length < cellsNeeded || run.some((c) => !c.free)) {
      setNotice(`Il faut ${formatDuration(durationMinutes)} de libre à partir de cette heure. Choisissez-en une autre.`);
      setStartIndex(null);
      return;
    }
    setNotice(null);
    setStartIndex(index);
  }

  const start = day && startIndex !== null ? day.cells[startIndex] : null;
  const end = day && startIndex !== null ? day.cells[startIndex + cellsNeeded - 1] : null;

  return (
    <form action={action} className="grid gap-5">
      <FormAlert state={state} />
      <input type="hidden" name="sessionId" value={sessionId} />
      <input type="hidden" name="newStart" value={start?.start ?? ""} />

      <SelectField
        name="day"
        label="Nouveau jour"
        value={dateKey}
        onChange={(event) => {
          setDateKey(event.target.value);
          setStartIndex(null);
          setNotice(null);
        }}
      >
        {days.map((d) => (
          <option key={d.dateKey} value={d.dateKey}>
            {d.label}
          </option>
        ))}
      </SelectField>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-base font-medium">Nouvelle heure de début</legend>
        {day ? <SlotGrid day={day} selected={selected} onToggle={choose} /> : null}
        {notice ? (
          <p role="status" className="text-sm font-medium text-destructive">
            {notice}
          </p>
        ) : null}
      </fieldset>

      <div className="grid gap-3 rounded-xl border bg-muted/40 p-4">
        <p className="text-base">
          {start && end && day ? (
            <>
              <span className="first-letter:uppercase">{day.label}</span>, de <strong>{start.timeLabel}</strong> à{" "}
              <strong>{end.endLabel}</strong> ({formatDuration(durationMinutes)})
            </>
          ) : (
            <span className="text-muted-foreground">Touchez l&apos;heure de début souhaitée.</span>
          )}
        </p>
        <SubmitButton pendingLabel="Déplacement…" disabled={!start}>
          Déplacer la séance
        </SubmitButton>
      </div>
    </form>
  );
}
