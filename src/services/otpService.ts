/**
 * OTP Service — Fast2SMS DLT SMS & Local Verification
 * 
 * Uses Fast2SMS route=dlt (DLT SMS) at ₹0.25/SMS with:
 * - Sender ID: SCREWW
 * - Fast2SMS Message ID: 224973
 * - DLT Template: "Your OTP for verification on SCREWW is {#var#} . This OTP is valid for 10 minutes. Please do not share it with anyone."
 */

import { supabase } from "@/integrations/supabase/client";

const DLT_SENDER_ID = "SCREWW";
const DLT_MESSAGE_ID = "224973";
const DLT_ENTITY_ID = "1201178765105504241";
const DLT_CHAIN_ID = "1215178938077434020";
const FAST2SMS_API_KEY = "FGfBzMJ4tZHELCyPSIoY2pQRx8TueNV7qnOWja50cAKi1XD3vrVezRcfyU4FlZWdtm0sqXL95DOC2kEg";

// Store OTPs with expiry (in-memory + sessionStorage backup)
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
  const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes
  otpStore.set(phone, { otp, expiresAt });
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(`screww_otp_${phone}`, JSON.stringify({ otp, expiresAt }));
    }
  } catch (e) {
    // Ignore storage quota
  }
}

function getStoredOtp(phone: string): { otp: string; expiresAt: number } | null {
  const inMemory = otpStore.get(phone);
  if (inMemory) return inMemory;

  try {
    if (typeof sessionStorage !== "undefined") {
      const stored = sessionStorage.getItem(`screww_otp_${phone}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed?.otp && parsed?.expiresAt) {
          otpStore.set(phone, parsed);
          return parsed;
        }
      }
    }
  } catch (e) {
    // Ignore
  }
  return null;
}

function clearStoredOtp(phone: string) {
  otpStore.delete(phone);
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem(`screww_otp_${phone}`);
    }
  } catch (e) {
    // Ignore
  }
}

/**
 * Send OTP securely via Netlify Serverless, Fast2SMS DLT Gateway, or Supabase
 * Handles Capacitor Android/iOS native apps where relative URLs fail.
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

  // Persist in database for server-side verification and reset security
  try {
    await (supabase.rpc as any)("record_otp_verification", {
      _identifier: `${digits}@phone.screww.in`,
      _otp: otp,
    });
  } catch (dbOtpErr) {
    // Non-blocking fallback
  }

  let smsDelivered = false;
  let statusMessage = "";

  const isFast2SmsSuccess = (data: any): boolean => {
    return Boolean(
      data &&
      (data.return === true ||
       data.status_code === 200 ||
       (Array.isArray(data.message) && data.message.some((m: string) => /sent|success/i.test(m))))
    );
  };

  // Determine candidate serverless endpoints
  // In Capacitor Android/iOS, window.location is https://localhost, so relative URLs fail.
  // We use CORS-enabled absolute production endpoints as primary targets.
  const isBrowser = typeof window !== "undefined";
  const hostname = isBrowser ? window.location.hostname : "";
  const origin = isBrowser ? window.location.origin : "";
  const isCapacitorOrLocal =
    !isBrowser ||
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    origin.startsWith("capacitor:") ||
    Boolean((window as any).Capacitor?.isNativePlatform?.());

  const endpoints: string[] = [];

  // Same-origin relative URLs when running on live web (screww.in)
  if (isBrowser && !isCapacitorOrLocal) {
    endpoints.push(`${origin}/api/send-sms-otp`);
    endpoints.push(`${origin}/.netlify/functions/send-sms-otp`);
  }

  // Production endpoints with CORS (Access-Control-Allow-Origin: *)
  // Ensures instant delivery in the Android app, iOS app, and web
  endpoints.push("https://screww.in/api/send-sms-otp");
  endpoints.push("https://screww.in/.netlify/functions/send-sms-otp");
  endpoints.push("https://screww1.netlify.app/api/send-sms-otp");
  endpoints.push("https://screww1.netlify.app/.netlify/functions/send-sms-otp");

  // 1. Try serverless proxy endpoints
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: digits, otp }),
      });

      if (res.ok) {
        const data = await res.json();
        if (isFast2SmsSuccess(data)) {
          smsDelivered = true;
          statusMessage = `SMS OTP sent successfully to +91 ${digits}`;
          break;
        } else if (data.status_code === 416) {
          statusMessage = "SMS provider balance depleted. Please contact support.";
          break;
        } else if (data.status_code === 427) {
          statusMessage = "Mobile number is registered in DND. Please check your SMS settings.";
          break;
        } else if (data.message) {
          statusMessage = Array.isArray(data.message) ? data.message.join(" ") : String(data.message);
        }
      }
    } catch (endpointErr) {
      // Continue to next endpoint
      continue;
    }
  }

  // 2. Direct Fast2SMS DLT gateway API fallback
  if (!smsDelivered) {
    try {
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

      const directRes = await fetch("https://www.fast2sms.com/dev/bulkV2", {
        method: "POST",
        headers: {
          authorization: FAST2SMS_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(dltPayload),
      });

      if (directRes.ok) {
        const directData = await directRes.json();
        if (isFast2SmsSuccess(directData)) {
          smsDelivered = true;
          statusMessage = `SMS OTP sent successfully to +91 ${digits}`;
        } else if (directData.status_code === 416) {
          statusMessage = "SMS provider balance depleted. Please contact support.";
        } else if (directData.status_code === 427) {
          statusMessage = "Mobile number is registered in DND. Please check your SMS settings.";
        } else if (directData.message) {
          statusMessage = Array.isArray(directData.message) ? directData.message.join(" ") : String(directData.message);
        }
      }
    } catch (directErr) {
      console.warn("Direct Fast2SMS gateway fallback error:", directErr);
    }
  }

  // 3. Fallback to local Vite dev proxy if testing on localhost
  if (!smsDelivered && isBrowser && (hostname === "localhost" || hostname === "127.0.0.1")) {
    try {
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

      const devRes = await fetch("/api/fast2sms/dev/bulkV2", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dltPayload),
      });

      if (devRes.ok) {
        const devData = await devRes.json();
        if (isFast2SmsSuccess(devData)) {
          smsDelivered = true;
          statusMessage = `SMS OTP sent successfully to +91 ${digits}`;
        }
      }
    } catch (devErr) {
      // Ignore in dev
    }
  }

  return {
    success: smsDelivered,
    otp,
    message: smsDelivered
      ? `SMS OTP sent successfully to +91 ${digits}`
      : (statusMessage || "Could not deliver SMS OTP. Please check your mobile number and signal, then try again."),
    smsDelivered,
  };
}

/**
 * Verify OTP entered by the user
 */
export function verifyOtp(phoneNumber: string, enteredOtp: string): OtpVerifyResult {
  const digits = phoneNumber.replace(/\D/g, "").slice(-10);
  const stored = getStoredOtp(digits);

  if (!stored) {
    return { success: false, message: "No OTP was requested for this number or it has expired." };
  }

  if (Date.now() > stored.expiresAt) {
    clearStoredOtp(digits);
    return { success: false, message: "OTP has expired. Please request a new one." };
  }

  if (stored.otp !== enteredOtp.trim()) {
    return { success: false, message: "Invalid OTP. Please check the code and try again." };
  }

  // Clean up on success
  clearStoredOtp(digits);
  return { success: true, message: "Phone number verified successfully!" };
}
