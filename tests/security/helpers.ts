import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

export const URL = process.env.SUPABASE_TEST_URL || "";
export const ANON = process.env.SUPABASE_TEST_ANON_KEY || "";
export const SERVICE = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY || "";
export const enabled = Boolean(URL && ANON && SERVICE && /127\.0\.0\.1|localhost/.test(URL));

const opts = { auth: { autoRefreshToken: false, persistSession: false } };

export const anon = (): SupabaseClient => createClient(URL, ANON, opts);
export const service = (): SupabaseClient => createClient(URL, SERVICE, opts);

let phoneCounter = 0;
/** Unique valid Indian mobile number per call. */
export function testPhone(): string {
  phoneCounter += 1;
  const n = (Date.now() % 1e7) * 10 + (phoneCounter % 10);
  return `9${String(n).padStart(9, "0").slice(-9)}`;
}

export interface TestUser {
  id: string;
  phone: string;
  email: string;
  password: string;
  client: SupabaseClient;
}

/** Creates a confirmed user through the admin API (as the signup function does) and signs in. */
export async function createUser(role: "homeowner" | "contractor" = "homeowner"): Promise<TestUser> {
  const phone = testPhone();
  const email = `${phone}@screww.in`;
  const password = `Test-${randomUUID().slice(0, 8)}A1`;
  const { data, error } = await service().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `Test ${role} ${phone}`, phone, role },
  });
  if (error || !data.user) throw error || new Error("createUser failed");
  // same as netlify/functions/auth-complete-signup
  await service().from("verified_phones").upsert({ user_id: data.user.id, phone, kind: "primary" });
  const client = anon();
  const { error: signInErr } = await client.auth.signInWithPassword({ email, password });
  if (signInErr) throw signInErr;
  return { id: data.user.id, phone, email, password, client };
}

export async function makeAdmin(user: TestUser) {
  const { error } = await service().from("user_roles").insert({ user_id: user.id, role: "admin" });
  if (error && !/duplicate/i.test(error.message)) throw error;
}

export async function contractorProfileId(userId: string): Promise<string> {
  const { data, error } = await service().from("contractor_profiles").select("id").eq("user_id", userId).single();
  if (error || !data) throw error || new Error("no contractor profile");
  return data.id as string;
}

/** True if PostgREST refused the call (permission error, missing function, or RLS filtered everything). */
export function denied(res: { error: unknown; data?: unknown; count?: number | null }): boolean {
  if (res.error) return true;
  if (Array.isArray(res.data)) return res.data.length === 0;
  return res.data === null || res.data === undefined;
}
