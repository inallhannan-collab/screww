/**
 * Android-only services that need the signed-in user and the router:
 *  - push notifications (src/lib/push.ts; off unless VITE_PUSH_ENABLED=true)
 *  - update prompt from public.app_config:
 *      min_supported_app_version → a blocking "Update required" screen (old builds talk to a changed API)
 *      latest_app_version        → a dismissible "Update available" banner
 * Renders nothing on the web.
 */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { startPush } from "@/lib/push";
import { compareVersions } from "@/lib/version";
import { Button } from "@/components/ui/button";

const DEFAULT_STORE_URL = "https://play.google.com/store/apps/details?id=in.screww.app";

type UpdateState = { mode: "none" | "optional" | "required"; storeUrl: string; message: string; latest: string };

export function NativeAppServices() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [update, setUpdate] = useState<UpdateState>({ mode: "none", storeUrl: DEFAULT_STORE_URL, message: "", latest: "" });
  const isNative = Capacitor.isNativePlatform();

  // Push: start after sign-in, stop listening on sign-out (the token is unlinked in useAuth.signOut).
  useEffect(() => {
    if (!isNative || !user?.id) return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    void startPush((path) => navigate(path))
      .then((fn) => {
        if (cancelled) fn();
        else cleanup = fn;
      })
      .catch((e) => console.warn("Push setup failed:", e));
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [isNative, user?.id, navigate]);

  // Update prompt.
  useEffect(() => {
    if (!isNative) return;
    let cancelled = false;
    (async () => {
      try {
        const { App } = await import("@capacitor/app");
        const { version } = await App.getInfo();
        const { data } = await supabase
          .from("app_config")
          .select("key, value")
          .in("key", ["min_supported_app_version", "latest_app_version", "android_store_url", "maintenance_message"]);
        const cfg = new Map((data || []).map((r) => [r.key, r.value]));
        const str = (k: string) => (typeof cfg.get(k) === "string" ? (cfg.get(k) as string) : "");
        const min = str("min_supported_app_version");
        const latest = str("latest_app_version");
        const storeUrl = /^https:\/\/play\.google\.com\//.test(str("android_store_url")) ? str("android_store_url") : DEFAULT_STORE_URL;
        let mode: UpdateState["mode"] = "none";
        if (min && compareVersions(version, min) < 0) mode = "required";
        else if (latest && compareVersions(version, latest) < 0) mode = "optional";
        if (mode === "optional" && sessionStorage.getItem(`screww_update_dismissed_${latest}`)) mode = "none";
        if (!cancelled) setUpdate({ mode, storeUrl, message: str("maintenance_message"), latest });
      } catch {
        /* offline or not configured: never block the app on this check */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isNative]);

  // Capacitor hands URLs outside the app to Android, which opens the Play Store app.
  const openStore = () => {
    window.location.href = update.storeUrl;
  };

  if (update.mode === "required") {
    return (
      <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-white px-6 text-center" role="alertdialog" aria-modal="true">
        <div className="max-w-sm w-full">
          <h1 className="text-xl font-bold text-slate-900 mb-2">Update required</h1>
          <p className="text-sm text-slate-600 mb-6">
            {update.message || "This version of SCREWW is no longer supported. Please update to keep using the app."}
          </p>
          <Button className="w-full" onClick={openStore}>
            Update on Google Play
          </Button>
        </div>
      </div>
    );
  }

  if (update.mode === "optional") {
    return (
      <div className="fixed bottom-20 left-3 right-3 z-[9999] mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-3 shadow-lg flex items-center gap-3">
        <p className="flex-1 text-sm text-slate-700">A new version of SCREWW is available.</p>
        <Button size="sm" onClick={openStore}>
          Update
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            try {
              sessionStorage.setItem(`screww_update_dismissed_${update.latest}`, "1");
            } catch {
              /* ignore */
            }
            setUpdate((u) => ({ ...u, mode: "none" }));
          }}
        >
          Later
        </Button>
      </div>
    );
  }

  return null;
}
