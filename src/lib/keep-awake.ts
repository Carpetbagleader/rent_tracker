// Keeps the free Supabase project from pausing (it pauses after 7 days with no activity).
// One run = one call to Supabase's REST API (PostgREST) + one read through our own database
// connection. Only when both succeed is the run saved, so /api/keep-awake/status shows real
// successful runs. Dependencies are passed in so the logic can be tested without a network
// or database.

export type KeepAwakeTrigger = "cron" | "manual";

export type KeepAwakeDeps = {
  supabase: { url: string; key: string } | null;
  fetch: typeof fetch;
  readDatabase: () => Promise<unknown>;
  saveRun: (run: { trigger: KeepAwakeTrigger; restStatus: number; durationMs: number }) => Promise<{
    id: string;
    ranAt: Date;
  }>;
  log: (line: string) => void;
  now?: () => number;
};

export type KeepAwakeResult =
  | {
      ok: true;
      id: string;
      ranAt: string;
      trigger: KeepAwakeTrigger;
      restStatus: number;
      durationMs: number;
    }
  | { ok: false; trigger: KeepAwakeTrigger; error: string; durationMs: number };

/** Vercel Cron identifies itself with a "vercel-cron/1.0" user agent. */
export function keepAwakeTrigger(userAgent: string | null): KeepAwakeTrigger {
  return userAgent?.startsWith("vercel-cron") ? "cron" : "manual";
}

/**
 * The REST request: read at most one Portfolio id. Row level security means the public key
 * gets an empty list back, but the request still goes through Supabase's API gateway and
 * PostgREST, which is the activity Supabase looks for.
 */
export function supabaseRestRequest(supabase: { url: string; key: string }): {
  url: string;
  init: RequestInit;
} {
  return {
    url: `${supabase.url.replace(/\/+$/, "")}/rest/v1/Portfolio?select=id&limit=1`,
    // `apikey` alone works for both the legacy anon key and the newer publishable key.
    init: { headers: { apikey: supabase.key, Accept: "application/json" }, cache: "no-store" },
  };
}

export async function runKeepAwake(
  trigger: KeepAwakeTrigger,
  deps: KeepAwakeDeps,
): Promise<KeepAwakeResult> {
  const now = deps.now ?? Date.now;
  const started = now();
  const fail = (error: string): KeepAwakeResult => {
    const durationMs = now() - started;
    deps.log(JSON.stringify({ event: "keep-awake", ok: false, trigger, error, durationMs }));
    return { ok: false, trigger, error, durationMs };
  };

  if (!deps.supabase) return fail("Supabase is not configured (NEXT_PUBLIC_SUPABASE_URL / key)");

  let restStatus: number;
  try {
    const { url, init } = supabaseRestRequest(deps.supabase);
    const res = await deps.fetch(url, init);
    restStatus = res.status;
    await res.text(); // the body is tiny ([] under row level security); read it to free the connection
    if (!res.ok) return fail(`Supabase REST API answered HTTP ${res.status}`);
  } catch (e) {
    return fail(`Supabase REST API call failed: ${errorMessage(e)}`);
  }

  try {
    await deps.readDatabase();
  } catch (e) {
    return fail(`Database read failed: ${errorMessage(e)}`);
  }

  const durationMs = now() - started;
  let saved: { id: string; ranAt: Date };
  try {
    saved = await deps.saveRun({ trigger, restStatus, durationMs });
  } catch (e) {
    return fail(`Saving the run failed: ${errorMessage(e)}`);
  }

  const ranAt = saved.ranAt.toISOString();
  deps.log(
    JSON.stringify({
      event: "keep-awake",
      ok: true,
      trigger,
      restStatus,
      durationMs,
      id: saved.id,
      ranAt,
    }),
  );
  return { ok: true, id: saved.id, ranAt, trigger, restStatus, durationMs };
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Supabase pauses after 7 days; with a daily run, anything over ~2 days means a problem. */
export const KEEP_AWAKE_STALE_HOURS = 48;

export function keepAwakeStatus(
  runs: { id: string; trigger: string; restStatus: number; durationMs: number; ranAt: Date }[],
  nowMs: number,
) {
  const last = runs[0];
  const hoursSinceLastRun = last
    ? Math.round(((nowMs - last.ranAt.getTime()) / 3_600_000) * 10) / 10
    : null;
  return {
    healthy: hoursSinceLastRun !== null && hoursSinceLastRun <= KEEP_AWAKE_STALE_HOURS,
    lastRunAt: last ? last.ranAt.toISOString() : null,
    hoursSinceLastRun,
    recentRuns: runs.map((r) => ({ ...r, ranAt: r.ranAt.toISOString() })),
  };
}
