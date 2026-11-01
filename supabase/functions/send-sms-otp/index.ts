// Supabase Edge Function: send-sms-otp
// Handles sending Fast2SMS DLT SMS securely without exposing FAST2SMS_API_KEY to frontend bundles.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const DLT_SENDER_ID = "SCREWW";
const DLT_MESSAGE_ID = "224973";
const DLT_ENTITY_ID = "1201178765105504241";
const DLT_CHAIN_ID = "1215178938077434020";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { phone, otp } = await req.json();
    const cleanPhone = (phone || "").replace(/\D/g, "").slice(-10);

    if (cleanPhone.length !== 10 || !otp) {
      return new Response(
        JSON.stringify({ error: "Invalid phone number or OTP code" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const apiKey = Deno.env.get("FAST2SMS_API_KEY");
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "FAST2SMS_API_KEY not configured in Supabase secrets" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const payload = {
      route: "dlt",
      sender_id: DLT_SENDER_ID,
      message: DLT_MESSAGE_ID,
      variables_values: otp,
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

    const data = await res.json();
    return new Response(JSON.stringify(data), {
      status: res.status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
