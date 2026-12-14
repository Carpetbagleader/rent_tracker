import { HiddenField, SelectField, TextField } from "@/components/forms";
import { options } from "@/components/ui";
import { UNIT_STATUSES } from "@/lib/constants";
import { toDateOnlyString } from "@/lib/dates";
import { centsToInputValue } from "@/lib/money";

export interface UnitDefaults {
  propertyId: string;
  name: string;
  marketRentCents: number;
  status: string;
  /** Start of the open vacancy, if the unit is vacant. */
  vacantSince?: Date | null;
}

export function UnitFields({
  properties,
  defaults,
  fixedPropertyId,
}: {
  properties: { value: string; label: string }[];
  defaults?: UnitDefaults;
  /** Set when the form lives on a property's page: no property picker. */
  fixedPropertyId?: string;
}) {
  const status = defaults?.status === "vacant" ? "vacant" : "occupied";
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
      <TextField
        name="name"
        label="Unit name"
        required
        placeholder="Basement, Upstairs, Whole house..."
        defaultValue={defaults?.name}
      />
      <TextField
        name="marketRentCents"
        label="Market rent / month ($)"
        required
        inputMode="decimal"
        placeholder="1800.00"
        hint="What it would rent for today; used for vacancy loss."
        defaultValue={defaults ? centsToInputValue(defaults.marketRentCents) : undefined}
      />
      <SelectField
        name="status"
        label="Status"
        options={options(UNIT_STATUSES, { occupied: "Occupied", vacant: "Vacant" })}
        defaultValue={status}
      />
      <TextField
        name="statusDate"
        label="As of"
        type="date"
        hint="Vacant: first empty day. Occupied: move-in day. Blank = today."
        defaultValue={
          status === "vacant" && defaults?.vacantSince
            ? toDateOnlyString(defaults.vacantSince)
            : undefined
        }
      />
    </>
  );
}
