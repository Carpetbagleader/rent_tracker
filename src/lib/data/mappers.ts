// Convert database rows (plain strings for "enum" columns) into the typed inputs the finance
// functions expect. Unknown values throw, so bad data fails loudly instead of miscalculating.
import {
  COMPOUNDING,
  MORTGAGE_TYPES,
  PAYMENT_FREQUENCIES,
  VARIABLE_PAYMENT_STYLES,
} from "@/lib/constants";
import type { MortgageTerms } from "@/lib/finance/mortgage";
import type { Mortgage } from "@/generated/prisma/client";

export function asEnum<T extends string>(allowed: readonly T[], value: string, field: string): T {
  const match = allowed.find((a) => a === value);
  if (!match) throw new Error(`Unexpected ${field} "${value}" in the database`);
  return match;
}

export function toMortgageTerms(m: Mortgage): MortgageTerms {
  return {
    type: asEnum(MORTGAGE_TYPES, m.type, "mortgage type"),
    principalCents: m.principalCents,
    annualRateBps: m.annualRateBps,
    spreadFromPrimeBps: m.spreadFromPrimeBps,
    variablePaymentStyle:
      m.variablePaymentStyle === null
        ? null
        : asEnum(VARIABLE_PAYMENT_STYLES, m.variablePaymentStyle, "payment style"),
    compounding: asEnum(COMPOUNDING, m.compounding, "compounding"),
    paymentCents: m.paymentCents,
    amortizationMonths: m.amortizationMonths,
    termStart: m.termStart,
    termEnd: m.termEnd,
    paymentFrequency: asEnum(PAYMENT_FREQUENCIES, m.paymentFrequency, "payment frequency"),
  };
}
