"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { failure, success, type ActionState } from "@/lib/action-state";
import { todayInTimeZone } from "@/lib/dates";
import { db } from "@/lib/db";
import { ensureProperty, ensureUnit, formId } from "@/lib/data/ownership";
import { getEditablePortfolioId } from "@/lib/data/portfolio";
import { closeVacancy } from "@/lib/finance/vacancy";
import { parseForm, unitSchema } from "@/lib/validation";

export async function createUnit(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(unitSchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureProperty(portfolioId, parsed.data.propertyId);
  const today = todayInTimeZone();
  await db.unit.create({
    data: {
      ...parsed.data,
      // A unit added as vacant starts losing rent today.
      vacancies:
        parsed.data.status === "vacant"
          ? { create: { startDate: today, endDate: null } }
          : undefined,
    },
  });
  revalidatePath("/", "layout");
  return success(`Added ${parsed.data.name}`);
}

export async function updateUnit(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = formId(formData);
  // Status is changed with the vacant/occupied toggle (which also records vacancy periods),
  // so the edit form keeps the current status.
  const portfolioId = await getEditablePortfolioId();
  const unit = await ensureUnit(portfolioId, id);
  formData.set("status", unit.status);
  const parsed = parseForm(unitSchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  await ensureProperty(portfolioId, parsed.data.propertyId);
  await db.unit.update({
    where: { id },
    data: {
      propertyId: parsed.data.propertyId,
      name: parsed.data.name,
      marketRentCents: parsed.data.marketRentCents,
    },
  });
  revalidatePath("/", "layout");
  redirect("/units");
}

/** Flip vacant <-> occupied and open or close the vacancy period to match. */
export async function toggleUnitStatus(formData: FormData): Promise<void> {
  const id = formId(formData);
  const portfolioId = await getEditablePortfolioId();
  const unit = await ensureUnit(portfolioId, id);
  const today = todayInTimeZone();

  await db.$transaction(async (tx) => {
    if (unit.status === "occupied") {
      await tx.unit.update({ where: { id }, data: { status: "vacant" } });
      await tx.vacancyPeriod.create({ data: { unitId: id, startDate: today, endDate: null } });
      return;
    }
    await tx.unit.update({ where: { id }, data: { status: "occupied" } });
    const open = await tx.vacancyPeriod.findMany({ where: { unitId: id, endDate: null } });
    for (const period of open) {
      const result = closeVacancy(period.startDate, today);
      if (result.kind === "delete") {
        await tx.vacancyPeriod.delete({ where: { id: period.id } });
      } else {
        await tx.vacancyPeriod.update({
          where: { id: period.id },
          data: { endDate: result.endDate },
        });
      }
    }
  });
  revalidatePath("/", "layout");
}

export async function deleteUnit(formData: FormData): Promise<void> {
  const id = formId(formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureUnit(portfolioId, id);
  await db.unit.delete({ where: { id } });
  revalidatePath("/", "layout");
}
