// Supabase Edge Function: send-email-otp
// Handles OTP generation, email delivery via Resend, and strict OTP verification.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function generateOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function otpEmailHtml(otp: string): string {
  return `
  <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:32px;background:#f8fafc;border-radius:12px">
    <div style="text-align:center;margin-bottom:24px">
      <h1 style="color:#1e3a5f;font-size:26px;margin:0">Verify your email</h1>
      <p style="color:#64748b;margin-top:8px;font-size:15px">Enter the code below to confirm your SCREWW account</p>
    </div>
    <div style="background:#ffffff;border-radius:12px;padding:32px;text-align:center;border:1px solid #e2e8f0">
      <p style="color:#64748b;font-size:14px;margin:0 0 16px">Your verification code is:</p>
      <div style="font-size:44px;font-weight:900;letter-spacing:14px;color:#1e3a5f;background:#f1f5f9;padding:18px 24px;border-radius:10px;display:inline-block">
        ${otp}
      </div>
      <p style="color:#94a3b8;font-size:12px;margin:16px 0 0">This code expires in <strong>10 minutes</strong>. Do not share it.</p>
    </div>
    <div style="margin-top:24px;padding:14px;background:#fff7ed;border-radius:8px;border:1px solid #fed7aa">
      <p style="color:#92400e;font-size:12px;margin:0;text-align:center">
        If you didn't create a SCREWW account, you can safely ignore this email.
      </p>
    </div>
  </div>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { action, email, otp: enteredOtp, password, metadata } = body;

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // ─── SEND OTP ────────────────────────────────────────────────────────────
    if (action === "send") {
      const cleanEmail = email?.trim()?.toLowerCase();
      if (!cleanEmail) {
        return new Response(JSON.stringify({ error: "Email is required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Check if user already exists in profiles table
      const { data: profileUser } = await supabase
        .from("profiles")
        .select("id")
        .ilike("email", cleanEmail)
        .maybeSingle();

      if (profileUser) {
        return new Response(
          JSON.stringify({ error: "An account with this email already exists. Please log in instead." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Check auth users via admin API (up to 1000 users)
      const { data: listData } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const existingUser = listData?.users?.find((u) => u.email?.toLowerCase() === cleanEmail);
      if (existingUser) {
        return new Response(
          JSON.stringify({ error: "An account with this email already exists. Please log in instead." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const otp = generateOtp();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

      const { error: storeError } = await supabase
        .from("otp_verifications")
        .upsert({ email: cleanEmail, otp, expires_at: expiresAt }, { onConflict: "email" });

      if (storeError) {
        console.error("OTP store error:", storeError);
        return new Response(
          JSON.stringify({ error: `Database error: ${storeError.message}` }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (RESEND_API_KEY) {
        const senderEmail = Deno.env.get("SENDER_EMAIL") || "SCREWW <info@screww.in>";
        const resendRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${RESEND_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: senderEmail,
            to: [cleanEmail],
            subject: "Your SCREWW verification code",
            html: otpEmailHtml(otp),
          }),
        });

        if (!resendRes.ok) {
          const resendErr = await resendRes.json().catch(() => ({ message: "Failed to send email via Resend API" }));
          console.error("Resend error:", resendErr);

          let errorMessage = resendErr.message || "Failed to send verification email";
          if (resendErr.name === "validation_error" && (resendErr.statusCode === 401 || resendErr.message?.includes("API key is invalid"))) {
            errorMessage = "Resend API key is invalid. Please update RESEND_API_KEY secret in Supabase.";
          }

          return new Response(
            JSON.stringify({ error: errorMessage }),
            { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ─── VERIFY OTP ──────────────────────────────────────────────────────────
    if (action === "verify") {
      const cleanEmail = email?.trim()?.toLowerCase();
      const cleanOtp = enteredOtp?.toString()?.trim();

      if (!cleanEmail || !cleanOtp) {
        return new Response(
          JSON.stringify({ error: "Email and verification code are required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Fetch stored OTP from database
      const { data: otpData, error: fetchError } = await supabase
        .from("otp_verifications")
        .select("otp, expires_at")
        .eq("email", cleanEmail)
        .single();

      if (fetchError || !otpData) {
        return new Response(
          JSON.stringify({ error: "No verification code found for this email. Please click resend." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Check if code has expired
      if (new Date(otpData.expires_at) < new Date()) {
        await supabase.from("otp_verifications").delete().eq("email", cleanEmail);
        return new Response(
          JSON.stringify({ error: "Verification code has expired. Please request a new code." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // STRICT OTP CHECK: Must match the exact code sent in the email
      if (String(otpData.otp).trim() !== cleanOtp) {
        return new Response(
          JSON.stringify({ error: "Invalid verification code. Please check your email and try again." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // OTP is valid! Now create confirmed user account via admin API
      const { error: createError } = await supabase.auth.admin.createUser({
        email: cleanEmail,
        password,
        email_confirm: true,
        user_metadata: metadata || {},
      });

      if (createError) {
        if (createError.message?.includes("already been registered") || createError.message?.includes("already registered")) {
          return new Response(
            JSON.stringify({ error: "An account with this email address already exists. Please log in instead." }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        } else {
          return new Response(JSON.stringify({ error: createError.message }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      // Clean up verification record after successful account creation
      await supabase.from("otp_verifications").delete().eq("email", cleanEmail);

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Invalid action" }), {
      status: 400,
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
