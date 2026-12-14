import { describe, expect, it } from "vitest";
import {
  bpsToInputValue,
  centsToInputValue,
  formatBps,
  formatCents,
  parseMoneyToCents,
  parsePercentToBps,
  sumCents,
} from "./money";

describe("parseMoneyToCents", () => {
  it.each([
    ["1234.56", 123456],
    ["$1,234.5", 123450],
    ["950", 95000],
    ["0.07", 7],
    ["-20.05", -2005],
    [" 12. ", 1200],
  ])("%s -> %i", (input, cents) => {
    expect(parseMoneyToCents(input)).toBe(cents);
  });

  it("avoids float errors (0.29 * 100 = 28.999... in floating point)", () => {
    expect(parseMoneyToCents("0.29")).toBe(29);
    expect(parseMoneyToCents("1.15")).toBe(115);
  });

  it.each(["", "abc", "1.234", "1e5", "12.3.4", "--5"])("rejects %j", (input) => {
    expect(parseMoneyToCents(input)).toBeNull();
  });
});

describe("formatCents", () => {
  it("formats Canadian dollars", () => {
    expect(formatCents(123456)).toBe("$1,234.56");
    expect(formatCents(5)).toBe("$0.05");
    expect(formatCents(-105802)).toBe("-$1,058.02");
  });

  it("rejects non-integer cents", () => {
    expect(() => formatCents(1.5)).toThrow();
  });

  it("round-trips through input values", () => {
    expect(centsToInputValue(123405)).toBe("1234.05");
    expect(parseMoneyToCents(centsToInputValue(-2005))).toBe(-2005);
  });
});

describe("percent / basis points", () => {
  it.each([
    ["5.24", 524],
    ["4.9%", 490],
    ["-0.5", -50],
    ["0", 0],
  ])("%s -> %i bps", (input, bps) => {
    expect(parsePercentToBps(input)).toBe(bps);
  });

  it.each(["", "5.245", "x", "100"])("rejects %j", (input) => {
    expect(parsePercentToBps(input)).toBeNull();
  });

  it("formats", () => {
    expect(formatBps(524)).toBe("5.24%");
    expect(formatBps(-50)).toBe("-0.50%");
    expect(bpsToInputValue(5)).toBe("0.05");
  });
});

describe("sumCents", () => {
  it("adds", () => {
    expect(sumCents([1, 2, 3])).toBe(6);
    expect(sumCents([])).toBe(0);
  });
});
