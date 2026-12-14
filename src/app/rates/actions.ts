"use server";

import { revalidatePath } from "next/cache";
import { failure, success, type ActionState } from "@/lib/action-state";
import { db } from "@/lib/db";
import { formId } from "@/lib/data/ownership";
import { formatBps } from "@/lib/money";
import { syncPrimeRates } from "@/lib/rates/sync";
import { parseForm, rateSchema } from "@/lib/validation";

// The prime rate is shared by everyone, so it isn't scoped to a portfolio.
// (Milestone 3: only owners should be able to change it.)

export async function saveRate(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(rateSchema, formData);
  if (!parsed.ok) return failure(parsed.errors, formData);
  const { effectiveDate, primeRateBps } = parsed.data;
  await db.rateHistory.upsert({
    where: { effectiveDate },
    create: { effectiveDate, primeRateBps, source: "manual" },
    update: { primeRateBps, source: "manual" },
  });
  revalidatePath("/", "layout");
  return success(`Saved prime rate ${formatBps(primeRateBps)}`);
}

export async function deleteRate(formData: FormData): Promise<void> {
  const id = formId(formData);
  await db.rateHistory.delete({ where: { id } });
  revalidatePath("/", "layout");
}

export async function refreshRates(): Promise<ActionState> {
  const result = await syncPrimeRates("manual");
  revalidatePath("/", "layout");
  if (!result.ok) return failure({ _form: `Couldn't reach the Bank of Canada: ${result.message}` });
  return success(result.message);
}
