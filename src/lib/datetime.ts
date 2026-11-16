/** Every date shown to users is rendered in this zone, regardless of the device's zone. */
export const APP_TIME_ZONE = "America/Toronto";
const LOCALE = "fr-CA";

const dateFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: APP_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
});

const timeFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: APP_TIME_ZONE,
  hour: "numeric",
  minute: "2-digit",
});

/** « mercredi 18 novembre à 18 h 00 » */
export function formatDateTime(iso: string | Date): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  return `${dateFormatter.format(date)} à ${timeFormatter.format(date)}`;
}

/** « mercredi 18 novembre » */
export function formatDate(iso: string | Date): string {
  return dateFormatter.format(typeof iso === "string" ? new Date(iso) : iso);
}

/** « 18 h 00 » */
export function formatTime(iso: string | Date): string {
  return timeFormatter.format(typeof iso === "string" ? new Date(iso) : iso);
}

/** Calendar date (YYYY-MM-DD) of an instant, as seen in America/Toronto. */
export function toLocalDateKey(iso: string | Date): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Adds whole days to a calendar date key (YYYY-MM-DD), independent of any time zone. */
export function addDaysToDateKey(dateKey: string, days: number): string {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Groups items by their local (America/Toronto) calendar day, keeping input order. */
export function groupByLocalDate<T>(items: readonly T[], getInstant: (item: T) => string): { dateKey: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = toLocalDateKey(getInstant(item));
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return [...groups].map(([dateKey, grouped]) => ({ dateKey, items: grouped }));
}

/** 60 → « 1 h », 90 → « 1 h 30 », 30 → « 30 min » */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, "0")}`;
}

/** Whole minutes between two instants. */
export function minutesBetween(startIso: string, endIso: string): number {
  return Math.round((Date.parse(endIso) - Date.parse(startIso)) / 60000);
}

/** Minutes since local (America/Toronto) midnight: 16:30 → 990. */
export function localMinutesOfDay(iso: string | Date): number {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
}

/** 975 → « 16 h 15 » (same output as formatTime, without Intl: identical on server and client). */
export function formatMinutesOfDay(minutes: number): string {
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
}

/** ISO weekday (1 = Monday … 7 = Sunday) of a calendar date key. */
export function isoWeekdayOfDateKey(dateKey: string): number {
  const day = new Date(`${dateKey}T12:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

const shortDayFormatter = new Intl.DateTimeFormat(LOCALE, { timeZone: APP_TIME_ZONE, weekday: "short", day: "numeric" });
const dayMonthFormatter = new Intl.DateTimeFormat(LOCALE, { timeZone: APP_TIME_ZONE, day: "numeric", month: "long" });

/** Noon UTC of a date key: the same calendar day in America/Toronto. */
function dateKeyToInstant(dateKey: string): Date {
  return new Date(`${dateKey}T12:00:00Z`);
}

/** « lun. 17 » */
export function formatShortDay(dateKey: string): string {
  return shortDayFormatter.format(dateKeyToInstant(dateKey));
}

/** « 17 novembre » */
export function formatDayMonth(dateKey: string): string {
  return dayMonthFormatter.format(dateKeyToInstant(dateKey));
}

/** « lundi 17 novembre » for a date key. */
export function formatDateKey(dateKey: string): string {
  return formatDate(dateKeyToInstant(dateKey));
}

/** Monday (date key) of the local week containing dateKey. */
export function mondayOf(dateKey: string): string {
  return addDaysToDateKey(dateKey, 1 - isoWeekdayOfDateKey(dateKey));
}

const monthYearFormatter = new Intl.DateTimeFormat(LOCALE, { timeZone: APP_TIME_ZONE, month: "long", year: "numeric" });

/** « 2026-11 » for a date key. */
export function monthKeyOf(dateKey: string): string {
  return dateKey.slice(0, 7);
}

/** Adds whole months to a month key (« 2026-11 » + 2 → « 2027-01 »). */
export function addMonthsToMonthKey(monthKey: string, months: number): string {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + months, 1, 12));
  return date.toISOString().slice(0, 7);
}

/** « novembre 2026 » */
export function formatMonthYear(monthKey: string): string {
  return monthYearFormatter.format(new Date(`${monthKey}-15T12:00:00Z`));
}

/**
 * Date keys of a Monday-first month grid: from the Monday on or before the 1st
 * through the Sunday on or after the last day (5 or 6 full weeks).
 */
export function monthGridDateKeys(monthKey: string): string[] {
  const first = `${monthKey}-01`;
  const last = addDaysToDateKey(`${addMonthsToMonthKey(monthKey, 1)}-01`, -1);
  const start = mondayOf(first);
  const end = addDaysToDateKey(mondayOf(last), 6);
  const keys: string[] = [];
  for (let key = start; key <= end; key = addDaysToDateKey(key, 1)) keys.push(key);
  return keys;
}

/** « 08:30:00 » (Postgres time) → « 8 h 30 » */
export function formatLocalTime(time: string): string {
  const [hours, minutes] = time.split(":");
  return `${Number(hours)} h ${minutes}`;
}
