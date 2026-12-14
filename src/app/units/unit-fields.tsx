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
  rentFromLease = false,
}: {
  properties: { value: string; label: string }[];
  defaults?: UnitDefaults;
  /** Set when the form lives on a property's page: no property picker. */
  fixedPropertyId?: string;
  /** The unit has a tenant: its rent comes from the lease, so don't ask for it here. */
  rentFromLease?: boolean;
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
      {rentFromLease && defaults ? (
        <>
          <HiddenField name="marketRentCents" value={centsToInputValue(defaults.marketRentCents)} />
          <p className="text-sm text-slate-500">
            Rent comes from the tenant&apos;s lease; change it with Edit lease.
          </p>
        </>
      ) : (
        <TextField
          name="marketRentCents"
          label="Rent / month ($)"
          required
          inputMode="decimal"
          placeholder="1800.00"
          hint="Asking rent while empty (used for vacancy loss). A lease's rent replaces it."
          defaultValue={defaults ? centsToInputValue(defaults.marketRentCents) : undefined}
        />
      )}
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
