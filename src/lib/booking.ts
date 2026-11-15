import type { SessionMode } from "@/lib/catalog";

// Pure booking rules shared by the booking form (client) and the Server Action.
// The database (book_sessions) stays the source of truth and re-checks everything.

export const MIN_SESSION_MINUTES = 60;
export const MAX_SESSION_MINUTES = 180;
export const SESSION_MINUTES_STEP = 30;
export const MAX_SESSIONS_PER_BOOKING = 10;

/** A free cell of the booking grid (slot_step_minutes long). */
export type FreeCell = { start: string; end: string; modes: SessionMode[] };

/** Consecutive selected cells merged into one session. */
export type PlannedSession = {
  start: string;
  end: string;
  minutes: number;
  cellStarts: string[];
  /** Modes offered by every cell of the session. */
  modes: SessionMode[];
};

export type SessionIssue = "too_short" | "too_long" | "no_common_mode";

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

export function isValidSessionLength(minutes: number): boolean {
  return (
    Number.isInteger(minutes) &&
    minutes >= MIN_SESSION_MINUTES &&
    minutes <= MAX_SESSION_MINUTES &&
    minutes % SESSION_MINUTES_STEP === 0
  );
}

/** Sorts cells chronologically (ISO strings with different offsets do not sort lexically). */
export function sortCells<T extends { start: string }>(cells: readonly T[]): T[] {
  return [...cells].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}

function touches(previousEnd: string, nextStart: string): boolean {
  return Date.parse(previousEnd) === Date.parse(nextStart);
}

/** Merges selected cells into sessions: cells that follow each other form one session. */
export function groupSelectedCells(cells: readonly FreeCell[], selected: ReadonlySet<string>): PlannedSession[] {
  const sessions: PlannedSession[] = [];
  let current: PlannedSession | null = null;

  for (const cell of sortCells(cells)) {
    if (!selected.has(cell.start)) {
      current = null;
      continue;
    }
    if (current && touches(current.end, cell.start)) {
      current.end = cell.end;
      current.cellStarts.push(cell.start);
      current.modes = current.modes.filter((mode) => cell.modes.includes(mode));
    } else {
      current = { start: cell.start, end: cell.end, minutes: 0, cellStarts: [cell.start], modes: [...cell.modes] };
      sessions.push(current);
    }
  }

  for (const session of sessions) {
    session.minutes = Math.round((Date.parse(session.end) - Date.parse(session.start)) / 60000);
  }
  return sessions;
}

export function sessionIssue(session: PlannedSession): SessionIssue | null {
  if (session.minutes < MIN_SESSION_MINUTES) return "too_short";
  if (session.minutes > MAX_SESSION_MINUTES) return "too_long";
  if (session.modes.length === 0) return "no_common_mode";
  return null;
}

/** Modes usable for the whole booking (offered by every session). */
export function commonModes(sessions: readonly PlannedSession[]): SessionMode[] {
  if (sessions.length === 0) return [];
  return sessions.reduce<SessionMode[]>(
    (modes, session) => modes.filter((mode) => session.modes.includes(mode)),
    [...sessions[0].modes],
  );
}

/**
 * Applies a tap on a cell and returns the new selection.
 * - Unselected cell next to a selected run: extends that run by one cell.
 * - Isolated unselected cell: selects one hour (the cell and the next free one, or the previous one).
 * - Selected cell: removes it, then drops any run left shorter than one hour.
 */
export function toggleCell(cells: readonly FreeCell[], selected: ReadonlySet<string>, cellStart: string): Set<string> {
  const ordered = sortCells(cells);
  const index = ordered.findIndex((cell) => cell.start === cellStart);
  const next = new Set(selected);
  if (index === -1) return next;

  const cell = ordered[index];
  const before = index > 0 && touches(ordered[index - 1].end, cell.start) ? ordered[index - 1] : null;
  const after = index < ordered.length - 1 && touches(cell.end, ordered[index + 1].start) ? ordered[index + 1] : null;

  if (next.has(cellStart)) {
    next.delete(cellStart);
    return pruneShortRuns(ordered, next);
  }

  next.add(cellStart);
  const extendsRun = (before && next.has(before.start)) || (after && next.has(after.start));
  if (!extendsRun) {
    if (after) next.add(after.start);
    else if (before) next.add(before.start);
  }
  return next;
}

function pruneShortRuns(ordered: readonly FreeCell[], selected: Set<string>): Set<string> {
  for (const session of groupSelectedCells(ordered, selected)) {
    if (session.minutes < MIN_SESSION_MINUTES) {
      for (const start of session.cellStarts) selected.delete(start);
    }
  }
  return selected;
}

/** Removes every cell of one planned session. */
export function removeSession(selected: ReadonlySet<string>, session: PlannedSession): Set<string> {
  const next = new Set(selected);
  for (const start of session.cellStarts) next.delete(start);
  return next;
}
