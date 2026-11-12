import { useState, useRef, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth, type UserRole } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import {
  Shield,
  Home,
  Lock,
  User,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Globe,
  Eye,
  EyeOff,
  AlertTriangle,
  Phone,
  KeyRound,
} from "lucide-react";
import ScrewwIcon from "@/components/ScrewwIcon";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { trades } from "@/data/seedData";
import PasswordStrengthMeter from "@/components/PasswordStrengthMeter";
import { sendOtp, verifyOtp } from "@/services/otpService";
import {
  checkPhoneAlreadyExists,
  findUserByAnyPhone,
} from "@/services/phoneVerificationService";
import { normalizeCategoryToEnum } from "@/lib/tradeBanners";
import { Checkbox } from "@/components/ui/checkbox";

export type AuthStep =
  | "phone-input"
  | "login"
  | "otp-verify"
  | "signup-password"
  | "forgot-password-input"
  | "forgot-password-otp"
  | "reset-password"
  | "pending-approval";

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
  if (typeof window === "undefined") return "phone-input";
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
  if (mode === "login" || modeStep === "login") {
    return "login";
  }
  // Default landing step: Zomato-style phone number input
  return "phone-input";
};

const Auth = () => {
  const [step, setStep] = useState<AuthStep>(getInitialAuthStep);
  const [selectedRole, setSelectedRole] = useState<SelectedRole>("homeowner");
  const [signupPhone, setSignupPhone] = useState("");
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirmPassword, setSignupConfirmPassword] = useState("");
  const [resetPasswordVal, setResetPasswordVal] = useState("");
  const [resetConfirmPasswordVal, setResetConfirmPasswordVal] = useState("");
  const [fullName, setFullName] = useState("");
  const [occupation, setOccupation] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTermsOnForm, setAcceptedTermsOnForm] = useState(true);
  const [notRegisteredError, setNotRegisteredError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [forgotPasswordError, setForgotPasswordError] = useState<string | null>(null);

  // OTP Verification States
  const [enteredOtp, setEnteredOtp] = useState(["", "", "", "", "", ""]);
  const [otpTimer, setOtpTimer] = useState(60);
  const [otpError, setOtpError] = useState("");
  const [visibleOtp, setVisibleOtp] = useState<string>("");
  const otpExpiryRef = useRef<number>(0);

  const startOtpTimer = (seconds = 60) => {
    otpExpiryRef.current = Date.now() + seconds * 1000;
    setOtpTimer(seconds);
  };

  // Dedicated Forgot Password States (Purely Phone-based)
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

  const isSigningUpRef = useRef(false);
  const isResettingPasswordRef = useRef(getInitialAuthStep() === "reset-password");

  const { signIn, setAuthenticatedUser, authEvent, user, role, loading } = useAuth();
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
    if (step !== "otp-verify") return;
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
      .catch(() => {});

    return () => {
      try {
        ac.abort();
      } catch {}
    };
  }, [step]);

  // WebOTP API for Forgot Password SMS OTP
  useEffect(() => {
    if (step !== "forgot-password-otp") return;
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
      .catch(() => {});

    return () => {
      try {
        ac.abort();
      } catch {}
    };
  }, [step]);

  // Wall-Clock Timer Countdown for Forgot Password OTP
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
    } else if (mode === "login" || modeStep === "login") {
      setStep("login");
    } else if (mode === "signup" || modeStep === "signup") {
      setStep("phone-input");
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

    if (isRecoveryContext) {
      return;
    }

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

  // Handle guest skip action
  const handleSkipToGuest = () => {
    localStorage.setItem("screww_has_skipped_onboarding", "true");
    const redirectParam = searchParams.get("redirect") || searchParams.get("returnUrl");
    if (redirectParam && !redirectParam.includes("auth")) {
      navigate(redirectParam, { replace: true });
    } else {
      navigate("/", { replace: true });
    }
  };

  // Step 1: Send SMS OTP to phone
  const handleSendPhoneOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanPhone = signupPhone.replace(/\D/g, "").slice(-10);
    if (cleanPhone.length !== 10) {
      toast.error("Please enter a valid 10-digit mobile number.");
      return;
    }

    setIsLoading(true);
    setEnteredOtp(["", "", "", "", "", ""]);
    setOtpError("");
    startOtpTimer(60);

    const res = await sendOtp(cleanPhone);
    setIsLoading(false);

    if (!res.success) {
      toast.error(res.message || "Failed to send SMS OTP.");
      return;
    }

    setVisibleOtp(res.otp);
    setStep("otp-verify");
    toast.success(`Verification code sent to +91 ${cleanPhone}. Please check your SMS.`);
  };

  // Step 2: Verify SMS OTP
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const enteredCode = enteredOtp.join("");
    if (enteredCode.length !== 6) {
      setOtpError("Please enter all 6 digits.");
      return;
    }

    setIsLoading(true);
    setOtpError("");

    const cleanPhone = signupPhone.replace(/\D/g, "").slice(-10);
    const verifyRes = verifyOtp(cleanPhone, enteredCode);
    if (!verifyRes.success) {
      setIsLoading(false);
      setOtpError(verifyRes.message);
      toast.error(verifyRes.message);
      return;
    }

    // Check if phone already belongs to an existing user (Zomato instant login)
    try {
      const existing = await checkPhoneAlreadyExists(cleanPhone);
      if (existing.exists && existing.userId) {
        const { data: prof } = await supabase
          .from("profiles")
          .select("id, full_name, email, phone")
          .eq("id", existing.userId)
          .maybeSingle();

        const [{ data: roleRows }, { data: cpData }] = await Promise.all([
          supabase
            .from("user_roles")
            .select("role")
            .eq("user_id", existing.userId),
          supabase
            .from("contractor_profiles")
            .select("id, onboarding_completed")
            .eq("user_id", existing.userId)
            .maybeSingle(),
        ]);

        let resolvedRole: UserRole = "homeowner";
        if (cpData || roleRows?.[0]?.role === "contractor") {
          resolvedRole = "contractor";
        } else if (roleRows?.[0]?.role === "admin") {
          resolvedRole = "admin";
        }
        const authUser = {
          id: existing.userId,
          email: prof?.email || `${cleanPhone}@screww.in`,
          user_metadata: {
            full_name: prof?.full_name,
            phone: cleanPhone,
            role: resolvedRole,
          },
          aud: "authenticated",
          created_at: new Date().toISOString(),
        };

        setAuthenticatedUser(authUser, resolvedRole);
        setIsLoading(false);
        toast.success(`Welcome back, ${prof?.full_name || "User"}!`);

        if (resolvedRole === "contractor") {
          const { data: cp } = await supabase
            .from("contractor_profiles")
            .select("onboarding_completed")
            .eq("user_id", existing.userId)
            .maybeSingle();
          const isCompleted = Boolean(
            cp?.onboarding_completed === true ||
            localStorage.getItem(`screww_onboarding_completed_${existing.userId}`) === "true"
          );
          navigate(isCompleted ? "/dashboard" : "/onboarding");
        } else if (resolvedRole === "admin") {
          navigate("/admin");
        } else {
          const redirectParam = searchParams.get("redirect") || searchParams.get("returnUrl");
          navigate(redirectParam && !redirectParam.includes("auth") ? redirectParam : "/");
        }
        return;
      }
    } catch (checkErr) {
      console.warn("Phone check error in OTP verify:", checkErr);
    }

    // New user -> proceed to complete registration & set password
    setIsLoading(false);
    setSignupPassword("");
    setSignupConfirmPassword("");
    if (!selectedRole) setSelectedRole("homeowner");
    toast.success("Mobile number verified successfully! Please complete your profile.");
    setStep("signup-password");
  };

  // Step 3: Complete registration for new user
  const handleCompleteSignupWithPassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!fullName.trim()) {
      toast.error("Please enter your Full Name *");
      return;
    }

    if (!selectedRole) {
      toast.error("Please select whether you are a Homeowner or Contractor *");
      return;
    }

    if (selectedRole === "contractor" && !occupation) {
      toast.error("Please select your primary trade / occupation *");
      return;
    }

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

    if (!acceptedTermsOnForm) {
      toast.error("Please accept the Terms of Service & Privacy Policy to continue.");
      return;
    }

    isSigningUpRef.current = true;
    setIsLoading(true);

    const cleanPhone = signupPhone.replace(/\D/g, "").slice(-10);
    const authEmail = `${cleanPhone}@screww.in`;
    const normalizedCat = normalizeCategoryToEnum(occupation);
    const metadata: Record<string, string> = {
      full_name: fullName.trim(),
      business_name: fullName.trim(),
      role: selectedRole,
      phone: cleanPhone,
      category: normalizedCat,
      terms_accepted: "true",
      terms_accepted_at: new Date().toISOString(),
    };
    if (selectedRole === "contractor" && occupation) {
      metadata.occupation = occupation;
      metadata.category = normalizedCat;
    }

    // Create user via Supabase signUp
    const { data: authData, error: signUpError } = await (supabase.auth as any).signUp({
      email: authEmail,
      password: signupPassword,
      options: { data: metadata },
    });

    if (signUpError && !signUpError.message?.includes("already registered")) {
      console.warn("Sign up warning:", signUpError);
    }

    const userId = authData?.user?.id || crypto.randomUUID();

    // Upsert profile in profiles table
    await supabase.from("profiles").upsert({
      id: userId,
      full_name: fullName.trim(),
      phone: cleanPhone,
      email: authEmail,
    });

    // Insert user role in user_roles table
    try {
      await supabase.from("user_roles").upsert(
        { user_id: userId, role: selectedRole } as any,
        { onConflict: "user_id,role" }
      );
    } catch (roleErr) {
      console.warn("Role insert error:", roleErr);
    }

    if (selectedRole === "contractor") {
      await supabase.from("contractor_profiles").upsert(
        {
          user_id: userId,
          business_name: fullName.trim(),
          category: normalizedCat as any,
          onboarding_completed: false,
          approval_status: "approved",
          reference_contacts: occupation ? { specialty_title: occupation } : {},
        } as any,
        { onConflict: "user_id" }
      );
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
      navigate("/");
    }
  };

  const handleResendOtp = async () => {
    if (otpTimer > 0) return;
    const cleanPhone = signupPhone.replace(/\D/g, "").slice(-10);
    if (cleanPhone.length !== 10) {
      toast.error("Please enter a valid 10-digit mobile number.");
      return;
    }
    startOtpTimer(60);
    setEnteredOtp(["", "", "", "", "", ""]);
    setOtpError("");
    const res = await sendOtp(cleanPhone);
    if (res.success) {
      setVisibleOtp(res.otp);
      toast.success(`New verification code sent to +91 ${cleanPhone}`);
    } else {
      toast.error(res.message || "Failed to resend OTP.");
    }
  };

  // Password Login Handler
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
    try {
      const foundUser = await findUserByAnyPhone(cleanDigits);
      if (!foundUser || !foundUser.email) {
        setIsLoading(false);
        setNotRegisteredError(
          `No account registered with +91 ${cleanDigits}. Please sign up with phone number.`
        );
        return;
      }
      targetEmail = foundUser.email;
    } catch (err) {
      console.error("Error checking registered mobile:", err);
    }

    const { error, role: resolvedRole } = await signIn(targetEmail, loginPassword);
    setIsLoading(false);
    if (error) {
      if (
        error.message?.includes("Invalid login credentials") ||
        (error as any).code === "invalid_credentials"
      ) {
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
    const digits = (loginIdentifier || signupPhone).replace(/\D/g, "").slice(-10);
    setForgotPasswordIdentifier(digits);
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

    const cleanDigits = forgotPasswordIdentifier.replace(/\D/g, "").slice(-10);
    if (cleanDigits.length !== 10) {
      setIsLoading(false);
      toast.error("Please enter a valid 10-digit mobile number.");
      return;
    }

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
        setForgotPasswordError(
          `No account registered with +91 ${cleanDigits}. Please sign up to create your SCREWW account.`
        );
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
      toast.success("OTP sent to your phone! Please check your SMS.");
    } else {
      toast.error(res.message || "Failed to send OTP.");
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
    } catch (rpcErr) {}

    toast.success("OTP verified! Please set your new password.");
    setResetPasswordVal("");
    setResetConfirmPasswordVal("");
    setStep("reset-password");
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

    if (!resetSuccess) {
      try {
        const { data: updateData, error: updateErr } = await (supabase.auth as any).updateUser({
          password: resetPasswordVal,
        });
        if (!updateErr && updateData?.user) {
          resetSuccess = true;
        } else if (!updateErr) {
          resetSuccess = true;
        }
      } catch (sessionErr) {
        console.warn("Session update password error:", sessionErr);
      }
    }

    setIsLoading(false);

    if (resetSuccess) {
      isResettingPasswordRef.current = false;
      try {
        await supabase.auth.signOut();
      } catch (e) {}
      localStorage.removeItem("screww_custom_user");
      localStorage.removeItem("screww_cached_role");

      try {
        window.history.replaceState({}, document.title, window.location.pathname);
      } catch {}

      toast.success("Password reset successful! Please log in with your new password.", {
        duration: 6000,
      });
      setResetPasswordVal("");
      setResetConfirmPasswordVal("");
      setForgotPasswordTargetEmail("");
      setForgotPasswordTargetPhone("");
      setStep("login");
      return;
    }

    toast.error("Could not reset password. Please verify your OTP or try again.");
  };

  const fadeVariants = {
    initial: { opacity: 0, x: 20 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -20 },
  };

  return (
    <div className="min-h-screen bg-background flex relative">
      {/* Top Right "Skip" Button for Guest Browsing (Available across all auth screens) */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-8 z-30">
        <button
          type="button"
          onClick={handleSkipToGuest}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-all border border-border/40 hover:border-border cursor-pointer shadow-2xs backdrop-blur-xs"
        >
          <span>Skip</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Left branding panel – building photo from screww/5.png */}
      <div
        className="hidden lg:flex lg:w-[45%] relative overflow-hidden items-center justify-center p-10"
        style={{
          backgroundImage: "url('/screww/5.png')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/25" />
        <div className="relative z-10 max-w-sm flex flex-col justify-center my-auto">
          <div className="flex items-center gap-3 mb-6">
            <img
              src="/screww-logo-original.png"
              alt="SCREWW Logo"
              className="h-14 w-auto object-contain shrink-0 drop-shadow-md"
            />
          </div>
          <h1 className="font-display text-3xl font-bold leading-tight text-white mb-2">
            Welcome to SCREWW
          </h1>
          <p className="text-sm text-white/85 font-medium mb-6 leading-relaxed">
            India's construction & renovation network. Join homeowners and verified trade professionals across the country.
          </p>

          {/* Glass feature card */}
          <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 p-5 space-y-4 mb-6">
            {[
              {
                label: "Find Trusted Contractors",
                sub: "Connect with verified & experienced professionals.",
              },
              {
                label: "Post Projects for Free",
                sub: "Get multiple competitive quotes & compare easily.",
              },
              {
                label: "Track Your Projects",
                sub: "Manage briefs, updates, and portfolios in one place.",
              },
            ].map((item) => (
              <div key={item.label} className="border-b border-white/10 last:border-b-0 pb-3 last:pb-0">
                <p className="text-sm font-bold text-white">{item.label}</p>
                <p className="text-xs text-white/70 mt-0.5">{item.sub}</p>
              </div>
            ))}
          </div>

          {/* Glass toggle pill */}
          <div className="rounded-xl bg-white/10 backdrop-blur-md border border-white/20 px-4 py-3 text-sm text-white/90 text-center">
            {step === "login" ? (
              <>
                New to SCREWW?{" "}
                <button
                  type="button"
                  onClick={() => setStep("phone-input")}
                  className="text-white font-bold underline hover:text-white/90 cursor-pointer"
                >
                  Sign up with phone
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => setStep("login")}
                  className="text-white font-bold underline hover:text-white/90 cursor-pointer"
                >
                  Log in with password
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Right auth panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md transition-all duration-300">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center justify-center gap-2 mb-6">
            <img
              src="/screww-logo-original.png"
              alt="SCREWW Logo"
              className="h-14 w-auto object-contain shrink-0"
            />
          </div>

          <AnimatePresence mode="wait">
            {/* ───────────────────────────────────────────────────────────── */}
            {/* STEP 1: PHONE INPUT (ZOMATO-STYLE DEFAULT ONBOARDING SCREEN) */}
            {/* ───────────────────────────────────────────────────────────── */}
            {step === "phone-input" && (
              <motion.div key="phone-input" {...fadeVariants} transition={{ duration: 0.2 }}>
                <div className="text-center mb-6">
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                    India's Construction & Renovation Network
                  </h2>
                  <p className="text-xs sm:text-sm text-muted-foreground mt-2 max-w-sm mx-auto leading-relaxed">
                    Connect with verified contractors, compare estimates, post requirements & track your project.
                  </p>
                </div>

                <form onSubmit={handleSendPhoneOtp} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="signupPhone" className="text-xs font-semibold text-foreground">
                      Enter Mobile Number
                    </Label>
                    <div className="flex gap-2">
                      <div className="h-11 px-3 bg-muted/60 rounded-xl flex items-center justify-center gap-1.5 border border-input text-xs font-bold text-foreground shrink-0 select-none">
                        <span className="text-sm">🇮🇳</span>
                        <span>+91</span>
                      </div>
                      <div className="relative flex-1">
                        <Phone className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="signupPhone"
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          placeholder="10-digit mobile number"
                          className="pl-10 h-11 text-base font-medium rounded-xl focus-visible:ring-primary"
                          value={signupPhone}
                          onChange={(e) => {
                            setSignupPhone(e.target.value.replace(/\D/g, "").slice(0, 10));
                          }}
                          autoFocus
                          required
                        />
                      </div>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-bold h-11 rounded-xl shadow-xs text-sm cursor-pointer"
                    disabled={isLoading || signupPhone.replace(/\D/g, "").length !== 10}
                  >
                    {isLoading ? "Sending OTP..." : "Continue"}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>

                  {/* Below phone input: "Already a user? Log in with password" */}
                  <div className="pt-3 text-center border-t border-border/60">
                    <p className="text-sm text-muted-foreground">
                      Already a user?{" "}
                      <button
                        type="button"
                        onClick={() => {
                          if (signupPhone) setLoginIdentifier(signupPhone);
                          setStep("login");
                        }}
                        className="font-bold text-primary hover:underline cursor-pointer"
                      >
                        Log in with password
                      </button>
                    </p>
                  </div>

                  {/* DPDP Compliance and Terms Notice */}
                  <div className="pt-2 text-center text-[11px] text-muted-foreground leading-relaxed">
                    By continuing, you agree to SCREWW's{" "}
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-foreground underline hover:text-primary"
                    >
                      Terms of Service
                    </a>{" "}
                    &{" "}
                    <a
                      href="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-foreground underline hover:text-primary"
                    >
                      Privacy Policy
                    </a>{" "}
                    under DPDP guidelines.
                  </div>
                </form>
              </motion.div>
            )}

            {/* ───────────────────────────────────────────────────────────── */}
            {/* STEP 2: PASSWORD LOGIN SCREEN */}
            {/* ───────────────────────────────────────────────────────────── */}
            {step === "login" && (
              <motion.div key="login" {...fadeVariants} transition={{ duration: 0.2 }}>
                <div className="mb-6">
                  <h2 className="font-display text-2xl font-bold text-foreground">Welcome back</h2>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Sign in with your mobile number & password
                  </p>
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
                        setSignupPhone(loginIdentifier);
                        setStep("phone-input");
                      }}
                      className="w-full font-bold text-xs h-9 bg-red-600 hover:bg-red-700 text-white mt-1 shadow-xs cursor-pointer"
                    >
                      Sign up with Phone Number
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
                      className="w-full font-bold text-xs h-9 border-red-300 text-red-700 hover:bg-red-100 bg-white cursor-pointer"
                    >
                      Reset Password via OTP →
                    </Button>
                  </div>
                )}

                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="loginIdentifier" className="text-xs font-semibold text-foreground">
                      Mobile Number
                    </Label>
                    <div className="flex gap-2">
                      <div className="h-10 px-3 bg-muted/60 rounded-xl flex items-center justify-center gap-1.5 border border-input text-xs font-bold text-foreground shrink-0 select-none">
                        <span className="text-sm">🇮🇳</span>
                        <span>+91</span>
                      </div>
                      <div className="relative flex-1">
                        <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="loginIdentifier"
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          placeholder="10-digit mobile number"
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
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center">
                      <Label htmlFor="password" className="text-xs font-semibold text-foreground">
                        Password
                      </Label>
                      <button
                        type="button"
                        onClick={handleOpenForgotPassword}
                        className="text-xs text-primary font-medium hover:underline cursor-pointer"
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
                        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                        tabIndex={-1}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold h-11 rounded-xl shadow-xs text-sm cursor-pointer"
                    disabled={isLoading}
                  >
                    {isLoading ? "Signing in..." : "Continue"}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>

                  {/* Below login: "New to SCREWW? Sign up with phone number" */}
                  <div className="pt-3 text-center border-t border-border/60">
                    <p className="text-sm text-muted-foreground">
                      New to SCREWW?{" "}
                      <button
                        type="button"
                        onClick={() => {
                          if (loginIdentifier) setSignupPhone(loginIdentifier);
                          setStep("phone-input");
                        }}
                        className="font-bold text-primary hover:underline cursor-pointer"
                      >
                        Sign up with phone number
                      </button>
                    </p>
                  </div>
                </form>
              </motion.div>
            )}

            {/* ───────────────────────────────────────────────────────────── */}
            {/* STEP 3: OTP VERIFY SCREEN */}
            {/* ───────────────────────────────────────────────────────────── */}
            {step === "otp-verify" && (
              <motion.div key="otp-verify" {...fadeVariants} transition={{ duration: 0.2 }}>
                <button
                  type="button"
                  onClick={() => setStep("phone-input")}
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6 hover:underline cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" /> Back to mobile number
                </button>

                <div className="mb-6">
                  <div className="flex items-center gap-2 mb-2">
                    <Phone className="h-5 w-5 text-primary animate-pulse" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Mobile SMS Verification
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    Verify Mobile Number
                  </h2>
                  <div className="mt-2 p-3 bg-muted/60 border border-border/60 rounded-xl flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      OTP sent to <strong className="text-foreground">+91 {signupPhone}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setStep("phone-input")}
                      className="text-primary font-bold hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                </div>

                <form onSubmit={handleVerifyOtp} className="space-y-6">
                  <div className="space-y-2">
                    <Label className="text-center block text-xs font-semibold text-muted-foreground">
                      Enter 6-Digit Verification Code
                    </Label>
                    <div
                      className="flex justify-between gap-2 max-w-xs mx-auto my-3"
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

                            if (val && idx < 5) {
                              const nextInput = document.getElementById(`otp-input-${idx + 1}`);
                              nextInput?.focus();
                            }
                          }}
                          onKeyDown={(e) => {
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

                  <Button
                    type="submit"
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold h-11 rounded-xl shadow-md text-sm cursor-pointer"
                    disabled={isLoading || enteredOtp.join("").length !== 6}
                  >
                    {isLoading ? "Verifying..." : "Verify Code"}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>

                <div className="mt-6 text-center text-sm">
                  {otpTimer > 0 ? (
                    <p className="text-muted-foreground text-xs">
                      Resend code in <span className="font-semibold text-foreground">{otpTimer}s</span>
                    </p>
                  ) : (
                    <button
                      onClick={handleResendOtp}
                      type="button"
                      className="text-primary font-semibold text-xs hover:underline cursor-pointer"
                    >
                      Resend Verification Code
                    </button>
                  )}
                </div>
              </motion.div>
            )}

            {/* ───────────────────────────────────────────────────────────── */}
            {/* STEP 4: SIGNUP PASSWORD & PROFILE (FOR NEW REGISTERING USERS) */}
            {/* ───────────────────────────────────────────────────────────── */}
            {step === "signup-password" && (
              <motion.div key="signup-password" {...fadeVariants} transition={{ duration: 0.2 }}>
                <div className="mb-6">
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                      Mobile Verified (+91 {signupPhone})
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    Complete Your Profile
                  </h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    Set up your name, role, and password to finish registration.
                  </p>
                </div>

                <form onSubmit={handleCompleteSignupWithPassword} className="space-y-4">
                  {/* Full Name */}
                  <div className="space-y-1.5">
                    <Label htmlFor="fullName" className="text-xs font-semibold text-foreground">
                      Full Name <span className="text-red-500">*</span>
                    </Label>
                    <div className="relative">
                      <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="fullName"
                        placeholder="Your full name or business name"
                        className="pl-10 h-10 text-sm rounded-xl"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        required
                        autoFocus
                      />
                    </div>
                  </div>

                  {/* Account Role */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-foreground">
                      I am joining as <span className="text-red-500">*</span>
                    </Label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedRole("homeowner")}
                        className={`p-3 rounded-xl border-2 text-center transition-all flex items-center justify-center gap-2 cursor-pointer ${
                          selectedRole === "homeowner"
                            ? "border-primary bg-primary/10 text-primary font-bold shadow-2xs"
                            : "border-border text-foreground hover:border-border/80 bg-background"
                        }`}
                      >
                        <Home className="h-4 w-4 shrink-0" />
                        <span className="text-xs font-semibold">Homeowner</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedRole("contractor")}
                        className={`p-3 rounded-xl border-2 text-center transition-all flex items-center justify-center gap-2 cursor-pointer ${
                          selectedRole === "contractor"
                            ? "border-primary bg-primary/10 text-primary font-bold shadow-2xs"
                            : "border-border text-foreground hover:border-border/80 bg-background"
                        }`}
                      >
                        <ScrewwIcon
                          className={`h-4 w-4 shrink-0 ${selectedRole === "contractor" ? "text-primary" : ""}`}
                        />
                        <span className="text-xs font-semibold">Contractor</span>
                      </button>
                    </div>
                  </div>

                  {/* Contractor Trade Dropdown */}
                  {selectedRole === "contractor" && (
                    <div className="space-y-1.5 animate-in fade-in">
                      <Label htmlFor="occupation" className="text-xs font-semibold text-foreground">
                        Primary Trade / Specialization <span className="text-red-500">*</span>
                      </Label>
                      <Select value={occupation} onValueChange={setOccupation}>
                        <SelectTrigger className="h-10 text-sm rounded-xl">
                          <SelectValue placeholder="Select your trade" />
                        </SelectTrigger>
                        <SelectContent className="max-h-56">
                          {trades.map((trade) => (
                            <SelectItem key={trade} value={trade}>
                              {trade}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-[11px] text-muted-foreground leading-tight">
                        Contractors must have their own work team to receive client leads.
                      </p>
                    </div>
                  )}

                  {/* Password */}
                  <div className="space-y-1.5">
                    <Label htmlFor="signupPassword" className="text-xs font-semibold text-foreground">
                      Create Password <span className="text-red-500">*</span>
                    </Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="signupPassword"
                        name="signupPassword"
                        type={showSignupPassword ? "text" : "password"}
                        placeholder="Min 8 chars, uppercase, lowercase & number"
                        className="pl-10 pr-10 h-10 text-sm rounded-xl"
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignupPassword(!showSignupPassword)}
                        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                        tabIndex={-1}
                      >
                        {showSignupPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <PasswordStrengthMeter password={signupPassword} />
                  </div>

                  {/* Confirm Password */}
                  <div className="space-y-1.5">
                    <Label htmlFor="confirmPassword" className="text-xs font-semibold text-foreground">
                      Confirm Password <span className="text-red-500">*</span>
                    </Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="confirmPassword"
                        name="signupConfirmPassword"
                        type={showConfirmPassword ? "text" : "password"}
                        placeholder="Re-enter password"
                        className={`pl-10 pr-10 h-10 text-sm rounded-xl ${
                          signupConfirmPassword && signupPassword !== signupConfirmPassword
                            ? "border-destructive"
                            : signupConfirmPassword && signupPassword === signupConfirmPassword
                            ? "border-emerald-500"
                            : ""
                        }`}
                        value={signupConfirmPassword}
                        onChange={(e) => setSignupConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                        tabIndex={-1}
                      >
                        {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {signupConfirmPassword && signupPassword !== signupConfirmPassword && (
                      <p className="text-[11px] text-destructive font-medium">Passwords do not match.</p>
                    )}
                  </div>

                  {/* Terms & Conditions Checkbox */}
                  <div className="flex items-start gap-2.5 pt-1">
                    <Checkbox
                      id="termsCheckbox"
                      checked={acceptedTermsOnForm}
                      onCheckedChange={(checked) => setAcceptedTermsOnForm(Boolean(checked))}
                      className="mt-0.5 rounded-sm"
                    />
                    <label htmlFor="termsCheckbox" className="text-xs text-muted-foreground leading-snug cursor-pointer select-none">
                      I accept the{" "}
                      <a href="/terms" target="_blank" rel="noopener noreferrer" className="font-semibold text-foreground underline hover:text-primary">
                        Terms of Service
                      </a>{" "}
                      and{" "}
                      <a href="/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold text-foreground underline hover:text-primary">
                        Privacy Policy
                      </a>{" "}
                      under DPDP guidelines.
                    </label>
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-bold h-11 rounded-xl shadow-xs text-sm cursor-pointer mt-2"
                    disabled={isLoading}
                  >
                    {isLoading ? "Creating Account..." : "Complete Registration"}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>
              </motion.div>
            )}

            {/* ───────────────────────────────────────────────────────────── */}
            {/* STEP 5: FORGOT PASSWORD (PHONE-BASED) */}
            {/* ───────────────────────────────────────────────────────────── */}
            {step === "forgot-password-input" && (
              <motion.div key="forgot-input" {...fadeVariants} transition={{ duration: 0.2 }}>
                <button
                  type="button"
                  onClick={() => setStep("login")}
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6 cursor-pointer hover:underline"
                >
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
                        setSignupPhone(forgotPasswordIdentifier);
                        setStep("phone-input");
                      }}
                      className="w-full font-bold text-xs h-9 bg-red-600 hover:bg-red-700 text-white mt-1 shadow-xs cursor-pointer"
                    >
                      Sign up with Phone Number
                    </Button>
                  </div>
                )}

                <form onSubmit={handleSendForgotPasswordOtp} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="forgotPhone">Registered Mobile Number</Label>
                    <div className="flex gap-2">
                      <div className="h-10 px-3 bg-muted/60 rounded-xl flex items-center justify-center gap-1.5 border border-input text-xs font-bold text-foreground shrink-0 select-none">
                        <span className="text-sm">🇮🇳</span>
                        <span>+91</span>
                      </div>
                      <div className="relative flex-1">
                        <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="forgotPhone"
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          placeholder="10-digit mobile number"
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

                  <Button
                    type="submit"
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold h-11 rounded-xl shadow-xs text-sm cursor-pointer"
                    disabled={isLoading || forgotPasswordIdentifier.length !== 10}
                  >
                    {isLoading ? "Checking account..." : "Send Verification OTP"}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>
              </motion.div>
            )}

            {/* ───────────────────────────────────────────────────────────── */}
            {/* STEP 6: FORGOT PASSWORD OTP */}
            {/* ───────────────────────────────────────────────────────────── */}
            {step === "forgot-password-otp" && (
              <motion.div key="forgot-otp" {...fadeVariants} transition={{ duration: 0.2 }}>
                <button
                  type="button"
                  onClick={() => setStep("forgot-password-input")}
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6 cursor-pointer hover:underline"
                >
                  <ArrowLeft className="h-4 w-4" /> Back
                </button>
                <div className="mb-6">
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    Enter Verification OTP
                  </h2>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Enter the 6-digit OTP code sent to +91 {forgotPasswordTargetPhone}
                  </p>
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
                        onChange={(e) =>
                          setForgotPasswordOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                        }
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
                        className="text-primary font-bold hover:underline cursor-pointer"
                      >
                        Resend OTP
                      </button>
                    )}
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold h-11 rounded-xl shadow-xs text-sm cursor-pointer"
                    disabled={forgotPasswordOtp.length < 4}
                  >
                    Verify OTP & Proceed
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>
              </motion.div>
            )}

            {/* ───────────────────────────────────────────────────────────── */}
            {/* STEP 7: RESET PASSWORD */}
            {/* ───────────────────────────────────────────────────────────── */}
            {step === "reset-password" && (
              <motion.div key="reset" {...fadeVariants} transition={{ duration: 0.2 }}>
                <button
                  type="button"
                  onClick={() => setStep("login")}
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6 cursor-pointer hover:underline"
                >
                  <ArrowLeft className="h-4 w-4" /> Back to login
                </button>
                <div className="mb-6">
                  <h2 className="font-display text-2xl font-bold text-foreground">Set New Password</h2>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Please enter and confirm your new password
                  </p>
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
                        className={`pl-10 pr-10 ${
                          resetConfirmPasswordVal && resetPasswordVal !== resetConfirmPasswordVal
                            ? "border-destructive focus-visible:ring-destructive"
                            : resetConfirmPasswordVal && resetPasswordVal === resetConfirmPasswordVal
                            ? "border-emerald-500 focus-visible:ring-emerald-500"
                            : ""
                        }`}
                        value={resetConfirmPasswordVal}
                        onChange={(e) => setResetConfirmPasswordVal(e.target.value)}
                        autoComplete="new-password"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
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
                      <p className="text-xs text-emerald-600 font-medium">✓ Passwords match</p>
                    )}
                  </div>
                  <Button
                    type="submit"
                    className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-semibold h-11 rounded-xl shadow-xs text-sm cursor-pointer"
                    disabled={
                      isLoading ||
                      (resetConfirmPasswordVal !== "" && resetPasswordVal !== resetConfirmPasswordVal)
                    }
                  >
                    {isLoading ? "Updating..." : "Update Password"}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>
              </motion.div>
            )}

            {/* ───────────────────────────────────────────────────────────── */}
            {/* STEP 8: PENDING APPROVAL (CONTRACTORS) */}
            {/* ───────────────────────────────────────────────────────────── */}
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
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    Thank you, <span className="font-semibold text-foreground italic">{fullName}</span>. Your {selectedRole} application has been received.
                  </p>

                  <div className="p-6 bg-muted/50 border border-border/50 rounded-2xl text-sm text-muted-foreground text-left">
                    <div className="flex items-center gap-2 mb-3 text-foreground font-bold uppercase tracking-wider text-[10px]">
                      <Shield className="h-4 w-4 text-primary" /> Manual Verification Process
                    </div>
                    <ul className="space-y-3 text-xs">
                      <li className="flex gap-2">
                        <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                        <span>System is validating your trade details</span>
                      </li>
                      <li className="flex gap-2">
                        <Globe className="h-4 w-4 text-primary shrink-0" />
                        <span>Our team may contact your client references</span>
                      </li>
                      <li className="flex gap-2">
                        <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
                        <span>Once approved, you will receive full access to client leads</span>
                      </li>
                    </ul>
                  </div>
                </div>

                <Button
                  onClick={() => setStep("login")}
                  className="w-full h-11 rounded-xl bg-primary text-primary-foreground font-bold text-sm hover:bg-primary/90 shadow-md cursor-pointer"
                >
                  Return to Sign In
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

export default Auth;
