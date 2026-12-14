"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { failure, safeReturnTo, success, type ActionState } from "@/lib/action-state";
import { todayInTimeZone } from "@/lib/dates";
import { db } from "@/lib/db";
import { ensureProperty, ensureUnit, formId } from "@/lib/data/ownership";
import { getEditablePortfolioId } from "@/lib/data/portfolio";
import { planStatusChange, type VacancyChange } from "@/lib/finance/vacancy";
import { parseForm, unitSchema } from "@/lib/validation";

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

async function applyVacancyChanges(tx: Tx, unitId: string, changes: VacancyChange[]) {
  for (const change of changes) {
    if (change.kind === "create") {
      await tx.vacancyPeriod.create({
        data: { unitId, startDate: change.startDate, endDate: null },
      });
    } else if (change.kind === "close") {
      await tx.vacancyPeriod.update({
        where: { id: change.id },
        data: { endDate: change.endDate },
      });
    } else if (change.kind === "move") {
      await tx.vacancyPeriod.update({
        where: { id: change.id },
        data: { startDate: change.startDate },
      });
    } else {
      await tx.vacancyPeriod.delete({ where: { id: change.id } });
    }
  }
}

export async function createUnit(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(unitSchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureProperty(portfolioId, parsed.data.propertyId);
  const today = todayInTimeZone();
  const { statusDate, ...fields } = parsed.data;
  // A unit added as vacant starts losing rent on its "as of" date (today by default).
  const plan = planStatusChange(
    { status: "occupied", vacancies: [] },
    fields.status,
    statusDate ?? today,
    today,
  );
  if (!plan.ok) return failure({ statusDate: plan.message }, formData);
  await db.$transaction(async (tx) => {
    const unit = await tx.unit.create({ data: fields });
    await applyVacancyChanges(tx, unit.id, plan.changes);
  });
  revalidatePath("/", "layout");
  return success(`Added ${fields.name}`);
}

export async function updateUnit(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = formId(formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureUnit(portfolioId, id);
  const parsed = parseForm(unitSchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  await ensureProperty(portfolioId, parsed.data.propertyId);
  const today = todayInTimeZone();
  const { statusDate, ...fields } = parsed.data;

  const unit = await db.unit.findUniqueOrThrow({ where: { id }, include: { vacancies: true } });
  const plan = planStatusChange(
    { status: unit.status === "vacant" ? "vacant" : "occupied", vacancies: unit.vacancies },
    fields.status,
    statusDate ?? today,
    today,
  );
  if (!plan.ok) return failure({ statusDate: plan.message }, formData);

  await db.$transaction(async (tx) => {
    await tx.unit.update({ where: { id }, data: fields });
    await applyVacancyChanges(tx, id, plan.changes);
  });
  revalidatePath("/", "layout");
  redirect(safeReturnTo(formData, "/properties"));
}

/** Quick toggle: flip vacant <-> occupied as of today. */
export async function toggleUnitStatus(formData: FormData): Promise<void> {
  const id = formId(formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureUnit(portfolioId, id);
  const today = todayInTimeZone();
  const unit = await db.unit.findUniqueOrThrow({ where: { id }, include: { vacancies: true } });
  const current = unit.status === "vacant" ? "vacant" : "occupied";
  const next = current === "vacant" ? "occupied" : "vacant";
  const plan = planStatusChange({ status: current, vacancies: unit.vacancies }, next, today, today);
  if (!plan.ok) throw new Error(plan.message);
  await db.$transaction(async (tx) => {
    await tx.unit.update({ where: { id }, data: { status: next } });
    await applyVacancyChanges(tx, id, plan.changes);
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
