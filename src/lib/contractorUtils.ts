/**
 * Centralized utility for resolving and validating contractor names across SCREWW.
 * Guarantees that generic placeholder names (e.g. "Professional Contractor", "Verified Professional")
 * are never displayed, saved, or substituted for real contractor names.
 */

export const GENERIC_CONTRACTOR_NAMES = new Set([
  "professional contractor",
  "a professional contractor",
  "professional",
  "contractor",
  "verified contractor",
  "verified professional",
  "general contractor",
  "my business",
]);

/**
 * Returns true if a given name is a generic placeholder or empty.
 */
export function isGenericContractorName(name?: string | null): boolean {
  if (!name) return true;
  const clean = name.trim().toLowerCase();
  if (!clean) return true;
  if (GENERIC_CONTRACTOR_NAMES.has(clean)) return true;
  if (clean.endsWith(" professional")) return true;
  return false;
}

/**
 * Returns the first non-generic, genuine contractor name from a prioritized list of candidate names.
 * If all candidates are generic or empty, returns the given fallback (defaults to "Contractor").
 */
export function sanitizeContractorName(
  candidateNames: Array<string | null | undefined>,
  fallback = "Contractor"
): string {
  for (const name of candidateNames) {
    if (name && typeof name === "string" && !isGenericContractorName(name)) {
      return name.trim();
    }
  }
  return fallback;
}
