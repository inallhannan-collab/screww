import { describe, it, expect } from "vitest";
import { normalizeIndianMobile, validatePasswordStrength } from "@/lib/passwordPolicy";

describe("validatePasswordStrength", () => {
  it.each(["", "short1A", "alllowercase1", "ALLUPPERCASE1", "NoDigitsOrSymbols", "x".repeat(73) + "A1"])("rejects %j", (pwd) =>
    expect(validatePasswordStrength(pwd).isValid).toBe(false)
  );
  it.each(["Str0ng-pass", "Abcdefg!", "Passw0rd"])("accepts %j", (pwd) => expect(validatePasswordStrength(pwd).isValid).toBe(true));
});

describe("normalizeIndianMobile", () => {
  it.each([
    ["9876543210", "9876543210"],
    ["+91 98765 43210", "9876543210"],
    ["919876543210", "9876543210"],
    [9876543210, "9876543210"],
  ])("normalises %j", (input, out) => expect(normalizeIndianMobile(input)).toBe(out));
  it.each(["12345", "5123456789", "", null, undefined, {}, "98765abc10"])("rejects %j", (input) =>
    expect(normalizeIndianMobile(input)).toBeNull()
  );
});
