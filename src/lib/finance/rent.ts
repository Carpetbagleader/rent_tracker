// Rent: what's expected, what came in, and what's overdue.
//
// A lease owes rent for a month when its due date in that month falls within the lease
// (startDate..endDate inclusive). Rent is not prorated for partial first/last months; record a
// different amount due on the RentPayment if a month was prorated.
// "Received" for a month counts payments recorded FOR that month (RentPayment.period), not by
// the day the money arrived, so a rent paid on Feb 28 for March counts as March rent.

import { dueDateInMonth, monthKeyOf, shiftMonthKey, type MonthKey } from "@/lib/dates";

export interface LeaseInput {
  id: string;
  rentCents: number;
  dueDay: number;
  startDate: Date;
  endDate: Date | null;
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
  const dueCents = payment ? payment.amountDueCents : lease.rentCents;
  const paidCents = payment ? payment.amountPaidCents : 0;
  // A first month starting after the due day is due on the start date.
  const scheduled = dueDateInMonth(month, lease.dueDay);
  const dueDate = scheduled.getTime() < lease.startDate.getTime() ? lease.startDate : scheduled;
  const outstandingCents = Math.max(0, dueCents - paidCents);
  return {
    leaseId: lease.id,
    month,
    dueDate,
    dueCents,
    paidCents,
    outstandingCents,
    overdue: outstandingCents > 0 && today.getTime() > dueDate.getTime(),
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

/** Total rent received for a month (payments recorded for that month). */
export function receivedRentCents(payments: readonly RentPaymentInput[], month: MonthKey): number {
  return payments
    .filter((p) => p.period === month)
    .reduce((total, p) => total + p.amountPaidCents, 0);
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
