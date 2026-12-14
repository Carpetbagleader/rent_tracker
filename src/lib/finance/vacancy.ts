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

export type VacancyChange =
  | { kind: "create"; startDate: Date }
  | { kind: "close"; id: string; endDate: Date }
  | { kind: "delete"; id: string }
  | { kind: "move"; id: string; startDate: Date };

export type StatusChangePlan =
  { ok: true; changes: VacancyChange[] } | { ok: false; message: string };

/**
 * Change a unit's status as of a date (not just "today"), and say how its vacancy periods must
 * change:
 * - occupied -> vacant: a new vacancy starts on `asOf`.
 * - vacant -> occupied: the open vacancy ends the day before `asOf` (deleted if that leaves no
 *   vacant day, see closeVacancy).
 * - vacant -> vacant with a different date: correct the "vacant since" date.
 * - occupied -> occupied: nothing to do.
 * Dates in the future, or ones that would overlap an earlier (closed) vacancy, are refused.
 */
export function planStatusChange(
  current: {
    status: "occupied" | "vacant";
    vacancies: readonly { id: string; startDate: Date; endDate: Date | null }[];
  },
  newStatus: "occupied" | "vacant",
  asOf: Date,
  today: Date,
): StatusChangePlan {
  if (asOf.getTime() > today.getTime()) {
    return { ok: false, message: "Pick today or an earlier date" };
  }
  const open = current.vacancies.filter((v) => v.endDate === null);
  const lastClosedEnd = current.vacancies
    .filter((v) => v.endDate !== null)
    .reduce<Date | null>((latest, v) => maxDate(latest ?? v.endDate!, v.endDate!), null);
  const overlapsEarlier = lastClosedEnd !== null && asOf.getTime() <= lastClosedEnd.getTime();
  const overlapMessage = () =>
    `That date overlaps an earlier vacancy (it ended ${lastClosedEnd!.toISOString().slice(0, 10)}). Pick a later date.`;

  if (newStatus === "vacant") {
    if (overlapsEarlier) return { ok: false, message: overlapMessage() };
    if (open.length === 0) return { ok: true, changes: [{ kind: "create", startDate: asOf }] };
    // Already vacant: keep one open period and set its start to the chosen date.
    const [keep, ...extra] = open;
    const changes: VacancyChange[] = extra.map((v) => ({ kind: "delete", id: v.id }));
    if (keep.startDate.getTime() !== asOf.getTime()) {
      changes.push({ kind: "move", id: keep.id, startDate: asOf });
    }
    return { ok: true, changes };
  }

  // newStatus === "occupied"
  const changes: VacancyChange[] = [];
  for (const v of open) {
    if (asOf.getTime() < v.startDate.getTime()) {
      return {
        ok: false,
        message: `The unit has been vacant since ${v.startDate.toISOString().slice(0, 10)}; pick that date or later.`,
      };
    }
    const result = closeVacancy(v.startDate, asOf);
    changes.push(
      result.kind === "delete"
        ? { kind: "delete", id: v.id }
        : { kind: "close", id: v.id, endDate: result.endDate },
    );
  }
  return { ok: true, changes };
}

/**
 * A new lease on a vacant unit means the tenant moved in: plan marking the unit occupied as of
 * the lease start (or the first vacant day, if the lease started earlier). Returns null when
 * nothing should change: the unit isn't vacant, or the lease hasn't started yet.
 */
export function planMoveIn(
  current: {
    status: "occupied" | "vacant";
    vacancies: readonly { id: string; startDate: Date; endDate: Date | null }[];
  },
  leaseStart: Date,
  today: Date,
): VacancyChange[] | null {
  if (current.status !== "vacant" || leaseStart.getTime() > today.getTime()) return null;
  const openStarts = current.vacancies.filter((v) => v.endDate === null).map((v) => v.startDate);
  const asOf = openStarts.reduce((latest, d) => maxDate(latest, d), leaseStart);
  const plan = planStatusChange(current, "occupied", asOf, today);
  return plan.ok ? plan.changes : null;
}
