"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { failure, safeReturnTo, success, type ActionState } from "@/lib/action-state";
import { db } from "@/lib/db";
import { ensureExpense, ensureProperty, ensureUnit, formId } from "@/lib/data/ownership";
import { getEditablePortfolioId } from "@/lib/data/portfolio";
import { formatCents } from "@/lib/money";
import { expenseSchema, parseForm } from "@/lib/validation";

async function validateExpense(formData: FormData) {
  const parsed = parseForm(expenseSchema, formData);
  if (!parsed.ok) return { error: failure(parsed.errors, formData) } as const;
  const portfolioId = await getEditablePortfolioId();
  await ensureProperty(portfolioId, parsed.data.propertyId);
  if (parsed.data.unitId) {
    const unit = await ensureUnit(portfolioId, parsed.data.unitId);
    if (unit.propertyId !== parsed.data.propertyId) {
      return {
        error: failure({ unitId: "That unit belongs to a different property" }, formData),
      } as const;
    }
  }
  return { data: parsed.data, portfolioId } as const;
}

export async function createExpense(_: ActionState, formData: FormData): Promise<ActionState> {
  const result = await validateExpense(formData);
  if ("error" in result) return result.error!;
  await db.expense.create({ data: result.data });
  revalidatePath("/", "layout");
  return success(`Added ${formatCents(result.data.amountCents)} expense`);
}

export async function updateExpense(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = formId(formData);
  const result = await validateExpense(formData);
  if ("error" in result) return result.error!;
  await ensureExpense(result.portfolioId, id);
  await db.expense.update({ where: { id }, data: result.data });
  revalidatePath("/", "layout");
  redirect(safeReturnTo(formData, "/expenses"));
}

export async function deleteExpense(formData: FormData): Promise<void> {
  const id = formId(formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureExpense(portfolioId, id);
  await db.expense.delete({ where: { id } });
  revalidatePath("/", "layout");
}
