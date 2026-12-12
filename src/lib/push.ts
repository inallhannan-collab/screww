/**
 * Android push notifications through Firebase Cloud Messaging (free).
 *
 * Off unless the build sets VITE_PUSH_ENABLED=true AND android/app/google-services.json exists:
 * PushNotifications.register() crashes the app when Firebase is not configured.
 * Setup: docs/hardening/08-app-platform.md.
 *
 * Flow: sign-in → ask permission (Android 13+) → FCM token → register_device_token() RPC.
 * A database trigger then calls the send-push Edge Function for every new notification row.
 * Tapping a notification opens its in-app link.
 */
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { supabase } from "@/integrations/supabase/client";

export const PUSH_ENABLED = import.meta.env.VITE_PUSH_ENABLED === "true";
const TOKEN_KEY = "screww_push_token";

export const isPushAvailable = (): boolean => PUSH_ENABLED && Capacitor.getPlatform() === "android";

/** In-app path only: never let a push payload navigate to another site. */
export function safePushLink(link: unknown): string | null {
  return typeof link === "string" && /^\/(?![/\\])[^\s]{0,499}$/.test(link) ? link : null;
}

let handles: PluginListenerHandle[] = [];

/** Registers this device for the signed-in user. Returns a cleanup function for the listeners. */
export async function startPush(navigate: (path: string) => void): Promise<() => void> {
  if (!isPushAvailable()) return () => {};
  const { PushNotifications } = await import("@capacitor/push-notifications");

  handles.forEach((h) => void h.remove());
  handles = [
    await PushNotifications.addListener("registration", async ({ value }) => {
      let appVersion: string | undefined;
      try {
        const { App } = await import("@capacitor/app");
        appVersion = (await App.getInfo()).version;
      } catch {
        /* ignore */
      }
      const { error } = await supabase.rpc("register_device_token", {
        _token: value,
        _platform: "android",
        _app_version: appVersion,
      });
      if (!error) {
        try {
          localStorage.setItem(TOKEN_KEY, value);
        } catch {
          /* ignore */
        }
      }
    }),
    await PushNotifications.addListener("registrationError", (err) => {
      console.warn("Push registration failed:", err.error);
    }),
    await PushNotifications.addListener("pushNotificationActionPerformed", ({ notification }) => {
      const link = safePushLink(notification.data?.link);
      navigate(link || "/notifications");
    }),
  ];

  try {
    await PushNotifications.createChannel({
      id: "screww_default",
      name: "SCREWW updates",
      description: "Leads, replies and project updates",
      importance: 4,
      visibility: 0,
    });
  } catch {
    /* channel exists */
  }

  let perm = await PushNotifications.checkPermissions();
  if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") {
    perm = await PushNotifications.requestPermissions();
  }
  if (perm.receive === "granted") await PushNotifications.register();

  return () => {
    handles.forEach((h) => void h.remove());
    handles = [];
  };
}

/** On sign-out: this phone stops receiving the previous account's notifications. */
export async function stopPush(): Promise<void> {
  if (!isPushAvailable()) return;
  let token: string | null = null;
  try {
    token = localStorage.getItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
  if (token) await supabase.from("device_tokens").delete().eq("token", token);
}
