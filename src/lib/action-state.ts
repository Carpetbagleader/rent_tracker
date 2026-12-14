// What a form Server Action returns to its <ActionForm>.
import type { FieldErrors } from "./validation";

export interface ActionState {
  ok: boolean;
  errors: FieldErrors;
  message?: string;
  /** The submitted values, returned on failure so the form can show them again. */
  values?: Record<string, string>;
  /** Unique per response; the form remounts on a new one so every field shows the right value. */
  nonce?: string;
}

export const success = (message: string): ActionState => ({
  ok: true,
  errors: {},
  message,
  nonce: crypto.randomUUID(),
});

export function failure(errors: FieldErrors, formData?: FormData): ActionState {
  const values: Record<string, string> = {};
  formData?.forEach((value, key) => {
    if (typeof value === "string" && !key.startsWith("$")) values[key] = value;
  });
  return { ok: false, errors, values, nonce: crypto.randomUUID() };
}
