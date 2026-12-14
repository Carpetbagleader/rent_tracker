import { SelectField, TextField } from "@/components/forms";
import { options } from "@/components/ui";
import { UNIT_STATUSES } from "@/lib/constants";
import { centsToInputValue } from "@/lib/money";

export function UnitFields({
  properties,
  defaults,
  showStatus = true,
}: {
  properties: { value: string; label: string }[];
  defaults?: { propertyId: string; name: string; marketRentCents: number };
  showStatus?: boolean;
}) {
  return (
    <>
      <SelectField
        name="propertyId"
        label="Property"
        required
        options={properties}
        placeholder="Choose..."
        defaultValue={defaults?.propertyId}
      />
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
      {showStatus && (
        <SelectField
          name="status"
          label="Status"
          options={options(UNIT_STATUSES, { occupied: "Occupied", vacant: "Vacant (from today)" })}
          defaultValue="occupied"
        />
      )}
    </>
  );
}
