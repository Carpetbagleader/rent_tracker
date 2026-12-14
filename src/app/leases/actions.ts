"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { redirect } from "next/navigation";
import { failure, safeReturnTo, success, type ActionState } from "@/lib/action-state";
import { db } from "@/lib/db";
import { ensureLease, ensureUnit, formId } from "@/lib/data/ownership";
import { getEditablePortfolioId } from "@/lib/data/portfolio";
import { monthBounds, monthKeyOf, todayInTimeZone } from "@/lib/dates";
import { leaseSchema, parseForm } from "@/lib/validation";

type LeaseData = z.output<typeof leaseSchema>;

/** A blank "Track rent from" means the 1st of the current month: earlier rent counts as paid. */
function withTracking(data: LeaseData): LeaseData {
  if (data.rentTrackedFrom !== null) return data;
  return { ...data, rentTrackedFrom: monthBounds(monthKeyOf(todayInTimeZone())).start };
}

export async function createLease(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(leaseSchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  const portfolioId = await getEditablePortfolioId();
  await ensureUnit(portfolioId, parsed.data.unitId);
  await db.lease.create({ data: withTracking(parsed.data) });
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
  await db.lease.update({ where: { id }, data: withTracking(parsed.data) });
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
