"use client";

import { useActionState, useState } from "react";

import { rescheduleSession } from "@/actions/sessions";
import { StartPicker } from "@/components/booking/start-picker";
import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { visibleStarts, type StartDay } from "@/lib/booking";
import type { SessionMode } from "@/lib/catalog";
import { formatDuration, formatMinutesOfDay } from "@/lib/datetime";
import { initialFormState } from "@/lib/forms";

type RescheduleFormProps = {
  sessionId: string;
  /** Current start: not offered as a "new" time. */
  currentStart: string;
  durationMinutes: number;
  mode: SessionMode;
  days: StartDay[];
};

/** Pick a new start time: the session keeps its duration and format. */
export function RescheduleForm({ sessionId, currentStart, durationMinutes, mode, days }: RescheduleFormProps) {
  const [state, action] = useActionState(rescheduleSession, initialFormState);

  const offered = days
    .map((day) => ({
      ...day,
      starts: visibleStarts(day.options, durationMinutes, mode, [], 0).filter(
        (option) => Date.parse(option.start) !== Date.parse(currentStart),
      ),
    }))
    .filter((day) => day.starts.length > 0);

  const [dateKey, setDateKey] = useState(offered[0]?.dateKey ?? "");
  const [start, setStart] = useState<string | null>(null);

  if (offered.length === 0) {
    return (
      <p className="rounded-xl border border-dashed p-6 text-base text-muted-foreground">
        Aucune autre plage de {formatDuration(durationMinutes)} n&apos;est libre pour le moment.
      </p>
    );
  }

  const day = offered.find((d) => d.dateKey === dateKey) ?? offered[0];
  const picked = day.starts.find((option) => option.start === start) ?? null;

  return (
    <form action={action} className="grid gap-5">
      <FormAlert state={state} />
      <input type="hidden" name="sessionId" value={sessionId} />
      <input type="hidden" name="newStart" value={picked?.start ?? ""} />

      <SelectField
        name="day"
        label="Nouveau jour"
        value={day.dateKey}
        onChange={(event) => {
          setDateKey(event.target.value);
          setStart(null);
        }}
      >
        {offered.map((d) => (
          <option key={d.dateKey} value={d.dateKey}>
            {d.label}
          </option>
        ))}
      </SelectField>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-base font-medium">Nouvelle heure de début</legend>
        <StartPicker
          dayLabel={day.label}
          items={day.starts.map((option) => ({
            start: option.start,
            selected: option.start === picked?.start,
            label:
              option.start === picked?.start
                ? `${formatMinutesOfDay(option.minuteOfDay)} – ${formatMinutesOfDay(option.minuteOfDay + durationMinutes)}`
                : formatMinutesOfDay(option.minuteOfDay),
          }))}
          onToggle={(value) => setStart(value === picked?.start ? null : value)}
        />
      </fieldset>

      <div className="grid gap-3 rounded-xl border bg-muted/40 p-4">
        <p className="text-base">
          {picked ? (
            <>
              <span className="first-letter:uppercase">{day.label}</span>, de{" "}
              <strong>{formatMinutesOfDay(picked.minuteOfDay)}</strong> à{" "}
              <strong>{formatMinutesOfDay(picked.minuteOfDay + durationMinutes)}</strong> (
              {formatDuration(durationMinutes)})
            </>
          ) : (
            <span className="text-muted-foreground">Touchez l&apos;heure de début souhaitée.</span>
          )}
        </p>
        <SubmitButton pendingLabel="Déplacement…" disabled={!picked}>
          Déplacer la séance
        </SubmitButton>
      </div>
    </form>
  );
}
