/**
 * Where the Supabase session (access + refresh token) is kept.
 *
 * - Web: localStorage (the browser's normal, origin-scoped storage).
 * - Android app: capacitor-secure-storage-plugin, which encrypts values with a key held in the
 *   Android Keystore. A rooted-device attacker or a backup extraction gets ciphertext only, unlike
 *   plain WebView localStorage. Any session that an older app version left in localStorage is moved
 *   into secure storage on first read and deleted from localStorage.
 */
import { Capacitor } from "@capacitor/core";

type AsyncStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

function webStorage(): AsyncStorage {
  return {
    async getItem(key) {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    async setItem(key, value) {
      try {
        localStorage.setItem(key, value);
      } catch {
        /* storage full or disabled: the session lives in memory for this tab */
      }
    },
    async removeItem(key) {
      try {
        localStorage.removeItem(key);
      } catch {
        /* ignore */
      }
    },
  };
}

function nativeSecureStorage(): AsyncStorage {
  const plugin = () => import("capacitor-secure-storage-plugin").then((m) => m.SecureStoragePlugin);
  return {
    async getItem(key) {
      const secure = await plugin();
      try {
        const { value } = await secure.get({ key });
        return value ?? null;
      } catch {
        // Not in secure storage yet: migrate a session written by an older app version.
        let legacy: string | null = null;
        try {
          legacy = localStorage.getItem(key);
        } catch {
          legacy = null;
        }
        if (legacy !== null) {
          try {
            await secure.set({ key, value: legacy });
            localStorage.removeItem(key);
          } catch {
            /* keep the legacy copy if the keystore is unavailable */
          }
        }
        return legacy;
      }
    },
    async setItem(key, value) {
      const secure = await plugin();
      await secure.set({ key, value });
    },
    async removeItem(key) {
      const secure = await plugin();
      try {
        await secure.remove({ key });
      } catch {
        /* not present */
      }
      try {
        localStorage.removeItem(key);
      } catch {
        /* ignore */
      }
    },
  };
}

export function createAuthStorage(): AsyncStorage {
  return Capacitor.isNativePlatform() ? nativeSecureStorage() : webStorage();
}
