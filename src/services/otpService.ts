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
 * Send OTP securely via Supabase Edge Function / Server Proxy (Fast2SMS DLT route)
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

  // Also persist in database for server-side verification and reset security
  try {
    await (supabase.rpc as any)("record_otp_verification", {
      _identifier: digits,
      _otp: otp,
    });
  } catch (dbOtpErr) {
    // Non-blocking in dev if database migration pending
  }

  let smsDelivered = false;
  let statusMessage = `OTP sent to +91 ${digits}`;

  // 1. Try secure Netlify Function first (same-origin on screww.in, zero CORS issues, instant delivery)
  try {
    const netlifyRes = await fetch("/api/send-sms-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: digits, otp }),
    });

    if (netlifyRes.ok) {
      const data = await netlifyRes.json();
      if (data.return === true || data.status_code === 200) {
        return {
          success: true,
          otp,
          message: `SMS OTP sent successfully to +91 ${digits}`,
          smsDelivered: true,
        };
      } else if (data.status_code === 416) {
        statusMessage = `SMS balance empty (code: ${otp})`;
      } else if (data.status_code === 427) {
        statusMessage = `Number is registered in DND. Use verification code: ${otp}`;
      } else if (data.message) {
        statusMessage = `${data.message}. Code: ${otp}`;
      }
    }
  } catch (netlifyErr) {
    // Fall back to Supabase Edge Function
  }

  // 2. Try Supabase Edge Function
  try {
    const { data, error } = await supabase.functions.invoke("send-sms-otp", {
      body: { phone: digits, otp },
    });

    if (!error && data) {
      if (data.return === true || data.status_code === 200) {
        return {
          success: true,
          otp,
          message: `SMS OTP sent successfully to +91 ${digits}`,
          smsDelivered: true,
        };
      } else if (data.status_code === 416) {
        statusMessage = `SMS balance empty (code: ${otp})`;
      } else if (data.status_code === 427) {
        statusMessage = `Number is registered in DND. Use verification code: ${otp}`;
      } else if (data.message) {
        statusMessage = `${data.message}. Code: ${otp}`;
      }
    }
  } catch (edgeErr) {
    // Continue to dev proxy
  }

  // 2. Try server-side dev proxy (Vite server injects authorization header without exposing key)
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

    const res = await fetch("/api/fast2sms/dev/bulkV2", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(dltPayload),
    });

    if (res.ok) {
      const data = await res.json();
      if (data.return === true || data.status_code === 200) {
        smsDelivered = true;
        statusMessage = `SMS OTP sent successfully to +91 ${digits}`;
      } else if (data.status_code === 416) {
        statusMessage = `SMS balance empty (code: ${otp})`;
      } else if (data.status_code === 427) {
        statusMessage = `Number is registered in DND. Use verification code: ${otp}`;
      } else {
        statusMessage = `${data.message || "Failed to send SMS"}. Code: ${otp}`;
      }
    }
  } catch (err) {
    console.warn("SMS proxy request error:", err);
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
