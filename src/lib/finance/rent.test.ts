import { describe, expect, it } from "vitest";
import { utcDate } from "@/lib/dates";
import {
  applyRentReceived,
  expectedRentCents,
  leaseOwesRentFor,
  overdueRent,
  receivedRentCents,
  rentStatusFor,
  type LeaseInput,
} from "./rent";

const lease: LeaseInput = {
  id: "L1",
  rentCents: 2000_00,
  dueDay: 1,
  startDate: utcDate(2025, 1, 1),
  endDate: utcDate(2025, 12, 31),
};

describe("leaseOwesRentFor", () => {
  it("owes rent in months inside the lease", () => {
    expect(leaseOwesRentFor(lease, "2025-01")).toBe(true);
    expect(leaseOwesRentFor(lease, "2025-12")).toBe(true);
  });

  it("owes nothing before the start or after the end", () => {
    expect(leaseOwesRentFor(lease, "2024-12")).toBe(false);
    expect(leaseOwesRentFor(lease, "2026-01")).toBe(false);
  });

  it("a lease starting mid-month owes its first month", () => {
    const midMonth = { ...lease, startDate: utcDate(2025, 3, 15) };
    expect(leaseOwesRentFor(midMonth, "2025-03")).toBe(true);
    expect(leaseOwesRentFor(midMonth, "2025-02")).toBe(false);
  });

  it("an open-ended lease keeps owing rent", () => {
    expect(leaseOwesRentFor({ ...lease, endDate: null }, "2030-06")).toBe(true);
  });

  it("due day 31 is clamped to the end of February", () => {
    const late = { ...lease, dueDay: 31, endDate: utcDate(2025, 2, 28) };
    expect(leaseOwesRentFor(late, "2025-02")).toBe(true);
  });
});

describe("rentStatusFor", () => {
  it("is not overdue on the due date itself", () => {
    const status = rentStatusFor(lease, [], "2025-03", utcDate(2025, 3, 1))!;
    expect(status.overdue).toBe(false);
    expect(status.outstandingCents).toBe(2000_00);
  });

  it("is overdue the day after the due date", () => {
    const status = rentStatusFor(lease, [], "2025-03", utcDate(2025, 3, 2))!;
    expect(status.overdue).toBe(true);
  });

  it("partial payment leaves the rest outstanding", () => {
    const payments = [
      { leaseId: "L1", period: "2025-03", amountDueCents: 2000_00, amountPaidCents: 1500_00 },
    ];
    const status = rentStatusFor(lease, payments, "2025-03", utcDate(2025, 3, 20))!;
    expect(status.paidCents).toBe(1500_00);
    expect(status.outstandingCents).toBe(500_00);
    expect(status.overdue).toBe(true);
  });

  it("uses the amount due recorded on the payment (e.g. a prorated first month)", () => {
    const payments = [
      { leaseId: "L1", period: "2025-03", amountDueCents: 1000_00, amountPaidCents: 1000_00 },
    ];
    const status = rentStatusFor(lease, payments, "2025-03", utcDate(2025, 3, 20))!;
    expect(status.dueCents).toBe(1000_00);
    expect(status.overdue).toBe(false);
  });

  it("first month of a mid-month lease is due on the start date", () => {
    const midMonth = { ...lease, startDate: utcDate(2025, 3, 15) };
    const status = rentStatusFor(midMonth, [], "2025-03", utcDate(2025, 3, 15))!;
    expect(status.dueDate).toEqual(utcDate(2025, 3, 15));
    expect(status.overdue).toBe(false);
  });
});

describe("expected vs received rent", () => {
  const leases: LeaseInput[] = [
    lease,
    { id: "L2", rentCents: 1500_00, dueDay: 15, startDate: utcDate(2025, 2, 1), endDate: null },
  ];
  const payments = [
    { leaseId: "L1", period: "2025-03", amountDueCents: 2000_00, amountPaidCents: 2000_00 },
    { leaseId: "L2", period: "2025-03", amountDueCents: 1500_00, amountPaidCents: 700_00 },
    { leaseId: "L1", period: "2025-04", amountDueCents: 2000_00, amountPaidCents: 2000_00 },
  ];

  it("expected rent sums leases that owe rent that month", () => {
    expect(expectedRentCents(leases, payments, "2025-03")).toBe(3500_00);
    expect(expectedRentCents(leases, payments, "2025-01")).toBe(2000_00);
  });

  it("received rent sums payments recorded for that month", () => {
    expect(receivedRentCents(payments, "2025-03")).toBe(2700_00);
    expect(receivedRentCents(payments, "2025-05")).toBe(0);
  });
});

describe("overdueRent", () => {
  it("lists unpaid past-due months oldest first, skipping paid ones", () => {
    const payments = [
      { leaseId: "L1", period: "2025-04", amountDueCents: 2000_00, amountPaidCents: 2000_00 },
    ];
    const result = overdueRent([lease], payments, utcDate(2025, 5, 10), 2);
    // Looks back to March: March unpaid, April paid, May unpaid (due May 1).
    expect(result.map((r) => r.month)).toEqual(["2025-03", "2025-05"]);
  });

  it("ignores months not yet due", () => {
    const later = { ...lease, dueDay: 15 };
    expect(overdueRent([later], [], utcDate(2025, 1, 10), 0)).toEqual([]);
  });
});

describe("applyRentReceived", () => {
  it("a first payment uses the lease rent as the amount due", () => {
    expect(applyRentReceived(null, 2000_00, 2000_00)).toEqual({
      amountDueCents: 2000_00,
      amountPaidCents: 2000_00,
    });
  });

  it("a second payment tops up a partial one", () => {
    const partial = { amountDueCents: 1700_00, amountPaidCents: 1000_00 };
    expect(applyRentReceived(partial, 1800_00, 700_00)).toEqual({
      amountDueCents: 1700_00,
      amountPaidCents: 1700_00,
    });
  });

  it("rejects zero, negative and fractional cents", () => {
    expect(() => applyRentReceived(null, 1000_00, 0)).toThrow();
    expect(() => applyRentReceived(null, 1000_00, -5)).toThrow();
    expect(() => applyRentReceived(null, 1000_00, 10.5)).toThrow();
  });
});
