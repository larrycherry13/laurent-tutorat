import type { SessionMode } from "@/lib/catalog";

// Pure booking rules shared by the booking form (client) and the Server Action.
// The database (book_sessions) stays the source of truth and re-checks everything.

export const MIN_SESSION_MINUTES = 60;
export const MAX_SESSION_MINUTES = 180;
export const SESSION_MINUTES_STEP = 30;
export const SESSION_LENGTHS = [60, 90, 120, 150, 180] as const;
export const MAX_SESSIONS_PER_BOOKING = 10;

/** Starts shown to parents within a free stretch are this far apart. */
const DISPLAYED_START_SPACING_MS = 30 * 60000;

/** A bookable start (get_available_starts): the longest session that fits there, per mode (0 = impossible). */
export type StartOption = { start: string; maxOnline: number; maxInPerson: number };

/** A day of the booking page; minuteOfDay (local) lets the client label times without Intl. */
export type StartDay = {
  dateKey: string;
  label: string;
  options: (StartOption & { minuteOfDay: number })[];
};

/** A session chosen in the booking form, not booked yet. */
export type PlannedSession = { start: string; minutes: number };

/** Prorated price from the hourly rate (same rounding as book_sessions). */
export function sessionPriceCents(hourlyCents: number, minutes: number): number {
  return Math.round((hourlyCents * minutes) / 60);
}

/** Fee owed for a late cancellation (same rounding as cancel_session). */
export function lateCancellationFeeCents(priceCents: number, feePercent: number): number {
  return Math.round((priceCents * feePercent) / 100);
}

/** Policy sentence shown before booking, on the confirmation page and in the confirmation email. */
export function cancellationPolicyText(windowHours: number, feePercent: number): string {
  const late =
    feePercent > 0
      ? ` Ensuite, ${feePercent === 100 ? "la séance est due au complet" : `${feePercent} % du montant de la séance est dû`}.`
      : "";
  return `Annulation gratuite jusqu'à ${windowHours} h avant la séance.${late} Une absence sans annulation est facturée au complet.`;
}

/** « g1l2a3 », « G1L-2A3 » → « G1L 2A3 »; null when it is not a Canadian postal code. */
export function normalizePostalCode(raw: string): string | null {
  const compact = raw.replace(/[\s-]/g, "").toUpperCase();
  return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(compact) ? `${compact.slice(0, 3)} ${compact.slice(3)}` : null;
}

/** Travel fee of one in-person session (same rule as book_sessions: free inside the listed FSAs). */
export function travelFeeCents(postalCode: string | null, freePrefixes: readonly string[], feeCents: number): number {
  if (!postalCode) return 0;
  return freePrefixes.includes(postalCode.slice(0, 3)) ? 0 : feeCents;
}

/** Late-cancellation fee of a booked session: the travel fee is never part of it (no trip happened). */
export function sessionLateFeeCents(
  session: { price_cents: number; travel_fee_cents: number },
  feePercent: number,
): number {
  return lateCancellationFeeCents(session.price_cents - session.travel_fee_cents, feePercent);
}

export function isValidSessionLength(minutes: number): boolean {
  return (
    Number.isInteger(minutes) &&
    minutes >= MIN_SESSION_MINUTES &&
    minutes <= MAX_SESSION_MINUTES &&
    minutes % SESSION_MINUTES_STEP === 0
  );
}

export function maxMinutesFor(option: StartOption, mode: SessionMode): number {
  return mode === "online" ? option.maxOnline : option.maxInPerson;
}

/** Travel buffer between two sessions of the same booking (they share one mode). */
export function bufferFor(mode: SessionMode, travelBufferMinutes: number): number {
  return mode === "in_person" ? travelBufferMinutes : 0;
}

/** True when two sessions overlap or are closer than bufferMinutes (same rule as free_ranges). */
export function sessionsConflict(a: PlannedSession, b: PlannedSession, bufferMinutes: number): boolean {
  const buffer = bufferMinutes * 60000;
  const aStart = Date.parse(a.start);
  const bStart = Date.parse(b.start);
  return aStart < bStart + b.minutes * 60000 + buffer && bStart < aStart + a.minutes * 60000 + buffer;
}

/**
 * Starts to show for one day: bookable for this length and mode, compatible with the sessions
 * already chosen, and 30 minutes apart within each free stretch. A stretch that begins right
 * after a session (e.g. 17:15 after an in-person session ending at 17:00 plus the travel
 * buffer) therefore starts its own sequence: 17:15, 17:45, 18:15…
 */
export function visibleStarts<T extends StartOption>(
  options: readonly T[],
  minutes: number,
  mode: SessionMode,
  chosen: readonly PlannedSession[],
  bufferMinutes: number,
): T[] {
  const shown: T[] = [];
  let lastShown = -Infinity;
  for (const option of [...options].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))) {
    if (maxMinutesFor(option, mode) < minutes) continue;
    if (chosen.some((session) => sessionsConflict({ start: option.start, minutes }, session, bufferMinutes))) continue;
    const at = Date.parse(option.start);
    if (at < lastShown + DISPLAYED_START_SPACING_MS) continue;
    shown.push(option);
    lastShown = at;
  }
  return shown;
}
