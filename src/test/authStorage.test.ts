/**
 * Android session storage (capacitor-secure-storage-plugin): every keystore read decrypts the whole
 * session with RSA in the phone's secure hardware, which is slow. supabase-js reads the session before
 * every request, so the app hung after sign-in when each read went to the keystore.
 */
import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nativeSecureStorage, type SecureStore } from "@/integrations/supabase/authStorage";

const nativePlugin = vi.hoisted(() => {
  const get = vi.fn().mockResolvedValue({ value: "stored-session" });
  const store = { get, set: vi.fn(), remove: vi.fn() };
  const proxy = new Proxy(store, {
    get(target, key, receiver) {
      if (key === "then") return () => {};
      return Reflect.get(target, key, receiver);
    },
  });
  return { get, proxy };
});

vi.mock("capacitor-secure-storage-plugin", () => ({
  SecureStoragePlugin: nativePlugin.proxy,
}));

const KEY = "sb-test-auth-token";

/** A fake keystore whose reads take `delayMs`, like the real one on a phone. */
function fakeKeystore(initial: Record<string, string> = {}, delayMs = 5) {
  const data = new Map(Object.entries(initial));
  const wait = () => new Promise((r) => setTimeout(r, delayMs));
  const store = {
    get: vi.fn(async ({ key }: { key: string }) => {
      await wait();
      if (!data.has(key)) throw new Error("Item with given key does not exist");
      return { value: data.get(key) as string };
    }),
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => {
      data.set(key, value);
      return { value: true };
    }),
    remove: vi.fn(async ({ key }: { key: string }) => {
      if (!data.delete(key)) throw new Error("Item with given key does not exist");
      return { value: true };
    }),
  } satisfies SecureStore;
  return { store, data, plugin: () => Promise.resolve({ SecureStoragePlugin: store }) };
}

describe("nativeSecureStorage", () => {
  beforeEach(() => localStorage.clear());

  it("loads the native plugin without treating its proxy as a promise", async () => {
    const storage = nativeSecureStorage();
    await expect(storage.getItem(KEY)).resolves.toBe("stored-session");
    expect(nativePlugin.get).toHaveBeenCalledWith({ key: KEY });
  }, 1000);

  it("reads each key from the keystore once, also when many reads arrive together", async () => {
    const { store, plugin } = fakeKeystore({ [KEY]: "session-json" }, 20);
    const storage = nativeSecureStorage(plugin);
    const values = await Promise.all(Array.from({ length: 20 }, () => storage.getItem(KEY)));
    expect(values.every((v) => v === "session-json")).toBe(true);
    expect(await storage.getItem(KEY)).toBe("session-json");
    expect(store.get).toHaveBeenCalledTimes(1);
  });

  it("remembers that a key is absent", async () => {
    const { store, plugin } = fakeKeystore();
    const storage = nativeSecureStorage(plugin);
    expect(await storage.getItem(KEY)).toBeNull();
    expect(await storage.getItem(KEY)).toBeNull();
    expect(store.get).toHaveBeenCalledTimes(1);
  });

  it("writes through to the keystore and serves the new value from memory", async () => {
    const { store, data, plugin } = fakeKeystore();
    const storage = nativeSecureStorage(plugin);
    await storage.setItem(KEY, "v1");
    expect(data.get(KEY)).toBe("v1");
    expect(await storage.getItem(KEY)).toBe("v1");
    expect(store.get).not.toHaveBeenCalled();
  });

  it("removes from the keystore, memory and the legacy localStorage copy", async () => {
    const { data, plugin } = fakeKeystore({ [KEY]: "v1" });
    localStorage.setItem(KEY, "old");
    const storage = nativeSecureStorage(plugin);
    expect(await storage.getItem(KEY)).toBe("v1");
    await storage.removeItem(KEY);
    expect(data.has(KEY)).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(await storage.getItem(KEY)).toBeNull();
  });

  it("keeps a write that happens while a keystore read is still running", async () => {
    const { plugin } = fakeKeystore({ [KEY]: "stale" }, 30);
    const storage = nativeSecureStorage(plugin);
    const reading = storage.getItem(KEY);
    await storage.setItem(KEY, "fresh");
    expect(await reading).toBe("fresh");
    expect(await storage.getItem(KEY)).toBe("fresh");
  });

  it("moves a session saved by an older app version from localStorage into the keystore", async () => {
    const { data, plugin } = fakeKeystore();
    localStorage.setItem(KEY, "legacy-session");
    const storage = nativeSecureStorage(plugin);
    expect(await storage.getItem(KEY)).toBe("legacy-session");
    expect(data.get(KEY)).toBe("legacy-session");
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("does not fail a sign-in when the keystore cannot save; the session stays in memory", async () => {
    const { store, plugin } = fakeKeystore();
    store.set.mockRejectedValueOnce(new Error("keystore unavailable"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage = nativeSecureStorage(plugin);
    await expect(storage.setItem(KEY, "v1")).resolves.toBeUndefined();
    expect(await storage.getItem(KEY)).toBe("v1");
    warn.mockRestore();
  });

  it("lets supabase-js make 25 requests with one keystore read instead of one per request", async () => {
    const url = "https://unit-test.supabase.invalid";
    const storageKey = "sb-unit-test-auth-token";
    const session = {
      access_token: "header.payload.signature",
      refresh_token: "refresh",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
    };
    const { store, plugin } = fakeKeystore({ [storageKey]: JSON.stringify(session) }, 10);
    const fetchMock = vi.fn(async () => new Response("[]", { status: 200, headers: { "Content-Type": "application/json" } }));
    const client = createClient(url, "unit-test-placeholder", {
      auth: { storage: nativeSecureStorage(plugin), storageKey, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: fetchMock as unknown as typeof fetch },
    });
    const results = await Promise.all(Array.from({ length: 25 }, () => client.from("user_roles").select("role")));
    expect(results.every((r) => !r.error)).toBe(true);
    // Every request carried the stored user's token, not the anonymous key.
    const auth = (fetchMock.mock.calls as unknown as [string, RequestInit][]).map(([, init]) => new Headers(init?.headers).get("Authorization"));
    expect(auth.every((h) => h === `Bearer ${session.access_token}`)).toBe(true);
    expect(store.get.mock.calls.filter(([o]) => o.key === storageKey)).toHaveLength(1);
  });
});
