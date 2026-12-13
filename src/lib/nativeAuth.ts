/**
 * Android deep links (Capacitor App plugin): verified App Links on https://screww.in/… for shared
 * contractor profiles, posts and projects. Only paths on our own domains are opened inside the app;
 * nothing else is navigated to. (Sign-in is by mobile number and SMS code, so no auth links exist.)
 */
import { Capacitor } from "@capacitor/core";

const APP_LINK_HOSTS = new Set(["screww.in", "www.screww.in"]);
const IN_APP_PATH = /^\/(contractor|contractors|feed|post|projects|job-board)(\/|$|\?)/;

export type Navigate = (path: string, opts?: { replace?: boolean }) => void;

export async function handleIncomingUrl(rawUrl: string, navigate: Navigate): Promise<void> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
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
