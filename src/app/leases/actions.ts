"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { redirect } from "next/navigation";
import { failure, safeReturnTo, success, type ActionState } from "@/lib/action-state";
import { db } from "@/lib/db";
import { ensureLease, ensureUnit, formId } from "@/lib/data/ownership";
import { getEditablePortfolioId } from "@/lib/data/portfolio";
import { monthBounds, monthKeyOf, todayInTimeZone } from "@/lib/dates";
import { applyVacancyChanges } from "@/lib/data/vacancy-changes";
import { planMoveIn } from "@/lib/finance/vacancy";
import { leaseSchema, parseForm } from "@/lib/validation";

type LeaseData = z.output<typeof leaseSchema>;

/** A blank "Track rent from" means the 1st of the current month: earlier rent counts as paid. */
function withTracking(data: LeaseData): LeaseData {
  if (data.rentTrackedFrom !== null) return data;
  return { ...data, rentTrackedFrom: monthBounds(monthKeyOf(todayInTimeZone())).start };
}

/** A lease that hasn't ended sets its unit's rent, so rent is only typed once (on the lease). */
function setsUnitRent(data: LeaseData, today: Date): boolean {
  return data.endDate === null || data.endDate.getTime() >= today.getTime();
}

export async function createLease(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(leaseSchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureUnit(portfolioId, parsed.data.unitId);
  const data = withTracking(parsed.data);
  const today = todayInTimeZone();
  const unit = await db.unit.findUniqueOrThrow({
    where: { id: data.unitId },
    include: { vacancies: true },
  });
  // A tenant who has already moved in means the unit is no longer vacant.
  const moveIn = planMoveIn(
    { status: unit.status === "vacant" ? "vacant" : "occupied", vacancies: unit.vacancies },
    data.startDate,
    today,
  );
  await db.$transaction(async (tx) => {
    await tx.lease.create({ data });
    if (setsUnitRent(data, today) || moveIn) {
      await tx.unit.update({
        where: { id: unit.id },
        data: {
          ...(setsUnitRent(data, today) ? { marketRentCents: data.rentCents } : {}),
          ...(moveIn ? { status: "occupied" } : {}),
        },
      });
    }
    if (moveIn) await applyVacancyChanges(tx, unit.id, moveIn);
  });
  revalidatePath("/", "layout");
  return success(`Added lease for ${parsed.data.tenantName}`);
}

export async function updateLease(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = formId(formData);
  const parsed = parseForm(leaseSchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureLease(portfolioId, id);
  await ensureUnit(portfolioId, parsed.data.unitId);
  const data = withTracking(parsed.data);
  await db.$transaction(async (tx) => {
    await tx.lease.update({ where: { id }, data });
    if (setsUnitRent(data, todayInTimeZone())) {
      await tx.unit.update({
        where: { id: data.unitId },
        data: { marketRentCents: data.rentCents },
      });
    }
  });
  revalidatePath("/", "layout");
  redirect(safeReturnTo(formData, "/properties"));
}

export async function deleteLease(formData: FormData): Promise<void> {
  const id = formId(formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureLease(portfolioId, id);
  await db.lease.delete({ where: { id } });
  revalidatePath("/", "layout");
}
