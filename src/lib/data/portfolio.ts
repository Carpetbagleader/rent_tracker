// Who is signed in, and what they may do. Every page and Server Action goes through here
// (the "data access layer"), so access is checked on the server for every request.
import "server-only";
import { connection } from "next/server";
import { forbidden, redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import type { Role } from "@/lib/constants";
import { decideAccess, normalizeEmail, parseOwnerEmails, roleAtLeast } from "@/lib/auth/access";
import { devLoginEmail } from "@/lib/auth/dev-login";
import { supabaseConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface SignedInUser {
  authUserId: string | null;
  email: string;
  emailVerified: boolean;
  name: string | null;
}

export interface Access {
  userId: string;
  email: string;
  name: string | null;
  portfolioId: string;
  role: Role;
}

/** The signed-in person according to Supabase (or the local test login), or null. */
export const getSignedInUser = cache(async (): Promise<SignedInUser | null> => {
  await connection();
  const devEmail = devLoginEmail();
  if (devEmail) {
    return { authUserId: null, email: devEmail, emailVerified: true, name: "Local test user" };
  }
  if (!supabaseConfig()) return null;
  const supabase = await createSupabaseServerClient();
  // getUser() asks Supabase to validate the session (unlike getSession(), which trusts the cookie).
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user?.email) return null;
  const meta = data.user.user_metadata as { full_name?: unknown; name?: unknown };
  const name = typeof meta.full_name === "string" ? meta.full_name : null;
  return {
    authUserId: data.user.id,
    email: normalizeEmail(data.user.email),
    // Google sign-ins are confirmed by Google, so Supabase marks them confirmed.
    emailVerified: data.user.email_confirmed_at != null,
    name: name ?? (typeof meta.name === "string" ? meta.name : null),
  };
});

/**
 * Resolve the signed-in person's portfolio and role (once per request). Accepts a pending invite
 * or sets up the owner on first sign-in. Returns "signed_out" or "no_access" otherwise.
 */
export const getAccess = cache(async (): Promise<Access | "signed_out" | "no_access"> => {
  const signedIn = await getSignedInUser();
  if (!signedIn) return "signed_out";

  const user = await db.user.upsert({
    where: { email: signedIn.email },
    create: { email: signedIn.email, authUserId: signedIn.authUserId, name: signedIn.name },
    update: {
      ...(signedIn.authUserId ? { authUserId: signedIn.authUserId } : {}),
      ...(signedIn.name ? { name: signedIn.name } : {}),
    },
    include: { memberships: true },
  });
  const [pendingInvites, firstPortfolio] = await Promise.all([
    db.invite.findMany({ where: { email: signedIn.email, acceptedAt: null } }),
    db.portfolio.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } }),
  ]);
  const ownerEmails = parseOwnerEmails(process.env.OWNER_EMAILS);

  const decision = decideAccess({
    email: signedIn.email,
    emailVerified: signedIn.emailVerified,
    memberships: user.memberships,
    pendingInvites,
    ownerEmails,
    firstPortfolioId: firstPortfolio?.id ?? null,
  });

  const base = { userId: user.id, email: user.email, name: user.name };
  switch (decision.kind) {
    case "member":
      return { ...base, portfolioId: decision.portfolioId, role: decision.role };
    case "accept_invite":
      await db.$transaction([
        db.membership.upsert({
          where: { userId_portfolioId: { userId: user.id, portfolioId: decision.portfolioId } },
          create: { userId: user.id, portfolioId: decision.portfolioId, role: decision.role },
          update: { role: decision.role },
        }),
        db.invite.update({ where: { id: decision.inviteId }, data: { acceptedAt: new Date() } }),
      ]);
      return { ...base, portfolioId: decision.portfolioId, role: decision.role };
    case "bootstrap_owner": {
      const portfolioId =
        decision.portfolioId ??
        (await db.portfolio.create({ data: { name: "Family Portfolio" } })).id;
      await db.membership.upsert({
        where: { userId_portfolioId: { userId: user.id, portfolioId } },
        create: { userId: user.id, portfolioId, role: "owner" },
        update: { role: "owner" },
      });
      return { ...base, portfolioId, role: "owner" };
    }
    case "no_access":
      return "no_access";
  }
});

/**
 * For pages and Server Actions: the current access, or leave. Signed out -> /login,
 * no portfolio -> /no-access, role too low -> the 403 page (src/app/forbidden.tsx).
 */
export async function requireAccess(minimum: Role = "viewer"): Promise<Access> {
  const access = await getAccess();
  if (access === "signed_out") redirect("/login");
  if (access === "no_access") redirect("/no-access");
  if (!roleAtLeast(access.role, minimum)) forbidden();
  return access;
}

/** The portfolio everything belongs to, for anyone who may view it. */
export async function getCurrentPortfolioId(): Promise<string> {
  return (await requireAccess("viewer")).portfolioId;
}

/** For Server Actions that change data: editors and owners only. */
export async function getEditablePortfolioId(): Promise<string> {
  return (await requireAccess("editor")).portfolioId;
}
