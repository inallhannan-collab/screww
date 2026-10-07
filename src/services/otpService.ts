/**
 * OTP Service — Fast2SMS DLT SMS & Local Verification
 * 
 * Uses Fast2SMS route=dlt (DLT SMS) at ₹0.25/SMS with:
 * - Sender ID: SCREWW
 * - Fast2SMS Message ID: 224973
 * - DLT Template: "Your OTP for verification on SCREWW is {#var#} . This OTP is valid for 10 minutes. Please do not share it with anyone."
 */

const FAST2SMS_API_KEY = "FGfBzMJ4tZHELCyPSIoY2pQRx8TueNV7qnOWja50cAKi1XD3vrVezRcfyU4FlZWdtm0sqXL95DOC2kEg";
const DLT_SENDER_ID = "SCREWW";
const DLT_MESSAGE_ID = "224973";
const DLT_ENTITY_ID = "1201178765105504241";
const DLT_CHAIN_ID = "1215178938077434020";

// Store OTPs with expiry (in-memory for this session)
const otpStore = new Map<string, { otp: string; expiresAt: number }>();

export interface OtpSendResult {
  success: boolean;
  otp: string;
  message: string;
  smsDelivered: boolean;
}

export interface OtpVerifyResult {
  success: boolean;
  message: string;
}

function generateOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function storeOtp(phone: string, otp: string) {
  otpStore.set(phone, {
    otp,
    expiresAt: Date.now() + 10 * 60 * 1000, // 10 minutes
  });
}

/**
 * Send OTP via Fast2SMS DLT route (₹0.25/SMS)
 */
export async function sendOtp(phoneNumber: string): Promise<OtpSendResult> {
  const digits = phoneNumber.replace(/\D/g, "").slice(-10);

  if (digits.length !== 10) {
    return {
      success: false,
      otp: "",
      message: "Please enter a valid 10-digit mobile number.",
      smsDelivered: false,
    };
  }

  const otp = generateOtp();
  storeOtp(digits, otp);

  let smsDelivered = false;
  let statusMessage = `OTP sent to +91 ${digits}`;

  const dltPayload = {
    route: "dlt",
    sender_id: DLT_SENDER_ID,
    message: DLT_MESSAGE_ID,
    variables_values: otp,
    numbers: digits,
    flash: 0,
    entity_id: DLT_ENTITY_ID,
    chain_id: DLT_CHAIN_ID,
  };

  const getParams = new URLSearchParams({
    authorization: FAST2SMS_API_KEY,
    route: "dlt",
    sender_id: DLT_SENDER_ID,
    message: DLT_MESSAGE_ID,
    variables_values: otp,
    numbers: digits,
    flash: "0",
    entity_id: DLT_ENTITY_ID,
    chain_id: DLT_CHAIN_ID,
  }).toString();

  // Try proxy first (avoids CORS in browser), fallback to direct API
  const endpoints = [
    { url: "/api/fast2sms/dev/bulkV2", method: "POST", body: JSON.stringify(dltPayload) },
    { url: `https://www.fast2sms.com/dev/bulkV2?${getParams}`, method: "GET" },
    { url: "https://www.fast2sms.com/dev/bulkV2", method: "POST", body: JSON.stringify(dltPayload) },
  ];

  for (const ep of endpoints) {
    try {
      const headers: Record<string, string> = {
        authorization: FAST2SMS_API_KEY,
      };
      if (ep.method === "POST") {
        headers["Content-Type"] = "application/json";
      }

      const res = await fetch(ep.url, {
        method: ep.method,
        headers,
        body: ep.body,
      });

      if (res.ok) {
        const data = await res.json();
        if (data.return === true || data.status_code === 200) {
          smsDelivered = true;
          statusMessage = `SMS OTP sent successfully to +91 ${digits}`;
          break;
        } else if (data.status_code === 416) {
          console.warn("Fast2SMS wallet balance exhausted:", data.message);
          statusMessage = `SMS balance empty (code: ${otp})`;
          break;
        } else if (data.status_code === 427) {
          // Number has DND enabled on Fast2SMS
          statusMessage = `Number is registered in DND. Use verification code: ${otp}`;
          break;
        } else {
          console.warn("Fast2SMS DLT message:", data.message);
          statusMessage = `${data.message || "Failed to send SMS"}. Code: ${otp}`;
        }
      }
    } catch (err) {
      console.warn("Fast2SMS DLT request error:", err);
    }
  }

  return {
    success: true,
    otp,
    message: smsDelivered ? `SMS OTP sent to +91 ${digits}` : statusMessage,
    smsDelivered,
  };
}

/**
 * Verify OTP entered by the user
 */
export function verifyOtp(phoneNumber: string, enteredOtp: string): OtpVerifyResult {
  const digits = phoneNumber.replace(/\D/g, "").slice(-10);
  const stored = otpStore.get(digits);

  if (!stored) {
    return { success: false, message: "No OTP was requested for this number or it has expired." };
  }

  if (Date.now() > stored.expiresAt) {
    otpStore.delete(digits);
    return { success: false, message: "OTP has expired. Please request a new one." };
  }

  if (stored.otp !== enteredOtp.trim()) {
    return { success: false, message: "Invalid OTP. Please check the code and try again." };
  }

  // Clean up on success
  otpStore.delete(digits);
  return { success: true, message: "Phone number verified successfully!" };
}
