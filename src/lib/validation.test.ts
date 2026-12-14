import { describe, expect, it } from "vitest";
import { utcDate } from "./dates";
import {
  expenseSchema,
  inviteSchema,
  leaseSchema,
  mortgageSchema,
  parseForm,
  propertySchema,
  unitSchema,
} from "./validation";

function form(values: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.append(k, v);
  return fd;
}

const baseMortgage = {
  propertyId: "p1",
  lender: "TD",
  principalCents: "500,000",
  currentBalanceCents: "480000.50",
  balanceAsOf: "",
  compounding: "semi_annual",
  paymentCents: "",
  amortizationMonths: "300",
  termStart: "2024-01-15",
  termEnd: "2029-01-15",
  paymentFrequency: "monthly",
};

describe("parseForm", () => {
  it("trims text and turns blank optional fields into null", () => {
    const result = parseForm(
      propertySchema,
      form({ name: "  Oak St ", address: "12 Oak St", notes: "  " }),
    );
    expect(result).toEqual({
      ok: true,
      data: { name: "Oak St", address: "12 Oak St", notes: null },
    });
  });

  it("returns field errors keyed by name", () => {
    const result = parseForm(propertySchema, form({ name: "", address: "x", notes: "" }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.name).toMatch(/required/);
  });

  it("ignores React's internal $ACTION fields", () => {
    const result = parseForm(
      propertySchema,
      form({ $ACTION_ID_abc: "", name: "A", address: "B", notes: "" }),
    );
    expect(result.ok).toBe(true);
  });
});

describe("unitSchema", () => {
  it("converts market rent to cents and validates status", () => {
    const result = parseForm(
      unitSchema,
      form({ propertyId: "p1", name: "Basement", marketRentCents: "1,550.00", status: "vacant" }),
    );
    expect(result).toEqual({
      ok: true,
      data: { propertyId: "p1", name: "Basement", marketRentCents: 155000, status: "vacant" },
    });
  });

  it("rejects unknown status values", () => {
    const result = parseForm(
      unitSchema,
      form({ propertyId: "p1", name: "B", marketRentCents: "1", status: "rented" }),
    );
    expect(result.ok).toBe(false);
  });
});

describe("leaseSchema", () => {
  const base = {
    unitId: "u1",
    tenantName: "Sam",
    tenantEmail: "",
    tenantPhone: "",
    rentCents: "2000",
    dueDay: "1",
    startDate: "2025-01-01",
    endDate: "",
  };

  it("accepts a valid open-ended lease", () => {
    const result = parseForm(leaseSchema, form(base));
    expect(result.ok && result.data).toMatchObject({
      rentCents: 200000,
      dueDay: 1,
      startDate: utcDate(2025, 1, 1),
      endDate: null,
      tenantEmail: null,
    });
  });

  it("rejects an end date before the start date", () => {
    const result = parseForm(leaseSchema, form({ ...base, endDate: "2024-12-31" }));
    expect(!result.ok && result.errors.endDate).toMatch(/after/);
  });

  it("rejects due day 0 and 32, bad emails and zero rent", () => {
    for (const bad of [
      { dueDay: "0" },
      { dueDay: "32" },
      { tenantEmail: "nope" },
      { rentCents: "0" },
    ]) {
      expect(parseForm(leaseSchema, form({ ...base, ...bad })).ok).toBe(false);
    }
  });
});

describe("mortgageSchema", () => {
  it("fixed: keeps the rate and clears variable-only fields", () => {
    const result = parseForm(
      mortgageSchema,
      form({ ...baseMortgage, type: "fixed", annualRate: "4.89", spreadFromPrime: "-0.5" }),
    );
    expect(result.ok && result.data).toMatchObject({
      type: "fixed",
      annualRateBps: 489,
      spreadFromPrimeBps: null,
      variablePaymentStyle: null,
      principalCents: 50000000,
      currentBalanceCents: 48000050,
    });
  });

  it("variable: requires spread and payment style", () => {
    const result = parseForm(mortgageSchema, form({ ...baseMortgage, type: "variable" }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.spreadFromPrime).toBeDefined();
      expect(result.errors.variablePaymentStyle).toBeDefined();
    }
  });

  it("variable: accepts a negative spread", () => {
    const result = parseForm(
      mortgageSchema,
      form({
        ...baseMortgage,
        type: "variable",
        compounding: "monthly",
        spreadFromPrime: "-0.75",
        variablePaymentStyle: "fixed_payment",
        paymentCents: "2100",
      }),
    );
    expect(result.ok && result.data).toMatchObject({
      annualRateBps: null,
      spreadFromPrimeBps: -75,
      variablePaymentStyle: "fixed_payment",
      paymentCents: 210000,
    });
  });

  it("blank compounding means the standard for the type", () => {
    const fixed = parseForm(
      mortgageSchema,
      form({ ...baseMortgage, compounding: "", type: "fixed", annualRate: "5" }),
    );
    expect(fixed.ok && fixed.data.compounding).toBe("semi_annual");
    const variable = parseForm(
      mortgageSchema,
      form({
        ...baseMortgage,
        compounding: "",
        type: "variable",
        spreadFromPrime: "0",
        variablePaymentStyle: "adjustable_payment",
      }),
    );
    expect(variable.ok && variable.data.compounding).toBe("monthly");
  });

  it("rejects a term that ends before it starts", () => {
    const result = parseForm(
      mortgageSchema,
      form({ ...baseMortgage, type: "fixed", annualRate: "5", termEnd: "2023-01-01" }),
    );
    expect(!result.ok && result.errors.termEnd).toBeTruthy();
  });
});

describe("expenseSchema", () => {
  it("reads the recurring checkbox and optional unit", () => {
    const result = parseForm(
      expenseSchema,
      form({
        propertyId: "p1",
        unitId: "",
        category: "insurance",
        description: "",
        amountCents: "120",
        date: "2025-01-31",
        recurring: "on",
      }),
    );
    expect(result.ok && result.data).toMatchObject({
      unitId: null,
      recurring: true,
      amountCents: 12000,
    });
  });

  it("unchecked checkbox means not recurring", () => {
    const result = parseForm(
      expenseSchema,
      form({
        propertyId: "p1",
        unitId: "u1",
        category: "repairs",
        description: "Fix tap",
        amountCents: "85.5",
        date: "2025-03-03",
      }),
    );
    expect(result.ok && result.data.recurring).toBe(false);
  });
});

describe("inviteSchema", () => {
  it("normalizes the email and checks the role", () => {
    expect(inviteSchema.parse({ email: "  Kid@Gmail.COM ", role: "viewer" })).toEqual({
      email: "kid@gmail.com",
      role: "viewer",
    });
    expect(inviteSchema.safeParse({ email: "nope", role: "viewer" }).success).toBe(false);
    expect(inviteSchema.safeParse({ email: "a@b.ca", role: "admin" }).success).toBe(false);
  });
});
