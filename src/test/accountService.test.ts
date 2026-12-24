import { describe, expect, it } from "vitest";
import { isValidDeletionIdentifier } from "@/services/accountService";

describe("isValidDeletionIdentifier", () => {
  it("accepts a 10-digit Indian mobile number, with or without +91", () => {
    expect(isValidDeletionIdentifier("9876543210")).toBe(true);
    expect(isValidDeletionIdentifier(" +91 98765 43210 ")).toBe(true);
    expect(isValidDeletionIdentifier("919876543210")).toBe(true);
  });

  it("accepts an email address", () => {
    expect(isValidDeletionIdentifier("name@example.com")).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isValidDeletionIdentifier("abc")).toBe(false);
    expect(isValidDeletionIdentifier("12345")).toBe(false);
    expect(isValidDeletionIdentifier("1234567890")).toBe(false); // does not start with 6-9
    expect(isValidDeletionIdentifier("name@example")).toBe(false);
    expect(isValidDeletionIdentifier("")).toBe(false);
  });
});
