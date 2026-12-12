/**
 * GET /functions/v1/health
 *
 * Uptime check (UptimeRobot free) and the daily keep-alive ping that stops the free project from
 * pausing after 7 idle days. Runs one cheap query through PostgREST. Returns no data.
 */
import { adminClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response(JSON.stringify({ ok: false }), { status: 405, headers: { "Content-Type": "application/json" } });
  }
  const started = Date.now();
  try {
    // A normal (non-HEAD) request: HEAD responses carry no error body, which would hide a failure.
    const { error } = await adminClient().from("app_config").select("key").limit(1);
    if (error) throw new Error(error.message || "query failed");
    return new Response(JSON.stringify({ ok: true, db_ms: Date.now() - started }), {
      status: 200,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  } catch (e) {
    console.error("[health] db check failed:", e instanceof Error ? e.message : String(e));
    return new Response(JSON.stringify({ ok: false }), {
      status: 503,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
});
