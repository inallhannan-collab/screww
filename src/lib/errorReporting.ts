/**
 * Free, self-hosted crash reporting: uncaught errors from the web app and the Android WebView go to
 * public.client_error_reports through the report_client_error() RPC (rate-limited on the server).
 * Admins read them in the database (Table Editor or SQL). No third-party service, no extra cost.
 *
 * Privacy: only the error message, stack, path (no query string), platform and app version are sent.
 */
import { Capacitor } from "@capacitor/core";
import { supabase } from "@/integrations/supabase/client";

const MAX_PER_SESSION = 10;
const seen = new Set<string>();
let sent = 0;
let installed = false;

function describe(error: unknown): { message: string; stack?: string } {
  if (error instanceof Error) return { message: `${error.name}: ${error.message}`, stack: error.stack };
  if (typeof error === "string") return { message: error };
  try {
    return { message: JSON.stringify(error).slice(0, 500) };
  } catch {
    return { message: String(error) };
  }
}

// Noise that says nothing about our code: extensions, cancelled fetches, ResizeObserver loops.
const IGNORE = [/ResizeObserver loop/i, /^Script error\.?$/i, /AbortError/i, /chrome-extension:\/\//i, /Load failed$/i];

export function reportError(error: unknown, context?: string): void {
  if (import.meta.env.DEV || import.meta.env.MODE === "test") return;
  const { message, stack } = describe(error);
  const full = context ? `${context}: ${message}` : message;
  if (!full || IGNORE.some((re) => re.test(full) || (stack ? re.test(stack) : false))) return;
  const key = full.slice(0, 200);
  if (seen.has(key) || sent >= MAX_PER_SESSION) return;
  seen.add(key);
  sent += 1;

  void supabase
    .rpc("report_client_error", {
      _message: full.slice(0, 1000),
      _stack: stack?.slice(0, 6000),
      _route: window.location.pathname,
      _platform: Capacitor.getPlatform(),
      _app_version: __APP_VERSION__,
    })
    .then(({ error: rpcError }) => {
      if (rpcError) console.warn("Error report not sent:", rpcError.message);
    });
}

/** Call once at start-up. */
export function installGlobalErrorHandlers(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (e) => reportError(e.error ?? e.message, "window.onerror"));
  window.addEventListener("unhandledrejection", (e) => reportError(e.reason, "unhandledrejection"));
}
