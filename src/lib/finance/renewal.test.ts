import { describe, expect, it } from "vitest";
import { utcDate } from "@/lib/dates";
import { RENEWAL_WINDOW_DAYS, renewalLabel, renewalReminders } from "./renewal";

const today = utcDate(2026, 12, 14);
const m = (id: string, termEnd: Date) => ({ id, termEnd });

describe("renewalReminders", () => {
  it("uses a 120-day window, inclusive", () => {
    expect(RENEWAL_WINDOW_DAYS).toBe(120);
    // 2026-12-14 + 120 days = 2027-04-13
    const result = renewalReminders(
      [m("in", utcDate(2027, 4, 13)), m("out", utcDate(2027, 4, 14))],
      today,
    );
    expect(result.map((r) => [r.mortgage.id, r.daysLeft])).toEqual([["in", 120]]);
  });

  it("flags ended terms as overdue and sorts soonest first", () => {
    const result = renewalReminders(
      [m("later", utcDate(2027, 2, 1)), m("ended", utcDate(2026, 12, 1)), m("today", today)],
      today,
    );
    expect(result.map((r) => [r.mortgage.id, r.daysLeft, r.overdue])).toEqual([
      ["ended", -13, true],
      ["today", 0, false],
      ["later", 49, false],
    ]);
  });

  it("counts across a leap day correctly", () => {
    const [r] = renewalReminders([m("x", utcDate(2028, 3, 1))], utcDate(2028, 2, 1));
    expect(r.daysLeft).toBe(29);
  });

  it("returns nothing when no term is close", () => {
    expect(renewalReminders([m("far", utcDate(2029, 1, 1))], today)).toEqual([]);
  });
});

describe("renewalLabel", () => {
  it("reads naturally", () => {
    expect(renewalLabel({ daysLeft: 49 })).toBe("Renews in 49 days");
    expect(renewalLabel({ daysLeft: 1 })).toBe("Renews in 1 day");
    expect(renewalLabel({ daysLeft: 0 })).toBe("Renews today");
    expect(renewalLabel({ daysLeft: -13 })).toBe("Term ended 13 days ago");
  });
});
