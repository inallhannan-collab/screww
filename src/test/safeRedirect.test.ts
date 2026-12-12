import { describe, it, expect } from "vitest";
import { safeRedirectPath } from "@/lib/safeRedirect";

describe("safeRedirectPath", () => {
  it.each([
    ["/feed?post=1", "/feed?post=1"],
    ["/contractor/abc#reviews", "/contractor/abc#reviews"],
    ["/evil.com", "/evil.com"], // a normal same-site path
  ])("allows %s", (input, expected) => expect(safeRedirectPath(input)).toBe(expected));

  it.each([
    "//evil.com",
    "/\\evil.com",
    "\\\\evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "/\tevil.com",
    "/\nevil.com",
    "/auth?mode=login",
    "",
    null,
  ])("blocks %j", (input) => expect(safeRedirectPath(input as string)).toBe("/"));
});
