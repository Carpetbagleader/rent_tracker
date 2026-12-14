// Mortgage renewal reminders: a mortgage needs attention once its term end is within
// RENEWAL_WINDOW_DAYS of today (lenders usually send renewal offers ~120 days ahead, and that's
// when shopping around is worth it). A term end in the past is flagged as overdue.
import { diffDays } from "@/lib/dates";

export const RENEWAL_WINDOW_DAYS = 120;

export interface RenewalReminder<T> {
  mortgage: T;
  daysLeft: number; // negative = term already ended
  overdue: boolean;
}

/** Mortgages whose term ends within the window (or already ended), soonest first. */
export function renewalReminders<T extends { termEnd: Date }>(
  mortgages: readonly T[],
  today: Date,
  windowDays = RENEWAL_WINDOW_DAYS,
): RenewalReminder<T>[] {
  return mortgages
    .map((mortgage) => {
      const daysLeft = diffDays(today, mortgage.termEnd);
      return { mortgage, daysLeft, overdue: daysLeft < 0 };
    })
    .filter((r) => r.daysLeft <= windowDays)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

/** Short text for a reminder, e.g. "Renews in 49 days" or "Term ended 13 days ago". */
export function renewalLabel(r: { daysLeft: number }): string {
  const plural = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
  if (r.daysLeft < 0) return `Term ended ${plural(-r.daysLeft)} ago`;
  if (r.daysLeft === 0) return "Renews today";
  return `Renews in ${plural(r.daysLeft)}`;
}
