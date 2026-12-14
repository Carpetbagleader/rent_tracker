import "server-only";
import { db } from "@/lib/db";

// Every write checks that the record belongs to the current portfolio. With one portfolio and
// no login this is mostly a formality, but it means Milestone 3 (accounts and roles) only has
// to change how the portfolio is found, not every action.

export class NotFoundError extends Error {}

export async function ensureProperty(portfolioId: string, id: string) {
  const row = await db.property.findFirst({ where: { id, portfolioId } });
  if (!row) throw new NotFoundError("Property not found");
  return row;
}

export async function ensureUnit(portfolioId: string, id: string) {
  const row = await db.unit.findFirst({ where: { id, property: { portfolioId } } });
  if (!row) throw new NotFoundError("Unit not found");
  return row;
}

export async function ensureLease(portfolioId: string, id: string) {
  const row = await db.lease.findFirst({ where: { id, unit: { property: { portfolioId } } } });
  if (!row) throw new NotFoundError("Lease not found");
  return row;
}

export async function ensureMortgage(portfolioId: string, id: string) {
  const row = await db.mortgage.findFirst({ where: { id, property: { portfolioId } } });
  if (!row) throw new NotFoundError("Mortgage not found");
  return row;
}

export async function ensureExpense(portfolioId: string, id: string) {
  const row = await db.expense.findFirst({ where: { id, property: { portfolioId } } });
  if (!row) throw new NotFoundError("Expense not found");
  return row;
}

export async function ensureRentPayment(portfolioId: string, id: string) {
  const row = await db.rentPayment.findFirst({
    where: { id, lease: { unit: { property: { portfolioId } } } },
  });
  if (!row) throw new NotFoundError("Payment not found");
  return row;
}

/** Read a required string id from a form, or throw. */
export function formId(formData: FormData, key = "id"): string {
  const value = formData.get(key);
  if (typeof value !== "string" || value === "") throw new Error(`Missing ${key}`);
  return value;
}
