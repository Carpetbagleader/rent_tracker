import { HiddenField, CheckboxField, SelectField, TextField } from "@/components/forms";
import { options } from "@/components/ui";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS } from "@/lib/constants";
import { toDateOnlyString } from "@/lib/dates";
import { centsToInputValue } from "@/lib/money";

export interface ExpenseDefaults {
  propertyId: string;
  unitId: string | null;
  category: string;
  description: string | null;
  amountCents: number;
  date: Date;
  recurring: boolean;
}

export function ExpenseFields({
  properties,
  units,
  defaults,
  fixedPropertyId,
}: {
  properties: { value: string; label: string }[];
  units: { value: string; label: string }[];
  defaults?: ExpenseDefaults;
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
      <SelectField
        name="unitId"
        label="Unit (optional)"
        options={units}
        placeholder="Whole property"
        defaultValue={defaults?.unitId}
      />
      <SelectField
        name="category"
        label="Category"
        options={options(EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS)}
        defaultValue={defaults?.category ?? "repairs"}
      />
      <TextField name="description" label="Description" defaultValue={defaults?.description} />
      <TextField
        name="amountCents"
        label="Amount ($)"
        required
        inputMode="decimal"
        defaultValue={defaults ? centsToInputValue(defaults.amountCents) : undefined}
      />
      <TextField
        name="date"
        label="Date"
        type="date"
        required
        defaultValue={defaults ? toDateOnlyString(defaults.date) : undefined}
      />
      <CheckboxField
        name="recurring"
        label="Repeats every month from this date"
        defaultChecked={defaults?.recurring}
      />
    </>
  );
}
