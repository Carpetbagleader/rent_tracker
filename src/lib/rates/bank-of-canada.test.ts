import { describe, expect, it, vi } from "vitest";
import { utcDate } from "@/lib/dates";
import {
  fetchPrimeObservations,
  observationsUrl,
  parseValetResponse,
  toChangePoints,
} from "./bank-of-canada";
// Trimmed copy of a real response from the Valet API (queried 2026-12-14).
import fixture from "./fixtures/valet-prime.json";

describe("parseValetResponse", () => {
  it("parses the real response format into basis points, oldest first", () => {
    const obs = parseValetResponse(fixture);
    expect(obs).toHaveLength(9);
    expect(obs[0]).toEqual({ date: utcDate(2025, 10, 1), primeRateBps: 470 });
    expect(obs.at(-1)).toEqual({ date: utcDate(2026, 12, 9), primeRateBps: 470 });
  });

  it("sorts newest-first responses (the API's `recent=` mode)", () => {
    const reversed = { ...fixture, observations: [...fixture.observations].reverse() };
    expect(parseValetResponse(reversed)[0].date).toEqual(utcDate(2025, 10, 1));
  });

  it("skips gaps with no value", () => {
    const json = {
      observations: [{ d: "2025-01-01" }, { d: "2025-01-08", V80691311: { v: "5.45" } }],
    };
    expect(parseValetResponse(json)).toEqual([{ date: utcDate(2025, 1, 8), primeRateBps: 545 }]);
  });

  it("rejects an error body or nonsense values", () => {
    expect(() => parseValetResponse({ message: "Series not found." })).toThrow(/Unexpected/);
    expect(() =>
      parseValetResponse({ observations: [{ d: "2025-01-01", V80691311: { v: "abc" } }] }),
    ).toThrow(/Bad observation/);
    expect(() =>
      parseValetResponse({ observations: [{ d: "2025-02-30", V80691311: { v: "5.00" } }] }),
    ).toThrow(/Bad observation/);
  });
});

describe("toChangePoints", () => {
  it("keeps the first observation and each change only", () => {
    const points = toChangePoints(parseValetResponse(fixture));
    expect(points).toEqual([
      { date: utcDate(2025, 10, 1), primeRateBps: 470 },
      { date: utcDate(2025, 11, 5), primeRateBps: 445 },
      { date: utcDate(2026, 11, 4), primeRateBps: 470 },
    ]);
  });

  it("is empty for no observations", () => {
    expect(toChangePoints([])).toEqual([]);
  });
});

describe("fetchPrimeObservations", () => {
  it("calls the right URL and parses the result", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(fixture), { status: 200 }));
    const obs = await fetchPrimeObservations(
      utcDate(2025, 10, 1),
      utcDate(2026, 12, 14),
      fetchMock,
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "https://www.bankofcanada.ca/valet/observations/V80691311/json?start_date=2025-10-01&end_date=2026-12-14",
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(obs).toHaveLength(9);
  });

  it("throws a clear error on HTTP failure", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 503 }));
    await expect(
      fetchPrimeObservations(utcDate(2025, 1, 1), utcDate(2025, 2, 1), fetchMock),
    ).rejects.toThrow(/HTTP 503/);
  });

  it("builds dates without timezone drift", () => {
    expect(observationsUrl(utcDate(2024, 2, 29), utcDate(2024, 3, 1))).toContain(
      "start_date=2024-02-29&end_date=2024-03-01",
    );
  });
});
