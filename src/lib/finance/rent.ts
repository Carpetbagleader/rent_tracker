// Rent: what's expected, what came in, and what's overdue.
//
// A lease owes rent for a month when its due date in that month falls within the lease
// (startDate..endDate inclusive). Rent is not prorated for partial first/last months; record a
// different amount due on the RentPayment if a month was prorated.
// "Received" for a month counts payments recorded FOR that month (RentPayment.period), not by
// the day the money arrived, so a rent paid on Feb 28 for March counts as March rent.
// "Assumed paid": rent due before a lease's rentTrackedFrom date (when tracking started in the
// app) counts as paid unless a payment was recorded for that month.

import { dueDateInMonth, monthBounds, monthKeyOf, shiftMonthKey, type MonthKey } from "@/lib/dates";

export interface LeaseInput {
  id: string;
  rentCents: number;
  dueDay: number;
  startDate: Date;
  endDate: Date | null;
  /** Rent due before this date counts as paid (tracking started then). null = track all. */
  rentTrackedFrom?: Date | null;
}

export interface RentPaymentInput {
  leaseId: string;
  period: MonthKey;
  amountDueCents: number;
  amountPaidCents: number;
}

/** True when the lease owes rent for this month. */
export function leaseOwesRentFor(lease: LeaseInput, month: MonthKey): boolean {
  const due = dueDateInMonth(month, lease.dueDay);
  if (due.getTime() < lease.startDate.getTime()) {
    // A lease starting after the due day still owes its first month (it's paid on move-in).
    return monthKeyOf(lease.startDate) === month && isWithinEnd(lease, lease.startDate);
  }
  return isWithinEnd(lease, due);
}

function isWithinEnd(lease: LeaseInput, date: Date): boolean {
  return lease.endDate === null || date.getTime() <= lease.endDate.getTime();
}

export interface RentStatus {
  leaseId: string;
  month: MonthKey;
  dueDate: Date;
  dueCents: number;
  paidCents: number;
  outstandingCents: number;
  /** Past the due date (strictly) and not fully paid. */
  overdue: boolean;
  /** Due before tracking started and nothing recorded: counted as paid. */
  assumed: boolean;
}

/** True when this month's rent was due before tracking started for the lease. */
function isBeforeTracking(lease: LeaseInput, dueDate: Date): boolean {
  return lease.rentTrackedFrom != null && dueDate.getTime() < lease.rentTrackedFrom.getTime();
}

/** Rent status of one lease for one month. Returns null if the lease owes nothing that month. */
export function rentStatusFor(
  lease: LeaseInput,
  payments: readonly RentPaymentInput[],
  month: MonthKey,
  today: Date,
): RentStatus | null {
  if (!leaseOwesRentFor(lease, month)) return null;
  const payment = payments.find((p) => p.leaseId === lease.id && p.period === month);
  // A first month starting after the due day is due on the start date.
  const scheduled = dueDateInMonth(month, lease.dueDay);
  const dueDate = scheduled.getTime() < lease.startDate.getTime() ? lease.startDate : scheduled;
  const dueCents = payment ? payment.amountDueCents : lease.rentCents;
  const assumed = !payment && isBeforeTracking(lease, dueDate);
  const paidCents = payment ? payment.amountPaidCents : assumed ? dueCents : 0;
  const outstandingCents = Math.max(0, dueCents - paidCents);
  return {
    leaseId: lease.id,
    month,
    dueDate,
    dueCents,
    paidCents,
    outstandingCents,
    overdue: outstandingCents > 0 && today.getTime() > dueDate.getTime(),
    assumed,
  };
}

/** Total rent expected for a month from all leases that owe rent that month. */
export function expectedRentCents(
  leases: readonly LeaseInput[],
  payments: readonly RentPaymentInput[],
  month: MonthKey,
): number {
  let total = 0;
  for (const lease of leases) {
    if (!leaseOwesRentFor(lease, month)) continue;
    const payment = payments.find((p) => p.leaseId === lease.id && p.period === month);
    total += payment ? payment.amountDueCents : lease.rentCents;
  }
  return total;
}

/**
 * Total rent received for a month: payments recorded for that month, plus rent assumed paid
 * because it was due before tracking started.
 */
export function receivedRentCents(
  leases: readonly LeaseInput[],
  payments: readonly RentPaymentInput[],
  month: MonthKey,
): number {
  const recorded = payments
    .filter((p) => p.period === month)
    .reduce((total, p) => total + p.amountPaidCents, 0);
  let assumed = 0;
  for (const lease of leases) {
    const status = rentStatusFor(lease, payments, month, monthBounds(month).end);
    if (status?.assumed) assumed += status.paidCents;
  }
  return recorded + assumed;
}

export interface UnitRentInput {
  marketRentCents: number;
  leases: readonly LeaseInput[];
}

/**
 * A property's monthly rent: the rent of leases owing rent this month when any unit is
 * rented, otherwise the units' combined market rent.
 */
export function propertyMonthlyRent(
  units: readonly UnitRentInput[],
  month: MonthKey,
): { cents: number; kind: "leased" | "market" } {
  const active = units.flatMap((u) => u.leases.filter((l) => leaseOwesRentFor(l, month)));
  if (active.length > 0) {
    return { cents: active.reduce((t, l) => t + l.rentCents, 0), kind: "leased" };
  }
  return { cents: units.reduce((t, u) => t + u.marketRentCents, 0), kind: "market" };
}

/**
 * Every unpaid or partly paid rent that's past due, looking back `lookbackMonths` months
 * before today's month. Sorted oldest first.
 */
export function overdueRent(
  leases: readonly LeaseInput[],
  payments: readonly RentPaymentInput[],
  today: Date,
  lookbackMonths = 6,
): RentStatus[] {
  const currentMonth = monthKeyOf(today);
  const result: RentStatus[] = [];
  for (let back = lookbackMonths; back >= 0; back--) {
    const month = shiftMonthKey(currentMonth, -back);
    for (const lease of leases) {
      const status = rentStatusFor(lease, payments, month, today);
      if (status?.overdue) result.push(status);
    }
  }
  return result.sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
}

/**
 * Record money received for a lease's month. A second payment for the same month (e.g. the
 * rest of a partial payment) adds to what was already received. The amount due is kept from
 * the existing record, or taken from the lease's rent for a new one.
 */
export function applyRentReceived(
  existing: { amountDueCents: number; amountPaidCents: number } | null,
  leaseRentCents: number,
  receivedCents: number,
): { amountDueCents: number; amountPaidCents: number } {
  if (!Number.isInteger(receivedCents) || receivedCents <= 0) {
    throw new Error("Amount received must be a positive number of cents");
  }
  return {
    amountDueCents: existing ? existing.amountDueCents : leaseRentCents,
    amountPaidCents: (existing ? existing.amountPaidCents : 0) + receivedCents,
  };
}
