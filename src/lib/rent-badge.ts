import type { RentStatus } from "@/lib/finance/rent";

export type BadgeTone = "slate" | "green" | "red" | "amber";

/** The label and colour for a month's rent status. */
export function rentBadge(
  s: Pick<RentStatus, "assumed" | "outstandingCents" | "overdue" | "paidCents">,
): { label: string; tone: BadgeTone } {
  if (s.assumed) return { label: "Assumed paid", tone: "slate" };
  if (s.outstandingCents === 0) return { label: "Paid", tone: "green" };
  if (s.overdue) return { label: s.paidCents > 0 ? "Partial - overdue" : "Overdue", tone: "red" };
  return { label: s.paidCents > 0 ? "Partial" : "Due", tone: "amber" };
}
