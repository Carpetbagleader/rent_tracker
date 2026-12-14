// Pure access rules (no database, no Supabase) so they can be unit-tested.
import { ROLES, type Role } from "@/lib/constants";

const RANK: Record<Role, number> = { viewer: 0, editor: 1, owner: 2 };

/** True when `role` is at least `minimum` (owner > editor > viewer). */
export function roleAtLeast(role: Role, minimum: Role): boolean {
  return RANK[role] >= RANK[minimum];
}

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** OWNER_EMAILS="a@gmail.com, b@gmail.com" -> ["a@gmail.com", "b@gmail.com"] */
export function parseOwnerEmails(value: string | undefined): string[] {
  return (value ?? "")
    .split(/[,;\s]+/)
    .map(normalizeEmail)
    .filter((e) => e.includes("@"));
}

export type AccessDecision =
  | { kind: "member"; portfolioId: string; role: Role }
  | { kind: "accept_invite"; inviteId: string; portfolioId: string; role: Role }
  | { kind: "bootstrap_owner"; portfolioId: string | null }
  | { kind: "no_access" };

/**
 * What happens when a signed-in (Google-verified) email opens the app:
 * 1. Already a member -> use the oldest membership.
 * 2. A pending invite -> accept it.
 * 3. Listed in OWNER_EMAILS -> becomes owner of the existing portfolio (or a new one).
 * 4. Otherwise -> no access.
 */
export function decideAccess(input: {
  email: string;
  emailVerified: boolean;
  memberships: readonly { portfolioId: string; role: string; createdAt: Date }[];
  pendingInvites: readonly { id: string; portfolioId: string; role: string; createdAt: Date }[];
  ownerEmails: readonly string[];
  firstPortfolioId: string | null;
}): AccessDecision {
  if (!input.emailVerified) return { kind: "no_access" };
  const membership = [...input.memberships]
    .filter((m) => isRole(m.role))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
  if (membership) {
    return { kind: "member", portfolioId: membership.portfolioId, role: membership.role as Role };
  }
  const invite = [...input.pendingInvites]
    .filter((i) => isRole(i.role))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
  if (invite) {
    return {
      kind: "accept_invite",
      inviteId: invite.id,
      portfolioId: invite.portfolioId,
      role: invite.role as Role,
    };
  }
  if (input.ownerEmails.includes(normalizeEmail(input.email))) {
    return { kind: "bootstrap_owner", portfolioId: input.firstPortfolioId };
  }
  return { kind: "no_access" };
}

/**
 * Would this change leave the portfolio without an owner? (Removing or demoting the last
 * owner would lock everyone out of the Members page.)
 */
export function wouldRemoveLastOwner(
  members: readonly { id: string; role: string }[],
  membershipId: string,
  newRole: Role | null, // null = remove
): boolean {
  const target = members.find((m) => m.id === membershipId);
  if (!target || target.role !== "owner" || newRole === "owner") return false;
  return members.filter((m) => m.role === "owner").length <= 1;
}
