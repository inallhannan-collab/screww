/**
 * textFormatters.ts
 * Utility functions to format user inputs into proper Sentence Case and Title Case across SCREWW.
 */

/**
 * Converts a string to Sentence Case:
 * - Capitalizes the first letter of each sentence (at the start of a string, or following '.', '!', '?', or newlines).
 * - Capitalizes the standalone English pronoun "I".
 * - If user types/pastes ALL CAPS, normalizes to lowercase first so text isn't screaming.
 * - Preserves existing mid-sentence uppercase characters (e.g. acronyms like 'BHK', 'AC', 'PPOP').
 */
export function toSentenceCase(text?: string | null): string {
  if (!text || typeof text !== "string") return "";

  // If user pasted or typed ALL CAPS (length > 3), normalize to lower first
  const isAllCaps = text.length > 3 && text === text.toUpperCase() && /[A-Z]/.test(text);
  let base = isAllCaps ? text.toLowerCase() : text;

  // Capitalize sentence starts (at start of string, or after punctuation/newline followed by whitespace)
  base = base.replace(/(^\s*|[.!?\n]\s*)([a-z])/g, (_, prefix, letter) => {
    return prefix + letter.toUpperCase();
  });

  // Capitalize standalone pronoun 'i' (e.g. "when i called" -> "when I called")
  base = base.replace(/\b(i)\b/g, "I");

  return base;
}

/**
 * Converts a string to Title Case (ideal for personal names, business names, city names, trade titles):
 * - Capitalizes the first letter of each word.
 * - Handles multiple words cleanly (e.g., "rahul sharma" -> "Rahul Sharma", "visakhapatnam" -> "Visakhapatnam").
 */
export function toTitleCase(text?: string | null): string {
  if (!text || typeof text !== "string") return "";

  const isAllCaps = text.length > 3 && text === text.toUpperCase() && /[A-Z]/.test(text);
  const base = isAllCaps ? text.toLowerCase() : text;

  return base.replace(/\b([a-z])/g, (_, letter) => letter.toUpperCase());
}

/**
 * Automatically capitalizes the first character as the user types,
 * without interrupting the typing flow or jumping the cursor.
 */
export function autoCapitalizeFirstLetter(value?: string | null): string {
  if (!value || typeof value !== "string") return "";
  if (value.length === 1) return value.toUpperCase();
  if (value.charAt(0) >= "a" && value.charAt(0) <= "z") {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }
  return value;
}
