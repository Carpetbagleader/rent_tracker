// Vacancy loss: rent we could have earned while a unit sat empty.
//
// For each calendar month, loss = marketRent * vacantDaysInThatMonth / daysInThatMonth,
// rounded to the cent. Prorating per month means a fully vacant month costs exactly one
// month's market rent (February included), and a 31-day month's day is worth a bit less
// than a 30-day month's day.
//
// A vacancy period runs from startDate to endDate, both inclusive (endDate is the last vacant
// day). An open period (endDate null) counts up to `asOf` (normally today), so the numbers
// are "loss so far", not a forecast.

import { addDays, daysInMonth, diffDays, maxDate, minDate, utcDate } from "@/lib/dates";

export interface VacancyInterval {
  startDate: Date;
  endDate: Date | null;
}

interface ClosedInterval {
  start: Date;
  end: Date;
}

/** Clip periods to [rangeStart, rangeEnd], close open ones at asOf, and merge overlaps. */
function normalize(
  periods: readonly VacancyInterval[],
  rangeStart: Date,
  rangeEnd: Date,
  asOf: Date,
): ClosedInterval[] {
  const clipped: ClosedInterval[] = [];
  for (const p of periods) {
    const end = p.endDate ?? asOf;
    const start = maxDate(p.startDate, rangeStart);
    const stop = minDate(end, rangeEnd);
    if (start.getTime() <= stop.getTime()) clipped.push({ start, end: stop });
  }
  clipped.sort((a, b) => a.start.getTime() - b.start.getTime());
  const merged: ClosedInterval[] = [];
  for (const c of clipped) {
    const last = merged.at(-1);
    // Merge overlapping or touching (next day) intervals so no day is counted twice.
    if (last && diffDays(last.end, c.start) <= 1) {
      last.end = maxDate(last.end, c.end);
    } else {
      merged.push({ ...c });
    }
  }
  return merged;
}

/** Number of vacant days within [rangeStart, rangeEnd] (inclusive). */
export function vacantDays(
  periods: readonly VacancyInterval[],
  rangeStart: Date,
  rangeEnd: Date,
  asOf: Date,
): number {
  return normalize(periods, rangeStart, rangeEnd, asOf).reduce(
    (total, i) => total + diffDays(i.start, i.end) + 1,
    0,
  );
}

/** Vacancy loss in cents for one unit over [rangeStart, rangeEnd] (inclusive). */
export function vacancyLossCents(
  marketRentCents: number,
  periods: readonly VacancyInterval[],
  rangeStart: Date,
  rangeEnd: Date,
  asOf: Date,
): number {
  if (rangeEnd.getTime() < rangeStart.getTime()) return 0;
  let total = 0;
  let year = rangeStart.getUTCFullYear();
  let month = rangeStart.getUTCMonth() + 1;
  // Walk month by month so each month is prorated by its own length.
  for (;;) {
    const monthStart = utcDate(year, month, 1);
    if (monthStart.getTime() > rangeEnd.getTime()) break;
    const dim = daysInMonth(year, month);
    const monthEnd = utcDate(year, month, dim);
    const days = vacantDays(
      periods,
      maxDate(monthStart, rangeStart),
      minDate(monthEnd, rangeEnd),
      asOf,
    );
    total += Math.round((marketRentCents * days) / dim);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return total;
}

/**
 * What to do with the open vacancy when a unit becomes occupied on `today`: the last vacant
 * day is yesterday. If the vacancy only started today (toggled by mistake, or same-day
 * move-in), there was no vacant day at all, so the period should be deleted.
 */
export function closeVacancy(
  startDate: Date,
  today: Date,
): { kind: "close"; endDate: Date } | { kind: "delete" } {
  const lastVacantDay = addDays(today, -1);
  if (lastVacantDay.getTime() < startDate.getTime()) return { kind: "delete" };
  return { kind: "close", endDate: lastVacantDay };
}

export interface UnitVacancyInput {
  unitId: string;
  propertyId: string;
  marketRentCents: number;
  periods: readonly VacancyInterval[];
}

export interface VacancySummary {
  byUnit: Record<string, number>;
  byProperty: Record<string, number>;
  totalCents: number;
}

/** Vacancy loss per unit, per property and in total over a date range. */
export function summarizeVacancyLoss(
  units: readonly UnitVacancyInput[],
  rangeStart: Date,
  rangeEnd: Date,
  asOf: Date,
): VacancySummary {
  const byUnit: Record<string, number> = {};
  const byProperty: Record<string, number> = {};
  let totalCents = 0;
  for (const unit of units) {
    const loss = vacancyLossCents(unit.marketRentCents, unit.periods, rangeStart, rangeEnd, asOf);
    byUnit[unit.unitId] = loss;
    byProperty[unit.propertyId] = (byProperty[unit.propertyId] ?? 0) + loss;
    totalCents += loss;
  }
  return { byUnit, byProperty, totalCents };
}
