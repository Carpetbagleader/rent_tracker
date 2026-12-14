// Money helpers. Money is always integer cents; these functions convert to and from text
// without ever going through a floating-point dollar value.

const MONEY_RE = /^(-)?(\d{1,9})(?:\.(\d{0,2}))?$/;

/**
 * Parse user input like "1,234.5", "$950" or "-20.05" into integer cents.
 * Returns null if the text isn't a valid amount (more than 2 decimals, letters, etc.).
 */
export function parseMoneyToCents(input: string): number | null {
  const cleaned = input.trim().replace(/[$,\s]/g, "");
  const match = MONEY_RE.exec(cleaned);
  if (!match) return null;
  const [, sign, dollars, fraction = ""] = match;
  const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, "0"));
  return sign ? -cents : cents;
}

/** Format integer cents as Canadian dollars, e.g. 123456 -> "$1,234.56". */
export function formatCents(cents: number): string {
  if (!Number.isInteger(cents)) throw new Error(`formatCents expects integer cents, got ${cents}`);
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100).toLocaleString("en-CA");
  const rest = String(abs % 100).padStart(2, "0");
  return `${negative ? "-" : ""}$${dollars}.${rest}`;
}

/** Cents as a plain "1234.56" string, for pre-filling form inputs. */
export function centsToInputValue(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(cents);
  return `${negative ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

const RATE_RE = /^(-)?(\d{1,2})(?:\.(\d{0,2}))?$/;

/**
 * Parse a percentage like "5.24" or "-0.5" into integer basis points (524, -50).
 * At most 2 decimals (1 bp precision). Returns null when invalid.
 */
export function parsePercentToBps(input: string): number | null {
  const cleaned = input.trim().replace(/[%\s]/g, "");
  const match = RATE_RE.exec(cleaned);
  if (!match) return null;
  const [, sign, whole, fraction = ""] = match;
  const bps = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return sign ? -bps : bps;
}

/** Basis points as a percentage string, e.g. 524 -> "5.24%", -50 -> "-0.50%". */
export function formatBps(bps: number): string {
  return `${bpsToInputValue(bps)}%`;
}

/** Basis points as "5.24" for form inputs. */
export function bpsToInputValue(bps: number): string {
  const negative = bps < 0;
  const abs = Math.abs(bps);
  return `${negative ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Sum a list of integer cents. */
export function sumCents(values: readonly number[]): number {
  return values.reduce((total, v) => total + v, 0);
}
