// Zod schemas for every form. Forms send strings; these schemas turn them into clean typed
// values (money -> integer cents, percent -> basis points, dates -> UTC midnight) or errors.
import { z } from "zod";
import {
  ROLES,
  COMPOUNDING,
  DEFAULT_COMPOUNDING,
  EXPENSE_CATEGORIES,
  MORTGAGE_TYPES,
  PAYMENT_FREQUENCIES,
  PAYMENT_METHODS,
  UNIT_STATUSES,
  VARIABLE_PAYMENT_STYLES,
} from "./constants";
import { parseDateOnly, parseMonthKey } from "./dates";
import { parseMoneyToCents, parsePercentToBps } from "./money";

// ---------- Field helpers ----------

const requiredText = (label: string, max = 200) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} is too long`);

/** Optional text: empty -> null. */
const optionalText = (max = 1000) =>
  z
    .string()
    .trim()
    .max(max, "Too long")
    .transform((v) => (v === "" ? null : v));

/** Dollar amount -> integer cents. */
const money = (label: string, { min = 0 }: { min?: number } = {}) =>
  z.string().transform((value, ctx) => {
    const cents = parseMoneyToCents(value);
    if (cents === null) {
      ctx.addIssue({ code: "custom", message: `${label}: enter an amount like 1234.56` });
      return z.NEVER;
    }
    if (cents < min) {
      ctx.addIssue({
        code: "custom",
        message: min > 0 ? `${label} must be more than 0` : `${label} can't be negative`,
      });
      return z.NEVER;
    }
    return cents;
  });

/** Optional dollar amount: empty -> null. */
const optionalMoney = (label: string) =>
  z.string().transform((value, ctx) => {
    if (value.trim() === "") return null;
    const cents = parseMoneyToCents(value);
    if (cents === null || cents <= 0) {
      ctx.addIssue({ code: "custom", message: `${label}: enter a positive amount or leave blank` });
      return z.NEVER;
    }
    return cents;
  });

/** Percent -> integer basis points. */
const percent = (label: string, { allowNegative = false } = {}) =>
  z.string().transform((value, ctx) => {
    const bps = parsePercentToBps(value);
    if (bps === null) {
      ctx.addIssue({ code: "custom", message: `${label}: enter a percentage like 4.89` });
      return z.NEVER;
    }
    if (!allowNegative && bps < 0) {
      ctx.addIssue({ code: "custom", message: `${label} can't be negative` });
      return z.NEVER;
    }
    return bps;
  });

const dateOnly = (label: string) =>
  z.string().transform((value, ctx) => {
    const date = parseDateOnly(value);
    if (!date) {
      ctx.addIssue({ code: "custom", message: `${label}: enter a valid date` });
      return z.NEVER;
    }
    return date;
  });

const optionalDateOnly = (label: string) =>
  z.string().transform((value, ctx) => {
    if (value.trim() === "") return null;
    const date = parseDateOnly(value);
    if (!date) {
      ctx.addIssue({ code: "custom", message: `${label}: enter a valid date or leave blank` });
      return z.NEVER;
    }
    return date;
  });

const intInRange = (label: string, min: number, max: number) =>
  z.string().transform((value, ctx) => {
    const trimmed = value.trim();
    const n = Number(trimmed);
    if (!/^\d+$/.test(trimmed) || n < min || n > max) {
      ctx.addIssue({ code: "custom", message: `${label} must be a whole number ${min}-${max}` });
      return z.NEVER;
    }
    return n;
  });

const id = (label: string) => z.string().trim().min(1, `Choose a ${label}`);
const optionalId = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v));

/** HTML checkboxes send "on" when checked and nothing when not. */
const checkbox = z
  .string()
  .optional()
  .transform((v) => v === "on" || v === "true");

const monthKey = z.string().refine((v) => parseMonthKey(v) !== null, "Invalid month");

// ---------- Schemas ----------

export const propertySchema = z.object({
  name: requiredText("Name", 100),
  address: requiredText("Address", 300),
  notes: optionalText(),
});

export const unitSchema = z.object({
  propertyId: id("property"),
  name: requiredText("Unit name", 100),
  marketRentCents: money("Market rent"),
  status: z.enum(UNIT_STATUSES),
  /** When the status took effect; blank or missing means today. */
  statusDate: optionalDateOnly("As of").optional(),
});

export const leaseSchema = z
  .object({
    unitId: id("unit"),
    tenantName: requiredText("Tenant name", 200),
    tenantEmail: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : v))
      .pipe(z.email("Enter a valid email").nullable()),
    tenantPhone: optionalText(50),
    rentCents: money("Rent", { min: 1 }),
    dueDay: intInRange("Due day", 1, 31),
    startDate: dateOnly("Start date"),
    endDate: optionalDateOnly("End date"),
    /** Blank = the 1st of this month (set by the action). Absent = leave unchanged. */
    rentTrackedFrom: optionalDateOnly("Track rent from").optional(),
  })
  .refine((v) => v.endDate === null || v.endDate.getTime() >= v.startDate.getTime(), {
    message: "End date must be on or after the start date",
    path: ["endDate"],
  });

export const markRentReceivedSchema = z.object({
  leaseId: id("lease"),
  period: monthKey,
  amountPaidCents: money("Amount received", { min: 1 }),
  paidDate: dateOnly("Date received"),
  method: z.enum(PAYMENT_METHODS),
  reference: optionalText(200),
});

export const rentPaymentSchema = markRentReceivedSchema.extend({
  amountDueCents: money("Amount due"),
  amountPaidCents: money("Amount received"),
  paidDate: optionalDateOnly("Date received"),
  method: z.union([z.enum(PAYMENT_METHODS), z.literal("")]).transform((v) => (v === "" ? null : v)),
});

export const mortgageSchema = z
  .object({
    propertyId: id("property"),
    lender: requiredText("Lender", 100),
    type: z.enum(MORTGAGE_TYPES),
    principalCents: money("Balance at term start", { min: 1 }),
    currentBalanceCents: money("Current balance"),
    balanceAsOf: optionalDateOnly("Balance date"),
    // Only one of these applies, depending on type; the other arrives as "" and is ignored.
    annualRate: z.string().optional().default(""),
    spreadFromPrime: z.string().optional().default(""),
    variablePaymentStyle: z.string().optional().default(""),
    // "" = the standard for the mortgage type (DEFAULT_COMPOUNDING).
    compounding: z.union([z.enum(COMPOUNDING), z.literal("")]),
    paymentCents: optionalMoney("Payment amount"),
    amortizationMonths: intInRange("Amortization (months)", 1, 600),
    termStart: dateOnly("Term start"),
    termEnd: dateOnly("Term end (renewal)"),
    paymentFrequency: z.enum(PAYMENT_FREQUENCIES),
  })
  .transform((v, ctx) => {
    let annualRateBps: number | null = null;
    let spreadFromPrimeBps: number | null = null;
    let variablePaymentStyle: (typeof VARIABLE_PAYMENT_STYLES)[number] | null = null;

    if (v.type === "fixed") {
      annualRateBps = parsePercentToBps(v.annualRate);
      if (annualRateBps === null || annualRateBps < 0) {
        ctx.addIssue({
          code: "custom",
          message: "Interest rate: enter a percentage like 4.89",
          path: ["annualRate"],
        });
      }
    } else {
      spreadFromPrimeBps = parsePercentToBps(v.spreadFromPrime);
      if (spreadFromPrimeBps === null) {
        ctx.addIssue({
          code: "custom",
          message: "Spread: enter a percentage like -0.5 (for prime - 0.50%)",
          path: ["spreadFromPrime"],
        });
      }
      const style = VARIABLE_PAYMENT_STYLES.find((s) => s === v.variablePaymentStyle);
      if (!style) {
        ctx.addIssue({
          code: "custom",
          message: "Choose how the payment behaves when prime changes",
          path: ["variablePaymentStyle"],
        });
      }
      variablePaymentStyle = style ?? null;
    }
    if (v.termEnd.getTime() <= v.termStart.getTime()) {
      ctx.addIssue({
        code: "custom",
        message: "Term end must be after term start",
        path: ["termEnd"],
      });
    }
    return {
      propertyId: v.propertyId,
      lender: v.lender,
      type: v.type,
      principalCents: v.principalCents,
      currentBalanceCents: v.currentBalanceCents,
      balanceAsOf: v.balanceAsOf,
      annualRateBps,
      spreadFromPrimeBps,
      variablePaymentStyle,
      compounding: v.compounding === "" ? DEFAULT_COMPOUNDING[v.type] : v.compounding,
      paymentCents: v.paymentCents,
      amortizationMonths: v.amortizationMonths,
      termStart: v.termStart,
      termEnd: v.termEnd,
      paymentFrequency: v.paymentFrequency,
    };
  });

export const expenseSchema = z.object({
  propertyId: id("property"),
  unitId: optionalId,
  category: z.enum(EXPENSE_CATEGORIES),
  description: optionalText(300),
  amountCents: money("Amount", { min: 1 }),
  date: dateOnly("Date"),
  recurring: checkbox,
});

export const rateSchema = z.object({
  effectiveDate: dateOnly("Effective date"),
  primeRateBps: percent("Prime rate"),
});

export const inviteSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address (the Google account they'll sign in with)")),
  role: z.enum(ROLES, "Choose a role"),
});

export const memberRoleSchema = z.object({
  id: id("member"),
  role: z.enum(ROLES, "Choose a role"),
});

// ---------- FormData parsing ----------

export type FieldErrors = Record<string, string>;
export type FormResult<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

/** Validate FormData with a schema. Errors are keyed by field name (first error per field). */
export function parseForm<S extends z.ZodType>(
  schema: S,
  formData: FormData,
): FormResult<z.output<S>> {
  const raw: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !key.startsWith("$")) raw[key] = value;
  }
  const result = schema.safeParse(raw);
  if (result.success) return { ok: true, data: result.data };
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const key = issue.path.length ? String(issue.path[0]) : "_form";
    errors[key] ??= issue.message;
  }
  return { ok: false, errors };
}
