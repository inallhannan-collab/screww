/**
 * OTP Service — Fast2SMS Real SMS & Local Verification
 * 
 * Uses Fast2SMS route=q (Quick SMS) which works with wallet balance
 * and sends real SMS directly to mobile phones in India.
 */

const FAST2SMS_API_KEY = "FGfBzMJ4tZHELCyPSIoY2pQRx8TueNV7qnOWja50cAKi1XD3vrVezRcfyU4FlZWdtm0sqXL95DOC2kEg";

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
 * Send OTP via Fast2SMS Quick SMS route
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

  // Try sending real SMS via Fast2SMS
  const smsText = `Your SCREWW OTP is ${otp}. Valid for 10 minutes.`;
  
  // Try proxy first (avoids CORS in browser), fallback to direct
  const endpoints = [
    `/api/fast2sms/dev/bulkV2?authorization=${FAST2SMS_API_KEY}&route=q&message=${encodeURIComponent(smsText)}&language=english&flash=0&numbers=${digits}`,
    `https://www.fast2sms.com/dev/bulkV2?authorization=${FAST2SMS_API_KEY}&route=q&message=${encodeURIComponent(smsText)}&language=english&flash=0&numbers=${digits}`
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, { method: "GET" });
      if (res.ok) {
        const data = await res.json();
        if (data.return === true || data.status_code === 200) {
          smsDelivered = true;
          statusMessage = `SMS OTP sent successfully to +91 ${digits}`;
          break;
        } else if (data.status_code === 427) {
          // Number has DND enabled on Fast2SMS
          statusMessage = `Number is registered in DND. Use verification code: ${otp}`;
          break;
        } else {
          console.warn("Fast2SMS message:", data.message);
        }
      }
    } catch (err) {
      console.warn("Fast2SMS request error:", err);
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
