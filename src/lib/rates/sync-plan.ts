// Pure decisions for syncing the prime rate history. No database or network here, so every
// rule is unit-tested; src/lib/rates/sync.ts applies the plan to the database.
import { addDays } from "@/lib/dates";
import type { PrimeObservation } from "./bank-of-canada";

/** Automatic refresh at most this often after a success... */
export const AUTO_SYNC_AFTER_SUCCESS_MS = 12 * 60 * 60 * 1000;
/** ...and at most this often after a failure (so a down API isn't hammered). */
export const AUTO_SYNC_AFTER_FAILURE_MS = 60 * 60 * 1000;
/** With no variable mortgages, fetch this much history. */
export const DEFAULT_HISTORY_DAYS = 2 * 365;

export interface ExistingRate {
  id: string;
  effectiveDate: Date;
  primeRateBps: number;
  source: string;
}

export interface SyncPlan {
  create: PrimeObservation[];
  update: { id: string; primeRateBps: number }[];
  /** Rows to remove: sample (seed) rows and outdated bank rows inside the fetched range. */
  remove: string[];
  /** Bank change points skipped because a manual entry exists on that date. */
  keptManual: number;
}

/**
 * Merge fetched change points into the stored history for [start, end]:
 * - manual rows are never touched (the user may know the lender's exact date);
 * - seed (sample) rows in the range are removed: real data replaces them;
 * - bank rows are created, updated, or removed to match the fetched change points.
 * Rows outside the range are left alone.
 */
export function planRateSync(
  existing: readonly ExistingRate[],
  changePoints: readonly PrimeObservation[],
  start: Date,
  end: Date,
): SyncPlan {
  const inRange = (d: Date) => d.getTime() >= start.getTime() && d.getTime() <= end.getTime();
  const byDate = new Map(existing.map((r) => [r.effectiveDate.getTime(), r]));
  const pointDates = new Set(changePoints.map((p) => p.date.getTime()));

  const plan: SyncPlan = { create: [], update: [], remove: [], keptManual: 0 };
  for (const point of changePoints) {
    const row = byDate.get(point.date.getTime());
    if (!row) plan.create.push(point);
    else if (row.source === "manual") plan.keptManual += 1;
    else if (row.source === "seed") {
      // Same date as a sample row: overwrite it in place (and mark it as bank data).
      plan.update.push({ id: row.id, primeRateBps: point.primeRateBps });
    } else if (row.primeRateBps !== point.primeRateBps) {
      plan.update.push({ id: row.id, primeRateBps: point.primeRateBps });
    }
  }
  for (const row of existing) {
    if (!inRange(row.effectiveDate) || pointDates.has(row.effectiveDate.getTime())) continue;
    if (row.source === "seed" || row.source === "bank_of_canada") plan.remove.push(row.id);
  }
  return plan;
}

export function planChangeCount(plan: SyncPlan): number {
  return plan.create.length + plan.update.length + plan.remove.length;
}

/** e.g. "2 added, 1 updated, 3 replaced sample rows; kept 1 manual entry" or "Already up to date". */
export function describePlan(plan: SyncPlan): string {
  const parts = [
    plan.create.length > 0 && `${plan.create.length} added`,
    plan.update.length > 0 && `${plan.update.length} updated`,
    plan.remove.length > 0 && `${plan.remove.length} removed`,
  ].filter(Boolean);
  const text = parts.length > 0 ? parts.join(", ") : "Already up to date";
  if (plan.keptManual === 0) return text;
  return `${text}; kept ${plan.keptManual} manual entr${plan.keptManual === 1 ? "y" : "ies"}`;
}

/** First date to fetch: a bit before the earliest variable mortgage, or 2 years back. */
export function syncStartDate(earliestVariableTermStart: Date | null, today: Date): Date {
  const fallback = addDays(today, -DEFAULT_HISTORY_DAYS);
  if (!earliestVariableTermStart) return fallback;
  // 30 days earlier so the rate in effect on the term start is included.
  const wanted = addDays(earliestVariableTermStart, -30);
  return wanted.getTime() < fallback.getTime() ? wanted : fallback;
}

/** Should an automatic (on open / on sign-in) refresh run now? */
export function isAutoSyncDue(
  lastSuccessAt: Date | null,
  lastAttemptAt: Date | null,
  now: Date,
): boolean {
  if (lastAttemptAt && now.getTime() - lastAttemptAt.getTime() < AUTO_SYNC_AFTER_FAILURE_MS) {
    return false;
  }
  if (lastSuccessAt && now.getTime() - lastSuccessAt.getTime() < AUTO_SYNC_AFTER_SUCCESS_MS) {
    return false;
  }
  return true;
}
