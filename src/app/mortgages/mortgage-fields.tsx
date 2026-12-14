import { HiddenField, RadioField, SelectField, TextField } from "@/components/forms";
import { options } from "@/components/ui";
import {
  COMPOUNDING,
  COMPOUNDING_LABELS,
  PAYMENT_FREQUENCIES,
  PAYMENT_FREQUENCY_LABELS,
  VARIABLE_PAYMENT_STYLE_LABELS,
  VARIABLE_PAYMENT_STYLES,
} from "@/lib/constants";
import { toDateOnlyString } from "@/lib/dates";
import { bpsToInputValue, centsToInputValue } from "@/lib/money";
import type { Mortgage } from "@/generated/prisma/client";

const money = (cents: number | null | undefined) =>
  cents === null || cents === undefined ? undefined : centsToInputValue(cents);
const date = (d: Date | null | undefined) => (d ? toDateOnlyString(d) : undefined);

/**
 * Mortgage form fields. Only the fields for the chosen type are shown, using CSS :has() on the
 * form (the "group" class on <form>): no client state, so it also works after a form reset.
 */
export function MortgageFields({
  properties,
  defaults,
  fixedPropertyId,
}: {
  properties: { value: string; label: string }[];
  defaults?: Mortgage;
  /** Set when the form lives on a property's page: no property picker. */
  fixedPropertyId?: string;
}) {
  return (
    <>
      {fixedPropertyId ? (
        <HiddenField name="propertyId" value={fixedPropertyId} />
      ) : (
        <SelectField
          name="propertyId"
          label="Property"
          required
          options={properties}
          placeholder="Choose..."
          defaultValue={defaults?.propertyId}
        />
      )}
      <TextField name="lender" label="Lender" required defaultValue={defaults?.lender} />
      <RadioField
        name="type"
        label="Rate type"
        options={[
          { value: "fixed", label: "Fixed" },
          { value: "variable", label: "Variable" },
        ]}
        defaultValue={defaults?.type ?? "fixed"}
      />

      {/* Fixed only */}
      <div className="col-span-full grid gap-3 sm:grid-cols-2 lg:grid-cols-3 group-has-[input[name=type][value=variable]:checked]:hidden">
        <TextField
          name="annualRate"
          label="Interest rate (%)"
          required
          inputMode="decimal"
          placeholder="4.89"
          defaultValue={
            defaults?.annualRateBps != null ? bpsToInputValue(defaults.annualRateBps) : undefined
          }
        />
      </div>

      {/* Variable only */}
      <div className="col-span-full hidden gap-3 sm:grid-cols-2 lg:grid-cols-3 group-has-[input[name=type][value=variable]:checked]:grid">
        <TextField
          name="spreadFromPrime"
          label="Spread from prime (%)"
          required
          inputMode="decimal"
          placeholder="-0.50"
          hint="Negative for prime minus, e.g. -0.5 = prime - 0.50%."
          defaultValue={
            defaults?.spreadFromPrimeBps != null
              ? bpsToInputValue(defaults.spreadFromPrimeBps)
              : undefined
          }
        />
        <SelectField
          name="variablePaymentStyle"
          label="When prime changes"
          required
          options={options(VARIABLE_PAYMENT_STYLES, VARIABLE_PAYMENT_STYLE_LABELS)}
          defaultValue={defaults?.variablePaymentStyle ?? "fixed_payment"}
        />
      </div>

      <SelectField
        name="compounding"
        label="Compounding"
        options={[
          { value: "", label: "Standard (fixed: semi-annual, variable: monthly)" },
          ...options(COMPOUNDING, COMPOUNDING_LABELS),
        ]}
        defaultValue={defaults?.compounding ?? ""}
      />
      <SelectField
        name="paymentFrequency"
        label="Payment frequency"
        options={options(PAYMENT_FREQUENCIES, PAYMENT_FREQUENCY_LABELS)}
        defaultValue={defaults?.paymentFrequency ?? "monthly"}
      />
      <TextField
        name="paymentCents"
        label="Payment amount ($)"
        inputMode="decimal"
        hint="From your statement. Leave blank to calculate it."
        defaultValue={money(defaults?.paymentCents)}
      />
      <TextField
        name="principalCents"
        label="Balance at term start ($)"
        required
        inputMode="decimal"
        defaultValue={money(defaults?.principalCents)}
      />
      <TextField
        name="amortizationMonths"
        label="Amortization at term start (months)"
        required
        inputMode="numeric"
        hint="300 = 25 years"
        defaultValue={defaults?.amortizationMonths ?? 300}
      />
      <TextField
        name="termStart"
        label="Term start"
        type="date"
        required
        defaultValue={date(defaults?.termStart)}
      />
      <TextField
        name="termEnd"
        label="Term end (renewal date)"
        type="date"
        required
        defaultValue={date(defaults?.termEnd)}
      />
      <TextField
        name="currentBalanceCents"
        label="Current balance from statement ($)"
        required
        inputMode="decimal"
        defaultValue={money(defaults?.currentBalanceCents)}
      />
      <TextField
        name="balanceAsOf"
        label="Statement date"
        type="date"
        defaultValue={date(defaults?.balanceAsOf)}
      />
    </>
  );
}
