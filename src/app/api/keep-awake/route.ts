// Keeps the free Supabase database from pausing after ~7 days without activity.
// Vercel Cron calls this on Mondays and Thursdays (see vercel.json). It does one tiny read
// and never writes anything.
import { NextResponse, type NextRequest } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/auth/cron";
import { db } from "@/lib/db";

export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"))) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  await db.portfolio.findFirst({ select: { id: true } });
  return NextResponse.json({ ok: true, checkedAt: new Date().toISOString() });
}
