/**
 * Secure OTP Service — Serverless Fast2SMS DLT SMS & PostgreSQL Verification
 * 
 * Security architecture:
 * 1. OTP generation happens strictly on the backend server (Netlify serverless / Supabase Edge Functions).
 * 2. OTP is NEVER transmitted to or stored inside the client browser.
 * 3. Client only sends { phone } to request an SMS.
 * 4. Verification is performed by PostgreSQL via SECURITY DEFINER function `verify_otp_code()`.
 * 5. Fast2SMS private credentials never touch client bundles.
 */

import { supabase } from "@/integrations/supabase/client";

export interface OtpSendResult {
  success: boolean;
  message: string;
  smsDelivered: boolean;
  otp?: string; // Kept for backwards compatibility, never contains sensitive cleartext OTP
}

export interface OtpVerifyResult {
  success: boolean;
  message: string;
}

/**
 * Send OTP securely via Netlify Serverless or Supabase Edge Functions.
 * Handles Capacitor Android/iOS native apps where relative URLs fail.
 */
export async function sendOtp(phoneNumber: string): Promise<OtpSendResult> {
  const digits = phoneNumber.replace(/\D/g, "").slice(-10);

  if (digits.length !== 10) {
    return {
      success: false,
      message: "Please enter a valid 10-digit mobile number.",
      smsDelivered: false,
    };
  }

  let smsDelivered = false;
  let statusMessage = "";

  const isFast2SmsSuccess = (data: any): boolean => {
    return Boolean(
      data &&
      (data.return === true ||
       data.status_code === 200 ||
       data.success === true ||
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

  // Call serverless proxy endpoints (which generate the OTP on the server and send Fast2SMS)
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Notice: strictly phone number only; NO OTP generated in or sent by client!
        body: JSON.stringify({ phone: digits }),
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
    } catch {
      // Continue to next endpoint
      continue;
    }
  }

  return {
    success: smsDelivered,
    message: smsDelivered
      ? `SMS OTP sent successfully to +91 ${digits}`
      : (statusMessage || "Could not deliver SMS OTP. Please check your mobile number and signal, then try again."),
    smsDelivered,
  };
}

/**
 * Verify OTP entered by the user
 * Verified securely by PostgreSQL via SECURITY DEFINER function `verify_otp_code()`.
 */
export async function verifyOtp(phoneNumber: string, enteredOtp: string): Promise<OtpVerifyResult> {
  const digits = phoneNumber.replace(/\D/g, "").slice(-10);
  const code = enteredOtp.trim();

  if (!digits || digits.length !== 10) {
    return { success: false, message: "Invalid 10-digit mobile number." };
  }

  if (!code || code.length !== 6) {
    return { success: false, message: "Please enter a valid 6-digit verification code." };
  }

  try {
    // 1. Verify against the database via server-side SECURITY DEFINER function
    const { data: isMatch, error: rpcErr } = await (supabase.rpc as any)("verify_otp_code", {
      _identifier: digits,
      _entered_otp: code,
    });

    if (rpcErr) {
      console.warn("verify_otp_code RPC primary identifier failed, trying phone email format:", rpcErr);
      const { data: match2 } = await (supabase.rpc as any)("verify_otp_code", {
        _identifier: `${digits}@phone.screww.in`,
        _entered_otp: code,
      });
      if (match2) {
        return { success: true, message: "Phone number verified successfully!" };
      }
      return { success: false, message: "Invalid OTP. Please check the code and try again." };
    }

    if (isMatch) {
      return { success: true, message: "Phone number verified successfully!" };
    }

    // Try secondary format if needed
    const { data: match2 } = await (supabase.rpc as any)("verify_otp_code", {
      _identifier: `${digits}@phone.screww.in`,
      _entered_otp: code,
    });
    if (match2) {
      return { success: true, message: "Phone number verified successfully!" };
    }

    return { success: false, message: "Invalid OTP code. Please check and try again." };
  } catch (err: any) {
    return { success: false, message: err.message || "Failed to verify OTP." };
  }
}
