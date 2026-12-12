/**
 * Android deep links (Capacitor App plugin):
 *   in.screww.app://auth/callback?code=…   Google sign-in returning from the system browser (PKCE)
 *   https://screww.in/…                    verified App Links: email buttons (/auth/confirm),
 *                                          shared contractor profiles and posts
 * Only paths on our own domains are opened inside the app; nothing else is navigated to.
 */
import { Capacitor } from "@capacitor/core";
import { supabase } from "@/integrations/supabase/client";

const APP_LINK_HOSTS = new Set(["screww.in", "www.screww.in"]);
const IN_APP_PATH = /^\/(auth\/(confirm|callback)|contractor|contractors|feed|post|projects|job-board)(\/|$|\?)/;

export type Navigate = (path: string, opts?: { replace?: boolean }) => void;

export async function handleIncomingUrl(rawUrl: string, navigate: Navigate): Promise<void> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return;
  }

  if (url.protocol === "in.screww.app:") {
    // in.screww.app://auth/callback -> host "auth", path "/callback"
    const isCallback = url.host === "auth" && url.pathname.replace(/\/+$/, "") === "/callback";
    if (!isCallback) return;
    try {
      const { Browser } = await import("@capacitor/browser");
      await Browser.close();
    } catch {
      /* already closed */
    }
    const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
    const err = url.searchParams.get("error_description") || hash.get("error_description");
    const code = url.searchParams.get("code");
    if (err || !code) {
      navigate("/auth?error=oauth", { replace: true });
      return;
    }
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    navigate(error ? "/auth?error=oauth" : "/auth/callback", { replace: true });
    return;
  }

  if (url.protocol === "https:" && APP_LINK_HOSTS.has(url.hostname)) {
    const path = `${url.pathname}${url.search}`;
    if (IN_APP_PATH.test(path)) navigate(path);
  }
}

/** Registers the listener once; returns a cleanup function. */
export function registerDeepLinks(navigate: Navigate): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let remove: (() => void) | null = null;
  let disposed = false;
  import("@capacitor/app")
    .then(({ App }) =>
      App.addListener("appUrlOpen", ({ url }) => {
        void handleIncomingUrl(url, navigate);
      }),
    )
    .then((sub) => {
      if (disposed) void sub.remove();
      else remove = () => void sub.remove();
    })
    .catch(() => {});
  return () => {
    disposed = true;
    remove?.();
  };
}
