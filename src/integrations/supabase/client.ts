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

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";
export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: createAuthStorage(),
    persistSession: true,
    autoRefreshToken: true,
    // PKCE: OAuth and email links return a one-time ?code= that only this device can redeem.
    flowType: "pkce",
    detectSessionInUrl: true,
  },
});
