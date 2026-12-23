// Shows the latest successful keep-awake runs (no secrets, no app data: only times and HTTP
// statuses), so anyone checking can see the database is being kept awake.
import { connection, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { keepAwakeStatus } from "@/lib/keep-awake";

export async function GET() {
  await connection();
  const runs = await db.keepAwakeRun.findMany({ orderBy: { ranAt: "desc" }, take: 10 });
  return NextResponse.json(keepAwakeStatus(runs, Date.now()), {
    headers: { "Cache-Control": "no-store" },
  });
}
