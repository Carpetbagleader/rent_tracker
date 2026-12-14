"use client";

// Small form kit: <ActionForm> runs a Server Action and shows its validation errors next to
// the matching fields (via context), so each page only lists its fields.
//
// React resets a form after its action finishes, and a <select> ignores new default values
// once mounted. So every response carries a new `nonce`, and the <form> is keyed by it: it
// remounts with fresh defaults. On failure those defaults are the submitted values (the user's
// input stays); on success they're the normal defaults (the form clears).
import { createContext, useActionState, useContext, type ReactNode } from "react";
import type { ActionState } from "@/lib/action-state";

interface FormContextValue {
  errors: Record<string, string>;
  values?: Record<string, string>;
}
const FormContext = createContext<FormContextValue>({ errors: {} });

function useField(name: string) {
  const { errors, values } = useContext(FormContext);
  return { error: errors[name], submitted: values?.[name], hasSubmitted: values !== undefined };
}

export function ActionForm({
  action,
  children,
  submitLabel,
  pendingLabel,
  className = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3",
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  children?: ReactNode;
  submitLabel: string;
  pendingLabel?: string;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, { ok: false, errors: {} });

  return (
    <FormContext.Provider value={{ errors: state.errors, values: state.values }}>
      <form
        key={state.nonce ?? "initial"}
        action={formAction}
        className="group space-y-3"
        noValidate
      >
        <div className={className}>{children}</div>
        {state.errors._form && <p className="text-sm text-red-700">{state.errors._form}</p>}
        <div className="flex items-center gap-3">
          <button type="submit" className="btn" disabled={pending}>
            {pending ? (pendingLabel ?? "Saving...") : submitLabel}
          </button>
          {state.ok && state.message && (
            <span className="text-sm text-emerald-700" role="status">
              {state.message}
            </span>
          )}
        </div>
      </form>
    </FormContext.Provider>
  );
}

function FieldError({ name }: { name: string }) {
  const { error } = useField(name);
  return error ? <em className="text-xs not-italic text-red-700">{error}</em> : null;
}

export function TextField({
  name,
  label,
  defaultValue,
  type = "text",
  placeholder,
  hint,
  required,
  inputMode,
}: {
  name: string;
  label: string;
  defaultValue?: string | number | null;
  type?: "text" | "date" | "email" | "tel" | "month";
  placeholder?: string;
  hint?: string;
  required?: boolean;
  inputMode?: "decimal" | "numeric";
}) {
  const { submitted } = useField(name);
  return (
    <label className="field">
      <span>
        {label}
        {required && <b className="text-red-600"> *</b>}
      </span>
      <input
        className="input"
        name={name}
        type={type}
        defaultValue={submitted ?? defaultValue ?? ""}
        placeholder={placeholder}
        inputMode={inputMode}
      />
      {hint && <small className="text-xs text-slate-500">{hint}</small>}
      <FieldError name={name} />
    </label>
  );
}

export function SelectField({
  name,
  label,
  options,
  defaultValue,
  placeholder,
  required,
  onChange,
}: {
  name: string;
  label: string;
  options: readonly { value: string; label: string }[];
  defaultValue?: string | null;
  placeholder?: string;
  required?: boolean;
  onChange?: (value: string) => void;
}) {
  const { submitted } = useField(name);
  return (
    <label className="field">
      <span>
        {label}
        {required && <b className="text-red-600"> *</b>}
      </span>
      <select
        className="input"
        name={name}
        defaultValue={submitted ?? defaultValue ?? ""}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <FieldError name={name} />
    </label>
  );
}

export function CheckboxField({
  name,
  label,
  defaultChecked,
}: {
  name: string;
  label: string;
  defaultChecked?: boolean;
}) {
  const { submitted, hasSubmitted } = useField(name);
  return (
    <label className="flex items-center gap-2 self-end pb-2 text-sm">
      <input
        type="checkbox"
        name={name}
        defaultChecked={hasSubmitted ? submitted === "on" : defaultChecked}
      />
      <span>{label}</span>
      <FieldError name={name} />
    </label>
  );
}

export function RadioField({
  name,
  label,
  options,
  defaultValue,
}: {
  name: string;
  label: string;
  options: readonly { value: string; label: string }[];
  defaultValue: string;
}) {
  const { submitted } = useField(name);
  const selected = submitted ?? defaultValue;
  return (
    <fieldset className="field">
      <span>{label}</span>
      <div className="flex gap-4 py-1.5">
        {options.map((o) => (
          <label key={o.value} className="flex items-center gap-1.5 text-sm">
            <input type="radio" name={name} value={o.value} defaultChecked={selected === o.value} />
            {o.label}
          </label>
        ))}
      </div>
      <FieldError name={name} />
    </fieldset>
  );
}

export function HiddenField({ name, value }: { name: string; value: string }) {
  return <input type="hidden" name={name} value={value} />;
}

/** A one-button form (delete, toggle...) that asks for confirmation first if `confirm` is set. */
export function ConfirmButton({
  action,
  fields,
  label,
  confirm,
  className = "btn-danger",
}: {
  action: (formData: FormData) => Promise<void>;
  fields: Record<string, string>;
  label: string;
  confirm?: string;
  className?: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button type="submit" className={className}>
        {label}
      </button>
    </form>
  );
}
