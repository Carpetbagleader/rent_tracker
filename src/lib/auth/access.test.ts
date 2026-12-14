import { describe, expect, it } from "vitest";
import {
  decideAccess,
  normalizeEmail,
  parseOwnerEmails,
  roleAtLeast,
  wouldRemoveLastOwner,
} from "./access";

const d = (s: string) => new Date(s);
const base = {
  email: "kid@gmail.com",
  emailVerified: true,
  memberships: [],
  pendingInvites: [],
  ownerEmails: ["owner@gmail.com"],
  firstPortfolioId: "p1",
};

describe("roleAtLeast", () => {
  it("orders owner > editor > viewer", () => {
    expect(roleAtLeast("owner", "editor")).toBe(true);
    expect(roleAtLeast("editor", "editor")).toBe(true);
    expect(roleAtLeast("viewer", "editor")).toBe(false);
    expect(roleAtLeast("editor", "owner")).toBe(false);
    expect(roleAtLeast("viewer", "viewer")).toBe(true);
  });
});

describe("parseOwnerEmails / normalizeEmail", () => {
  it("splits, trims and lower-cases", () => {
    expect(parseOwnerEmails(" A@Gmail.com, b@x.ca;c@y.ca ")).toEqual([
      "a@gmail.com",
      "b@x.ca",
      "c@y.ca",
    ]);
    expect(parseOwnerEmails(undefined)).toEqual([]);
    expect(parseOwnerEmails("not-an-email")).toEqual([]);
    expect(normalizeEmail(" Mixed@Case.COM ")).toBe("mixed@case.com");
  });
});

describe("decideAccess", () => {
  it("denies an unknown person", () => {
    expect(decideAccess(base)).toEqual({ kind: "no_access" });
  });

  it("denies unverified emails even if invited or listed as owner", () => {
    expect(
      decideAccess({
        ...base,
        email: "owner@gmail.com",
        emailVerified: false,
        pendingInvites: [
          { id: "i", portfolioId: "p1", role: "editor", createdAt: d("2026-01-01") },
        ],
      }),
    ).toEqual({ kind: "no_access" });
  });

  it("uses the oldest existing membership", () => {
    expect(
      decideAccess({
        ...base,
        memberships: [
          { portfolioId: "p2", role: "viewer", createdAt: d("2026-02-01") },
          { portfolioId: "p1", role: "editor", createdAt: d("2026-01-01") },
        ],
      }),
    ).toEqual({ kind: "member", portfolioId: "p1", role: "editor" });
  });

  it("accepts a pending invite", () => {
    expect(
      decideAccess({
        ...base,
        pendingInvites: [
          { id: "i1", portfolioId: "p1", role: "viewer", createdAt: d("2026-01-01") },
        ],
      }),
    ).toEqual({ kind: "accept_invite", inviteId: "i1", portfolioId: "p1", role: "viewer" });
  });

  it("makes a listed owner email the owner (case-insensitive)", () => {
    expect(decideAccess({ ...base, email: "Owner@Gmail.com" })).toEqual({
      kind: "bootstrap_owner",
      portfolioId: "p1",
    });
    expect(decideAccess({ ...base, email: "owner@gmail.com", firstPortfolioId: null })).toEqual({
      kind: "bootstrap_owner",
      portfolioId: null,
    });
  });

  it("ignores rows with an unknown role", () => {
    expect(
      decideAccess({
        ...base,
        memberships: [{ portfolioId: "p1", role: "admin", createdAt: d("2026-01-01") }],
      }),
    ).toEqual({ kind: "no_access" });
  });
});

describe("wouldRemoveLastOwner", () => {
  const members = [
    { id: "a", role: "owner" },
    { id: "b", role: "editor" },
  ];

  it("blocks removing or demoting the only owner", () => {
    expect(wouldRemoveLastOwner(members, "a", null)).toBe(true);
    expect(wouldRemoveLastOwner(members, "a", "viewer")).toBe(true);
  });

  it("allows it when another owner remains", () => {
    expect(wouldRemoveLastOwner([...members, { id: "c", role: "owner" }], "a", null)).toBe(false);
  });

  it("allows changes to non-owners and keeping owner", () => {
    expect(wouldRemoveLastOwner(members, "b", null)).toBe(false);
    expect(wouldRemoveLastOwner(members, "a", "owner")).toBe(false);
    expect(wouldRemoveLastOwner(members, "zzz", null)).toBe(false);
  });
});
