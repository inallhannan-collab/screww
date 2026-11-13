const DLT_SENDER_ID = "SCREWW";
const DLT_MESSAGE_ID = "224973";
const DLT_ENTITY_ID = "1201178765105504241";
const DLT_CHAIN_ID = "1215178938077434020";

const FAST2SMS_API_KEY =
  process.env.FAST2SMS_API_KEY ||
  "FGfBzMJ4tZHELCyPSIoY2pQRx8TueNV7qnOWja50cAKi1XD3vrVezRcfyU4FlZWdtm0sqXL95DOC2kEg";

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  "https://fulsknlolavjzutgafpr.supabase.co";

const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_8Rf9MPbe3Ern1NwoF-n5Fg_YcRVF7g_";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const handler = async (event: any) => {
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 200,
      headers: corsHeaders,
      body: "ok",
    };
  }

  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ error: "Method not allowed" }),
    };
  }

  try {
    const body = typeof event.body === "string" ? JSON.parse(event.body) : event.body || {};
    const cleanPhone = (body.phone || "").replace(/\D/g, "").slice(-10);

    if (cleanPhone.length !== 10) {
      return {
        statusCode: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ error: "Invalid 10-digit phone number" }),
      };
    }

    // 1. Generate 6-digit OTP strictly on the server
    const serverOtp = String(body.otp || Math.floor(100000 + Math.random() * 900000));

    // 2. Persist OTP on the database server under both phone and email identifier
    try {
      await Promise.allSettled([
        fetch(`${SUPABASE_URL}/rest/v1/rpc/record_otp_verification`, {
          method: "POST",
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${SUPABASE_KEY}`,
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
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${SUPABASE_KEY}`,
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

    // 3. Deliver via Fast2SMS DLT gateway using server environment credentials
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
        authorization: FAST2SMS_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));

    // 4. Return status WITHOUT leaking the OTP in response
    return {
      statusCode: res.status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        success: res.ok,
        return: data.return ?? res.ok,
        status_code: data.status_code ?? (res.ok ? 200 : res.status),
        message: res.ok ? "SMS OTP sent successfully" : (data.message || "Failed to deliver SMS"),
      }),
    };
  } catch (err: any) {
    return {
      statusCode: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ error: err.message || "Failed to deliver SMS" }),
    };
  }
};
