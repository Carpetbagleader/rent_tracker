import { describe, expect, it } from "vitest";
import { safeReturnTo } from "./action-state";

function form(returnTo?: string) {
  const f = new FormData();
  if (returnTo !== undefined) f.set("returnTo", returnTo);
  return f;
}

describe("safeReturnTo", () => {
  it("uses a same-site path", () => {
    expect(safeReturnTo(form("/properties/abc"), "/units")).toBe("/properties/abc");
    expect(safeReturnTo(form("/properties/abc?month=2026-11#units"), "/units")).toBe(
      "/properties/abc?month=2026-11#units",
    );
  });

  it("falls back when missing or empty", () => {
    expect(safeReturnTo(form(), "/units")).toBe("/units");
    expect(safeReturnTo(form(""), "/units")).toBe("/units");
  });

  it("refuses other sites", () => {
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "javascript:alert(1)",
      "properties",
      "/ok\nLocation: x",
    ]) {
      expect(safeReturnTo(form(bad), "/units")).toBe("/units");
    }
  });
});
