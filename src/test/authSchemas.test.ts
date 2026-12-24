import { describe, expect, it } from "vitest";
import { firstError, signInSchema, signUpSchema, passwordSchema } from "@/features/auth/schemas";

// The sign-up and sign-in forms show the first issue's message. These are the messages people see.
const valid = {
  fullName: "Asha Rao",
  phone: "9876543210",
  password: "Strong@12345",
  confirm: "Strong@12345",
  role: "homeowner" as const,
  terms: true as const,
};

describe("sign-up validation", () => {
  it("accepts complete, valid details", () => {
    expect(firstError(signUpSchema.safeParse(valid))).toBeNull();
  });

  it("asks for the name first", () => {
    expect(firstError(signUpSchema.safeParse({ ...valid, fullName: "" }))).toBe("Please enter your full name.");
  });

  it("asks for a mobile number, then a valid one", () => {
    expect(firstError(signUpSchema.safeParse({ ...valid, phone: "" }))).toBe("Please enter your mobile number.");
    expect(firstError(signUpSchema.safeParse({ ...valid, phone: "98765" }))).toBe("Please enter a valid 10-digit mobile number.");
  });

  it("rejects a weak password with the policy message", () => {
    const msg = firstError(signUpSchema.safeParse({ ...valid, password: "abc", confirm: "abc" }));
    expect(msg).toBe("Password must be at least 8 characters long.");
  });

  it("reports mismatching passwords once everything else is fine", () => {
    expect(firstError(signUpSchema.safeParse({ ...valid, confirm: "Different@123" }))).toBe("Passwords do not match.");
  });

  it("asks to accept the terms", () => {
    expect(firstError(signUpSchema.safeParse({ ...valid, terms: false }))).toBe("Please accept the Terms and Privacy Policy.");
  });

  it("puts the terms message ahead of a password mismatch", () => {
    expect(firstError(signUpSchema.safeParse({ ...valid, terms: false, confirm: "Different@123" }))).toBe(
      "Please accept the Terms and Privacy Policy."
    );
  });

  it("only allows the two sign-up roles", () => {
    expect(signUpSchema.safeParse({ ...valid, role: "admin" }).success).toBe(false);
  });
});

describe("sign-in validation", () => {
  it("accepts a number and a password", () => {
    expect(firstError(signInSchema.safeParse({ phone: "9123456780", password: "x" }))).toBeNull();
  });

  it("explains what is missing", () => {
    expect(firstError(signInSchema.safeParse({ phone: "", password: "x" }))).toBe("Please enter your mobile number.");
    expect(firstError(signInSchema.safeParse({ phone: "12345", password: "x" }))).toBe("Please enter a valid 10-digit mobile number.");
    expect(firstError(signInSchema.safeParse({ phone: "9123456780", password: "" }))).toBe("Please enter your password.");
  });
});

describe("password rule used on the reset screen", () => {
  it("passes a strong password and fails a short one", () => {
    expect(firstError(passwordSchema.safeParse("Strong@12345"))).toBeNull();
    expect(firstError(passwordSchema.safeParse("abc"))).not.toBeNull();
  });
});
