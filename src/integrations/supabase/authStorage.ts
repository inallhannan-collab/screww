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

/** The parts of capacitor-secure-storage-plugin used here (injectable for tests). */
export interface SecureStore {
  get(opts: { key: string }): Promise<{ value: string }>;
  set(opts: { key: string; value: string }): Promise<unknown>;
  remove(opts: { key: string }): Promise<unknown>;
}

type SecureStoreModule = { SecureStoragePlugin: SecureStore };

// Capacitor's plugin proxy exposes a "then" method, so resolving a promise with the proxy hangs.
const loadSecurePlugin = (): Promise<SecureStoreModule> =>
  import("capacitor-secure-storage-plugin");

/**
 * Secure storage with a memory copy.
 *
 * The plugin encrypts with an RSA key held in the Android Keystore, 245 bytes per block, so one read
 * of a ~3 KB session runs about a dozen private-key operations in the phone's secure hardware:
 * hundreds of milliseconds to seconds on real phones. supabase-js reads the session before EVERY
 * request, one at a time under its auth lock (5 s timeout, then it steals the lock and the waiting
 * request fails). Without this cache the app hung on "loading" after sign-in while dozens of
 * requests queued behind those reads. Now each key is read from the keystore once per app start;
 * this WebView is the only writer, so the memory copy cannot go stale.
 */
export function nativeSecureStorage(plugin: () => Promise<SecureStoreModule> = loadSecurePlugin): AsyncStorage {
  const cache = new Map<string, string | null>();
  const reading = new Map<string, Promise<string | null>>();

  const readFromKeystore = async (key: string): Promise<string | null> => {
    const { SecureStoragePlugin: secure } = await plugin();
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
  };

  return {
    getItem(key) {
      if (cache.has(key)) return Promise.resolve(cache.get(key) ?? null);
      let pending = reading.get(key);
      if (!pending) {
        pending = readFromKeystore(key)
          .catch(() => null)
          .then((value) => {
            // A write or removal that happened while reading is newer: keep it.
            if (!cache.has(key)) cache.set(key, value);
            return cache.get(key) ?? null;
          })
          .finally(() => reading.delete(key));
        reading.set(key, pending);
      }
      return pending;
    },
    async setItem(key, value) {
      cache.set(key, value);
      try {
        const { SecureStoragePlugin: secure } = await plugin();
        await secure.set({ key, value });
      } catch (e) {
        // Keystore unavailable: the session lives in memory for this app run (like the web
        // storage when it is full), instead of failing the sign-in that is saving it.
        console.warn("Could not save the sign-in to secure storage:", e);
      }
    },
    async removeItem(key) {
      cache.set(key, null);
      try {
        const { SecureStoragePlugin: secure } = await plugin();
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
