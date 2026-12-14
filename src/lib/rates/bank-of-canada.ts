// Bank of Canada Valet API client for the Canadian prime rate.
//
// Series V80691311, "Prime rate" (chartered banks), weekly (Wednesdays), percent.
// Verified 2026-12-14 by querying https://www.bankofcanada.ca/valet/lists/series/json and the
// observations endpoint:
//   - V80691311: current, weekly. <- used here
//   - V121796:   an alias of V80691311 (same values).
//   - V122495:   monthly, discontinued in 2019.
// Because the series is weekly, a change shows up on the first Wednesday after the bank's
// actual change date (e.g. the June 5, 2024 cut appears as June 12). Users can add a manual
// entry with the exact date; manual entries are never overwritten.
//
// The API is public and needs no key. Docs: https://www.bankofcanada.ca/valet/docs
import { z } from "zod";
import { parseDateOnly, toDateOnlyString } from "@/lib/dates";
import { parsePercentToBps } from "@/lib/money";

export const PRIME_SERIES_ID = "V80691311";
export const VALET_BASE_URL = "https://www.bankofcanada.ca/valet";

export interface PrimeObservation {
  date: Date;
  primeRateBps: number;
}

const responseSchema = z.object({
  observations: z.array(
    z.object({
      d: z.string(),
      [PRIME_SERIES_ID]: z.object({ v: z.string() }).optional(),
    }),
  ),
});

/** Parse a Valet observations response into sorted (oldest first) observations. */
export function parseValetResponse(json: unknown): PrimeObservation[] {
  const parsed = responseSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error("Unexpected response from the Bank of Canada API");
  }
  const result: PrimeObservation[] = [];
  for (const obs of parsed.data.observations) {
    const value = obs[PRIME_SERIES_ID]?.v;
    if (value === undefined || value === "") continue; // gaps are allowed
    const date = parseDateOnly(obs.d);
    const bps = parsePercentToBps(value);
    if (!date || bps === null || bps <= 0) {
      throw new Error(`Bad observation from the Bank of Canada API: ${obs.d} = ${value}`);
    }
    result.push({ date, primeRateBps: bps });
  }
  return result.sort((a, b) => a.date.getTime() - b.date.getTime());
}

/**
 * Keep only the observations where the rate changed (plus the first one, which gives the rate
 * in effect at the start of the range). Weekly repeats carry no new information.
 */
export function toChangePoints(observations: readonly PrimeObservation[]): PrimeObservation[] {
  const points: PrimeObservation[] = [];
  for (const obs of observations) {
    if (points.at(-1)?.primeRateBps !== obs.primeRateBps) points.push(obs);
  }
  return points;
}

export function observationsUrl(start: Date, end: Date): string {
  const params = new URLSearchParams({
    start_date: toDateOnlyString(start),
    end_date: toDateOnlyString(end),
  });
  return `${VALET_BASE_URL}/observations/${PRIME_SERIES_ID}/json?${params}`;
}

/** Fetch prime rate observations between two dates (inclusive). */
export async function fetchPrimeObservations(
  start: Date,
  end: Date,
  fetchImpl: typeof fetch = fetch,
): Promise<PrimeObservation[]> {
  const response = await fetchImpl(observationsUrl(start, end), {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Bank of Canada API returned HTTP ${response.status}`);
  }
  return parseValetResponse(await response.json());
}
