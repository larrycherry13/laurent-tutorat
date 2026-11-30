"use client";

import { useActionState, useMemo, useState } from "react";

import { bookSessions } from "@/actions/booking";
import { BookingCart, type CartLine } from "@/components/booking/booking-cart";
import { StartPicker, type PickerItem } from "@/components/booking/start-picker";
import { FormAlert } from "@/components/forms/form-alert";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { TextareaField } from "@/components/forms/textarea-field";
import {
  bufferFor,
  isValidSessionLength,
  MAX_SESSIONS_PER_BOOKING,
  maxMinutesFor,
  normalizePostalCode,
  SESSION_LENGTHS,
  inPersonServed,
  sessionPriceCents,
  visibleStarts,
  type PlannedSession,
  type StartDay,
} from "@/lib/booking";
import { SESSION_MODE_DESCRIPTIONS, SESSION_MODE_LABELS, SESSION_MODES, type SessionMode } from "@/lib/catalog";
import { formatDuration, formatMinutesOfDay } from "@/lib/datetime";
import { initialFormState } from "@/lib/forms";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

export type BookingStudent = { id: string; firstName: string };

type BookingFormProps = {
  students: BookingStudent[];
  days: StartDay[];
  hourlyCents: number;
  /** Max minutes a family may book per local day (book_sessions enforces it too). */
  dailyLimitMinutes: number;
  /** Bookings must start at least this many hours from now. */
  minNoticeHours: number;
  /** Minutes around an in-person session during which nothing else can be booked. */
  travelBufferMinutes: number;
  /** Minutes this family already booked, by local date key. */
  bookedMinutesByDay: Record<string, number>;
  /** In person: travel fee per session, and the only postal FSAs served (book_sessions enforces both). */
  inPerson: { feeCents: number; servedPrefixes: string[] };
  /** Address saved in the parent's profile (pre-fills the in-person fields). */
  savedAddress: { address: string; postalCode: string };
  /** False for a student account: in-person sessions use the parent's saved address as is. */
  addressEditable: boolean;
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

/** Sessions echoed after a failed submission (« [{start, minutes}] »), kept only if still offered. */
function restoreChosen(echo: string | undefined, days: readonly StartDay[]): PlannedSession[] {
  if (!echo) return [];
  try {
    const parsed = JSON.parse(echo) as { start?: unknown; minutes?: unknown }[];
    const offered = new Set(days.flatMap((day) => day.options.map((option) => Date.parse(option.start))));
    return parsed
      .filter(
        (s): s is PlannedSession =>
          typeof s.start === "string" && typeof s.minutes === "number" && isValidSessionLength(s.minutes),
      )
      .filter((s) => offered.has(Date.parse(s.start)));
  } catch {
    return [];
  }
}

function sortByStart<T extends { start: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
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
  dailyLimitMinutes,
  minNoticeHours,
  travelBufferMinutes,
  bookedMinutesByDay,
  inPerson,
  savedAddress,
  addressEditable,
  cancellationPolicy,
  values,
  errors,
}: BookingFormProps & { values: Record<string, string>; errors: Record<string, string | undefined> }) {
  const savedPostal = normalizePostalCode(savedAddress.postalCode);
  // A family already known to live outside the area never sees the in-person option.
  const savedOutOfArea = savedPostal !== null && !inPersonServed(savedPostal, inPerson.servedPrefixes);
  const inPersonClosed = inPerson.servedPrefixes.length === 0 || savedOutOfArea;
  const offeredModes = useMemo(
    () =>
      SESSION_MODES.filter(
        (m) =>
          !(m === "in_person" && inPersonClosed) &&
          days.some((day) => day.options.some((option) => maxMinutesFor(option, m) > 0)),
      ),
    [days, inPersonClosed],
  );
  const areaLabel = inPerson.servedPrefixes.join(", ");
  // Where each start lives: its day and local minute (labels without Intl on the client).
  const startIndex = useMemo(() => {
    const index = new Map<number, { dateKey: string; dayLabel: string; minuteOfDay: number }>();
    for (const day of days) {
      for (const option of day.options) {
        index.set(Date.parse(option.start), { dateKey: day.dateKey, dayLabel: day.label, minuteOfDay: option.minuteOfDay });
      }
    }
    return index;
  }, [days]);

  const [studentId, setStudentId] = useState(
    students.some((s) => s.id === values.studentId) ? values.studentId : students.length === 1 ? students[0].id : "",
  );
  const [mode, setMode] = useState<SessionMode | "">(() => {
    const echoed = offeredModes.find((m) => m === values.mode);
    return echoed ?? (offeredModes.length === 1 ? offeredModes[0] : "");
  });
  const [chosen, setChosen] = useState<PlannedSession[]>(() => restoreChosen(values.sessions, days));
  const [minutes, setMinutes] = useState<number>(() => chosen[0]?.minutes ?? 60);
  const [dateKey, setDateKey] = useState(() => {
    const first = chosen[0] ? startIndex.get(Date.parse(chosen[0].start)) : undefined;
    return first?.dateKey ?? days[0]?.dateKey ?? "";
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [postalCode, setPostalCode] = useState(values.postalCode ?? savedAddress.postalCode);

  const normalizedPostal = normalizePostalCode(postalCode);
  const typedOutOfArea = normalizedPostal !== null && !inPersonServed(normalizedPostal, inPerson.servedPrefixes);
  const feePerSession = mode === "in_person" ? inPerson.feeCents : 0;
  const feeText =
    inPerson.feeCents > 0 ? `Frais de déplacement de ${formatCents(inPerson.feeCents)} par séance en personne.` : "";

  const buffer = mode ? bufferFor(mode, travelBufferMinutes) : 0;
  const dateKeyOf = (session: PlannedSession) => startIndex.get(Date.parse(session.start))?.dateKey ?? "";
  const chosenMinutesOn = (key: string) =>
    chosen.filter((s) => dateKeyOf(s) === key).reduce((sum, s) => sum + s.minutes, 0);
  const remainingOn = (key: string) => dailyLimitMinutes - (bookedMinutesByDay[key] ?? 0) - chosenMinutesOn(key);

  const day = days.find((d) => d.dateKey === dateKey);
  const shown = day && mode ? visibleStarts(day.options, minutes, mode, chosen, buffer) : [];
  const dayChosen = day ? chosen.filter((s) => dateKeyOf(s) === day.dateKey) : [];
  const fitsToday = day ? remainingOn(day.dateKey) >= minutes : false;

  const labelOf = (session: PlannedSession) => {
    const minuteOfDay = startIndex.get(Date.parse(session.start))?.minuteOfDay ?? 0;
    return { start: formatMinutesOfDay(minuteOfDay), end: formatMinutesOfDay(minuteOfDay + session.minutes) };
  };

  const pickerItems: PickerItem[] = sortByStart([
    ...dayChosen.map((s) => ({ start: s.start, selected: true, label: `${labelOf(s).start} – ${labelOf(s).end}` })),
    ...(fitsToday ? shown.map((o) => ({ start: o.start, selected: false, label: formatMinutesOfDay(o.minuteOfDay) })) : []),
  ]);

  function toggle(start: string) {
    const existing = chosen.find((s) => s.start === start);
    if (existing) {
      setNotice(null);
      setChosen(chosen.filter((s) => s !== existing));
      return;
    }
    if (chosen.length >= MAX_SESSIONS_PER_BOOKING) {
      setNotice(`Vous pouvez réserver au plus ${MAX_SESSIONS_PER_BOOKING} séances à la fois.`);
      return;
    }
    setNotice(null);
    setChosen(sortByStart([...chosen, { start, minutes }]));
  }

  function changeMode(next: SessionMode) {
    setMode(next);
    if (chosen.length > 0) {
      setChosen([]);
      setNotice("Le format a changé : choisissez de nouveau vos heures.");
    }
  }

  const lines: CartLine[] = chosen.map((s) => ({
    start: s.start,
    minutes: s.minutes,
    dayLabel: startIndex.get(Date.parse(s.start))?.dayLabel ?? "",
    startLabel: labelOf(s).start,
    endLabel: labelOf(s).end,
  }));

  const alreadyBooked = day ? (bookedMinutesByDay[day.dateKey] ?? 0) : 0;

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

      {/* 2. Format, shared by every session of this booking */}
      <fieldset className="grid gap-2" aria-describedby={errors.mode ? "mode-error" : undefined}>
        <legend className="mb-2 text-lg font-semibold">En ligne ou en personne ?</legend>
        <div className="grid gap-2">
          {offeredModes.map((m) => (
            <label key={m} className={cn(optionClass, "grid gap-0.5 py-3")}>
              <input
                type="radio"
                name="mode"
                value={m}
                checked={mode === m}
                onChange={() => changeMode(m)}
                className="sr-only"
              />
              <span className="font-medium">{SESSION_MODE_LABELS[m]}</span>
              <span className="text-sm opacity-80">{SESSION_MODE_DESCRIPTIONS[m]}</span>
            </label>
          ))}
        </div>
        <FieldError id="mode-error" message={errors.mode} />
        {savedOutOfArea && inPerson.servedPrefixes.length > 0 ? (
          <p className="text-sm text-muted-foreground">
            Les séances en personne sont offertes seulement dans Limoilou ({areaLabel}). Pour votre secteur
            ({savedPostal?.slice(0, 3)}), les séances se font en ligne.
            {addressEditable ? " Vous avez déménagé ? Mettez votre adresse à jour dans votre profil." : ""}
          </p>
        ) : null}
      </fieldset>

      {mode === "in_person" && !addressEditable ? (
        <div className="grid gap-1 rounded-lg border p-3 text-base">
          {savedAddress.address && normalizedPostal ? (
            <>
              <p>
                Lieu : {savedAddress.address}, {normalizedPostal}
              </p>
              <p className="text-sm text-muted-foreground">
                {feeText} Pour changer l&apos;adresse, demandez à votre parent de la modifier dans son profil.
              </p>
            </>
          ) : (
            <p className="font-medium text-destructive">
              Pour une séance en personne, votre parent doit d&apos;abord inscrire votre adresse dans son profil. Les
              séances en ligne restent possibles.
            </p>
          )}
        </div>
      ) : null}

      {mode === "in_person" && addressEditable ? (
        <fieldset className="grid gap-4">
          <legend className="mb-2 text-lg font-semibold">Où aura lieu la séance ?</legend>
          <TextField
            name="address"
            label="Adresse"
            hint="Numéro, rue, appartement et ville."
            autoComplete="street-address"
            maxLength={200}
            defaultValue={values.address ?? savedAddress.address}
            error={errors.address}
          />
          <TextField
            name="postalCode"
            label="Code postal"
            autoComplete="postal-code"
            autoCapitalize="characters"
            maxLength={7}
            value={postalCode}
            onChange={(event) => setPostalCode(event.target.value)}
            error={errors.postalCode}
          />
          {typedOutOfArea ? (
            <p role="status" className="text-sm font-medium text-destructive">
              Les séances en personne sont offertes seulement dans Limoilou ({areaLabel}). Pour votre secteur, choisissez
              plutôt « {SESSION_MODE_LABELS.online} » ci-dessus.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Séances en personne offertes dans Limoilou seulement ({areaLabel}). {feeText}
            </p>
          )}
        </fieldset>
      ) : null}

      {mode ? (
        <>
          {/* 3. Length */}
          <SelectField
            name="length"
            label="Durée de la séance"
            value={String(minutes)}
            onChange={(event) => {
              setMinutes(Number(event.target.value));
              setNotice(null);
            }}
          >
            {SESSION_LENGTHS.map((length) => (
              <option key={length} value={length}>
                {formatDuration(length)} · {formatCents(sessionPriceCents(hourlyCents, length))}
              </option>
            ))}
          </SelectField>

          {/* 4. Day + start times */}
          <div className="grid gap-3">
            <SelectField name="day" label="Quel jour ?" value={dateKey} onChange={(event) => setDateKey(event.target.value)}>
              {days.map((d) => {
                const picked = chosen.filter((s) => dateKeyOf(s) === d.dateKey).length;
                const free = visibleStarts(d.options, minutes, mode, chosen, buffer).length;
                const detail =
                  picked > 0
                    ? `${picked} séance${picked > 1 ? "s" : ""} choisie${picked > 1 ? "s" : ""}`
                    : remainingOn(d.dateKey) < minutes
                      ? "limite quotidienne atteinte"
                      : free === 0
                        ? "complet"
                        : `${free} heure${free > 1 ? "s" : ""} possible${free > 1 ? "s" : ""}`;
                return (
                  <option key={d.dateKey} value={d.dateKey}>
                    {d.label} · {detail}
                  </option>
                );
              })}
            </SelectField>

            <fieldset className="grid gap-2" aria-describedby={errors.sessions ? "sessions-error" : undefined}>
              <legend className="mb-1 text-base font-medium">Heure de début</legend>
              <p className="text-sm text-muted-foreground">
                {alreadyBooked > 0
                  ? `Vous avez déjà ${formatDuration(alreadyBooked)} réservée(s) ce jour-là. Maximum ${formatDuration(dailyLimitMinutes)} par jour.`
                  : `Maximum ${formatDuration(dailyLimitMinutes)} de tutorat par jour.`}
              </p>
              {pickerItems.length > 0 && day ? (
                <StartPicker dayLabel={day.label} items={pickerItems} onToggle={toggle} />
              ) : null}
              {day && !fitsToday ? (
                <p className="text-base text-muted-foreground">
                  {dayChosen.length > 0
                    ? `Avec ${dayChosen.length > 1 ? "ces séances" : "cette séance"}, la limite de ${formatDuration(dailyLimitMinutes)} est atteinte pour ce jour-là.`
                    : `La limite de ${formatDuration(dailyLimitMinutes)} par jour ne permet pas une séance de ${formatDuration(minutes)} ce jour-là.`}
                </p>
              ) : day && shown.length === 0 ? (
                <p className="text-base text-muted-foreground">
                  Aucune heure libre ce jour-là pour une séance de {formatDuration(minutes)}. Essayez un autre jour ou
                  une durée plus courte.
                </p>
              ) : null}
              <p className="text-sm text-muted-foreground">
                On réserve au moins {minNoticeHours} h à l&apos;avance. Touchez une heure choisie pour la retirer.
              </p>
              {notice ? (
                <p role="status" className="text-sm font-medium text-destructive">
                  {notice}
                </p>
              ) : null}
              <FieldError id="sessions-error" message={errors.sessions} />
            </fieldset>
          </div>
        </>
      ) : notice ? (
        <p role="status" className="text-sm font-medium text-destructive">
          {notice}
        </p>
      ) : null}

      {/* 5. Cart */}
      <section className="grid gap-3 rounded-xl border bg-muted/40 p-4" aria-live="polite">
        <h2 className="text-lg font-semibold">{chosen.length > 1 ? `Vos séances (${chosen.length})` : "Votre séance"}</h2>
        <BookingCart
          lines={lines}
          hourlyCents={hourlyCents}
          travelFeeCents={feePerSession}
          onRemove={(start) => {
            setNotice(null);
            setChosen(chosen.filter((s) => s.start !== start));
          }}
        />
      </section>

      {/* 6. Message */}
      <TextareaField
        name="message"
        label="Un message pour Laurent (facultatif)"
        hint="Ex. : chapitre à revoir, date du prochain examen…"
        maxLength={1000}
        defaultValue={values.message}
        error={errors.message}
      />

      <input type="hidden" name="sessions" value={JSON.stringify(chosen.map((s) => ({ start: s.start, minutes: s.minutes })))} />

      <div className="grid gap-2">
        <SubmitButton
          pendingLabel="Réservation en cours…"
          disabled={
            chosen.length === 0 ||
            !mode ||
            !studentId ||
            (mode === "in_person" && !addressEditable && !(savedAddress.address && normalizedPostal)) ||
            (mode === "in_person" && typedOutOfArea)
          }
        >
          {chosen.length > 1 ? `Confirmer les ${chosen.length} séances` : "Confirmer la réservation"}
        </SubmitButton>
        <p className="text-sm text-muted-foreground">
          Paiement par virement Interac. Les instructions s&apos;affichent après la réservation.
        </p>
        <p className="text-sm text-muted-foreground">{cancellationPolicy}</p>
      </div>
    </>
  );
}
