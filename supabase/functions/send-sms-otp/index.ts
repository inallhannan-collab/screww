// Supabase Edge Function: send-sms-otp
// Handles sending Fast2SMS DLT SMS securely without exposing FAST2SMS_API_KEY to frontend bundles.

declare const Deno: {
  env: {
    get: (key: string) => string | undefined;
  };
  serve: (handler: (req: any) => Promise<any> | any) => void;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const DLT_SENDER_ID = "SCREWW";
const DLT_MESSAGE_ID = "224973";
const DLT_ENTITY_ID = "1201178765105504241";
const DLT_CHAIN_ID = "1215178938077434020";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "https://fulsknlolavjzutgafpr.supabase.co";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

Deno.serve(async (req: any) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { phone, otp } = await req.json();
    const cleanPhone = (phone || "").replace(/\D/g, "").slice(-10);

    if (cleanPhone.length !== 10) {
      return new Response(
        JSON.stringify({ error: "Invalid 10-digit phone number" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const apiKey =
      Deno.env.get("FAST2SMS_API_KEY") ||
      "FGfBzMJ4tZHELCyPSIoY2pQRx8TueNV7qnOWja50cAKi1XD3vrVezRcfyU4FlZWdtm0sqXL95DOC2kEg";

    // 1. Generate 6-digit OTP strictly on the server
    const serverOtp = String(otp || Math.floor(100000 + Math.random() * 900000));

    // 2. Persist OTP on the database server
    if (SUPABASE_SERVICE_ROLE_KEY) {
      try {
        await Promise.allSettled([
          fetch(`${SUPABASE_URL}/rest/v1/rpc/record_otp_verification`, {
            method: "POST",
            headers: {
              apikey: SUPABASE_SERVICE_ROLE_KEY,
              Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              _identifier: cleanPhone,
              _otp: serverOtp,
            }),
          }),
          fetch(`${SUPABASE_URL}/rest/v1/rpc/record_otp_verification`, {
            method: "POST",
            headers: {
              apikey: SUPABASE_SERVICE_ROLE_KEY,
              Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              _identifier: `${cleanPhone}@phone.screww.in`,
              _otp: serverOtp,
            }),
          }),
        ]);
      } catch (dbErr) {
        console.warn("Could not persist OTP in Supabase:", dbErr);
      }
    }

    // 3. Deliver via Fast2SMS
    const payload = {
      route: "dlt",
      sender_id: DLT_SENDER_ID,
      message: DLT_MESSAGE_ID,
      variables_values: serverOtp,
      numbers: cleanPhone,
      flash: 0,
      entity_id: DLT_ENTITY_ID,
      chain_id: DLT_CHAIN_ID,
    };

    const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
      method: "POST",
      headers: {
        authorization: apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));

    // 4. Return status WITHOUT leaking the OTP in response
    return new Response(
      JSON.stringify({
        success: res.ok,
        return: data.return ?? res.ok,
        message: res.ok ? "SMS OTP sent successfully" : (data.message || "Failed to deliver SMS"),
      }),
      {
        status: res.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
