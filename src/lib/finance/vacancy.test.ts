import { describe, expect, it } from "vitest";
import { utcDate } from "@/lib/dates";
import { closeVacancy, summarizeVacancyLoss, vacancyLossCents, vacantDays } from "./vacancy";

const today = utcDate(2025, 6, 30);

describe("vacantDays", () => {
  it("counts both the start and end day", () => {
    const periods = [{ startDate: utcDate(2025, 3, 10), endDate: utcDate(2025, 3, 12) }];
    expect(vacantDays(periods, utcDate(2025, 3, 1), utcDate(2025, 3, 31), today)).toBe(3);
  });

  it("clips to the range", () => {
    const periods = [{ startDate: utcDate(2025, 2, 20), endDate: utcDate(2025, 3, 5) }];
    expect(vacantDays(periods, utcDate(2025, 3, 1), utcDate(2025, 3, 31), today)).toBe(5);
  });

  it("an open period counts up to asOf only", () => {
    const periods = [{ startDate: utcDate(2025, 6, 1), endDate: null }];
    expect(
      vacantDays(periods, utcDate(2025, 6, 1), utcDate(2025, 6, 30), utcDate(2025, 6, 10)),
    ).toBe(10);
  });

  it("an open period starting after asOf counts nothing", () => {
    const periods = [{ startDate: utcDate(2025, 7, 1), endDate: null }];
    expect(vacantDays(periods, utcDate(2025, 7, 1), utcDate(2025, 7, 31), today)).toBe(0);
  });

  it("doesn't double count overlapping periods", () => {
    const periods = [
      { startDate: utcDate(2025, 3, 1), endDate: utcDate(2025, 3, 10) },
      { startDate: utcDate(2025, 3, 5), endDate: utcDate(2025, 3, 15) },
    ];
    expect(vacantDays(periods, utcDate(2025, 3, 1), utcDate(2025, 3, 31), today)).toBe(15);
  });
});

describe("vacancyLossCents", () => {
  it("a full vacant month costs exactly one month of market rent", () => {
    const periods = [{ startDate: utcDate(2025, 1, 1), endDate: utcDate(2025, 3, 31) }];
    expect(
      vacancyLossCents(1800_00, periods, utcDate(2025, 2, 1), utcDate(2025, 2, 28), today),
    ).toBe(1800_00);
  });

  it("mid-month vacancy is prorated by day: 16 of 31 days of $1,800 = $929.03", () => {
    // Vacant Mar 16-31 = 16 days. 1800 * 16 / 31 = 929.032 -> $929.03
    const periods = [{ startDate: utcDate(2025, 3, 16), endDate: null }];
    expect(
      vacancyLossCents(1800_00, periods, utcDate(2025, 3, 1), utcDate(2025, 3, 31), today),
    ).toBe(929_03);
  });

  it("leap year: 10 days of February 2024 are 10/29 of the rent", () => {
    // 2000 * 10 / 29 = 689.655 -> $689.66
    const periods = [{ startDate: utcDate(2024, 2, 20), endDate: utcDate(2024, 2, 29) }];
    expect(
      vacancyLossCents(2000_00, periods, utcDate(2024, 2, 1), utcDate(2024, 2, 29), today),
    ).toBe(689_66);
  });

  it("non-leap February: 10 days are 10/28 of the rent", () => {
    // 2000 * 10 / 28 = 714.2857 -> $714.29
    const periods = [{ startDate: utcDate(2025, 2, 19), endDate: utcDate(2025, 2, 28) }];
    expect(
      vacancyLossCents(2000_00, periods, utcDate(2025, 2, 1), utcDate(2025, 2, 28), today),
    ).toBe(714_29);
  });

  it("prorates each month separately across a multi-month range", () => {
    // Jan 22-31 (10/31) + all of Feb 2024 (29/29) + Mar 1-5 (5/31), rent $3,100
    // = 1000.00 + 3100.00 + 500.00
    const periods = [{ startDate: utcDate(2024, 1, 22), endDate: utcDate(2024, 3, 5) }];
    expect(
      vacancyLossCents(3100_00, periods, utcDate(2024, 1, 1), utcDate(2024, 3, 31), today),
    ).toBe(4600_00);
  });

  it("is 0 with no vacancy or an empty range", () => {
    expect(vacancyLossCents(1500_00, [], utcDate(2025, 1, 1), utcDate(2025, 1, 31), today)).toBe(0);
    const periods = [{ startDate: utcDate(2025, 1, 1), endDate: null }];
    expect(
      vacancyLossCents(1500_00, periods, utcDate(2025, 2, 1), utcDate(2025, 1, 1), today),
    ).toBe(0);
  });
});

describe("summarizeVacancyLoss", () => {
  it("reports per unit, per property and in total", () => {
    const march = [utcDate(2025, 3, 1), utcDate(2025, 3, 31)] as const;
    const summary = summarizeVacancyLoss(
      [
        {
          unitId: "u1",
          propertyId: "p1",
          marketRentCents: 3100_00,
          periods: [{ startDate: utcDate(2025, 3, 1), endDate: utcDate(2025, 3, 10) }],
        },
        {
          unitId: "u2",
          propertyId: "p1",
          marketRentCents: 1550_00,
          periods: [{ startDate: utcDate(2025, 3, 22), endDate: null }],
        },
        { unitId: "u3", propertyId: "p2", marketRentCents: 2000_00, periods: [] },
      ],
      march[0],
      march[1],
      today,
    );
    expect(summary.byUnit).toEqual({ u1: 1000_00, u2: 500_00, u3: 0 });
    expect(summary.byProperty).toEqual({ p1: 1500_00, p2: 0 });
    expect(summary.totalCents).toBe(1500_00);
  });
});

describe("closeVacancy", () => {
  it("the last vacant day is the day before the unit is occupied", () => {
    expect(closeVacancy(utcDate(2025, 3, 1), utcDate(2025, 3, 16))).toEqual({
      kind: "close",
      endDate: utcDate(2025, 3, 15),
    });
  });

  it("a vacancy that started today is deleted (no vacant days)", () => {
    expect(closeVacancy(utcDate(2025, 3, 16), utcDate(2025, 3, 16))).toEqual({ kind: "delete" });
  });

  it("works across a leap day", () => {
    expect(closeVacancy(utcDate(2024, 2, 20), utcDate(2024, 3, 1))).toEqual({
      kind: "close",
      endDate: utcDate(2024, 2, 29),
    });
  });
});
