// Keeps the free Supabase project from pausing (it pauses after 7 days with no activity).
// Vercel Cron calls this every day (see vercel.json). Each run makes one Supabase REST API call
// and one database read, logs one line, and saves a KeepAwakeRun row when it succeeds;
// /api/keep-awake/status shows those rows.
import { NextResponse, type NextRequest } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/auth/cron";
import { db } from "@/lib/db";
import { keepAwakeTrigger, runKeepAwake } from "@/lib/keep-awake";
import { supabaseConfig } from "@/lib/supabase/config";

export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"))) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const result = await runKeepAwake(keepAwakeTrigger(request.headers.get("user-agent")), {
    supabase: supabaseConfig(),
    fetch,
    readDatabase: () => db.portfolio.findFirst({ select: { id: true } }),
    saveRun: (run) => db.keepAwakeRun.create({ data: run, select: { id: true, ranAt: true } }),
    log: (line) => (line.includes('"ok":true') ? console.log(line) : console.error(line)),
  });
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
