// Vercel Cron calls our cron routes with "Authorization: Bearer <CRON_SECRET>" (CRON_SECRET is
// a Vercel env var). Anyone else hitting the URL gets turned away.
import { timingSafeEqual } from "node:crypto";

export function isAuthorizedCronRequest(
  authHeader: string | null,
  secret: string | undefined = process.env.CRON_SECRET,
): boolean {
  if (!secret || !authHeader) return false; // no secret configured = nobody gets in
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(authHeader);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
