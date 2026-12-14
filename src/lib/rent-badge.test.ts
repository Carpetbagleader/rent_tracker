import { describe, expect, it } from "vitest";
import { rentBadge } from "./rent-badge";

const base = { assumed: false, outstandingCents: 0, overdue: false, paidCents: 0 };

describe("rentBadge", () => {
  it("assumed paid", () => {
    expect(rentBadge({ ...base, assumed: true, paidCents: 100 })).toEqual({
      label: "Assumed paid",
      tone: "slate",
    });
  });
  it("paid in full", () => {
    expect(rentBadge({ ...base, paidCents: 100 }).label).toBe("Paid");
  });
  it("due, not yet late", () => {
    expect(rentBadge({ ...base, outstandingCents: 100 })).toEqual({ label: "Due", tone: "amber" });
  });
  it("partial, not yet late", () => {
    expect(rentBadge({ ...base, outstandingCents: 50, paidCents: 50 }).label).toBe("Partial");
  });
  it("overdue and partly overdue", () => {
    expect(rentBadge({ ...base, outstandingCents: 100, overdue: true })).toEqual({
      label: "Overdue",
      tone: "red",
    });
    expect(rentBadge({ ...base, outstandingCents: 50, paidCents: 50, overdue: true }).label).toBe(
      "Partial - overdue",
    );
  });
});
