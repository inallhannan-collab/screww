/**
 * Password policy shared by the browser (instant feedback) and the Netlify auth
 * functions (enforcement). Keep this file free of browser/Node-specific imports.
 */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72; // bcrypt truncates beyond 72 bytes

export const validatePasswordStrength = (pwd: string): { isValid: boolean; message?: string } => {
  if (!pwd) {
    return { isValid: false, message: "Password is required." };
  }
  if (pwd.length < PASSWORD_MIN_LENGTH) {
    return { isValid: false, message: `Warning: Password must be at least ${PASSWORD_MIN_LENGTH} characters long.` };
  }
  if (pwd.length > PASSWORD_MAX_LENGTH) {
    return { isValid: false, message: `Password must be at most ${PASSWORD_MAX_LENGTH} characters long.` };
  }
  const hasUpper = /[A-Z]/.test(pwd);
  const hasLower = /[a-z]/.test(pwd);
  const hasNumberOrSpecial = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pwd);

  if (!hasUpper || !hasLower || !hasNumberOrSpecial) {
    const missing: string[] = [];
    if (!hasUpper) missing.push("uppercase letter (A-Z)");
    if (!hasLower) missing.push("lowercase letter (a-z)");
    if (!hasNumberOrSpecial) missing.push("number or special character");
    return {
      isValid: false,
      message: `Warning: Password is weak. Please include ${missing.join(", ")}.`,
    };
  }
  return { isValid: true };
};

/** Normalises any Indian mobile input to 10 digits, or returns null. */
export const normalizeIndianMobile = (input: unknown): string | null => {
  if (typeof input !== "string" && typeof input !== "number") return null;
  const digits = String(input).replace(/\D/g, "");
  const ten = digits.length > 10 ? digits.slice(-10) : digits;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
};
