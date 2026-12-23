import { describe, expect, it, vi } from "vitest";
import {
  keepAwakeStatus,
  keepAwakeTrigger,
  runKeepAwake,
  supabaseRestRequest,
  type KeepAwakeDeps,
} from "./keep-awake";

const supabase = { url: "https://abc.supabase.co/", key: "public-key" };

function deps(overrides: Partial<KeepAwakeDeps> = {}) {
  let t = 1_000;
  const base: KeepAwakeDeps = {
    supabase,
    fetch: vi.fn(async () => new Response("[]", { status: 200 })) as unknown as typeof fetch,
    readDatabase: vi.fn(async () => ({ id: "p1" })),
    saveRun: vi.fn(async () => ({ id: "run1", ranAt: new Date("2026-12-23T14:00:00Z") })),
    log: vi.fn(),
    now: () => (t += 25),
  };
  return { ...base, ...overrides };
}

describe("keepAwakeTrigger", () => {
  it("recognizes Vercel Cron by its user agent", () => {
    expect(keepAwakeTrigger("vercel-cron/1.0")).toBe("cron");
    expect(keepAwakeTrigger("curl/8.0")).toBe("manual");
    expect(keepAwakeTrigger(null)).toBe("manual");
  });
});

describe("supabaseRestRequest", () => {
  it("calls PostgREST with only the apikey header and no caching", () => {
    const { url, init } = supabaseRestRequest(supabase);
    expect(url).toBe("https://abc.supabase.co/rest/v1/Portfolio?select=id&limit=1");
    expect(init.headers).toEqual({ apikey: "public-key", Accept: "application/json" });
    expect(init.cache).toBe("no-store");
  });
});

describe("runKeepAwake", () => {
  it("makes one REST call and one database read, saves the run and logs one line", async () => {
    const d = deps();
    const result = await runKeepAwake("cron", d);
    expect(d.fetch).toHaveBeenCalledTimes(1);
    expect(d.readDatabase).toHaveBeenCalledTimes(1);
    expect(d.saveRun).toHaveBeenCalledWith({ trigger: "cron", restStatus: 200, durationMs: 25 });
    expect(result).toEqual({
      ok: true,
      id: "run1",
      ranAt: "2026-12-23T14:00:00.000Z",
      trigger: "cron",
      restStatus: 200,
      durationMs: 25,
    });
    expect(d.log).toHaveBeenCalledTimes(1);
    expect(JSON.parse(vi.mocked(d.log).mock.calls[0][0])).toMatchObject({ ok: true, id: "run1" });
  });

  it("does not save a run when the REST API answers with an error", async () => {
    const d = deps({
      fetch: vi.fn(async () => new Response("nope", { status: 503 })) as unknown as typeof fetch,
    });
    const result = await runKeepAwake("manual", d);
    expect(result).toMatchObject({ ok: false, error: "Supabase REST API answered HTTP 503" });
    expect(d.readDatabase).not.toHaveBeenCalled();
    expect(d.saveRun).not.toHaveBeenCalled();
    expect(d.log).toHaveBeenCalledTimes(1);
  });

  it("does not save a run when the network call or the database read throws", async () => {
    const net = deps({ fetch: vi.fn(async () => Promise.reject(new Error("offline"))) });
    expect(await runKeepAwake("cron", net)).toMatchObject({
      ok: false,
      error: expect.stringContaining("offline"),
    });
    expect(net.saveRun).not.toHaveBeenCalled();

    const dbDown = deps({ readDatabase: vi.fn(async () => Promise.reject(new Error("timeout"))) });
    expect(await runKeepAwake("cron", dbDown)).toMatchObject({
      ok: false,
      error: "Database read failed: timeout",
    });
    expect(dbDown.saveRun).not.toHaveBeenCalled();
  });

  it("fails without calling anything when Supabase is not configured", async () => {
    const d = deps({ supabase: null });
    expect((await runKeepAwake("cron", d)).ok).toBe(false);
    expect(d.fetch).not.toHaveBeenCalled();
  });
});

describe("keepAwakeStatus", () => {
  const run = (iso: string) => ({
    id: iso,
    trigger: "cron",
    restStatus: 200,
    durationMs: 40,
    ranAt: new Date(iso),
  });

  it("is healthy when the last run is recent", () => {
    const s = keepAwakeStatus(
      [run("2026-12-23T14:00:00Z"), run("2026-12-22T14:00:00Z")],
      Date.parse("2026-12-23T20:00:00Z"),
    );
    expect(s).toMatchObject({
      healthy: true,
      lastRunAt: "2026-12-23T14:00:00.000Z",
      hoursSinceLastRun: 6,
    });
    expect(s.recentRuns).toHaveLength(2);
  });

  it("is unhealthy with no runs or a stale last run", () => {
    expect(keepAwakeStatus([], Date.now())).toMatchObject({ healthy: false, lastRunAt: null });
    expect(
      keepAwakeStatus([run("2026-12-20T14:00:00Z")], Date.parse("2026-12-23T14:00:00Z")).healthy,
    ).toBe(false);
  });
});
