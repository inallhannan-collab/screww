/**
 * Validation for the sign-in / sign-up / password-reset forms (zod 4).
 * The first issue's message is what the person sees (see firstError).
 */
import { z } from "zod";
import { normalizeIndianMobile, validatePasswordStrength } from "@/lib/passwordPolicy";

export const mobileSchema = z
  .string()
  .trim()
  .min(1, "Please enter your mobile number.")
  .refine((v) => normalizeIndianMobile(v) !== null, "Please enter a valid 10-digit mobile number.");

export const passwordSchema = z.string().superRefine((v, ctx) => {
  const res = validatePasswordStrength(v);
  if (!res.isValid) ctx.addIssue({ code: "custom", message: (res.message || "Weak password.").replace(/^Warning: /, "") });
});

export const signUpSchema = z
  .object({
    fullName: z.string().trim().min(2, "Please enter your full name.").max(120, "Name is too long."),
    phone: mobileSchema,
    password: passwordSchema,
    confirm: z.string(),
    role: z.enum(["homeowner", "contractor"]),
    terms: z.literal(true, { error: "Please accept the Terms and Privacy Policy." }),
  })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Passwords do not match." });

export const signInSchema = z.object({
  phone: mobileSchema,
  password: z.string().min(1, "Please enter your password.").max(200),
});

export function firstError(result: z.ZodSafeParseResult<unknown>): string | null {
  return result.success ? null : result.error.issues[0]?.message || "Please check the details you entered.";
}
