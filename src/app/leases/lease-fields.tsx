import { SelectField, TextField } from "@/components/forms";
import { toDateOnlyString } from "@/lib/dates";
import { centsToInputValue } from "@/lib/money";

export interface LeaseDefaults {
  unitId: string;
  tenantName: string;
  tenantEmail: string | null;
  tenantPhone: string | null;
  rentCents: number;
  dueDay: number;
  startDate: Date;
  endDate: Date | null;
}

export function LeaseFields({
  units,
  defaults,
}: {
  units: { value: string; label: string }[];
  defaults?: LeaseDefaults;
}) {
  return (
    <>
      <SelectField
        name="unitId"
        label="Unit"
        required
        options={units}
        placeholder="Choose..."
        defaultValue={defaults?.unitId}
      />
      <TextField
        name="tenantName"
        label="Tenant name"
        required
        defaultValue={defaults?.tenantName}
      />
      <TextField
        name="tenantEmail"
        label="Tenant email"
        type="email"
        defaultValue={defaults?.tenantEmail}
      />
      <TextField
        name="tenantPhone"
        label="Tenant phone"
        type="tel"
        defaultValue={defaults?.tenantPhone}
      />
      <TextField
        name="rentCents"
        label="Rent / month ($)"
        required
        inputMode="decimal"
        defaultValue={defaults ? centsToInputValue(defaults.rentCents) : undefined}
      />
      <TextField
        name="dueDay"
        label="Due day of month"
        required
        inputMode="numeric"
        hint="1-31; 31 means the last day of shorter months."
        defaultValue={defaults?.dueDay ?? 1}
      />
      <TextField
        name="startDate"
        label="Start date"
        type="date"
        required
        defaultValue={defaults ? toDateOnlyString(defaults.startDate) : undefined}
      />
      <TextField
        name="endDate"
        label="End date"
        type="date"
        hint="Leave blank for month-to-month."
        defaultValue={defaults?.endDate ? toDateOnlyString(defaults.endDate) : undefined}
      />
    </>
  );
}
