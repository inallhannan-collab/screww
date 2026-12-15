import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";
import { createAuthStorage } from "./authStorage";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
  // No hardcoded fallbacks: a build without configuration must fail visibly, not talk to a guessed project.
  throw new Error("Missing VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env.");
}

export const SUPABASE_FUNCTIONS_URL = `${SUPABASE_URL.replace(/\/+$/, "")}/functions/v1`;
export const SUPABASE_ANON_KEY = SUPABASE_PUBLISHABLE_KEY;

const authStorage = createAuthStorage();
/** The key supabase-js keeps the session under by default (changing it would sign everyone out). */
export const AUTH_STORAGE_KEY = `sb-${new URL(SUPABASE_URL).hostname.split(".")[0]}-auth-token`;

/**
 * True when this device still holds a saved sign-in, even if it could not be renewed yet
 * (weak or no connection). Used to tell "signed out" apart from "offline while signed in".
 */
export async function hasStoredSession(): Promise<boolean> {
  try {
    return Boolean(await authStorage.getItem(AUTH_STORAGE_KEY));
  } catch {
    return false;
  }
}

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";
export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: authStorage,
    persistSession: true,
    autoRefreshToken: true,
    // PKCE: OAuth and email links return a one-time ?code= that only this device can redeem.
    flowType: "pkce",
    detectSessionInUrl: true,
  },
});
