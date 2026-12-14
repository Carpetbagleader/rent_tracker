// Applies a prime-rate sync to the database. The decisions are in ./sync-plan.ts (pure, tested).
//
// When it runs: automatically when someone opens the app (there are no logins yet; Milestone 3
// will call autoSyncPrimeRates() right after sign-in instead), throttled by isAutoSyncDue so the
// Bank of Canada is asked at most every 12 hours (or every hour after a failure). The "Refresh
// now" button on the Prime rate page runs it on demand.
import "server-only";
import { db } from "@/lib/db";
import { todayInTimeZone } from "@/lib/dates";
import { fetchPrimeObservations, toChangePoints } from "./bank-of-canada";
import {
  describePlan,
  isAutoSyncDue,
  planChangeCount,
  planRateSync,
  syncStartDate,
} from "./sync-plan";

export const SYNC_SOURCE = "bank_of_canada";
export type SyncTrigger = "auto" | "manual";

export interface SyncResult {
  ok: boolean;
  changes: number;
  message: string;
}

// One sync at a time per server process (two tabs opening at once share the same run).
let inFlight: Promise<SyncResult> | null = null;

export function syncPrimeRates(trigger: SyncTrigger): Promise<SyncResult> {
  inFlight ??= runSync(trigger).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/** Run a sync if one is due. Never throws: a failed sync must not break a page. */
export async function autoSyncPrimeRates(): Promise<SyncResult | null> {
  try {
    const { lastSuccess, lastAttempt } = await lastSyncRuns();
    if (
      !isAutoSyncDue(lastSuccess?.startedAt ?? null, lastAttempt?.startedAt ?? null, new Date())
    ) {
      return null;
    }
    return await syncPrimeRates("auto");
  } catch (error) {
    console.error("Automatic prime rate sync failed", error);
    return null;
  }
}

async function runSync(trigger: SyncTrigger): Promise<SyncResult> {
  const run = await db.syncRun.create({
    data: { source: SYNC_SOURCE, trigger, status: "running" },
  });
  try {
    const today = todayInTimeZone();
    const earliest = await db.mortgage.findFirst({
      where: { type: "variable" },
      orderBy: { termStart: "asc" },
      select: { termStart: true },
    });
    const start = syncStartDate(earliest?.termStart ?? null, today);
    const points = toChangePoints(await fetchPrimeObservations(start, today));
    if (points.length === 0) throw new Error("The Bank of Canada returned no prime rates");

    const existing = await db.rateHistory.findMany();
    const plan = planRateSync(existing, points, start, today);
    await db.$transaction([
      db.rateHistory.deleteMany({ where: { id: { in: plan.remove } } }),
      ...plan.update.map((u) =>
        db.rateHistory.update({
          where: { id: u.id },
          data: { primeRateBps: u.primeRateBps, source: SYNC_SOURCE },
        }),
      ),
      db.rateHistory.createMany({
        data: plan.create.map((p) => ({
          effectiveDate: p.date,
          primeRateBps: p.primeRateBps,
          source: SYNC_SOURCE,
        })),
      }),
    ]);

    const changes = planChangeCount(plan);
    const message = describePlan(plan);
    await db.syncRun.update({
      where: { id: run.id },
      data: { status: "success", changes, message, finishedAt: new Date() },
    });
    return { ok: true, changes, message };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db.syncRun.update({
      where: { id: run.id },
      data: { status: "error", message, finishedAt: new Date() },
    });
    return { ok: false, changes: 0, message };
  }
}

export async function lastSyncRuns() {
  const [lastSuccess, lastAttempt] = await Promise.all([
    db.syncRun.findFirst({
      where: { source: SYNC_SOURCE, status: "success" },
      orderBy: { startedAt: "desc" },
    }),
    db.syncRun.findFirst({ where: { source: SYNC_SOURCE }, orderBy: { startedAt: "desc" } }),
  ]);
  return { lastSuccess, lastAttempt };
}
