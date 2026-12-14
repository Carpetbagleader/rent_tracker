"use server";

import { revalidatePath } from "next/cache";
import { failure, success, type ActionState } from "@/lib/action-state";
import { formatMonthKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { ensureLease, ensureRentPayment, formId } from "@/lib/data/ownership";
import { getEditablePortfolioId } from "@/lib/data/portfolio";
import { applyRentReceived, leaseOwesRentFor } from "@/lib/finance/rent";
import { formatCents } from "@/lib/money";
import { markRentReceivedSchema, parseForm } from "@/lib/validation";

/** "Mark rent received": record money in for a lease and month (adds to a partial payment). */
export async function markRentReceived(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(markRentReceivedSchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  const { leaseId, period, amountPaidCents, paidDate, method, reference } = parsed.data;
  const portfolioId = await getEditablePortfolioId();
  const lease = await ensureLease(portfolioId, leaseId);
  if (!leaseOwesRentFor(lease, period)) {
    return failure(
      { _form: `This lease doesn't owe rent for ${formatMonthKey(period)}` },
      formData,
    );
  }

  await db.$transaction(async (tx) => {
    const existing = await tx.rentPayment.findUnique({
      where: { leaseId_period: { leaseId, period } },
    });
    const amounts = applyRentReceived(existing, lease.rentCents, amountPaidCents);
    await tx.rentPayment.upsert({
      where: { leaseId_period: { leaseId, period } },
      create: { leaseId, period, ...amounts, paidDate, method, reference },
      update: {
        ...amounts,
        paidDate,
        method,
        reference: [existing?.reference, reference].filter(Boolean).join("; ") || null,
      },
    });
  });
  revalidatePath("/", "layout");
  return success(`Recorded ${formatCents(amountPaidCents)} from ${lease.tenantName}`);
}

/** Undo: remove the payment record for that lease and month. */
export async function deleteRentPayment(formData: FormData): Promise<void> {
  const id = formId(formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureRentPayment(portfolioId, id);
  await db.rentPayment.delete({ where: { id } });
  revalidatePath("/", "layout");
}
