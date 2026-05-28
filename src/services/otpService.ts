/**
 * OTP Service — Fast2SMS Integration
 * 
 * IMPORTANT: Fast2SMS requires website verification before the OTP route works.
 * Steps to enable real SMS OTP:
 *   1. Log in to https://www.fast2sms.com
 *   2. Go to "OTP Message" menu in your dashboard
 *   3. Complete website verification (add your domain)
 *   4. Once verified, set USE_REAL_SMS = true below
 * 
 * Until then, OTP codes are generated locally and shown via toast notification.
 */

const FAST2SMS_API_KEY = "FGfBzMJ4tZHELCyPSIoY2pQRx8TueNV7qnOWja50cAKi1XD3vrVezRcfyU4FlZWdtm0sqXL95DOC2kEg";

// ⚡ SET THIS TO true AFTER completing Fast2SMS website verification
const USE_REAL_SMS = false;

interface OtpSendResult {
  success: boolean;
  otp: string;
  message: string;
  requestId?: string;
  method: "sms" | "local";
}

interface OtpVerifyResult {
  success: boolean;
  message: string;
}

// Store OTPs with expiry (in-memory for this session)
const otpStore = new Map<string, { otp: string; expiresAt: number }>();

/**
 * Generate a random 6-digit OTP
 */
function generateOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Store OTP with 5-minute expiry
 */
function storeOtp(phone: string, otp: string) {
  otpStore.set(phone, {
    otp,
    expiresAt: Date.now() + 5 * 60 * 1000,
  });
}

/**
 * Send OTP via Fast2SMS API (when website verification is complete)
 */
async function sendViaSms(phoneDigits: string, otp: string): Promise<OtpSendResult> {
  try {
    const url = new URL("https://www.fast2sms.com/dev/bulkV2");
    url.searchParams.set("authorization", FAST2SMS_API_KEY);
    url.searchParams.set("variables_values", otp);
    url.searchParams.set("route", "otp");
    url.searchParams.set("numbers", phoneDigits);
    url.searchParams.set("flash", "0");

    const response = await fetch(url.toString(), { method: "GET" });
    const data = await response.json();

    if (data.return === true || data.status_code === 200) {
      storeOtp(phoneDigits, otp);
      return {
        success: true,
        otp,
        message: `OTP sent via SMS to +91 ${phoneDigits}`,
        requestId: data.request_id,
        method: "sms",
      };
    } else {
      // API returned an error (e.g. verification not complete)
      console.warn("Fast2SMS error:", data.message || data);
      return sendLocally(phoneDigits);
    }
  } catch (error) {
    console.warn("Fast2SMS network error, falling back to local OTP:", error);
    return sendLocally(phoneDigits);
  }
}

/**
 * Generate OTP locally (development / fallback mode)
 */
function sendLocally(phoneDigits: string): OtpSendResult {
  const otp = generateOtp();
  storeOtp(phoneDigits, otp);
  return {
    success: true,
    otp,
    message: `Your verification code is: ${otp}`,
    method: "local",
  };
}

/**
 * Send OTP — main entry point
 * Uses real SMS if USE_REAL_SMS is true and Fast2SMS verification is complete,
 * otherwise generates OTP locally and returns it for display.
 */
export async function sendOtp(phoneNumber: string): Promise<OtpSendResult> {
  const digits = phoneNumber.replace(/\D/g, "").slice(-10);

  if (digits.length !== 10) {
    return {
      success: false,
      otp: "",
      message: "Phone number must be exactly 10 digits",
      method: "local",
    };
  }

  if (USE_REAL_SMS) {
    const otp = generateOtp();
    return sendViaSms(digits, otp);
  }

  // Local mode — generate and return the OTP for display in toast
  return sendLocally(digits);
}

/**
 * Verify OTP entered by the user
 */
export function verifyOtp(phoneNumber: string, enteredOtp: string): OtpVerifyResult {
  const digits = phoneNumber.replace(/\D/g, "").slice(-10);
  const stored = otpStore.get(digits);

  if (!stored) {
    return { success: false, message: "No OTP was sent to this number. Please request a new one." };
  }

  if (Date.now() > stored.expiresAt) {
    otpStore.delete(digits);
    return { success: false, message: "OTP has expired. Please request a new one." };
  }

  if (stored.otp !== enteredOtp) {
    return { success: false, message: "Invalid OTP. Please try again." };
  }

  // Clean up after successful verification
  otpStore.delete(digits);
  return { success: true, message: "Phone number verified successfully!" };
}
