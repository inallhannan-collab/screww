import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth, type UserRole } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Shield, Home, HardHat, Mail, Lock, User, ArrowRight, ArrowLeft, CheckCircle2, Package, Clock, ShieldCheck, Globe, Eye, EyeOff, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { useEffect } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trades } from "@/data/seedData";
import PasswordStrengthMeter from "@/components/PasswordStrengthMeter";
import { sendOtp, verifyOtp } from "@/services/otpService";
import { Phone, KeyRound } from "lucide-react";
import { normalizeCategoryToEnum } from "@/lib/tradeBanners";

type AuthStep = "login" | "signup-role" | "signup-form" | "forgot-password-input" | "forgot-password-otp" | "reset-password" | "pending-approval" | "otp-verify";
type SelectedRole = UserRole;

export const validatePasswordStrength = (pwd: string): { isValid: boolean; message?: string } => {
  if (!pwd || pwd.length < 6) {
    return { isValid: false, message: "Password must be at least 6 characters long." };
  }
  return { isValid: true };
};

const Auth = () => {
  const [step, setStep] = useState<AuthStep>("login");
  const [selectedRole, setSelectedRole] = useState<SelectedRole>(null);
  const [email, setEmail] = useState("");
  // Signup method: phone or email
  const [signupMethod, setSignupMethod] = useState<"phone" | "email">("phone");
  const [signupPhone, setSignupPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [accountExistsError, setAccountExistsError] = useState(false);
  
  // Email / Phone OTP Verification States
  const [enteredOtp, setEnteredOtp] = useState(["", "", "", "", "", ""]);
  const [otpTimer, setOtpTimer] = useState(60);
  const [otpError, setOtpError] = useState("");

  // Login States: Password (default with phone or email) or OTP
  const [loginMethod, setLoginMethod] = useState<"password" | "otp">("password");
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPhone, setLoginPhone] = useState("");
  const [phoneOtp, setPhoneOtp] = useState("");
  const [isPhoneOtpSent, setIsPhoneOtpSent] = useState(false);
  const [isSendingPhoneOtp, setIsSendingPhoneOtp] = useState(false);
  const [phoneOtpTimer, setPhoneOtpTimer] = useState(60);
  const [visibleOtp, setVisibleOtp] = useState<string>(""); // kept for internal matching, NOT shown on screen

  // Dedicated Forgot Password States
  const [forgotPasswordMethod, setForgotPasswordMethod] = useState<"phone" | "email">("phone");
  const [forgotPasswordIdentifier, setForgotPasswordIdentifier] = useState("");
  const [forgotPasswordOtp, setForgotPasswordOtp] = useState("");
  const [forgotPasswordTargetPhone, setForgotPasswordTargetPhone] = useState("");
  const [forgotPasswordTargetEmail, setForgotPasswordTargetEmail] = useState("");
  const [forgotPasswordTimer, setForgotPasswordTimer] = useState(60);
  
  // Contractor specific fields
  const [occupation, setOccupation] = useState("");
  
  // Wizard state
  const [signupSubStep, setSignupSubStep] = useState(0);

  // Prevents redirect during email OTP verification flow
  const isSigningUpRef = useRef(false);

  const { signIn, signUp, setUserRole, resetPassword, updatePassword, setAuthenticatedUser, authEvent, user, role, loading } = useAuth();
  const navigate = useNavigate();
  
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (step === "otp-verify" && otpTimer > 0) {
      timer = setInterval(() => {
        setOtpTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [step, otpTimer]);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isPhoneOtpSent && phoneOtpTimer > 0) {
      timer = setInterval(() => {
        setPhoneOtpTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [isPhoneOtpSent, phoneOtpTimer]);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (step === "forgot-password-otp" && forgotPasswordTimer > 0) {
      timer = setInterval(() => {
        setForgotPasswordTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [step, forgotPasswordTimer]);

  useEffect(() => {
    // Check mode or step from query parameters
    const searchParams = new URLSearchParams(window.location.search);
    const mode = searchParams.get("mode");
    const modeStep = searchParams.get("step");

    if (mode === "signup" || modeStep === "signup-role" || modeStep === "signup") {
      setStep("signup-role");
    } else if (mode === "login" || modeStep === "login") {
      setStep("login");
    }

    // Check if we just landed from a verification email
    const hash = window.location.hash;
    
    // Some Supabase configurations redirect with type=signup in the fragment or query
    const isVerification = hash.includes("type=signup") || 
                           searchParams.get("type") === "signup" || 
                           hash.includes("type=recovery") || 
                           searchParams.get("type") === "recovery";
    
    if (isVerification) {
      if (hash.includes("type=recovery") || searchParams.get("type") === "recovery") {
        setStep("reset-password");
        toast.info("Please set your new password.");
      } else {
        toast.success("Verification successful! You can now sign in.");
        setStep("login");
      }
    }
  }, []);

  useEffect(() => {
    // If user is already authenticated and not currently resetting password or signing up, redirect to dashboard
    if (user && !loading && !isSigningUpRef.current && step !== "reset-password" && !step.startsWith("forgot-password")) {
      if (role === "contractor") {
        const isCompleted = Boolean(
          user.user_metadata?.onboarding_completed || 
          localStorage.getItem(`screww_onboarding_completed_${user.id}`) === "true"
        );
        navigate(isCompleted ? "/dashboard" : "/onboarding", { replace: true });
      } else if (role === "admin") {
        navigate("/admin", { replace: true });
      } else {
        navigate("/homeowner-dashboard", { replace: true });
      }
    }
  }, [user, role, loading, navigate, step]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    let targetEmail = loginIdentifier.trim();
    if (!targetEmail) {
      setIsLoading(false);
      toast.error("Please enter your mobile number or email.");
      return;
    }

    // If entered value is an email
    if (targetEmail.includes("@")) {
      targetEmail = targetEmail.toLowerCase().trim();
    } else {
      // If entered value is a mobile number
      const cleanDigits = targetEmail.replace(/\D/g, "").slice(-10);
      if (cleanDigits.length !== 10) {
        setIsLoading(false);
        toast.error("Please enter a valid 10-digit mobile number or email address.");
        return;
      }

      // Check profiles for registered user (if accessible)
      try {
        const { data: matchedProfiles } = await supabase
          .from("profiles")
          .select("id, email, phone, full_name")
          .eq("phone", cleanDigits)
          .order("created_at", { ascending: false })
          .limit(1);

        const matchedProfile = matchedProfiles?.[0];
        if (matchedProfile?.email && !matchedProfile.email.endsWith("@screww.in")) {
          targetEmail = matchedProfile.email;
        } else {
          targetEmail = `${cleanDigits}@screww.in`;
        }
      } catch (err) {
        targetEmail = `${cleanDigits}@screww.in`;
      }
    }

    const { error, role: resolvedRole } = await signIn(targetEmail, password);
    setIsLoading(false);
    if (error) {
      if (error.message?.includes("Invalid login credentials") || (error as any).code === "invalid_credentials") {
        toast.error("Incorrect password. Please try again or use Forgot Password.");
      } else if (error.message?.includes("Email not confirmed")) {
        toast.error("Please verify your account first.");
      } else {
        toast.error(error.message || "Failed to sign in. Please check your credentials.");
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
          contractorProfile?.onboarding_completed || 
          authedUser?.user_metadata?.onboarding_completed || 
          localStorage.getItem(`screww_onboarding_completed_${authedUser?.id}`) === "true"
        );

        navigate(isCompleted ? "/dashboard" : "/onboarding");
      } else if (resolvedRole === "admin") {
        navigate("/admin");
      } else {
        navigate("/homeowner-dashboard");
      }
    }
  };

  const handleSendPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDigits = loginPhone.replace(/\D/g, "").slice(-10);
    if (cleanDigits.length !== 10) {
      toast.error("Please enter a valid 10-digit mobile number.");
      return;
    }

    // Check if account exists in database (non-blocking if RLS restricts anon read)
    try {
      await supabase
        .from("profiles")
        .select("id, phone")
        .eq("phone", cleanDigits)
        .maybeSingle();
    } catch (e) {
      // RLS may restrict anon read; proceed to send OTP
    }

    setIsSendingPhoneOtp(true);
    try {
      const res = await sendOtp(cleanDigits);
      if (res.success) {
        setIsPhoneOtpSent(true);
        setVisibleOtp(res.otp);
        setPhoneOtpTimer(60);
        toast.success("OTP sent! Please check your messages.", { duration: 10000 });
      } else {
        toast.error(res.message || "Failed to send OTP.");
      }
    } catch (err: any) {
      console.error("Error sending phone OTP:", err);
      toast.error("Network error while sending OTP.");
    } finally {
      setIsSendingPhoneOtp(false);
    }
  };

  const handleVerifyPhoneLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDigits = loginPhone.replace(/\D/g, "").slice(-10);
    const cleanOtp = phoneOtp.trim();

    if (cleanOtp.length < 4) {
      toast.error("Please enter the verification OTP code.");
      return;
    }

    setIsLoading(true);
    try {
      const result = verifyOtp(cleanDigits, cleanOtp);
      if (!result.success) {
        toast.error(result.message);
        setIsLoading(false);
        return;
      }

      toast.success("Phone verified successfully!");

      // Query profiles table for user with matching phone (ordered by newest)
      const { data: matchedProfiles } = await supabase
        .from("profiles")
        .select("id, full_name, email, phone")
        .eq("phone", cleanDigits)
        .order("created_at", { ascending: false });

      let profileUser = matchedProfiles && matchedProfiles.length > 0 ? matchedProfiles[0] : null;

      if (!profileUser) {
        const newUuid = crypto.randomUUID();
        const newProfile = {
          id: newUuid,
          full_name: `User ${cleanDigits.slice(-4)}`,
          email: `${cleanDigits}@screww.in`,
          phone: cleanDigits,
          updated_at: new Date().toISOString(),
        };
        await supabase.from("profiles").upsert(newProfile);
        profileUser = newProfile;
      }

      // Check across candidate profile IDs matching this phone number for contractor profile
      const candidateIds = matchedProfiles?.map((p) => p.id) || [profileUser.id];
      const { data: contractorProfiles } = await supabase
        .from("contractor_profiles")
        .select("id, user_id, onboarding_completed")
        .in("user_id", candidateIds)
        .limit(1);

      const contractorProfile = contractorProfiles?.[0];
      const isContractorUser = Boolean(contractorProfile);
      if (contractorProfile) {
        const matched = matchedProfiles?.find((p) => p.id === contractorProfile.user_id);
        if (matched) {
          profileUser = matched;
        }
      }

      const resolvedRole: UserRole = isContractorUser ? "contractor" : "homeowner";
      const customUser = {
        id: profileUser.id,
        email: profileUser.email || `${cleanDigits}@screww.in`,
        user_metadata: {
          full_name: profileUser.full_name,
          phone: cleanDigits,
          role: resolvedRole
        },
        aud: "authenticated",
        created_at: new Date().toISOString()
      };
      setAuthenticatedUser(customUser, resolvedRole);

      if (resolvedRole === "contractor") {
        const isCompleted = Boolean(
          contractorProfile?.onboarding_completed || 
          localStorage.getItem(`screww_onboarding_completed_${profileUser.id}`) === "true"
        );
        navigate(isCompleted ? "/dashboard" : "/onboarding");
      } else {
        navigate("/homeowner-dashboard");
      }
    } catch (err: any) {
      console.error("Phone verification error:", err);
      toast.error("Error verifying OTP. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenForgotPassword = () => {
    const val = loginIdentifier.trim();
    if (val.includes("@")) {
      setForgotPasswordIdentifier(val);
      setForgotPasswordMethod("email");
    } else {
      const digits = val.replace(/\D/g, "").slice(-10);
      setForgotPasswordIdentifier(digits);
      setForgotPasswordMethod("phone");
    }
    setForgotPasswordOtp("");
    setVisibleOtp("");
    setStep("forgot-password-input");
  };

  const handleSendForgotPasswordOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    if (forgotPasswordMethod === "phone") {
      const cleanDigits = forgotPasswordIdentifier.replace(/\D/g, "").slice(-10);
      if (cleanDigits.length !== 10) {
        setIsLoading(false);
        toast.error("Please enter a valid 10-digit mobile number.");
        return;
      }

      // Check if account exists in database (non-blocking if RLS restricts anon read)
      let targetEmail = `${cleanDigits}@screww.in`;
      try {
        const { data: matchedProfiles } = await supabase
          .from("profiles")
          .select("id, email, phone")
          .eq("phone", cleanDigits)
          .order("created_at", { ascending: false })
          .limit(1);
        const matchedProfile = matchedProfiles?.[0];
        if (matchedProfile?.email) {
          targetEmail = matchedProfile.email;
        }
      } catch (e) {
        // Continue with default synthetic targetEmail
      }

      const res = await sendOtp(cleanDigits);
      setIsLoading(false);
      if (res.success) {
        setForgotPasswordTargetPhone(cleanDigits);
        setForgotPasswordTargetEmail(targetEmail);
        setVisibleOtp(res.otp);
        setForgotPasswordTimer(60);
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

      try {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
        setIsLoading(false);
        if (error) {
          toast.error(error.message || "Could not send reset instructions.");
        } else {
          toast.success("Password reset instructions sent to your email!");
          setStep("login");
        }
      } catch (err: any) {
        setIsLoading(false);
        toast.error(err.message || "Error requesting password reset.");
      }
    }
  };

  const handleVerifyForgotPasswordOtp = (e: React.FormEvent) => {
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

    toast.success("OTP verified! Please set your new password.");
    setPassword("");
    setConfirmPassword("");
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

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole) {
      toast.error("Please select an account role *");
      return;
    }

    if (!fullName.trim()) {
      toast.error("Please enter your Full Name *");
      return;
    }

    if (signupMethod === "phone") {
      const cleanPhone = signupPhone.replace(/\D/g, "").slice(-10);
      if (cleanPhone.length !== 10) {
        toast.error("Please enter a valid 10-digit Mobile Number *");
        return;
      }
    } else {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes("@")) {
        toast.error("Please enter a valid Email Address *");
        return;
      }
    }

    if (!password) {
      toast.error("Please enter a Password *");
      return;
    }

    if (!confirmPassword) {
      toast.error("Please re-enter your Password to confirm *");
      return;
    }

    if (password !== confirmPassword) {
      toast.error("Passwords do not match. Please check and try again.");
      return;
    }

    const pwdCheck = validatePasswordStrength(password);
    if (!pwdCheck.isValid) {
      toast.error(pwdCheck.message);
      return;
    }

    if (selectedRole === "contractor" && !occupation) {
      toast.error("Please select your Occupation / Trade *");
      return;
    }

    isSigningUpRef.current = true;
    setIsLoading(true);

    if (signupMethod === "phone") {
      const cleanPhone = signupPhone.replace(/\D/g, "").slice(-10);
      if (cleanPhone.length !== 10) {
        setIsLoading(false);
        toast.error("Please enter a valid 10-digit mobile number.");
        return;
      }

      // Check if phone already registered in profiles
      const { data: existingProfiles } = await supabase
        .from("profiles")
        .select("id")
        .eq("phone", cleanPhone)
        .limit(1);

      if (existingProfiles && existingProfiles.length > 0) {
        setIsLoading(false);
        toast.error("An account with this mobile number already exists. Please log in.");
        return;
      }

      setEnteredOtp(["", "", "", "", "", ""]);
      setOtpTimer(60);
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
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setIsLoading(false);
      toast.error("Please enter a valid email address.");
      return;
    }

    // Check if an account with this email already exists in profiles
    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("id")
      .ilike("email", cleanEmail)
      .maybeSingle();

    if (existingProfile) {
      isSigningUpRef.current = false;
      setIsLoading(false);
      setAccountExistsError(true);
      return;
    }

    setEnteredOtp(["", "", "", "", "", ""]);
    setOtpTimer(60);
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

      const authEmail = `${cleanPhone}@screww.in`;
      const metadata: Record<string, string> = {
        full_name: fullName,
        role: selectedRole!,
        phone: cleanPhone,
      };
      if (selectedRole === "contractor" && occupation) {
        metadata.occupation = occupation;
      }

      // Create user via signUp
      const { data: authData, error: signUpError } = await (supabase.auth as any).signUp({
        email: authEmail,
        password,
        options: { data: metadata },
      });

      if (signUpError && !signUpError.message?.includes("already registered")) {
        console.warn("Sign up warning:", signUpError);
      }

      // Upsert profile in profiles table (omit role since profiles table has no role column)
      const userId = authData?.user?.id || crypto.randomUUID();
      await supabase.from("profiles").upsert({
        id: userId,
        full_name: fullName,
        phone: cleanPhone,
        email: authEmail,
      });

      const normalizedCat = normalizeCategoryToEnum(occupation);
      if (selectedRole === "contractor") {
        await supabase.from("contractor_profiles").upsert({
          user_id: userId,
          business_name: fullName,
          category: normalizedCat as any,
          onboarding_completed: false,
          approval_status: "approved",
          reference_contacts: { specialty_title: occupation || "Professional" } as any,
        } as any);
        localStorage.setItem(`screww_onboarding_completed_${userId}`, "false");
        localStorage.removeItem("screww_onboarding_completed");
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

    // Email OTP Flow
    const metadata: Record<string, string> = {
      full_name: fullName,
      role: selectedRole!,
    };
    if (selectedRole === "contractor" && occupation) {
      metadata.occupation = occupation;
    }

    const { data, error } = await supabase.functions.invoke("send-email-otp", {
      body: { action: "verify", email, otp: enteredCode, password, metadata },
    });

    setIsLoading(false);

    if (error || data?.error) {
      const msg = await parseFunctionError(error, data);
      setOtpError(msg);
      toast.error(msg);
      return;
    }

    // Insert profile/contractor data before signing in so role is resolved correctly
    setIsLoading(true);
    const { data: { user: newUser } } = await (supabase.auth as any).signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (newUser?.id) {
      await supabase.from("profiles").upsert({
        id: newUser.id,
        full_name: fullName,
        email: email.trim().toLowerCase(),
      });
      if (selectedRole === "contractor") {
        const normalizedCat = normalizeCategoryToEnum(occupation);
        await supabase.from("contractor_profiles").upsert({
          user_id: newUser.id,
          business_name: fullName,
          category: normalizedCat as any,
          onboarding_completed: false,
          approval_status: "approved",
          reference_contacts: { specialty_title: occupation || "Professional" } as any,
        } as any);
        localStorage.setItem(`screww_onboarding_completed_${newUser.id}`, "false");
        localStorage.removeItem("screww_onboarding_completed");
      }
    }

    toast.success("Account created! Signing you in...");
    isSigningUpRef.current = false;

    const { error: signInError, role: signedInRole } = await signIn(email, password);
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
    setOtpTimer(60);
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
    if (!password || !confirmPassword) {
      toast.error("Please fill in both password fields.");
      return;
    }

    if (password !== confirmPassword) {
      toast.error("Passwords do not match. Please check and try again.");
      return;
    }

    const pwdCheck = validatePasswordStrength(password);
    if (!pwdCheck.isValid) {
      toast.error(pwdCheck.message);
      return;
    }
    setIsLoading(true);

    const targetIdentifier = forgotPasswordTargetPhone || forgotPasswordTargetEmail || forgotPasswordIdentifier;

    let resetSuccess = false;

    // 1. Try secure Postgres RPC function (works without an active login session)
    if (targetIdentifier) {
      try {
        const { data: rpcResult, error: rpcError } = await (supabase.rpc as any)(
          "reset_user_password_by_identifier",
          {
            _identifier: targetIdentifier,
            _new_password: password,
          }
        );
        if (!rpcError && rpcResult === true) {
          resetSuccess = true;
        }
      } catch (rpcErr) {
        console.warn("RPC reset error:", rpcErr);
      }
    }

    // 2. If user landed from email recovery link or has active session, call Supabase updateUser
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session) {
        const { error: updateErr } = await updatePassword(password);
        if (!updateErr) {
          resetSuccess = true;
        }
      }
    } catch (sessionErr) {
      console.warn("Session update password error:", sessionErr);
    }

    // 3. Fallback to Edge function if deployed
    if (!resetSuccess && targetIdentifier) {
      try {
        let profileId: string | null = null;
        if (forgotPasswordTargetEmail) {
          const { data } = await supabase.from("profiles").select("id").ilike("email", forgotPasswordTargetEmail).maybeSingle();
          profileId = data?.id || null;
        }
        if (!profileId && forgotPasswordTargetPhone) {
          const { data } = await supabase.from("profiles").select("id").eq("phone", forgotPasswordTargetPhone).maybeSingle();
          profileId = data?.id || null;
        }
        if (profileId) {
          const { data: fnData, error: fnError } = await supabase.functions.invoke("update-user-password", {
            body: { user_id: profileId, new_password: password },
          });
          if (!fnError && !fnData?.error) {
            resetSuccess = true;
          }
        }
      } catch (fnErr) {
        console.warn("Edge function password update error:", fnErr);
      }
    }

    setIsLoading(false);

    if (resetSuccess) {
      toast.success("Password updated successfully! Please sign in with your new password.");
      setPassword("");
      setConfirmPassword("");
      setForgotPasswordTargetEmail("");
      setForgotPasswordTargetPhone("");
      setStep("login");
      return;
    }

    // If both failed and user is unauthenticated
    toast.error("Could not reset password. Please verify your OTP or request a new reset link.");
    return;

    const { error } = await updatePassword(password);
    setIsLoading(false);
    
    if (error && !error.message?.includes("not authenticated")) {
      toast.error(error.message);
    } else {
      toast.success("Password updated successfully!");
      setPassword("");
      setConfirmPassword("");
      setStep("login");
    }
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
        <div className="w-full max-w-md">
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

                {/* Login Method Toggle: Password vs OTP */}
                <div className="flex rounded-xl bg-muted p-1 mb-6 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => { setLoginMethod("password"); setIsPhoneOtpSent(false); }}
                    className={`flex-1 py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                      loginMethod === "password" ? "bg-white text-gray-900 shadow-xs" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Lock className="h-3.5 w-3.5" /> Mobile / Email & Password
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoginMethod("otp")}
                    className={`flex-1 py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                      loginMethod === "otp" ? "bg-white text-gray-900 shadow-xs" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Phone className="h-3.5 w-3.5" /> Sign in with OTP
                  </button>
                </div>

                {loginMethod === "password" ? (
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="loginIdentifier">Mobile Number or Email</Label>
                      <div className="relative">
                        <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="loginIdentifier"
                          type="text"
                          placeholder="Enter 10-digit mobile or email"
                          className="pl-10"
                          value={loginIdentifier}
                          onChange={(e) => setLoginIdentifier(e.target.value)}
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
                           type={showPassword ? "text" : "password"}
                           placeholder="••••••••"
                           className="pl-10 pr-10"
                           value={password}
                           onChange={(e) => setPassword(e.target.value)}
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
                ) : (
                  <div className="space-y-4">
                    {!isPhoneOtpSent ? (
                      <form onSubmit={handleSendPhoneOtp} className="space-y-4">
                        <div className="space-y-2">
                          <Label htmlFor="loginPhone">Mobile Number</Label>
                          <div className="flex gap-2">
                            <span className="h-10 px-3 bg-muted rounded-md flex items-center text-sm font-semibold text-gray-600 border border-input">
                              +91
                            </span>
                            <div className="relative flex-1">
                              <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                              <Input
                                id="loginPhone"
                                type="tel"
                                placeholder="Enter mobile number"
                                className="pl-10"
                                value={loginPhone}
                                onChange={(e) => setLoginPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                                required
                                autoFocus
                              />
                            </div>
                          </div>
                        </div>
                        <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold" size="lg" disabled={isSendingPhoneOtp || loginPhone.length !== 10}>
                          {isSendingPhoneOtp ? "Sending OTP..." : "Send Verification OTP"}
                          <ArrowRight className="ml-2 h-4 w-4" />
                        </Button>
                      </form>
                    ) : (
                      <form onSubmit={handleVerifyPhoneLogin} className="space-y-4">


                        <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-800 flex items-center justify-between">
                          <span>OTP sent to <strong>+91 {loginPhone}</strong></span>
                          <button
                            type="button"
                            onClick={() => { setIsPhoneOtpSent(false); setPhoneOtp(""); }}
                            className="text-blue-600 underline font-semibold ml-2"
                          >
                            Change
                          </button>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="phoneOtp">Enter 6-Digit OTP</Label>
                          <div className="relative">
                            <KeyRound className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                            <Input
                              id="phoneOtp"
                              type="text"
                              maxLength={6}
                              placeholder="Enter 6-digit OTP"
                              className="pl-10 tracking-widest text-center font-bold text-lg"
                              value={phoneOtp}
                              onChange={(e) => setPhoneOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                              required
                              autoFocus
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          {phoneOtpTimer > 0 ? (
                            <span>Resend in {phoneOtpTimer}s</span>
                          ) : (
                            <button
                              type="button"
                              onClick={handleSendPhoneOtp}
                              disabled={isSendingPhoneOtp}
                              className="text-primary font-bold hover:underline"
                            >
                              Resend OTP
                            </button>
                          )}
                        </div>

                        <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold" size="lg" disabled={isLoading || phoneOtp.length < 4}>
                          {isLoading ? "Verifying..." : "Verify & Sign In"}
                          <ArrowRight className="ml-2 h-4 w-4" />
                        </Button>
                      </form>
                    )}
                  </div>
                )}

                <div className="mt-6 flex items-center justify-center rounded-xl bg-muted/40 p-3 border border-border/50 text-center">
                  <span className="text-xs text-muted-foreground font-medium">Verified & Secure Platform — Trusted by homeowners & professionals</span>
                </div>

                <p className="mt-6 text-center text-sm text-muted-foreground">
                  Don't have an account?{" "}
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
                    className="w-full flex items-center gap-4 p-4 rounded-xl border-2 border-border hover:border-primary hover:bg-primary/5 transition-all text-left group"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 group-hover:bg-primary/20 transition-colors shrink-0">
                      <Home className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                      <p className="font-display font-bold text-foreground">I want to build / renovate my home</p>
                      <p className="text-xs text-muted-foreground">Find verified contractors, compare estimates & track project</p>
                    </div>
                    <ArrowRight className="ml-auto h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                  </button>

                  <button
                    onClick={() => { setSelectedRole("contractor"); setOccupation(""); setSignupSubStep(0); setStep("signup-form"); }}
                    className="w-full flex items-center gap-4 p-4 rounded-xl border-2 border-border hover:border-primary hover:bg-primary/5 transition-all text-left group"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent/15 group-hover:bg-accent/25 transition-colors shrink-0">
                      <HardHat className="h-6 w-6 text-accent" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-0.5">
                        <p className="font-display font-bold text-foreground">Contractor / Builder / Trade Pro</p>
                        <Badge variant="outline" className="text-[9px] h-4 px-1.5 bg-primary/10 border-primary/20 text-primary uppercase font-bold">Pro Portal</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">Receive client leads, showcase projects & grow your brand</p>
                    </div>
                    <ArrowRight className="ml-auto h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                  </button>

                  <button
                    onClick={() => { setSelectedRole("contractor"); setOccupation("Interior Designer"); setSignupSubStep(0); setStep("signup-form"); }}
                    className="w-full flex items-center gap-4 p-4 rounded-xl border-2 border-border hover:border-primary hover:bg-primary/5 transition-all text-left group"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-500/10 group-hover:bg-purple-500/20 transition-colors shrink-0">
                      <ShieldCheck className="h-6 w-6 text-purple-600" />
                    </div>
                    <div>
                      <p className="font-display font-bold text-foreground">Interior Designer / Studio</p>
                      <p className="text-xs text-muted-foreground">Connect with homeowners seeking custom interior design & decor</p>
                    </div>
                    <ArrowRight className="ml-auto h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                  </button>

                  <button
                    onClick={() => { setSelectedRole("contractor"); setOccupation("Project Planner"); setSignupSubStep(0); setStep("signup-form"); }}
                    className="w-full flex items-center gap-4 p-4 rounded-xl border-2 border-border hover:border-primary hover:bg-primary/5 transition-all text-left group"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/10 group-hover:bg-blue-500/20 transition-colors shrink-0">
                      <Clock className="h-6 w-6 text-blue-600" />
                    </div>
                    <div>
                      <p className="font-display font-bold text-foreground">Project Planner / Architect</p>
                      <p className="text-xs text-muted-foreground">Provide floor plans, structural drawings & project estimations</p>
                    </div>
                    <ArrowRight className="ml-auto h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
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
                      <>
                        <Home className="h-5 w-5 text-primary" />
                        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Homeowner Account</span>
                      </>
                    ) : occupation === "Interior Designer" ? (
                      <>
                        <ShieldCheck className="h-5 w-5 text-purple-600" />
                        <span className="text-xs font-semibold uppercase tracking-wider text-purple-700">Interior Designer Studio Account</span>
                      </>
                    ) : occupation === "Project Planner" || occupation === "Architect" ? (
                      <>
                        <Clock className="h-5 w-5 text-blue-600" />
                        <span className="text-xs font-semibold uppercase tracking-wider text-blue-700">Architect & Planner Account</span>
                      </>
                    ) : (
                      <>
                        <HardHat className="h-5 w-5 text-accent" />
                        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Contractor & Pro Account</span>
                      </>
                    )}
                  </div>
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    {occupation === "Interior Designer"
                      ? "Create your Interior Designer Account"
                      : occupation === "Project Planner" || occupation === "Architect"
                      ? "Create your Architect & Planner Account"
                      : selectedRole === "contractor"
                      ? "Create your Pro Contractor Account"
                      : "Create your Account"}
                  </h2>
                </div>

                {/* Signup Method Toggle: Mobile SMS or Email */}
                <div className="flex bg-muted/60 p-1 rounded-xl mb-5 text-xs font-semibold border border-border/50">
                  <button
                    type="button"
                    onClick={() => setSignupMethod("phone")}
                    className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                      signupMethod === "phone"
                        ? "bg-background text-foreground shadow-xs font-bold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Phone className="h-3.5 w-3.5" /> Mobile Number (SMS)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSignupMethod("email")}
                    className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                      signupMethod === "email"
                        ? "bg-background text-foreground shadow-xs font-bold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5" /> Email Address
                  </button>
                </div>

                <form onSubmit={handleSignUp} className="space-y-4">
                  {accountExistsError && (
                    <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs space-y-2 animate-in fade-in">
                      <div className="flex items-center gap-2 font-bold text-sm text-red-700">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                        An account with this email/phone already exists
                      </div>
                      <p className="text-red-600/90 leading-relaxed">
                        An account is already registered. Please log in with your existing account.
                      </p>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => { setAccountExistsError(false); setStep("login"); }}
                        className="w-full font-bold text-xs h-9 bg-red-600 hover:bg-red-700 text-white mt-1 shadow-xs"
                      >
                        Click here to Log In
                      </Button>
                    </div>
                  )}

                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="fullName">Full Name <span className="text-red-500">*</span></Label>
                      <div className="relative">
                        <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input id="fullName" placeholder="Your full name" className="pl-10" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                      </div>
                    </div>

                    {signupMethod === "phone" ? (
                      <div className="space-y-2">
                        <Label htmlFor="signupPhone">Mobile Number <span className="text-red-500">*</span></Label>
                        <div className="flex gap-2">
                          <span className="h-10 px-3 bg-muted rounded-md flex items-center text-sm font-semibold text-gray-600 border border-input">+91</span>
                          <div className="relative flex-1">
                            <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                            <Input
                              id="signupPhone"
                              type="tel"
                              placeholder="Enter mobile number"
                              className="pl-10"
                              value={signupPhone}
                              onChange={(e) => setSignupPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                              required
                            />
                          </div>
                        </div>
                        <p className="text-[11px] text-muted-foreground">We'll send a 6-digit verification code via SMS to this mobile number.</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <Label htmlFor="signupEmail">Email Address <span className="text-red-500">*</span></Label>
                        <div className="relative">
                          <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input 
                            id="signupEmail" 
                            type="email" 
                            placeholder="Enter your email address" 
                            className="pl-10" 
                            value={email} 
                            onChange={(e) => {
                              setEmail(e.target.value);
                              setAccountExistsError(false);
                            }} 
                            required 
                          />
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label htmlFor="signupPassword">Password <span className="text-red-500">*</span></Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="signupPassword"
                          type="password"
                          placeholder="Min 6 characters"
                          className="pl-10"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                        />
                      </div>
                      <PasswordStrengthMeter password={password} />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="confirmPassword">Confirm Password <span className="text-red-500">*</span></Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="confirmPassword"
                          type={showConfirmPassword ? "text" : "password"}
                          placeholder="Re-enter your password"
                          className={`pl-10 pr-10 ${confirmPassword && password !== confirmPassword ? 'border-destructive focus-visible:ring-destructive' : confirmPassword && password === confirmPassword ? 'border-green-500 focus-visible:ring-green-500' : ''}`}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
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
                      {confirmPassword && password !== confirmPassword && (
                        <p className="text-xs text-destructive font-medium flex items-center gap-1">
                          <span>✕</span> Passwords do not match
                        </p>
                      )}
                      {confirmPassword && password === confirmPassword && (
                        <p className="text-xs text-green-600 font-medium">
                          Passwords match
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Trade select for contractor role - remains visible and editable once selected */}
                  {selectedRole === "contractor" && occupation !== "Interior Designer" && occupation !== "Project Planner" && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="occupation">Occupation / Trade <span className="text-red-500">*</span></Label>
                        {occupation && (
                          <button
                            type="button"
                            onClick={() => setOccupation("")}
                            className="text-[11px] text-muted-foreground hover:text-foreground underline font-medium"
                          >
                            Clear / Change
                          </button>
                        )}
                      </div>
                      <Select value={occupation} onValueChange={setOccupation}>
                        <SelectTrigger id="occupation" className="w-full">
                          <SelectValue placeholder="Select your trade..." />
                        </SelectTrigger>
                        <SelectContent>
                          {trades.map((trade) => (
                            <SelectItem key={trade} value={trade}>
                              {trade}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {selectedRole === "contractor" && (
                    <div className="mt-4 p-4 rounded-xl bg-primary/5 border border-primary/10 text-xs text-muted-foreground">
                      <p className="font-semibold text-foreground flex items-center gap-2 mb-1">
                        <Shield className="h-4 w-4 text-primary" /> Professional Onboarding
                      </p>
                      <p>As a verified pro, you'll complete your profile, portfolio photos, and business details after account creation.</p>
                    </div>
                  )}

                  <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold shadow-md shadow-primary/25" size="lg" disabled={isLoading}>
                    {isLoading
                      ? "Sending code..."
                      : signupMethod === "phone"
                      ? "Send SMS Verification Code"
                      : "Continue with Email"}
                    {signupMethod === "phone" ? <Phone className="ml-2 h-4 w-4" /> : <Mail className="ml-2 h-4 w-4" />}
                  </Button>
                </form>

                <div className="mt-6 flex items-center gap-3 rounded-lg bg-muted/50 p-3">
                  <Shield className="h-5 w-5 text-primary" />
                  <span className="text-xs text-muted-foreground">Your data is encrypted and verified by our auditing team</span>
                </div>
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
                      <Phone className="h-5 w-5 text-accent animate-pulse" />
                    ) : (
                      <ShieldCheck className="h-5 w-5 text-accent animate-pulse" />
                    )}
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {signupMethod === "phone" ? "Mobile SMS Verification" : "Email Verification"}
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    {signupMethod === "phone" ? "Check your Mobile Phone" : "Check your Email"}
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
                    <div className="flex justify-between gap-2 max-w-xs mx-auto my-4">
                      {enteredOtp.map((digit, idx) => (
                        <input
                          key={idx}
                          id={`otp-input-${idx}`}
                          type="text"
                          maxLength={1}
                          pattern="\d*"
                          value={digit}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, "");
                            const newOtp = [...enteredOtp];
                            newOtp[idx] = val;
                            setEnteredOtp(newOtp);
                            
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
                      ? "Verify Mobile & Create Account"
                      : "Verify Email & Create Account"}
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
                      <span className="text-xs text-muted-foreground">Check your spam/junk folder if you don't see it in your inbox.</span>
                    </>
                  )}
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
                    Enter your registered mobile number or email to receive a reset OTP
                  </p>
                </div>

                {/* Method Toggle: Mobile SMS vs Email */}
                <div className="flex bg-muted/60 p-1 rounded-xl mb-5 text-xs font-semibold border border-border/50">
                  <button
                    type="button"
                    onClick={() => { setForgotPasswordMethod("phone"); setForgotPasswordIdentifier(""); }}
                    className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                      forgotPasswordMethod === "phone"
                        ? "bg-background text-foreground shadow-xs font-bold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Phone className="h-3.5 w-3.5" /> Mobile Number
                  </button>
                  <button
                    type="button"
                    onClick={() => { setForgotPasswordMethod("email"); setForgotPasswordIdentifier(""); }}
                    className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                      forgotPasswordMethod === "email"
                        ? "bg-background text-foreground shadow-xs font-bold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5" /> Email Address
                  </button>
                </div>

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
                            onChange={(e) => setForgotPasswordIdentifier(e.target.value.replace(/\D/g, "").slice(0, 10))} 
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
                          onChange={(e) => setForgotPasswordIdentifier(e.target.value)} 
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
                        maxLength={6}
                        placeholder="123456"
                        className="pl-10 tracking-widest text-center font-bold text-lg"
                        value={forgotPasswordOtp}
                        onChange={(e) => setForgotPasswordOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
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
                        type="password"
                        placeholder="Min 8 chars, upper, lower & number"
                        className="pl-10"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        autoFocus
                      />
                    </div>
                    <PasswordStrengthMeter password={password} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirmNewPassword">Confirm Password</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="confirmNewPassword"
                        type={showConfirmPassword ? "text" : "password"}
                        placeholder="Re-enter your new password"
                        className={`pl-10 pr-10 ${confirmPassword && password !== confirmPassword ? 'border-destructive focus-visible:ring-destructive' : confirmPassword && password === confirmPassword ? 'border-green-500 focus-visible:ring-green-500' : ''}`}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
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
                    {confirmPassword && password !== confirmPassword && (
                      <p className="text-xs text-destructive font-medium flex items-center gap-1">
                        <span>✕</span> Passwords do not match
                      </p>
                    )}
                    {confirmPassword && password === confirmPassword && (
                      <p className="text-xs text-emerald-600 font-medium">
                        Passwords match
                      </p>
                    )}
                  </div>
                  <Button type="submit" className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-semibold" size="lg" disabled={isLoading || (confirmPassword !== "" && password !== confirmPassword)}>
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
