// Allowed values for every "enum-like" string column, defined once.
// Prisma enums are avoided so the schema works the same on SQLite and Postgres;
// Zod schemas in validation.ts use these lists to validate input.

export const ROLES = ["owner", "editor", "viewer"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner (everything, incl. members)",
  editor: "Editor (can change data)",
  viewer: "Viewer (read-only)",
};

export const UNIT_STATUSES = ["occupied", "vacant"] as const;
export type UnitStatus = (typeof UNIT_STATUSES)[number];

export const PAYMENT_METHODS = ["etransfer", "cash", "cheque", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  etransfer: "e-Transfer",
  cash: "Cash",
  cheque: "Cheque",
  other: "Other",
};

export const MORTGAGE_TYPES = ["fixed", "variable"] as const;
export type MortgageType = (typeof MORTGAGE_TYPES)[number];

export const VARIABLE_PAYMENT_STYLES = ["fixed_payment", "adjustable_payment"] as const;
export type VariablePaymentStyle = (typeof VARIABLE_PAYMENT_STYLES)[number];
export const VARIABLE_PAYMENT_STYLE_LABELS: Record<VariablePaymentStyle, string> = {
  fixed_payment: "Fixed payment (amortization changes)",
  adjustable_payment: "Adjustable payment (payment changes)",
};

export const COMPOUNDING = ["semi_annual", "monthly"] as const;
export type Compounding = (typeof COMPOUNDING)[number];
export const COMPOUNDING_LABELS: Record<Compounding, string> = {
  semi_annual: "Semi-annual",
  monthly: "Monthly",
};
/** Default compounding per mortgage type. Fixed is semi-annual under the Interest Act;
 * most Canadian lenders compound variable-rate mortgages monthly. */
export const DEFAULT_COMPOUNDING: Record<MortgageType, Compounding> = {
  fixed: "semi_annual",
  variable: "monthly",
};

export const PAYMENT_FREQUENCIES = [
  "monthly",
  "biweekly",
  "accelerated_biweekly",
  "weekly",
] as const;
export type PaymentFrequency = (typeof PAYMENT_FREQUENCIES)[number];
export const PAYMENT_FREQUENCY_LABELS: Record<PaymentFrequency, string> = {
  monthly: "Monthly",
  biweekly: "Bi-weekly",
  accelerated_biweekly: "Accelerated bi-weekly",
  weekly: "Weekly",
};

export const EXPENSE_CATEGORIES = [
  "tax",
  "insurance",
  "repairs",
  "utilities",
  "condo_fees",
  "other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  tax: "Property tax",
  insurance: "Insurance",
  repairs: "Repairs",
  utilities: "Utilities",
  condo_fees: "Condo fees",
  other: "Other",
};

export const RATE_SOURCES = ["manual", "seed", "bank_of_canada"] as const;
export type RateSource = (typeof RATE_SOURCES)[number];
export const RATE_SOURCE_LABELS: Record<RateSource, string> = {
  manual: "Manual",
  seed: "Sample data",
  bank_of_canada: "Bank of Canada",
};
