import { describe, expect, it } from "vitest";
import {
  addMonthsClamped,
  daysInMonth,
  dueDateInMonth,
  formatDate,
  formatMonthsDuration,
  formatMonthKey,
  monthBounds,
  parseDateOnly,
  parseMonthKey,
  shiftMonthKey,
  todayInTimeZone,
  toDateOnlyString,
  utcDate,
} from "./dates";

describe("parseDateOnly", () => {
  it("parses to UTC midnight", () => {
    expect(parseDateOnly("2025-03-05")?.toISOString()).toBe("2025-03-05T00:00:00.000Z");
  });

  it("rejects impossible dates", () => {
    expect(parseDateOnly("2025-02-29")).toBeNull();
    expect(parseDateOnly("2025-13-01")).toBeNull();
    expect(parseDateOnly("March 5")).toBeNull();
  });

  it("accepts Feb 29 in a leap year", () => {
    expect(parseDateOnly("2024-02-29")).toEqual(utcDate(2024, 2, 29));
  });
});

describe("todayInTimeZone", () => {
  it("uses Toronto's calendar day, not UTC's", () => {
    // 2025-02-01 02:30 UTC is still Jan 31 at 9:30 p.m. in Toronto.
    const now = new Date("2025-02-01T02:30:00Z");
    expect(toDateOnlyString(todayInTimeZone("America/Toronto", now))).toBe("2025-01-31");
  });

  it("handles daylight saving time (EDT is UTC-4)", () => {
    const now = new Date("2025-07-01T03:30:00Z"); // 11:30 p.m. Jun 30 EDT
    expect(toDateOnlyString(todayInTimeZone("America/Toronto", now))).toBe("2025-06-30");
  });
});

describe("months", () => {
  it("knows month lengths, including leap years", () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2025, 2)).toBe(28);
    expect(daysInMonth(2100, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
  });

  it("adds months without drifting off the anchor day", () => {
    expect(addMonthsClamped(utcDate(2025, 1, 31), 1)).toEqual(utcDate(2025, 2, 28));
    expect(addMonthsClamped(utcDate(2025, 1, 31), 2)).toEqual(utcDate(2025, 3, 31));
    expect(addMonthsClamped(utcDate(2025, 11, 15), 3)).toEqual(utcDate(2026, 2, 15));
    expect(addMonthsClamped(utcDate(2025, 1, 15), -1)).toEqual(utcDate(2024, 12, 15));
  });

  it("month keys", () => {
    expect(parseMonthKey("2025-00")).toBeNull();
    expect(monthBounds("2024-02")).toEqual({
      start: utcDate(2024, 2, 1),
      end: utcDate(2024, 2, 29),
    });
    expect(shiftMonthKey("2025-01", -1)).toBe("2024-12");
    expect(dueDateInMonth("2025-04", 31)).toEqual(utcDate(2025, 4, 30));
  });
});

describe("formatting", () => {
  it("shows the stored calendar day regardless of timezone", () => {
    expect(formatDate(utcDate(2025, 3, 1))).toBe("Mar 1, 2025");
    expect(formatMonthKey("2025-03")).toBe("March 2025");
  });
});

describe("formatMonthsDuration", () => {
  it("splits months into years and months, rounding to the nearest month", () => {
    expect(formatMonthsDuration(274)).toBe("22 yr 10 mo");
    expect(formatMonthsDuration(286.24)).toBe("23 yr 10 mo");
    expect(formatMonthsDuration(11.6)).toBe("1 yr 0 mo");
    expect(formatMonthsDuration(0)).toBe("0 yr 0 mo");
  });
});
