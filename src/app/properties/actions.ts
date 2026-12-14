"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { failure, safeReturnTo, type ActionState } from "@/lib/action-state";
import { db } from "@/lib/db";
import { ensureProperty, formId } from "@/lib/data/ownership";
import { getEditablePortfolioId } from "@/lib/data/portfolio";
import { parseForm, propertySchema } from "@/lib/validation";

export async function createProperty(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(propertySchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  const portfolioId = await getEditablePortfolioId();
  const property = await db.property.create({ data: { ...parsed.data, portfolioId } });
  revalidatePath("/", "layout");
  // Straight to the new property's page, to add its units, leases and mortgage.
  redirect(`/properties/${property.id}`);
}

export async function updateProperty(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = formId(formData);
  const parsed = parseForm(propertySchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureProperty(portfolioId, id);
  await db.property.update({ where: { id }, data: parsed.data });
  revalidatePath("/", "layout");
  redirect(safeReturnTo(formData, "/properties"));
}

export async function deleteProperty(formData: FormData): Promise<void> {
  const id = formId(formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureProperty(portfolioId, id);
  // Cascades to its units, leases, rent payments, mortgages, expenses and vacancies.
  await db.property.delete({ where: { id } });
  revalidatePath("/", "layout");
  // Deleted from its own page: that page no longer exists, so go back to the list.
  if (formData.has("returnTo")) redirect(safeReturnTo(formData, "/properties"));
}
