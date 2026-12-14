"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { failure, safeReturnTo, success, type ActionState } from "@/lib/action-state";
import { db } from "@/lib/db";
import { ensureMortgage, ensureProperty, formId } from "@/lib/data/ownership";
import { getEditablePortfolioId } from "@/lib/data/portfolio";
import { mortgageSchema, parseForm } from "@/lib/validation";

export async function createMortgage(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(mortgageSchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureProperty(portfolioId, parsed.data.propertyId);
  await db.mortgage.create({ data: parsed.data });
  revalidatePath("/", "layout");
  return success(`Added ${parsed.data.lender} mortgage`);
}

export async function updateMortgage(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = formId(formData);
  const parsed = parseForm(mortgageSchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureMortgage(portfolioId, id);
  await ensureProperty(portfolioId, parsed.data.propertyId);
  await db.mortgage.update({ where: { id }, data: parsed.data });
  revalidatePath("/", "layout");
  redirect(safeReturnTo(formData, "/mortgages"));
}

export async function deleteMortgage(formData: FormData): Promise<void> {
  const id = formId(formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureMortgage(portfolioId, id);
  await db.mortgage.delete({ where: { id } });
  revalidatePath("/", "layout");
}
