import { TextField } from "@/components/forms";

export function PropertyFields({
  defaults,
}: {
  defaults?: { name: string; address: string; notes: string | null };
}) {
  return (
    <>
      <TextField
        name="name"
        label="Name"
        required
        defaultValue={defaults?.name}
        placeholder="Maple Ave Duplex"
      />
      <TextField name="address" label="Address" required defaultValue={defaults?.address} />
      <TextField name="notes" label="Notes" defaultValue={defaults?.notes} />
    </>
  );
}
