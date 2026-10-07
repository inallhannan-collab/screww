// Cookie utility functions for SCREWW application

const CONSENT_KEY = "screww_cookie_consent";

/**
 * Sets a cookie in the browser
 * @param name Name of the cookie
 * @param value Value of the cookie
 * @param days Expiration in days (default 7)
 */
export const setCookie = (name: string, value: string, days = 7): void => {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
};

/**
 * Gets a cookie value by name
 * @param name Name of the cookie
 * @returns The cookie value, or empty string if not found
 */
export const getCookie = (name: string): string => {
  if (typeof document === "undefined") return "";
  return document.cookie.split("; ").reduce((r, v) => {
    const parts = v.split("=");
    return parts[0] === name ? decodeURIComponent(parts[1] || "") : r;
  }, "");
};

/**
 * Deletes a cookie by setting its expiration in the past
 * @param name Name of the cookie
 */
export const deleteCookie = (name: string): void => {
  setCookie(name, "", -1);
};

/**
 * Returns true since cookies/preferences are enabled without popup interruptions
 */
export const hasCookieConsent = (): boolean => true;

/**
 * Sets preference cookie safely
 */
export const safeSetCookie = (name: string, value: string, days = 7): void => {
  setCookie(name, value, days);
};
