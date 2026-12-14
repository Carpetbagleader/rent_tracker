import { describe, expect, it } from "vitest";
import { utcDate } from "@/lib/dates";
import {
  describePlan,
  isAutoSyncDue,
  planChangeCount,
  planRateSync,
  syncStartDate,
} from "./sync-plan";

const start = utcDate(2025, 10, 1);
const end = utcDate(2026, 12, 14);
const points = [
  { date: utcDate(2025, 10, 1), primeRateBps: 470 },
  { date: utcDate(2025, 11, 5), primeRateBps: 445 },
  { date: utcDate(2026, 11, 4), primeRateBps: 470 },
];

describe("planRateSync", () => {
  it("creates everything into an empty table", () => {
    const plan = planRateSync([], points, start, end);
    expect(plan.create).toEqual(points);
    expect(plan.update).toEqual([]);
    expect(plan.remove).toEqual([]);
    expect(planChangeCount(plan)).toBe(3);
  });

  it("is a no-op when the bank rows already match", () => {
    const existing = points.map((p, i) => ({
      id: `b${i}`,
      effectiveDate: p.date,
      primeRateBps: p.primeRateBps,
      source: "bank_of_canada",
    }));
    expect(planChangeCount(planRateSync(existing, points, start, end))).toBe(0);
  });

  it("replaces sample rows in the range, keeps those before it", () => {
    const existing = [
      { id: "old", effectiveDate: utcDate(2024, 6, 6), primeRateBps: 695, source: "seed" },
      { id: "s1", effectiveDate: utcDate(2025, 10, 30), primeRateBps: 445, source: "seed" },
      { id: "s2", effectiveDate: utcDate(2025, 11, 5), primeRateBps: 440, source: "seed" },
    ];
    const plan = planRateSync(existing, points, start, end);
    expect(plan.remove).toEqual(["s1"]);
    expect(plan.update).toEqual([{ id: "s2", primeRateBps: 445 }]);
    expect(plan.create.map((p) => p.primeRateBps)).toEqual([470, 470]);
  });

  it("never touches manual entries", () => {
    const existing = [
      { id: "m1", effectiveDate: utcDate(2025, 11, 5), primeRateBps: 444, source: "manual" },
      { id: "m2", effectiveDate: utcDate(2026, 10, 29), primeRateBps: 470, source: "manual" },
    ];
    const plan = planRateSync(existing, points, start, end);
    expect(plan.keptManual).toBe(1);
    expect(plan.update).toEqual([]);
    expect(plan.remove).toEqual([]);
    expect(plan.create).toHaveLength(2);
  });

  it("updates or removes outdated bank rows (the bank revised its data)", () => {
    const existing = [
      {
        id: "b1",
        effectiveDate: utcDate(2025, 11, 5),
        primeRateBps: 450,
        source: "bank_of_canada",
      },
      { id: "b2", effectiveDate: utcDate(2026, 1, 7), primeRateBps: 420, source: "bank_of_canada" },
    ];
    const plan = planRateSync(existing, points, start, end);
    expect(plan.update).toEqual([{ id: "b1", primeRateBps: 445 }]);
    expect(plan.remove).toEqual(["b2"]);
  });
});

describe("syncStartDate", () => {
  const today = utcDate(2026, 12, 14);

  it("defaults to two years back", () => {
    expect(syncStartDate(null, today)).toEqual(utcDate(2024, 12, 14));
  });

  it("goes back far enough for an older variable mortgage", () => {
    expect(syncStartDate(utcDate(2023, 3, 1), today)).toEqual(utcDate(2023, 1, 30));
  });

  it("never fetches less than two years", () => {
    expect(syncStartDate(utcDate(2026, 6, 1), today)).toEqual(utcDate(2024, 12, 14));
  });
});

describe("isAutoSyncDue", () => {
  const now = new Date("2026-12-14T18:00:00Z");
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000);

  it("runs when it has never run", () => {
    expect(isAutoSyncDue(null, null, now)).toBe(true);
  });

  it("waits 12 hours after a success", () => {
    expect(isAutoSyncDue(hoursAgo(11), hoursAgo(11), now)).toBe(false);
    expect(isAutoSyncDue(hoursAgo(13), hoursAgo(13), now)).toBe(true);
  });

  it("retries a failure after an hour, not sooner", () => {
    expect(isAutoSyncDue(hoursAgo(30), hoursAgo(0.5), now)).toBe(false);
    expect(isAutoSyncDue(hoursAgo(30), hoursAgo(2), now)).toBe(true);
    expect(isAutoSyncDue(null, hoursAgo(2), now)).toBe(true);
  });
});

describe("describePlan", () => {
  const base = { create: [], update: [], remove: [], keptManual: 0 };
  const point = { date: utcDate(2026, 1, 1), primeRateBps: 470 };

  it("summarizes what changed", () => {
    expect(describePlan(base)).toBe("Already up to date");
    expect(
      describePlan({
        ...base,
        create: [point, point],
        update: [{ id: "a", primeRateBps: 1 }],
        remove: ["x"],
      }),
    ).toBe("2 added, 1 updated, 1 removed");
    expect(describePlan({ ...base, keptManual: 1 })).toBe(
      "Already up to date; kept 1 manual entry",
    );
    expect(describePlan({ ...base, create: [point], keptManual: 2 })).toBe(
      "1 added; kept 2 manual entries",
    );
  });
});
