const DLT_SENDER_ID = "SCREWW";
const DLT_MESSAGE_ID = "224973";
const DLT_ENTITY_ID = "1201178765105504241";
const DLT_CHAIN_ID = "1215178938077434020";

const FAST2SMS_API_KEY =
  process.env.FAST2SMS_API_KEY ||
  "FGfBzMJ4tZHELCyPSIoY2pQRx8TueNV7qnOWja50cAKi1XD3vrVezRcfyU4FlZWdtm0sqXL95DOC2kEg";

export default async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      status: 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
      },
    });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const body = await req.json();
    const cleanPhone = (body.phone || "").replace(/\D/g, "").slice(-10);
    const otp = body.otp;

    if (cleanPhone.length !== 10 || !otp) {
      return new Response(
        JSON.stringify({ error: "Invalid phone number or OTP code" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const payload = {
      route: "dlt",
      sender_id: DLT_SENDER_ID,
      message: DLT_MESSAGE_ID,
      variables_values: String(otp),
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

    const data = await res.json();
    return new Response(JSON.stringify(data), {
      status: res.status,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err.message || "Failed to deliver SMS" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
};
