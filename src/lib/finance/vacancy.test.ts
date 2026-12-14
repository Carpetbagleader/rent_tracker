import { describe, expect, it } from "vitest";
import { utcDate } from "@/lib/dates";
import {
  closeVacancy,
  planMoveIn,
  planStatusChange,
  summarizeVacancyLoss,
  vacancyLossCents,
  vacantDays,
} from "./vacancy";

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

describe("planStatusChange", () => {
  const today = utcDate(2026, 12, 14);
  const closed = { id: "old", startDate: utcDate(2026, 3, 1), endDate: utcDate(2026, 3, 31) };
  const open = { id: "cur", startDate: utcDate(2026, 11, 15), endDate: null };

  it("vacating today opens a vacancy today", () => {
    expect(planStatusChange({ status: "occupied", vacancies: [] }, "vacant", today, today)).toEqual(
      { ok: true, changes: [{ kind: "create", startDate: today }] },
    );
  });

  it("vacating can be backdated", () => {
    expect(
      planStatusChange(
        { status: "occupied", vacancies: [closed] },
        "vacant",
        utcDate(2026, 12, 1),
        today,
      ),
    ).toEqual({ ok: true, changes: [{ kind: "create", startDate: utcDate(2026, 12, 1) }] });
  });

  it("occupying closes the vacancy the day before", () => {
    expect(
      planStatusChange(
        { status: "vacant", vacancies: [closed, open] },
        "occupied",
        utcDate(2026, 11, 20),
        today,
      ),
    ).toEqual({
      ok: true,
      changes: [{ kind: "close", id: "cur", endDate: utcDate(2026, 11, 19) }],
    });
  });

  it("occupying on the vacancy's first day deletes it (no vacant days)", () => {
    expect(
      planStatusChange(
        { status: "vacant", vacancies: [open] },
        "occupied",
        utcDate(2026, 11, 15),
        today,
      ),
    ).toEqual({ ok: true, changes: [{ kind: "delete", id: "cur" }] });
  });

  it("corrects the 'vacant since' date of a vacant unit", () => {
    expect(
      planStatusChange(
        { status: "vacant", vacancies: [open] },
        "vacant",
        utcDate(2026, 11, 1),
        today,
      ),
    ).toEqual({
      ok: true,
      changes: [{ kind: "move", id: "cur", startDate: utcDate(2026, 11, 1) }],
    });
    expect(
      planStatusChange({ status: "vacant", vacancies: [open] }, "vacant", open.startDate, today),
    ).toEqual({ ok: true, changes: [] });
  });

  it("occupied staying occupied changes nothing", () => {
    expect(
      planStatusChange({ status: "occupied", vacancies: [closed] }, "occupied", today, today),
    ).toEqual({ ok: true, changes: [] });
  });

  it("refuses future dates", () => {
    const r = planStatusChange(
      { status: "occupied", vacancies: [] },
      "vacant",
      utcDate(2026, 12, 15),
      today,
    );
    expect(r.ok).toBe(false);
  });

  it("refuses dates that overlap an earlier vacancy", () => {
    const r = planStatusChange(
      { status: "occupied", vacancies: [closed] },
      "vacant",
      utcDate(2026, 3, 31),
      today,
    );
    expect(r).toEqual({ ok: false, message: expect.stringContaining("2026-03-31") });
  });

  it("refuses occupying before the vacancy started", () => {
    const r = planStatusChange(
      { status: "vacant", vacancies: [open] },
      "occupied",
      utcDate(2026, 11, 1),
      today,
    );
    expect(r).toEqual({ ok: false, message: expect.stringContaining("2026-11-15") });
  });

  it("works across a leap day", () => {
    const leap = { id: "l", startDate: utcDate(2028, 2, 20), endDate: null };
    expect(
      planStatusChange(
        { status: "vacant", vacancies: [leap] },
        "occupied",
        utcDate(2028, 3, 1),
        utcDate(2028, 3, 5),
      ),
    ).toEqual({ ok: true, changes: [{ kind: "close", id: "l", endDate: utcDate(2028, 2, 29) }] });
  });
});

describe("planMoveIn", () => {
  const today = utcDate(2026, 12, 14);
  const open = { id: "v", startDate: utcDate(2026, 11, 15), endDate: null };

  it("closes the vacancy the day before the lease starts", () => {
    expect(
      planMoveIn({ status: "vacant", vacancies: [open] }, utcDate(2026, 12, 1), today),
    ).toEqual([{ kind: "close", id: "v", endDate: utcDate(2026, 11, 30) }]);
  });

  it("a lease that started before the vacancy removes the vacancy", () => {
    expect(planMoveIn({ status: "vacant", vacancies: [open] }, utcDate(2026, 1, 1), today)).toEqual(
      [{ kind: "delete", id: "v" }],
    );
  });

  it("does nothing for an occupied unit or a lease starting later", () => {
    expect(
      planMoveIn({ status: "occupied", vacancies: [] }, utcDate(2026, 12, 1), today),
    ).toBeNull();
    expect(
      planMoveIn({ status: "vacant", vacancies: [open] }, utcDate(2027, 1, 1), today),
    ).toBeNull();
  });
});
