import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const anonClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await anonClient.auth.getUser(token);
    if (userError || !userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = userData.user.id;
    const body = await req.json();
    const { activity_type, description, ip_address } = body;

    // Check for rapid signups (multiple accounts from same IP in last hour)
    if (activity_type === "signup" && ip_address) {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { data: recentLogs, error: logsError } = await supabase
        .from("suspicious_activity_log")
        .select("id")
        .eq("ip_address", ip_address)
        .eq("activity_type", "signup")
        .gte("created_at", oneHourAgo);

      if (!logsError && recentLogs && recentLogs.length >= 3) {
        // Flag user as suspicious
        await supabase
          .from("profiles")
          .update({ is_suspicious: true })
          .eq("id", userId);

        await supabase.from("suspicious_activity_log").insert({
          user_id: userId,
          activity_type: "rapid_signups",
          description: `Multiple signups from IP ${ip_address} (${recentLogs.length + 1} in 1 hour)`,
          ip_address,
        });

        return new Response(
          JSON.stringify({ flagged: true, reason: "rapid_signups" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Check for duplicate content submissions
    if (activity_type === "content_submission" && description) {
      const { data: duplicates } = await supabase
        .from("suspicious_activity_log")
        .select("id")
        .eq("activity_type", "content_submission")
        .eq("description", description)
        .eq("user_id", userId);

      if (duplicates && duplicates.length >= 3) {
        await supabase
          .from("profiles")
          .update({ is_suspicious: true })
          .eq("id", userId);

        await supabase.from("suspicious_activity_log").insert({
          user_id: userId,
          activity_type: "duplicate_content",
          description: `Duplicate content submitted ${duplicates.length + 1} times`,
          ip_address,
        });

        return new Response(
          JSON.stringify({ flagged: true, reason: "duplicate_content" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Log the activity
    await supabase.from("suspicious_activity_log").insert({
      user_id: userId,
      activity_type,
      description: description || null,
      ip_address: ip_address || null,
    });

    return new Response(
      JSON.stringify({ flagged: false }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    // Details go to the function log only; the caller gets a generic message.
    console.error("check-suspicious-activity failed:", error instanceof Error ? error.message : error);
    return new Response(
      JSON.stringify({ error: "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
