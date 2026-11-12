import { useState, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth, type UserRole } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Shield, Home, Mail, Lock, User, ArrowRight, ArrowLeft, CheckCircle2, Package, Clock, ShieldCheck, Globe, Eye, EyeOff, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { useEffect } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trades } from "@/data/seedData";
import PasswordStrengthMeter from "@/components/PasswordStrengthMeter";
import { sendOtp, verifyOtp } from "@/services/otpService";
import { checkPhoneAlreadyExists, findUserByAnyPhone } from "@/services/phoneVerificationService";
import { Phone, KeyRound } from "lucide-react";
import { normalizeCategoryToEnum } from "@/lib/tradeBanners";
import SignupTermsView from "@/components/SignupTermsView";
import { Checkbox } from "@/components/ui/checkbox";

type AuthStep = "login" | "signup-role" | "signup-form" | "signup-terms" | "forgot-password-input" | "forgot-password-otp" | "reset-password" | "pending-approval" | "otp-verify" | "signup-password";
type SelectedRole = UserRole;

export const validatePasswordStrength = (pwd: string): { isValid: boolean; message?: string } => {
  if (!pwd) {
    return { isValid: false, message: "Password is required." };
  }
  if (pwd.length < 8) {
    return { isValid: false, message: "Warning: Password must be at least 8 characters long." };
  }
  const hasUpper = /[A-Z]/.test(pwd);
  const hasLower = /[a-z]/.test(pwd);
  const hasNumberOrSpecial = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pwd);

  if (!hasUpper || !hasLower || !hasNumberOrSpecial) {
    const missing: string[] = [];
    if (!hasUpper) missing.push("uppercase letter (A-Z)");
    if (!hasLower) missing.push("lowercase letter (a-z)");
    if (!hasNumberOrSpecial) missing.push("number or special character");
    return {
      isValid: false,
      message: `Warning: Password is weak. Please include ${missing.join(", ")}.`,
    };
  }
  return { isValid: true };
};


const getInitialAuthStep = (): AuthStep => {
  if (typeof window === "undefined") return "login";
  const searchParams = new URLSearchParams(window.location.search);
  const hash = window.location.hash || "";
  const mode = searchParams.get("mode");
  const modeStep = searchParams.get("step");
  const type = searchParams.get("type");

  if (
    mode === "reset-password" ||
    modeStep === "reset-password" ||
    type === "recovery" ||
    hash.includes("type=recovery")
  ) {
    return "reset-password";
  }
  if (mode === "forgot-password" || modeStep === "forgot-password") {
    return "forgot-password-input";
  }
  if (mode === "signup" || modeStep === "signup-role" || modeStep === "signup") {
    return "signup-role";
  }
  return "login";
};

const Auth = () => {
  const [step, setStep] = useState<AuthStep>(getInitialAuthStep);
  const [selectedRole, setSelectedRole] = useState<SelectedRole>(null);
  const [email, setEmail] = useState("");
  // Signup method: phone or email
  const [signupMethod, setSignupMethod] = useState<"phone" | "email">("phone");
  const [signupPhone, setSignupPhone] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirmPassword, setSignupConfirmPassword] = useState("");
  const [resetPasswordVal, setResetPasswordVal] = useState("");
  const [resetConfirmPasswordVal, setResetConfirmPasswordVal] = useState("");
  const [fullName, setFullName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [accountExistsError, setAccountExistsError] = useState(false);
  const [acceptedTermsOnForm, setAcceptedTermsOnForm] = useState(false);
  const [notRegisteredError, setNotRegisteredError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [forgotPasswordError, setForgotPasswordError] = useState<string | null>(null);
  
  // Email / Phone OTP Verification States
  const [enteredOtp, setEnteredOtp] = useState(["", "", "", "", "", ""]);
  const [otpTimer, setOtpTimer] = useState(60);
  const [otpError, setOtpError] = useState("");
  const [verifiedCode, setVerifiedCode] = useState("");
  const otpExpiryRef = useRef<number>(0);

  const startOtpTimer = (seconds = 60) => {
    otpExpiryRef.current = Date.now() + seconds * 1000;
    setOtpTimer(seconds);
  };

  // Login State (Password Login)
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [visibleOtp, setVisibleOtp] = useState<string>(""); // kept for internal matching, NOT shown on screen

  // Dedicated Forgot Password States
  const [forgotPasswordMethod, setForgotPasswordMethod] = useState<"phone" | "email">("phone");
  const [forgotPasswordIdentifier, setForgotPasswordIdentifier] = useState("");
  const [forgotPasswordOtp, setForgotPasswordOtp] = useState("");
  const [forgotPasswordTargetPhone, setForgotPasswordTargetPhone] = useState("");
  const [forgotPasswordTargetEmail, setForgotPasswordTargetEmail] = useState("");
  const [forgotPasswordTimer, setForgotPasswordTimer] = useState(60);
  const forgotPasswordExpiryRef = useRef<number>(0);

  const startForgotPasswordTimer = (seconds = 60) => {
    forgotPasswordExpiryRef.current = Date.now() + seconds * 1000;
    setForgotPasswordTimer(seconds);
  };
  
  // Contractor specific fields
  const [occupation, setOccupation] = useState("");
  
  // Wizard state
  const [signupSubStep, setSignupSubStep] = useState(0);

  // Prevents redirect during email OTP verification flow
  const isSigningUpRef = useRef(false);
  const isResettingPasswordRef = useRef(getInitialAuthStep() === "reset-password");

  const { signIn, signUp, setUserRole, resetPassword, updatePassword, setAuthenticatedUser, authEvent, user, role, loading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  
  // Wall-Clock Timer Countdown for Signup OTP (accurate across app background / resume)
  useEffect(() => {
    if (step !== "otp-verify") return;

    const updateTimer = () => {
      const remaining = Math.max(0, Math.ceil((otpExpiryRef.current - Date.now()) / 1000));
      setOtpTimer(remaining);
      return remaining;
    };

    updateTimer();
    const interval = setInterval(() => {
      const remaining = updateTimer();
      if (remaining <= 0) {
        clearInterval(interval);
      }
    }, 1000);

    const handleResumeOrFocus = () => {
      updateTimer();
    };

    window.addEventListener("focus", handleResumeOrFocus);
    window.addEventListener("visibilitychange", handleResumeOrFocus);
    window.addEventListener("screww:app-resume", handleResumeOrFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleResumeOrFocus);
      window.removeEventListener("visibilitychange", handleResumeOrFocus);
      window.removeEventListener("screww:app-resume", handleResumeOrFocus);
    };
  }, [step]);

  // WebOTP API: Auto-fill SMS verification code on Android / Chrome devices
  useEffect(() => {
    if (step !== "otp-verify" || signupMethod !== "phone") return;
    if (typeof window === "undefined" || !("OTPCredential" in window)) return;

    const ac = new AbortController();
    (navigator.credentials as any)
      ?.get({
        otp: { transport: ["sms"] },
        signal: ac.signal,
      })
      .then((content: any) => {
        if (content?.code) {
          const raw = String(content.code).replace(/\D/g, "").slice(0, 6);
          if (raw.length === 6) {
            setEnteredOtp(raw.split(""));
            setOtpError("");
            document.getElementById("otp-input-5")?.focus();
          }
        }
      })
      .catch(() => {
        // Silently ignore if WebOTP is dismissed or unsupported
      });

    return () => {
      try {
        ac.abort();
      } catch {}
    };
  }, [step, signupMethod]);

  // WebOTP API for Forgot Password SMS OTP
  useEffect(() => {
    if (step !== "forgot-password-otp" || forgotPasswordMethod !== "phone") return;
    if (typeof window === "undefined" || !("OTPCredential" in window)) return;

    const ac = new AbortController();
    (navigator.credentials as any)
      ?.get({
        otp: { transport: ["sms"] },
        signal: ac.signal,
      })
      .then((content: any) => {
        if (content?.code) {
          const raw = String(content.code).replace(/\D/g, "").slice(0, 6);
          if (raw) {
            setForgotPasswordOtp(raw);
          }
        }
      })
      .catch(() => {
        // Silently ignore
      });

    return () => {
      try {
        ac.abort();
      } catch {}
    };
  }, [step, forgotPasswordMethod]);


  // Wall-Clock Timer Countdown for Forgot Password OTP (accurate across app background / resume)
  useEffect(() => {
    if (step !== "forgot-password-otp") return;

    const updateTimer = () => {
      const remaining = Math.max(0, Math.ceil((forgotPasswordExpiryRef.current - Date.now()) / 1000));
      setForgotPasswordTimer(remaining);
      return remaining;
    };

    updateTimer();
    const interval = setInterval(() => {
      const remaining = updateTimer();
      if (remaining <= 0) {
        clearInterval(interval);
      }
    }, 1000);

    const handleResumeOrFocus = () => {
      updateTimer();
    };

    window.addEventListener("focus", handleResumeOrFocus);
    window.addEventListener("visibilitychange", handleResumeOrFocus);
    window.addEventListener("screww:app-resume", handleResumeOrFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleResumeOrFocus);
      window.removeEventListener("visibilitychange", handleResumeOrFocus);
      window.removeEventListener("screww:app-resume", handleResumeOrFocus);
    };
  }, [step]);

  // Listen to Supabase PASSWORD_RECOVERY event
  useEffect(() => {
    if (authEvent === "PASSWORD_RECOVERY") {
      isResettingPasswordRef.current = true;
      setStep("reset-password");
      toast.info("Please set your new password.");
    }
  }, [authEvent]);

  useEffect(() => {
    // Check mode or step from query parameters
    const searchParams = new URLSearchParams(window.location.search);
    const hash = window.location.hash || "";
    const mode = searchParams.get("mode");
    const modeStep = searchParams.get("step");
    const type = searchParams.get("type");

    if (
      mode === "reset-password" ||
      modeStep === "reset-password" ||
      type === "recovery" ||
      hash.includes("type=recovery")
    ) {
      isResettingPasswordRef.current = true;
      setStep("reset-password");
      toast.info("Please set your new password.");
    } else if (mode === "forgot-password" || modeStep === "forgot-password") {
      setStep("forgot-password-input");
    } else if (mode === "signup" || modeStep === "signup-role" || modeStep === "signup") {
      setStep("signup-role");
    } else if (mode === "login" || modeStep === "login") {
      setStep("login");
    }

    // Check if we just landed from a verification email
    if (hash.includes("type=signup") || searchParams.get("type") === "signup") {
      toast.success("Verification successful! You can now sign in.");
      setStep("login");
    }
  }, []);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const hash = window.location.hash || "";
    const isRecoveryContext =
      searchParams.get("mode") === "reset-password" ||
      searchParams.get("step") === "reset-password" ||
      searchParams.get("type") === "recovery" ||
      hash.includes("type=recovery") ||
      isResettingPasswordRef.current ||
      step === "reset-password" ||
      step.startsWith("forgot-password") ||
      step === "otp-verify" ||
      step === "signup-password" ||
      isSigningUpRef.current ||
      authEvent === "PASSWORD_RECOVERY";

    // If user is currently resetting password or in signup/otp flow, DO NOT REDIRECT
    if (isRecoveryContext) {
      return;
    }

    // If user is already authenticated and not in recovery/signup flow, redirect to dashboard
    if (user && !loading) {
      if (role === "contractor") {
        const isCompleted = Boolean(
          user.user_metadata?.onboarding_completed === true || 
          localStorage.getItem(`screww_onboarding_completed_${user.id}`) === "true"
        );
        navigate(isCompleted ? "/dashboard" : "/onboarding", { replace: true });
      } else if (role === "admin") {
        navigate("/admin", { replace: true });
      } else {
        const redirectParam = searchParams.get("redirect") || searchParams.get("returnUrl");
        navigate(redirectParam && !redirectParam.includes("auth") ? redirectParam : "/", { replace: true });
      }
    }
  }, [user, role, loading, navigate, step, authEvent]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setNotRegisteredError(null);
    setPasswordError(null);

    const rawInput = loginIdentifier.trim();
    if (!rawInput) {
      setIsLoading(false);
      toast.error("Please enter your 10-digit mobile number.");
      return;
    }

    const cleanDigits = rawInput.replace(/\D/g, "").slice(-10);
    if (cleanDigits.length !== 10) {
      setIsLoading(false);
      toast.error("Please enter a valid 10-digit mobile number.");
      return;
    }

    let targetEmail = "";
    // Check profiles or linked contractor phones for registered user
    try {
      const foundUser = await findUserByAnyPhone(cleanDigits);
      if (!foundUser || !foundUser.email) {
        setIsLoading(false);
        setNotRegisteredError(`No account registered with +91 ${cleanDigits}. Please sign up to create your SCREWW account.`);
        return;
      }

      targetEmail = foundUser.email;
    } catch (err) {
      console.error("Error checking registered mobile:", err);
    }

    const { error, role: resolvedRole } = await signIn(targetEmail, loginPassword);
    setIsLoading(false);
    if (error) {
      if (error.message?.includes("Invalid login credentials") || (error as any).code === "invalid_credentials") {
        const msg = "Incorrect password. Please try again or use Forgot Password.";
        setPasswordError(msg);
        toast.error(msg);
      } else if (error.message?.includes("Email not confirmed")) {
        setPasswordError("Please verify your account first.");
        toast.error("Please verify your account first.");
      } else {
        const msg = error.message || "Failed to sign in. Please check your credentials.";
        setPasswordError(msg);
        toast.error(msg);
      }
    } else {
      toast.success("Welcome back!");
      if (resolvedRole === "contractor") {
        const authedUser = (await supabase.auth.getUser()).data.user;
        const { data: contractorProfile } = await supabase
          .from("contractor_profiles")
          .select("onboarding_completed")
          .eq("user_id", authedUser?.id || "")
          .maybeSingle();
        
        const isCompleted = Boolean(
          contractorProfile?.onboarding_completed === true ||
          authedUser?.user_metadata?.onboarding_completed === true || 
          localStorage.getItem(`screww_onboarding_completed_${authedUser?.id}`) === "true"
        );
        if (isCompleted && authedUser?.id) {
          localStorage.setItem(`screww_onboarding_completed_${authedUser.id}`, "true");
        }

        navigate(isCompleted ? "/dashboard" : "/onboarding");
      } else if (resolvedRole === "admin") {
        navigate("/admin");
      } else {
        const redirectParam = searchParams.get("redirect") || searchParams.get("returnUrl");
        navigate(redirectParam && !redirectParam.includes("auth") ? redirectParam : "/");
      }
    }
  };

  const handleOpenForgotPassword = () => {
    const val = loginIdentifier.trim();
    const digits = val.replace(/\D/g, "").slice(-10);
    setForgotPasswordIdentifier(digits);
    setForgotPasswordMethod("phone");
    setForgotPasswordOtp("");
    setVisibleOtp("");
    setForgotPasswordError(null);
    setResetPasswordVal("");
    setResetConfirmPasswordVal("");
    setStep("forgot-password-input");
  };

  const handleSendForgotPasswordOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setForgotPasswordError(null);

    if (forgotPasswordMethod === "phone") {
      const cleanDigits = forgotPasswordIdentifier.replace(/\D/g, "").slice(-10);
      if (cleanDigits.length !== 10) {
        setIsLoading(false);
        toast.error("Please enter a valid 10-digit mobile number.");
        return;
      }

      // Check database whether user exists before giving OTP
      let targetEmail = `${cleanDigits}@screww.in`;
      try {
        const { data: matchedProfiles } = await supabase
          .from("profiles")
          .select("id, email, phone")
          .or(`phone.eq.${cleanDigits},phone.eq.+91${cleanDigits}`)
          .order("created_at", { ascending: false })
          .limit(1);

        if (!matchedProfiles || matchedProfiles.length === 0) {
          setIsLoading(false);
          setForgotPasswordError(`No account registered with +91 ${cleanDigits}. Please sign up to create your SCREWW account.`);
          return;
        }

        const matchedProfile = matchedProfiles[0];
        if (matchedProfile?.email) {
          targetEmail = matchedProfile.email;
        }
      } catch (e) {
        console.error("Error checking account for forgot password:", e);
      }

      const res = await sendOtp(cleanDigits);
      setIsLoading(false);
      if (res.success) {
        setForgotPasswordTargetPhone(cleanDigits);
        setForgotPasswordTargetEmail(targetEmail);
        setVisibleOtp(res.otp);
        startForgotPasswordTimer(60);
        setStep("forgot-password-otp");
        toast.success("OTP sent! Check your messages.", { duration: 8000 });
      } else {
        toast.error(res.message || "Failed to send OTP.");
      }
    } else {
      const cleanEmail = forgotPasswordIdentifier.trim().toLowerCase();
      if (!cleanEmail.includes("@")) {
        setIsLoading(false);
        toast.error("Please enter a valid email address.");
        return;
      }

      // Check database whether user exists before giving OTP / reset instructions
      try {
        const { data: matchedProfiles } = await supabase
          .from("profiles")
          .select("id, email")
          .ilike("email", cleanEmail)
          .limit(1);

        if (!matchedProfiles || matchedProfiles.length === 0) {
          setIsLoading(false);
          setForgotPasswordError(`No account registered with ${cleanEmail}. Please sign up to create your SCREWW account.`);
          return;
        }
      } catch (e) {
        console.error("Error checking account for forgot password:", e);
      }

      try {
        const resetUrl = `${window.location.origin}/auth?mode=reset-password`;
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: resetUrl,
        });
        setIsLoading(false);
        if (error) {
          toast.error(error.message || "Could not send reset instructions.");
        } else {
          toast.success("Password reset link sent! Please check your email inbox.", { duration: 8000 });
          setStep("login");
        }
      } catch (err: any) {
        setIsLoading(false);
        toast.error(err.message || "Error requesting password reset.");
      }
    }
  };

  const handleVerifyForgotPasswordOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = forgotPasswordOtp.trim();
    if (cleanOtp.length < 4) {
      toast.error("Please enter the verification OTP code.");
      return;
    }

    if (cleanOtp !== visibleOtp) {
      toast.error("Invalid verification code. Please check the code and try again.");
      return;
    }

    try {
      await (supabase.rpc as any)("verify_otp_code", {
        _identifier: forgotPasswordTargetPhone || forgotPasswordIdentifier,
        _entered_otp: cleanOtp,
      });
    } catch (rpcErr) {
      // Non-blocking fallback
    }

    toast.success("OTP verified! Please set your new password.");
    setResetPasswordVal("");
    setResetConfirmPasswordVal("");
    setStep("reset-password");
  };

  const parseFunctionError = async (error: any, data: any): Promise<string> => {
    if (data?.error) return data.error;
    if (!error) return "An unknown error occurred";
    if (error.context) {
      try {
        const resJson = await error.context.clone().json();
        if (resJson?.error) return resJson.error;
        if (resJson?.message) return resJson.message;
      } catch {
        try {
          const resText = await error.context.clone().text();
          if (resText) return resText;
        } catch {
          // ignore
        }
      }
    }
    return error.message || "Failed to communicate with Edge Function";
  };

  // 1. First step of sign up: Validate input & Check whether the account already exists
  const handleCheckAndProceedToTerms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole) {
      toast.error("Please select an account role *");
      return;
    }

    if (!fullName.trim()) {
      toast.error("Please enter your Full Name *");
      return;
    }

    setIsLoading(true);
    setAccountExistsError(false);

    if (signupMethod === "phone") {
      const cleanPhone = signupPhone.replace(/\D/g, "").slice(-10);
      if (cleanPhone.length !== 10) {
        setIsLoading(false);
        toast.error("Please enter a valid 10-digit Mobile Number *");
        return;
      }

      // Check if phone is already registered in profiles or linked to any contractor profile
      try {
        const phoneCheck = await checkPhoneAlreadyExists(cleanPhone);
        if (phoneCheck.exists) {
          setIsLoading(false);
          setAccountExistsError(true);
          toast.error("An account with this mobile number already exists or is linked to an account. Please log in.");
          return;
        }
      } catch (err) {
        console.error("Account verification error:", err);
      }

      setIsLoading(false);
      if (!acceptedTermsOnForm) {
        toast.error("Please accept the Terms and Conditions & Privacy Policy to continue.");
        return;
      }
      await handleAcceptTermsAndSendOtp();
      return;
    }

    // Email Signup Flow Check
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setIsLoading(false);
      toast.error("Please enter a valid Email Address *");
      return;
    }

    try {
      const { data: existingProfile } = await supabase
        .from("profiles")
        .select("id")
        .ilike("email", cleanEmail)
        .maybeSingle();

      if (existingProfile) {
        setIsLoading(false);
        setAccountExistsError(true);
        toast.error("An account with this email address already exists. Please log in.");
        return;
      }
    } catch (err) {
      console.error("Account verification error:", err);
    }

    setIsLoading(false);
    if (!acceptedTermsOnForm) {
      toast.error("Please accept the Terms and Conditions & Privacy Policy to continue.");
      return;
    }
    await handleAcceptTermsAndSendOtp();
  };

  // 2. Second step of sign up: User agreed to Terms & Conditions, proceed to send verification OTP
  const handleAcceptTermsAndSendOtp = async () => {
    setAcceptedTermsOnForm(true);

    const cleanPhone = signupPhone.replace(/\D/g, "").slice(-10);
    const cleanEmail = email.trim().toLowerCase();
    const hasValidDetails =
      fullName.trim().length > 0 &&
      (signupMethod === "phone" ? cleanPhone.length === 10 : cleanEmail.includes("@"));

    if (!hasValidDetails) {
      setStep("signup-form");
      toast.success("Terms & Conditions accepted. Please complete your registration details to continue.");
      return;
    }

    isSigningUpRef.current = true;
    setIsLoading(true);

    if (signupMethod === "phone") {
      setEnteredOtp(["", "", "", "", "", ""]);
      startOtpTimer(60);
      setOtpError("");

      const res = await sendOtp(cleanPhone);
      setIsLoading(false);

      if (!res.success) {
        toast.error(res.message || "Failed to send SMS OTP.");
        return;
      }

      setVisibleOtp(res.otp); // Store internally for verification only
      setStep("otp-verify");
      toast.success(`Verification code sent to +91 ${cleanPhone}. Please check your messages.`, { duration: 10000 });
      return;
    }

    // Email Signup Flow
    setEnteredOtp(["", "", "", "", "", ""]);
    startOtpTimer(60);
    setOtpError("");

    // Call edge function to generate OTP and send via Resend
    const { data, error } = await supabase.functions.invoke("send-email-otp", {
      body: { action: "send", email: cleanEmail },
    });

    setIsLoading(false);

    if (error || data?.error) {
      isSigningUpRef.current = false;
      const errMsg = await parseFunctionError(error, data);
      if (errMsg.toLowerCase().includes("already") || errMsg.toLowerCase().includes("exist")) {
        setAccountExistsError(true);
        setStep("signup-form");
      } else {
        toast.error(errMsg);
      }
      return;
    }

    setStep("otp-verify");
    toast.success(`Verification code sent to ${cleanEmail}. Check your inbox!`, { duration: 8000 });
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const enteredCode = enteredOtp.join("");
    if (enteredCode.length !== 6) {
      setOtpError("Please enter all 6 digits.");
      return;
    }

    setIsLoading(true);
    setOtpError("");

    if (signupMethod === "phone") {
      const cleanPhone = signupPhone.replace(/\D/g, "").slice(-10);
      const verifyRes = verifyOtp(cleanPhone, enteredCode);
      if (!verifyRes.success) {
        setIsLoading(false);
        setOtpError(verifyRes.message);
        toast.error(verifyRes.message);
        return;
      }

      setVerifiedCode(enteredCode);
      setSignupPassword("");
      setSignupConfirmPassword("");
      setIsLoading(false);
      toast.success("Mobile number verified successfully! Please set your password.");
      setStep("signup-password");
      return;
    }

    // Email OTP Verification
    setVerifiedCode(enteredCode);
    setSignupPassword("");
    setSignupConfirmPassword("");
    setIsLoading(false);
    toast.success("Verification code confirmed! Please set your password.");
    setStep("signup-password");
  };

  const handleCompleteSignupWithPassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!signupPassword) {
      toast.error("Please enter a Password *");
      return;
    }

    if (!signupConfirmPassword) {
      toast.error("Please re-enter your Password to confirm *");
      return;
    }

    if (signupPassword !== signupConfirmPassword) {
      toast.error("Passwords do not match. Please check and try again.");
      return;
    }

    const pwdCheck = validatePasswordStrength(signupPassword);
    if (!pwdCheck.isValid) {
      toast.error(pwdCheck.message);
      return;
    }

    isSigningUpRef.current = true;
    setIsLoading(true);

    if (signupMethod === "phone") {
      const cleanPhone = signupPhone.replace(/\D/g, "").slice(-10);
      const authEmail = `${cleanPhone}@screww.in`;
      const normalizedCat = normalizeCategoryToEnum(occupation);
      const metadata: Record<string, string> = {
        full_name: fullName,
        business_name: fullName,
        role: selectedRole!,
        phone: cleanPhone,
        category: normalizedCat,
        terms_accepted: "true",
        terms_accepted_at: new Date().toISOString(),
      };
      if (selectedRole === "contractor" && occupation) {
        metadata.occupation = occupation;
        metadata.category = normalizedCat;
      }

      // Create user via signUp
      const { data: authData, error: signUpError } = await (supabase.auth as any).signUp({
        email: authEmail,
        password: signupPassword,
        options: { data: metadata },
      });

      if (signUpError && !signUpError.message?.includes("already registered")) {
        console.warn("Sign up warning:", signUpError);
      }

      // Upsert profile in profiles table
      const userId = authData?.user?.id || crypto.randomUUID();
      await supabase.from("profiles").upsert({
        id: userId,
        full_name: fullName,
        phone: cleanPhone,
        email: authEmail,
      });

      if (selectedRole === "contractor") {
        await supabase.from("contractor_profiles").upsert({
          user_id: userId,
          business_name: fullName,
          category: normalizedCat as any,
          onboarding_completed: false,
          approval_status: "approved",
          reference_contacts: occupation ? { specialty_title: occupation } : {},
        } as any, { onConflict: 'user_id' });
        localStorage.setItem(`screww_onboarding_completed_${userId}`, "false");
        localStorage.removeItem("screww_onboarding_completed");
        localStorage.setItem(`screww_verified_phone_${userId}`, cleanPhone);
        localStorage.removeItem("screww_last_signup_phone");
      }

      // Automatically sign in or set custom authenticated user session
      const customUser = {
        id: userId,
        email: authEmail,
        user_metadata: metadata,
        aud: "authenticated",
        created_at: new Date().toISOString(),
      };
      setAuthenticatedUser(customUser, selectedRole);

      setIsLoading(false);
      isSigningUpRef.current = false;

      toast.success("Welcome to SCREWW! Account created successfully.");
      if (selectedRole === "contractor") {
        navigate("/onboarding");
      } else if (selectedRole === "admin") {
        navigate("/admin");
      } else {
        navigate("/contractors");
      }
      return;
    }

    // Email Signup Flow
    const cleanEmail = email.trim().toLowerCase();
    const normalizedCat = normalizeCategoryToEnum(occupation);
    const metadata: Record<string, string> = {
      full_name: fullName,
      business_name: fullName,
      role: selectedRole!,
      category: normalizedCat,
      terms_accepted: "true",
      terms_accepted_at: new Date().toISOString(),
    };
    if (selectedRole === "contractor" && occupation) {
      metadata.occupation = occupation;
      metadata.category = normalizedCat;
    }

    const { data, error } = await supabase.functions.invoke("send-email-otp", {
      body: { action: "verify", email: cleanEmail, otp: verifiedCode, password: signupPassword, metadata },
    });

    if (error || data?.error) {
      setIsLoading(false);
      isSigningUpRef.current = false;
      const msg = await parseFunctionError(error, data);
      if (
        msg.toLowerCase().includes("code") ||
        msg.toLowerCase().includes("verification") ||
        msg.toLowerCase().includes("otp") ||
        msg.toLowerCase().includes("resend")
      ) {
        setOtpError(msg);
        setStep("otp-verify");
      }
      toast.error(msg);
      return;
    }

    // Insert profile/contractor data before signing in so role is resolved correctly
    const { data: { user: newUser } } = await (supabase.auth as any).signInWithPassword({ email: cleanEmail, password: signupPassword });
    if (newUser?.id) {
      await supabase.from("profiles").upsert({
        id: newUser.id,
        full_name: fullName,
        email: cleanEmail,
      });
      if (selectedRole === "contractor") {
        await supabase.from("contractor_profiles").upsert({
          user_id: newUser.id,
          business_name: fullName,
          category: normalizedCat as any,
          onboarding_completed: false,
          approval_status: "approved",
          reference_contacts: occupation ? { specialty_title: occupation } : {},
        } as any, { onConflict: 'user_id' });
        localStorage.setItem(`screww_onboarding_completed_${newUser.id}`, "false");
        localStorage.removeItem("screww_onboarding_completed");
        localStorage.removeItem("screww_last_signup_phone");
      }
    }

    toast.success("Account created! Signing you in...");
    isSigningUpRef.current = false;

    const { error: signInError, role: signedInRole } = await signIn(cleanEmail, signupPassword);
    setIsLoading(false);

    if (signInError) {
      toast.error("Account created! Please sign in to continue.");
      setStep("login");
      return;
    }

    toast.success("Welcome to SCREWW!");
    if (selectedRole === "contractor" || signedInRole === "contractor") {
      navigate("/onboarding");
    } else if (signedInRole === "admin") {
      navigate("/admin");
    } else {
      navigate("/contractors");
    }
  };

  const handleResendOtp = async () => {
    setEnteredOtp(["", "", "", "", "", ""]);
    startOtpTimer(60);
    setOtpError("");
    setIsLoading(true);

    if (signupMethod === "phone") {
      const cleanPhone = signupPhone.replace(/\D/g, "").slice(-10);
      const res = await sendOtp(cleanPhone);
      setIsLoading(false);
      if (res.success) {
        toast.success(`New SMS OTP sent to +91 ${cleanPhone}`);
      } else {
        toast.error(res.message || "Failed to send SMS OTP.");
      }
    } else {
      const { data, error } = await supabase.functions.invoke("send-email-otp", {
        body: { action: "send", email },
      });
      setIsLoading(false);
      if (error || data?.error) {
        const errMsg = await parseFunctionError(error, data);
        toast.error(errMsg);
      } else {
        toast.success(`New verification code sent to ${email}`, { duration: 8000 });
      }
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    const { error } = await resetPassword(email, "email");
    setIsLoading(false);
    
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Password reset link sent! Please check your email inbox.");
      setStep("login");
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPasswordVal || !resetConfirmPasswordVal) {
      toast.error("Please fill in both password fields.");
      return;
    }

    if (resetPasswordVal !== resetConfirmPasswordVal) {
      toast.error("Passwords do not match. Please check and try again.");
      return;
    }

    const pwdCheck = validatePasswordStrength(resetPasswordVal);
    if (!pwdCheck.isValid) {
      toast.error(pwdCheck.message);
      return;
    }
    setIsLoading(true);

    // Collect all possible identifier variants to guarantee matching auth.users or profiles
    const candidateIdentifiers = Array.from(
      new Set(
        [
          forgotPasswordTargetEmail,
          forgotPasswordTargetPhone ? `${forgotPasswordTargetPhone.replace(/\D/g, "").slice(-10)}@screww.in` : "",
          forgotPasswordTargetPhone ? forgotPasswordTargetPhone.replace(/\D/g, "").slice(-10) : "",
          forgotPasswordTargetPhone ? `+91${forgotPasswordTargetPhone.replace(/\D/g, "").slice(-10)}` : "",
          forgotPasswordIdentifier,
          forgotPasswordIdentifier.includes("@")
            ? forgotPasswordIdentifier
            : `${forgotPasswordIdentifier.replace(/\D/g, "").slice(-10)}@screww.in`,
          forgotPasswordIdentifier.replace(/\D/g, "").length === 10
            ? forgotPasswordIdentifier.replace(/\D/g, "").slice(-10)
            : "",
        ].filter((val): val is string => Boolean(val && val.trim()))
      )
    );

    let resetSuccess = false;

    // 1. Try secure Postgres RPC function with each candidate identifier
    for (const ident of candidateIdentifiers) {
      if (resetSuccess) break;
      try {
        const { data: rpcResult, error: rpcError } = await (supabase.rpc as any)(
          "reset_user_password_by_identifier",
          {
            _identifier: ident,
            _new_password: resetPasswordVal,
            _otp: forgotPasswordOtp.trim() || undefined,
          }
        );
        if (!rpcError && rpcResult === true) {
          resetSuccess = true;
          break;
        }
      } catch (rpcErr) {
        console.warn("RPC reset error for identifier:", ident, rpcErr);
      }
    }

    // 2. If user landed from email recovery link or has active session, call Supabase updateUser
    if (!resetSuccess) {
      try {
        const { data: updateData, error: updateErr } = await (supabase.auth as any).updateUser({ password: resetPasswordVal });
        if (!updateErr && updateData?.user) {
          resetSuccess = true;
        } else if (!updateErr) {
          resetSuccess = true;
        } else {
          console.warn("Session update password error:", updateErr);
        }
      } catch (sessionErr) {
        console.warn("Session update password error:", sessionErr);
      }
    }

    setIsLoading(false);

    if (resetSuccess) {
      isResettingPasswordRef.current = false;
      // Per user request: Do NOT keep account logged in directly.
      // Sign out temporary session so they can securely log in with their newly set password.
      try {
        await supabase.auth.signOut();
      } catch (e) {
        console.warn("SignOut error after password reset:", e);
      }
      localStorage.removeItem("screww_custom_user");
      localStorage.removeItem("screww_cached_role");

      // Clean up the hash/query parameters from the recovery link
      try {
        window.history.replaceState({}, document.title, window.location.pathname);
      } catch {}

      toast.success("Password reset successful! Please log in with your new password.", { duration: 6000 });
      setResetPasswordVal("");
      setResetConfirmPasswordVal("");
      setForgotPasswordTargetEmail("");
      setForgotPasswordTargetPhone("");
      setStep("login");
      return;
    }

    // If both failed and user is unauthenticated
    toast.error("Could not reset password. Please verify your OTP or request a new reset link.");
  };



  const fadeVariants = {
    initial: { opacity: 0, x: 20 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -20 },
  };

  return (
    <div className="min-h-screen bg-background flex">
      {/* Left branding panel – building photo from screww/5.png */}
      <div className="hidden lg:flex lg:w-[45%] relative overflow-hidden items-center justify-center p-10" style={{
        backgroundImage: "url('/screww/5.png')",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}>
        {/* Gradient overlay for text readability */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-black/20" />
        <div className="relative z-10 max-w-sm flex flex-col justify-center my-auto">
          <div className="flex items-center gap-3 mb-6">
            <img src="/screww-logo-original.png" alt="SCREWW Logo" className="h-14 w-auto object-contain shrink-0 drop-shadow-md" />
          </div>
          <h1 className="font-display text-3xl font-bold leading-tight text-white mb-2">
            Welcome !
          </h1>
          <p className="text-sm text-white/85 font-medium mb-6 leading-relaxed">
            Sign in to continue your construction journey with SCREWW.
          </p>

          {/* Glass feature card without symbols */}
          <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 p-5 space-y-4 mb-6">
            {[
              { label: "Find Trusted Contractors", sub: "Connect with verified & experienced professionals." },
              { label: "Post Projects for Free", sub: "Get multiple quotes and compare easily." },
              { label: "Track Your Projects", sub: "Manage and track your projects in one place." },
            ].map((item) => (
              <div key={item.label} className="border-b border-white/10 last:border-b-0 pb-3 last:pb-0">
                <p className="text-sm font-bold text-white">{item.label}</p>
                <p className="text-xs text-white/70 mt-0.5">{item.sub}</p>
              </div>
            ))}
          </div>

          {/* Glass "Need an account?" pill without symbols */}
          <div className="rounded-xl bg-white/10 backdrop-blur-md border border-white/20 px-4 py-3 text-sm text-white/90 text-center">
            {step === "login" || step === "forgot-password-input" ? (
              <>
                Need an account?{" "}
                <button onClick={() => setStep("signup-role")} className="text-white font-bold underline hover:text-white/90">
                  Sign up
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button onClick={() => setStep("login")} className="text-white font-bold underline hover:text-white/90">
                  Log in
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Right auth panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className={`w-full ${step === "signup-terms" ? "max-w-2xl" : "max-w-md"} transition-all duration-300`}>
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center justify-center gap-2 mb-8">
            <img src="/screww-logo-original.png" alt="SCREWW Logo" className="h-14 w-auto object-contain shrink-0" />
          </div>

          <AnimatePresence mode="wait">
            {step === "login" && (
              <motion.div key="login" {...fadeVariants} transition={{ duration: 0.2 }}>
                <div className="mb-6">
                  <h2 className="font-display text-2xl font-bold text-foreground">Welcome back</h2>
                  <p className="text-muted-foreground mt-1 text-sm">Sign in to your SCREWW account</p>
                </div>

                {notRegisteredError && (
                  <div className="p-4 mb-5 rounded-xl bg-red-50 border-2 border-red-300 text-red-700 text-xs space-y-2.5 animate-in fade-in">
                    <div className="flex items-center gap-2 font-bold text-sm text-red-700">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                      Account Not Registered
                    </div>
                    <p className="text-red-600/90 leading-relaxed font-medium">
                      {notRegisteredError}
                    </p>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        setNotRegisteredError(null);
                        setStep("signup-role");
                      }}
                      className="w-full font-bold text-xs h-9 bg-red-600 hover:bg-red-700 text-white mt-1 shadow-xs"
                    >
                      Redirect to Sign Up
                    </Button>
                  </div>
                )}

                {passwordError && (
                  <div className="p-4 mb-5 rounded-xl bg-red-50 border-2 border-red-400 text-red-700 text-xs space-y-2.5 animate-in fade-in shadow-xs">
                    <div className="flex items-center gap-2 font-bold text-sm text-red-700">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                      Incorrect Password
                    </div>
                    <p className="text-red-700 font-semibold leading-relaxed">
                      {passwordError}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setPasswordError(null);
                        handleOpenForgotPassword();
                      }}
                      className="w-full font-bold text-xs h-9 border-red-300 text-red-700 hover:bg-red-100 bg-white"
                    >
                      Reset Password via OTP →
                    </Button>
                  </div>
                )}

                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="loginIdentifier">Mobile Number</Label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="loginIdentifier"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        placeholder="Enter 10-digit mobile number"
                        className="pl-10"
                        value={loginIdentifier}
                        onChange={(e) => {
                          setLoginIdentifier(e.target.value.replace(/\D/g, "").slice(0, 10));
                          if (notRegisteredError) setNotRegisteredError(null);
                          if (passwordError) setPasswordError(null);
                        }}
                        required
                        autoFocus
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <Label htmlFor="password">Password</Label>
                      <button 
                        type="button" 
                        onClick={handleOpenForgotPassword}
                        className="text-xs text-primary font-medium hover:underline"
                      >
                        Forgot Password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="password"
                        name="loginPassword"
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••"
                        className="pl-10 pr-10"
                        value={loginPassword}
                        onChange={(e) => {
                          setLoginPassword(e.target.value);
                          if (passwordError) setPasswordError(null);
                        }}
                        autoComplete="current-password"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground transition-colors"
                        tabIndex={-1}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold" size="lg" disabled={isLoading}>
                    {isLoading ? "Signing in..." : "Continue"}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>


                <div className="mt-6 flex items-center justify-center rounded-xl bg-muted/40 p-3 border border-border/50 text-center">
                  <span className="text-xs text-muted-foreground font-medium">Verified & Secure Platform — Trusted by homeowners & professionals</span>
                </div>

                <p className="mt-6 text-center text-sm text-muted-foreground">
                  New user?{" "}
                  <button onClick={() => setStep("signup-role")} className="text-primary font-semibold hover:underline">
                    Sign up
                  </button>
                </p>
              </motion.div>
            )}

            {step === "signup-role" && (
              <motion.div key="role" {...fadeVariants} transition={{ duration: 0.2 }}>
                <button onClick={() => setStep("login")} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6">
                  <ArrowLeft className="h-4 w-4" /> Back to login
                </button>
                <div className="mb-8">
                  <h2 className="font-display text-2xl font-bold text-foreground">Join SCREWW</h2>
                  <p className="text-muted-foreground mt-1">How would you like to use the platform?</p>
                </div>

                <div className="space-y-3">
                  <button
                    onClick={() => { setSelectedRole("homeowner"); setSignupSubStep(0); setStep("signup-form"); }}
                    className="w-full p-4 rounded-xl border-2 border-border hover:border-primary hover:bg-primary/5 transition-all text-left group"
                  >
                    <div>
                      <p className="font-display font-bold text-foreground text-base">I want to build my home</p>
                      <p className="text-xs text-muted-foreground mt-0.5">Find trusted contractors, compare estimates & track project</p>
                    </div>
                  </button>

                  <button
                    onClick={() => { setSelectedRole("contractor"); setOccupation(""); setSignupSubStep(0); setStep("signup-form"); }}
                    className="w-full p-4 rounded-xl border-2 border-border hover:border-primary hover:bg-primary/5 transition-all text-left group"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-display font-bold text-foreground text-base">Contractor</p>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        Builders, electricians, plumbers, carpenters, painters, masons, fabricators, interior designers, planners & all specialized construction trade professionals should click this option to sign up, receive client leads, showcase projects & grow your brand.
                      </p>
                      <div className="mt-3 p-2.5 rounded-lg bg-gray-100 border border-gray-200 text-xs text-gray-700 flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 text-gray-500 shrink-0 mt-0.5" />
                        <div className="leading-relaxed">
                          <span className="font-bold text-gray-900">Note: </span>
                          <span>Only contractors with their own dedicated work teams are allowed to sign up. Individual workers are not eligible for onboarding at this stage.</span>
                        </div>
                      </div>
                    </div>
                  </button>
                </div>

              </motion.div>
            )}

            {step === "signup-form" && (
              <motion.div key="form" {...fadeVariants} transition={{ duration: 0.2 }}>
                <button 
                  onClick={() => setStep("signup-role")} 
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6"
                >
                  <ArrowLeft className="h-4 w-4" /> Change role
                </button>
                <div className="mb-6">
                  <div className="flex items-center gap-2 mb-2">
                    {selectedRole === "homeowner" ? (
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Homeowner Account</span>
                    ) : occupation === "Interior Designer" ? (
                      <span className="text-xs font-semibold uppercase tracking-wider text-purple-700">Interior Designer Account</span>
                    ) : occupation === "Planner" || occupation === "Project Planner" || occupation === "Architect" ? (
                      <span className="text-xs font-semibold uppercase tracking-wider text-blue-700">Planner Account</span>
                    ) : (
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Contractor Account</span>
                    )}
                  </div>
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    {occupation === "Interior Designer"
                      ? "Create your Interior Designer Account"
                      : occupation === "Planner" || occupation === "Project Planner" || occupation === "Architect"
                      ? "Create your Planner Account"
                      : selectedRole === "contractor"
                      ? "Create your Contractor Account"
                      : "Create your Account"}
                  </h2>
                </div>

                {selectedRole === "contractor" && (
                  <div className="mb-5 p-3 rounded-xl bg-gray-100 border border-gray-200 text-gray-700 text-xs flex items-start gap-2.5 shadow-xs">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-gray-500 mt-0.5" />
                    <div className="leading-relaxed">
                      <span className="font-bold text-gray-900">Note: </span>
                      <span>Only contractors with their own dedicated work teams are allowed to sign up. Individual workers are not eligible for onboarding at this stage.</span>
                    </div>
                  </div>
                )}

                <form onSubmit={handleCheckAndProceedToTerms} className="space-y-4">
                  {accountExistsError && (
                    <div className="p-4 rounded-xl bg-red-50 border-2 border-red-300 text-red-700 text-xs space-y-2.5 animate-in fade-in shadow-xs">
                      <div className="flex items-center gap-2 font-bold text-sm text-red-700">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                        {signupMethod === "phone" ? "Mobile Number Already Registered" : "Email Address Already Registered"}
                      </div>
                      <p className="text-red-700 leading-relaxed font-semibold">
                        An account with this {signupMethod === "phone" ? "mobile number" : "email address"} already exists. Please log in.
                      </p>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => { 
                          setAccountExistsError(false); 
                          setLoginIdentifier(signupMethod === "phone" ? signupPhone : email);
                          setStep("login"); 
                        }}
                        className="w-full font-bold text-xs h-9 bg-red-600 hover:bg-red-700 text-white mt-1 shadow-xs"
                      >
                        Click here to Log In
                      </Button>
                    </div>
                  )}

                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="fullName">Full Name <span className="text-red-500 font-bold">*</span></Label>
                      <div className="relative">
                        <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input id="fullName" placeholder="Your full name" className="pl-10" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="signupPhone">Mobile Number <span className="text-red-500 font-bold">*</span></Label>
                      <div className="flex gap-2">
                        <span className="h-10 px-3 bg-muted rounded-md flex items-center text-sm font-semibold text-gray-600 border border-input">+91</span>
                        <div className="relative flex-1">
                          <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="signupPhone"
                            type="tel"
                            placeholder="Enter 10-digit mobile number"
                            className="pl-10"
                            value={signupPhone}
                            onChange={(e) => {
                              setSignupPhone(e.target.value.replace(/\D/g, "").slice(0, 10));
                              setAccountExistsError(false);
                            }}
                            maxLength={10}
                            required
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-muted-foreground">We'll send a 6-digit verification code via SMS to this mobile number.</p>
                    </div>
                  </div>

                  {/* Terms and Conditions Acceptance Prompt with Underlined Clickable Link */}
                  <div className="flex items-center gap-2.5 pt-1.5 pb-1">
                    <Checkbox
                      id="termsCheckbox"
                      checked={acceptedTermsOnForm}
                      onCheckedChange={(val) => setAcceptedTermsOnForm(Boolean(val))}
                      className="border-gray-400 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                    />
                    <label
                      htmlFor="termsCheckbox"
                      className="text-xs text-gray-700 select-none cursor-pointer leading-snug"
                    >
                      I accept the{" "}
                      <a
                        href="/terms"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="font-bold text-gray-950 underline underline-offset-4 decoration-2 decoration-primary hover:text-primary transition-colors cursor-pointer inline"
                        title="Open Terms and Conditions in a new page"
                      >
                        Terms and Conditions
                      </a>{" "}
                      &{" "}
                      <a
                        href="/privacy"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="font-bold text-gray-950 underline underline-offset-4 decoration-2 decoration-primary hover:text-primary transition-colors cursor-pointer inline"
                        title="Open Privacy Policy in a new page (DPDP Act, 2023)"
                      >
                        Privacy Policy
                      </a>
                    </label>
                  </div>

                  <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold shadow-md shadow-primary/25" size="lg" disabled={isLoading}>
                    {isLoading ? (
                      "Checking account..."
                    ) : (
                      <>
                        Continue & Verify Account <ArrowRight className="ml-2 h-4 w-4" />
                      </>
                    )}
                  </Button>

                  <p className="mt-3 text-center text-[11px] text-muted-foreground leading-relaxed">
                    Protected under India&apos;s Digital Personal Data Protection (DPDP) Act, 2023. By signing up, you agree to our{" "}
                    <a
                      href="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-primary underline underline-offset-2 hover:text-primary/80 transition-colors inline"
                    >
                      Privacy Policy
                    </a>{" "}
                    and{" "}
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-primary underline underline-offset-2 hover:text-primary/80 transition-colors inline"
                    >
                      Terms of Service
                    </a>.
                  </p>
                </form>

                <div className="mt-6 flex items-center gap-3 rounded-lg bg-muted/50 p-3">
                  <Shield className="h-5 w-5 text-primary" />
                  <span className="text-xs text-muted-foreground">Your data is encrypted and verified by our auditing team</span>
                </div>
              </motion.div>
            )}

            {step === "signup-terms" && (
              <motion.div key="signup-terms" {...fadeVariants} transition={{ duration: 0.2 }}>
                <SignupTermsView
                  onAccept={handleAcceptTermsAndSendOtp}
                  onBack={() => setStep("signup-form")}
                  isLoading={isLoading}
                  selectedRole={selectedRole}
                />
              </motion.div>
            )}

            {step === "otp-verify" && (
              <motion.div key="otp-verify" {...fadeVariants} transition={{ duration: 0.2 }}>
                <button 
                  onClick={() => setStep("signup-form")} 
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6 hover:underline"
                >
                  <ArrowLeft className="h-4 w-4" /> Back to signup
                </button>
                <div className="mb-6">
                  <div className="flex items-center gap-2 mb-2">
                    {signupMethod === "phone" ? (
                      <>
                        <Phone className="h-5 w-5 text-accent animate-pulse" />
                        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Mobile SMS Verification
                        </span>
                      </>
                    ) : (
                      <>
                        <Mail className="h-5 w-5 text-accent animate-pulse" />
                        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Email Verification
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    {signupMethod === "phone" ? "Check your Mobile Phone" : "Check your Email Inbox"}
                  </h2>
                  <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                    We've sent a 6-digit verification code {signupMethod === "phone" ? "via SMS to " : "to "}
                    <span className="font-semibold text-foreground">
                      {signupMethod === "phone" ? `+91 ${signupPhone}` : email}
                    </span>.{" "}
                    Please enter it below.
                  </p>
                </div>



                <form onSubmit={handleVerifyOtp} className="space-y-6">
                  <div className="space-y-2">
                    <Label className="text-center block text-sm font-semibold">Enter 6-Digit Code</Label>
                    <div 
                      className="flex justify-between gap-2 max-w-xs mx-auto my-4"
                      onPaste={(e) => {
                        e.preventDefault();
                        const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
                        if (pasted) {
                          const newOtp = ["", "", "", "", "", ""];
                          for (let i = 0; i < pasted.length; i++) {
                            newOtp[i] = pasted[i];
                          }
                          setEnteredOtp(newOtp);
                          setOtpError("");
                          const nextIdx = Math.min(pasted.length, 5);
                          document.getElementById(`otp-input-${nextIdx}`)?.focus();
                        }
                      }}
                    >
                      {enteredOtp.map((digit, idx) => (
                        <input
                          key={idx}
                          id={`otp-input-${idx}`}
                          type="text"
                          inputMode="numeric"
                          autoComplete={idx === 0 ? "one-time-code" : "off"}
                          pattern="\d*"
                          value={digit}
                          onPaste={(e) => {
                            e.preventDefault();
                            const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
                            if (pasted) {
                              const newOtp = [...enteredOtp];
                              for (let i = 0; i < pasted.length; i++) {
                                if (idx + i < 6) newOtp[idx + i] = pasted[i];
                              }
                              setEnteredOtp(newOtp);
                              setOtpError("");
                              const nextIdx = Math.min(idx + pasted.length, 5);
                              document.getElementById(`otp-input-${nextIdx}`)?.focus();
                            }
                          }}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, "");
                            if (val.length > 1) {
                              // Handles multi-digit keyboard autofill or paste
                              const digits = val.slice(0, 6).split("");
                              const newOtp = [...enteredOtp];
                              digits.forEach((d, i) => {
                                if (idx + i < 6) newOtp[idx + i] = d;
                              });
                              setEnteredOtp(newOtp);
                              setOtpError("");
                              const nextIdx = Math.min(idx + digits.length, 5);
                              document.getElementById(`otp-input-${nextIdx}`)?.focus();
                              return;
                            }

                            const newOtp = [...enteredOtp];
                            newOtp[idx] = val;
                            setEnteredOtp(newOtp);
                            setOtpError("");
                            
                            // Auto-focus next input
                            if (val && idx < 5) {
                              const nextInput = document.getElementById(`otp-input-${idx + 1}`);
                              nextInput?.focus();
                            }
                          }}
                          onKeyDown={(e) => {
                            // Backspace focuses previous
                            if (e.key === "Backspace" && !enteredOtp[idx] && idx > 0) {
                              const prevInput = document.getElementById(`otp-input-${idx - 1}`);
                              prevInput?.focus();
                            }
                          }}
                          className="w-12 h-14 text-center text-xl font-bold rounded-xl border-2 border-border focus:border-primary focus:ring-2 focus:ring-primary/20 bg-background text-foreground transition-all outline-none"
                        />
                      ))}
                    </div>
                    {otpError && (
                      <p className="text-destructive text-center text-xs font-semibold mt-2 animate-in fade-in duration-200">
                        {otpError}
                      </p>
                    )}
                  </div>

                  <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold shadow-md shadow-primary/25" size="lg" disabled={isLoading}>
                    {isLoading
                      ? "Verifying..."
                      : signupMethod === "phone"
                      ? "Verify Mobile & Set Password"
                      : "Verify Email & Set Password"}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>

                <div className="mt-6 text-center text-sm">
                  {otpTimer > 0 ? (
                    <p className="text-muted-foreground">
                      Resend code in <span className="font-semibold text-foreground">{otpTimer}s</span>
                    </p>
                  ) : (
                    <button 
                      onClick={handleResendOtp}
                      type="button"
                      className="text-primary font-semibold hover:underline"
                    >
                      Resend Verification Code
                    </button>
                  )}
                </div>

                <div className="mt-4 flex items-center gap-2 rounded-lg bg-muted/50 p-3">
                  {signupMethod === "phone" ? (
                    <>
                      <Phone className="h-4 w-4 text-primary shrink-0" />
                      <span className="text-xs text-muted-foreground">Verification SMS delivers to your phone in a few seconds.</span>
                    </>
                  ) : (
                    <>
                      <Mail className="h-4 w-4 text-primary shrink-0" />
                      <span className="text-xs text-muted-foreground">Verification code delivers to your email inbox in a few seconds.</span>
                    </>
                  )}
                </div>
              </motion.div>
            )}

            {step === "signup-password" && (
              <motion.div key="signup-password" {...fadeVariants} transition={{ duration: 0.2 }}>
                <button 
                  type="button"
                  onClick={() => setStep("otp-verify")} 
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6 hover:underline"
                >
                  <ArrowLeft className="h-4 w-4" /> Back to OTP verification
                </button>

                <div className="mb-6">
                  <div className="flex items-center gap-2 mb-2">
                    <Lock className="h-5 w-5 text-accent" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Final Step • Account Security
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    Set Your Password
                  </h2>
                  <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                    Your {signupMethod === "phone" ? "mobile number" : "email address"} is verified! Now create a secure password to complete your account registration.
                  </p>
                </div>

                {/* Account Identity Card */}
                <div className="mb-6 p-4 rounded-xl bg-primary/5 border border-primary/15 flex items-center justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-foreground">{fullName}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {signupMethod === "phone" ? `+91 ${signupPhone}` : email} • <span className="capitalize font-medium text-foreground">{selectedRole}</span>
                    </p>
                  </div>
                  <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                    <User className="h-5 w-5 text-primary" />
                  </div>
                </div>

                <form onSubmit={handleCompleteSignupWithPassword} className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="signupPassword">Password <span className="text-red-500 font-bold">*</span></Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="signupPassword"
                        name="signupPassword"
                        type={showSignupPassword ? "text" : "password"}
                        placeholder="Min 8 chars, upper, lower & number/symbol"
                        className="pl-10 pr-10"
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignupPassword(!showSignupPassword)}
                        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground transition-colors"
                        tabIndex={-1}
                        aria-label={showSignupPassword ? "Hide password" : "Show password"}
                      >
                        {showSignupPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <PasswordStrengthMeter password={signupPassword} />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">Confirm Password <span className="text-red-500 font-bold">*</span></Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="confirmPassword"
                        name="signupConfirmPassword"
                        type={showConfirmPassword ? "text" : "password"}
                        placeholder="Re-enter your password"
                        className={`pl-10 pr-10 ${signupConfirmPassword && signupPassword !== signupConfirmPassword ? 'border-destructive focus-visible:ring-destructive' : signupConfirmPassword && signupPassword === signupConfirmPassword ? 'border-green-500 focus-visible:ring-green-500' : ''}`}
                        value={signupConfirmPassword}
                        onChange={(e) => setSignupConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground transition-colors"
                        tabIndex={-1}
                        aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                      >
                        {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {signupConfirmPassword && signupPassword !== signupConfirmPassword && (
                      <p className="text-xs text-destructive font-medium flex items-center gap-1">
                        <span>✕</span> Passwords do not match
                      </p>
                    )}
                    {signupConfirmPassword && signupPassword === signupConfirmPassword && (
                      <p className="text-xs text-green-600 font-medium">
                        ✓ Passwords match
                      </p>
                    )}
                  </div>

                  <Button 
                    type="submit" 
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold shadow-md shadow-primary/25 mt-2" 
                    size="lg" 
                    disabled={isLoading}
                  >
                    {isLoading ? "Creating Account..." : "Complete Registration & Sign Up"}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>

                  <p className="mt-3 text-center text-[11px] text-muted-foreground leading-relaxed">
                    By completing registration, you consent to our{" "}
                    <a
                      href="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-primary underline underline-offset-2 hover:text-primary/80 transition-colors inline"
                    >
                      Privacy Policy
                    </a>{" "}
                    and agree to our{" "}
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-primary underline underline-offset-2 hover:text-primary/80 transition-colors inline"
                    >
                      Terms of Service
                    </a>. Your personal data is strictly protected under the DPDP Act.
                  </p>
                </form>

                <div className="mt-6 flex items-center gap-3 rounded-lg bg-muted/50 p-3">
                  <ShieldCheck className="h-5 w-5 text-primary shrink-0" />
                  <span className="text-xs text-muted-foreground">
                    Your password will be securely encrypted. By signing up, you agree to our{" "}
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-foreground underline underline-offset-2 hover:text-primary transition-colors cursor-pointer inline"
                      title="Open Terms and Conditions in a new page"
                    >
                      Terms and Conditions
                    </a>{" "}
                    &{" "}
                    <a
                      href="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-foreground underline underline-offset-2 hover:text-primary transition-colors cursor-pointer inline"
                      title="Open Privacy Policy in a new page"
                    >
                      Privacy Policy
                    </a>.
                  </span>
                </div>
              </motion.div>
            )}

            {step === "forgot-password-input" && (
              <motion.div key="forgot-input" {...fadeVariants} transition={{ duration: 0.2 }}>
                <button onClick={() => setStep("login")} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6">
                  <ArrowLeft className="h-4 w-4" /> Back to login
                </button>
                <div className="mb-6">
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    Forgot Password
                  </h2>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Enter your registered 10-digit mobile number to receive a verification OTP
                  </p>
                </div>

                {forgotPasswordError && (
                  <div className="p-4 mb-5 rounded-xl bg-red-50 border-2 border-red-300 text-red-700 text-xs space-y-2.5 animate-in fade-in">
                    <div className="flex items-center gap-2 font-bold text-sm text-red-700">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                      Account Not Registered
                    </div>
                    <p className="text-red-600/90 leading-relaxed font-medium">
                      {forgotPasswordError}
                    </p>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        setForgotPasswordError(null);
                        setStep("signup-role");
                      }}
                      className="w-full font-bold text-xs h-9 bg-red-600 hover:bg-red-700 text-white mt-1 shadow-xs"
                    >
                      Redirect to Sign Up
                    </Button>
                  </div>
                )}

                <form onSubmit={handleSendForgotPasswordOtp} className="space-y-4">
                  {forgotPasswordMethod === "phone" ? (
                    <div className="space-y-2">
                      <Label htmlFor="forgotPhone">Registered Mobile Number</Label>
                      <div className="flex gap-2">
                        <span className="h-10 px-3 bg-muted rounded-md flex items-center text-sm font-semibold text-gray-600 border border-input">+91</span>
                        <div className="relative flex-1">
                          <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input 
                            id="forgotPhone"
                            type="tel" 
                            placeholder="9876543210" 
                            className="pl-10" 
                            value={forgotPasswordIdentifier} 
                            onChange={(e) => {
                              setForgotPasswordIdentifier(e.target.value.replace(/\D/g, "").slice(0, 10));
                              if (forgotPasswordError) setForgotPasswordError(null);
                            }} 
                            required 
                            autoFocus
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Label htmlFor="forgotEmail">Registered Email Address</Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input 
                          id="forgotEmail"
                          type="email" 
                          placeholder="you@example.com" 
                          className="pl-10" 
                          value={forgotPasswordIdentifier} 
                          onChange={(e) => {
                            setForgotPasswordIdentifier(e.target.value);
                            if (forgotPasswordError) setForgotPasswordError(null);
                          }} 
                          required 
                          autoFocus
                        />
                      </div>
                    </div>
                  )}

                  <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold" size="lg" disabled={isLoading || (forgotPasswordMethod === "phone" && forgotPasswordIdentifier.length !== 10)}>
                    {isLoading ? "Checking account..." : "Send Verification OTP"}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>
              </motion.div>
            )}

            {step === "forgot-password-otp" && (
              <motion.div key="forgot-otp" {...fadeVariants} transition={{ duration: 0.2 }}>
                <button onClick={() => setStep("forgot-password-input")} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6">
                  <ArrowLeft className="h-4 w-4" /> Back
                </button>
                <div className="mb-6">
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    Enter Verification OTP
                  </h2>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Enter the 6-digit OTP code to verify your account
                  </p>
                </div>



                <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-800 flex items-center justify-between mb-4">
                  <span>Reset OTP for <strong>{forgotPasswordTargetPhone ? `+91 ${forgotPasswordTargetPhone}` : forgotPasswordTargetEmail}</strong></span>
                  <button
                    type="button"
                    onClick={() => { setStep("forgot-password-input"); setForgotPasswordOtp(""); }}
                    className="text-blue-600 underline font-semibold ml-2"
                  >
                    Change
                  </button>
                </div>

                <form onSubmit={handleVerifyForgotPasswordOtp} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="forgotPasswordOtp">Enter 6-Digit OTP</Label>
                    <div className="relative">
                      <KeyRound className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="forgotPasswordOtp"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="123456"
                        className="pl-10 tracking-widest text-center font-bold text-lg"
                        value={forgotPasswordOtp}
                        onChange={(e) => setForgotPasswordOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        onPaste={(e) => {
                          e.preventDefault();
                          const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
                          if (pasted) setForgotPasswordOtp(pasted);
                        }}
                        required
                        autoFocus
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    {forgotPasswordTimer > 0 ? (
                      <span>Resend in {forgotPasswordTimer}s</span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSendForgotPasswordOtp}
                        disabled={isLoading}
                        className="text-primary font-bold hover:underline"
                      >
                        Resend OTP
                      </button>
                    )}
                  </div>

                  <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold" size="lg" disabled={forgotPasswordOtp.length < 4}>
                    Verify OTP & Proceed
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>
              </motion.div>
            )}

            {step === "reset-password" && (
              <motion.div key="reset" {...fadeVariants} transition={{ duration: 0.2 }}>
                <button onClick={() => setStep("login")} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6">
                  <ArrowLeft className="h-4 w-4" /> Back to login
                </button>
                <div className="mb-6">
                  <h2 className="font-display text-2xl font-bold text-foreground">Set New Password</h2>
                  <p className="text-muted-foreground mt-1 text-sm">Please enter and confirm your new password</p>
                </div>
                <form onSubmit={handleUpdatePassword} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="newPassword">New Password</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="newPassword"
                        name="newPassword"
                        type="password"
                        placeholder="Min 8 chars, upper, lower & number"
                        className="pl-10"
                        value={resetPasswordVal}
                        onChange={(e) => setResetPasswordVal(e.target.value)}
                        autoComplete="new-password"
                        required
                        autoFocus
                      />
                    </div>
                    <PasswordStrengthMeter password={resetPasswordVal} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirmNewPassword">Confirm Password</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="confirmNewPassword"
                        name="confirmNewPassword"
                        type={showConfirmPassword ? "text" : "password"}
                        placeholder="Re-enter your new password"
                        className={`pl-10 pr-10 ${resetConfirmPasswordVal && resetPasswordVal !== resetConfirmPasswordVal ? 'border-destructive focus-visible:ring-destructive' : resetConfirmPasswordVal && resetPasswordVal === resetConfirmPasswordVal ? 'border-green-500 focus-visible:ring-green-500' : ''}`}
                        value={resetConfirmPasswordVal}
                        onChange={(e) => setResetConfirmPasswordVal(e.target.value)}
                        autoComplete="new-password"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground transition-colors"
                        tabIndex={-1}
                        aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                      >
                        {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {resetConfirmPasswordVal && resetPasswordVal !== resetConfirmPasswordVal && (
                      <p className="text-xs text-destructive font-medium flex items-center gap-1">
                        <span>✕</span> Passwords do not match
                      </p>
                    )}
                    {resetConfirmPasswordVal && resetPasswordVal === resetConfirmPasswordVal && (
                      <p className="text-xs text-emerald-600 font-medium">
                        Passwords match
                      </p>
                    )}
                  </div>
                  <Button type="submit" className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-semibold" size="lg" disabled={isLoading || (resetConfirmPasswordVal !== "" && resetPasswordVal !== resetConfirmPasswordVal)}>
                    {isLoading ? "Updating..." : "Update Password"}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>
              </motion.div>
            )}

            {step === "pending-approval" && (
              <motion.div key="pending" {...fadeVariants} transition={{ duration: 0.2 }} className="text-center">
                <div className="flex justify-center mb-8">
                  <div className="relative">
                    <div className="h-24 w-24 bg-primary/10 rounded-full flex items-center justify-center">
                      <Clock className="h-10 w-10 text-primary animate-pulse" />
                    </div>
                    <div className="absolute -bottom-1 -right-1 bg-background p-1.5 rounded-full shadow-lg border-2 border-primary/20">
                      <ShieldCheck className="h-5 w-5 text-primary" />
                    </div>
                  </div>
                </div>
                
                <h2 className="font-display text-2xl font-bold text-foreground mb-4">
                  Application Under Review
                </h2>
                
                <div className="space-y-4 mb-10">
                  <p className="text-muted-foreground text-lg leading-relaxed">
                    Thank you, <span className="font-semibold text-foreground italic">{fullName}</span>. Your {selectedRole} application has been received.
                  </p>
                  
                  <div className="p-6 bg-muted/50 border border-border/50 rounded-2xl text-sm text-muted-foreground text-left">
                    <div className="flex items-center gap-2 mb-3 text-foreground font-bold uppercase tracking-wider text-[10px]">
                      <Shield className="h-4 w-4 text-primary" /> Manual Verification Process
                    </div>
                    <ul className="space-y-3">
                      <li className="flex gap-2">
                        <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                        <span>System is validating your Aadhar/Documents</span>
                      </li>
                      <li className="flex gap-2">
                        <Globe className="h-4 w-4 text-primary shrink-0" />
                        <span>Our local team may contact your client references</span>
                      </li>
                      <li className="flex gap-2">
                        <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
                        <span>Once approved, you'll receive a confirmation to access your dashboard</span>
                      </li>
                    </ul>
                  </div>

                  <div className="p-4 bg-primary/5 border border-primary/20 rounded-xl text-sm text-primary-foreground/80 flex items-center gap-3">
                    <Clock className="h-5 w-5 text-primary" />
                    <p className="text-muted-foreground italic text-xs leading-tight">Typical review time: 12-24 hours during business days.</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <Button 
                    onClick={() => setStep("login")} 
                    className="w-full h-14 rounded-xl bg-accent text-accent-foreground font-bold text-lg hover:bg-accent/90 shadow-xl shadow-accent/20"
                  >
                    Return to Home
                    <ArrowRight className="ml-2 h-5 w-5" />
                  </Button>
                </div>
              </motion.div>
            )}

          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

export default Auth;
