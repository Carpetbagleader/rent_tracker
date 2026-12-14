"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { failure, success, type ActionState } from "@/lib/action-state";
import { db } from "@/lib/db";
import { ensureProperty, formId } from "@/lib/data/ownership";
import { getEditablePortfolioId } from "@/lib/data/portfolio";
import { parseForm, propertySchema } from "@/lib/validation";

export async function createProperty(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(propertySchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  const portfolioId = await getEditablePortfolioId();
  await db.property.create({ data: { ...parsed.data, portfolioId } });
  revalidatePath("/", "layout");
  return success(`Added ${parsed.data.name}`);
}

export async function updateProperty(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = formId(formData);
  const parsed = parseForm(propertySchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureProperty(portfolioId, id);
  await db.property.update({ where: { id }, data: parsed.data });
  revalidatePath("/", "layout");
  redirect("/properties");
}

export async function deleteProperty(formData: FormData): Promise<void> {
  const id = formId(formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureProperty(portfolioId, id);
  // Cascades to its units, leases, rent payments, mortgages, expenses and vacancies.
  await db.property.delete({ where: { id } });
  revalidatePath("/", "layout");
}
