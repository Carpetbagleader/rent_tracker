// Date helpers.
//
// Two kinds of dates exist in this app:
// 1. Calendar dates (lease start, expense date, rent paid date, ...). They have no time of day,
//    so they're stored as UTC midnight of that calendar day and always formatted in UTC, which
//    shows exactly the day the user entered, whatever the server's timezone.
// 2. Timestamps (createdAt, updatedAt). Shown in the app timezone (America/Toronto).
//
// "Today" is decided in the app timezone: at 9 p.m. in Toronto on Jan 31 it's already
// Feb 1 in UTC, but the app must still say Jan 31.

export const DEFAULT_TIMEZONE = "America/Toronto";

export function appTimeZone(): string {
  return process.env.APP_TIMEZONE || DEFAULT_TIMEZONE;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;

/** "YYYY-MM-DD" -> Date at UTC midnight. Returns null for invalid dates like 2025-02-30. */
export function parseDateOnly(input: string): Date | null {
  const match = DATE_RE.exec(input.trim());
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    return null;
  }
  return date;
}

/** Date (UTC midnight) -> "YYYY-MM-DD". */
export function toDateOnlyString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Build a calendar date (UTC midnight). Month is 1-12. */
export function utcDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

/** Today's calendar date in the given timezone, as UTC midnight. */
export function todayInTimeZone(timeZone: string = appTimeZone(), now: Date = new Date()): Date {
  // en-CA formats as YYYY-MM-DD.
  const text = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const parsed = parseDateOnly(text);
  if (!parsed) throw new Error(`Could not compute today's date from "${text}"`);
  return parsed;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** Whole days from a to b (b - a). Both must be calendar dates (UTC midnight). */
export function diffDays(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / DAY_MS);
}

/**
 * Add months, clamping the day to the end of the target month and never drifting:
 * Jan 31 + 1 month = Feb 28/29, Jan 31 + 2 months = Mar 31.
 */
export function addMonthsClamped(date: Date, months: number, anchorDay?: number): Date {
  const day = anchorDay ?? date.getUTCDate();
  const total = date.getUTCFullYear() * 12 + date.getUTCMonth() + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return utcDate(year, month, Math.min(day, daysInMonth(year, month)));
}

export function minDate(a: Date, b: Date): Date {
  return a.getTime() <= b.getTime() ? a : b;
}

export function maxDate(a: Date, b: Date): Date {
  return a.getTime() >= b.getTime() ? a : b;
}

// ---------- Months ("YYYY-MM") ----------

export type MonthKey = string;

export function parseMonthKey(input: string): { year: number; month: number } | null {
  const match = MONTH_RE.exec(input.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

export function monthKeyOf(date: Date): MonthKey {
  return toDateOnlyString(date).slice(0, 7);
}

export function monthKey(year: number, month: number): MonthKey {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** First and last calendar day (inclusive) of a month key. */
export function monthBounds(key: MonthKey): { start: Date; end: Date } {
  const parsed = parseMonthKey(key);
  if (!parsed) throw new Error(`Invalid month key "${key}"`);
  const { year, month } = parsed;
  return { start: utcDate(year, month, 1), end: utcDate(year, month, daysInMonth(year, month)) };
}

export function shiftMonthKey(key: MonthKey, months: number): MonthKey {
  const { start } = monthBounds(key);
  return monthKeyOf(addMonthsClamped(start, months));
}

/** Due date of a monthly obligation in a month; day 31 becomes the last day of short months. */
export function dueDateInMonth(key: MonthKey, dueDay: number): Date {
  const parsed = parseMonthKey(key);
  if (!parsed) throw new Error(`Invalid month key "${key}"`);
  const { year, month } = parsed;
  return utcDate(year, month, Math.min(dueDay, daysInMonth(year, month)));
}

// ---------- Formatting ----------

/** Format a calendar date, e.g. "Mar 5, 2025". */
export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

/** Format a timestamp in the app timezone, e.g. "Mar 5, 2025, 3:04 p.m.". */
export function formatTimestamp(date: Date, timeZone: string = appTimeZone()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

/** "2025-03" -> "March 2025". */
export function formatMonthKey(key: MonthKey): string {
  const { start } = monthBounds(key);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
  }).format(start);
}

/** A number of months as "24 yr 9 mo" (rounded to the nearest month). */
export function formatMonthsDuration(months: number): string {
  const whole = Math.round(months);
  return `${Math.floor(whole / 12)} yr ${whole % 12} mo`;
}
