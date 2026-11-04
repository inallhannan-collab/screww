// Supabase Edge Function: update-user-password
// Allows updating a user's password using the service role key (admin API).
// Called after OTP verification in the forgot-password flow.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { user_id, new_password, otp } = body;

    if (!user_id || !new_password) {
      return new Response(
        JSON.stringify({ error: "user_id and new_password are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (new_password.length < 8) {
      return new Response(
        JSON.stringify({ error: "Password must be at least 8 characters long." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Verify caller identity: either valid authorization bearer token for user_id OR verified OTP
    const authHeader = req.headers.get("Authorization");
    let isAuthorized = false;

    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.replace("Bearer ", "");
      const { data: callerData } = await supabase.auth.getUser(token);
      if (callerData?.user?.id === user_id) {
        isAuthorized = true;
      }
    }

    if (!isAuthorized && otp) {
      // Check otp_verifications for this user's email or phone
      const { data: userRecord } = await supabase.auth.admin.getUserById(user_id);
      const email = userRecord?.user?.email?.toLowerCase();
      const phone = userRecord?.user?.phone || userRecord?.user?.user_metadata?.phone;

      const { data: validOtp } = await supabase
        .from("otp_verifications")
        .select("id")
        .or(`identifier.eq.${email},identifier.eq.${phone}`)
        .eq("otp", otp.trim())
        .gte("expires_at", new Date().toISOString())
        .maybeSingle();

      if (validOtp) {
        isAuthorized = true;
        // Invalidate used OTP
        await supabase.from("otp_verifications").delete().eq("id", validOtp.id);
      }
    }

    if (!isAuthorized) {
      return new Response(
        JSON.stringify({ error: "Unauthorized: A valid session or verified OTP is required to reset password." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { error } = await supabase.auth.admin.updateUserById(user_id, {
      password: new_password,
    });

    if (error) {
      console.error("Error updating user password:", error);
      return new Response(
        JSON.stringify({ error: error.message || "Failed to update password" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("Edge function error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
