import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth, type UserRole, isValidUUID } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { sendOtp, verifyOtp } from "@/services/otpService";
import { validatePasswordStrength } from "@/pages/Auth";
import PasswordStrengthMeter from "@/components/PasswordStrengthMeter";
import { Phone, Mail, Lock, User, ArrowRight, CheckCircle2, ShieldCheck, KeyRound, AlertTriangle, Eye, EyeOff, Sparkles, Home } from "lucide-react";
import ScrewwIcon from "@/components/ScrewwIcon";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

export interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  title?: string;
  description?: string;
  initialMode?: "login" | "signup";
  roleHint?: UserRole;
}

type ModalView = "login-password" | "signup-details" | "signup-otp" | "signup-password";

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  title,
  description,
  initialMode = "login",
  roleHint,
}) => {
  const navigate = useNavigate();
  const { signIn, setAuthenticatedUser } = useAuth();

  // Navigation / View State within Modal
  const [view, setView] = useState<ModalView>(initialMode === "signup" ? "signup-details" : "login-password");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Common Fields
  const [signupMethod, setSignupMethod] = useState<"phone" | "email">("phone");
  const [mobilePhone, setMobilePhone] = useState("");
  const [email, setEmail] = useState("");
  const [verifiedEmailOtp, setVerifiedEmailOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [selectedRole, setSelectedRole] = useState<UserRole>(roleHint || "homeowner");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // OTP Verification States
  const [enteredOtp, setEnteredOtp] = useState(["", "", "", "", "", ""]);
  const [otpTimer, setOtpTimer] = useState(60);

  // Reset state when modal opens or closes
  useEffect(() => {
    if (isOpen) {
      setView(initialMode === "signup" ? "signup-details" : "login-password");
      setErrorMsg(null);
      setSignupMethod("phone");
      setEmail("");
      setVerifiedEmailOtp("");
      setEnteredOtp(["", "", "", "", "", ""]);
      setPassword("");
      setConfirmPassword("");
      if (roleHint) setSelectedRole(roleHint);
    }
  }, [isOpen, initialMode, roleHint]);

  // Timer countdown
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (view === "signup-otp" && otpTimer > 0) {
      interval = setInterval(() => setOtpTimer((t) => t - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [view, otpTimer]);

  const handleClose = () => {
    setErrorMsg(null);
    onClose();
  };



  // ─────────────────────────────────────────────────────────────────────────────
  // 2. LOGIN VIA PASSWORD
  // ─────────────────────────────────────────────────────────────────────────────
  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanInput = mobilePhone.trim();
    if (!cleanInput) {
      toast.error("Please enter your mobile number or email.");
      return;
    }
    if (!password) {
      toast.error("Please enter your password.");
      return;
    }

    setIsLoading(true);
    let targetEmail = cleanInput;

    if (!cleanInput.includes("@")) {
      const cleanDigits = cleanInput.replace(/\D/g, "").slice(-10);
      try {
        const { data: matchedProfiles } = await supabase
          .from("profiles")
          .select("id, email, phone")
          .or(`phone.eq.${cleanDigits},phone.eq.+91${cleanDigits}`)
          .limit(1);

        if (!matchedProfiles || matchedProfiles.length === 0) {
          setIsLoading(false);
          setErrorMsg(`No account found with +91 ${cleanDigits}. Please sign up.`);
          return;
        }

        const matchedProfile = matchedProfiles[0];
        targetEmail = matchedProfile?.email && !matchedProfile.email.endsWith("@screww.in")
          ? matchedProfile.email
          : `${cleanDigits}@screww.in`;
      } catch (err) {
        console.error("Error checking mobile:", err);
      }
    }

    const { error } = await signIn(targetEmail, password);
    setIsLoading(false);

    if (error) {
      setErrorMsg("Incorrect password. Please try again or use Forgot Password.");
    } else {
      toast.success("Signed in successfully!");
      handleClose();
      onSuccess?.();

      // Check if user is a contractor who has not completed onboarding
      try {
        const { data: { user: authedUser } } = await supabase.auth.getUser();
        if (authedUser?.id) {
          const { data: cp } = await supabase
            .from("contractor_profiles")
            .select("onboarding_completed")
            .eq("user_id", authedUser.id)
            .maybeSingle();

          if (cp && cp.onboarding_completed !== true) {
            localStorage.setItem(`screww_onboarding_completed_${authedUser.id}`, "false");
            navigate("/onboarding");
          }
        }
      } catch {}
    }
  };


  // ─────────────────────────────────────────────────────────────────────────────
  // 3. SIGNUP FLOW (Details -> OTP -> Password)
  // ─────────────────────────────────────────────────────────────────────────────
  const handleSendSignupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!fullName.trim()) {
      toast.error("Please enter your full name.");
      return;
    }

    if (signupMethod === "phone") {
      const cleanPhone = mobilePhone.replace(/\D/g, "").slice(-10);
      if (cleanPhone.length !== 10) {
        toast.error("Please enter a valid 10-digit mobile number.");
        return;
      }

      setIsLoading(true);

      try {
        // Check if phone already registered in profiles
        const { data: existing } = await supabase
          .from("profiles")
          .select("id")
          .or(`phone.eq.${cleanPhone},phone.eq.+91${cleanPhone},email.eq.${cleanPhone}@screww.in`)
          .limit(1);

        if (existing && existing.length > 0) {
          setIsLoading(false);
          setErrorMsg("An account with this mobile number already exists. Please log in.");
          return;
        }

        const res = await sendOtp(cleanPhone);
        setIsLoading(false);

        if (!res.success) {
          toast.error(res.message || "Failed to send SMS OTP.");
          return;
        }

        setOtpTimer(60);
        setEnteredOtp(["", "", "", "", "", ""]);
        setView("signup-otp");
        toast.success(`Verification code sent to +91 ${cleanPhone}`);
      } catch (err: any) {
        setIsLoading(false);
        toast.error(err.message || "Error sending code.");
      }
      return;
    }

    // Email Signup Flow
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      toast.error("Please enter a valid email address.");
      return;
    }

    setIsLoading(true);
    try {
      const { data: existing } = await supabase
        .from("profiles")
        .select("id")
        .ilike("email", cleanEmail)
        .maybeSingle();

      if (existing) {
        setIsLoading(false);
        setErrorMsg("An account with this email address already exists. Please log in.");
        return;
      }

      const { data, error } = await supabase.functions.invoke("send-email-otp", {
        body: { action: "send", email: cleanEmail },
      });

      setIsLoading(false);
      if (error || data?.error) {
        setErrorMsg(data?.error || error?.message || "Failed to send email verification code.");
        return;
      }

      setOtpTimer(60);
      setEnteredOtp(["", "", "", "", "", ""]);
      setView("signup-otp");
      toast.success(`Verification code sent to ${cleanEmail}`);
    } catch (err: any) {
      setIsLoading(false);
      toast.error(err.message || "Error sending code.");
    }
  };

  const handleVerifySignupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const code = enteredOtp.join("");

    if (code.length !== 6) {
      setErrorMsg("Please enter all 6 digits.");
      return;
    }

    if (signupMethod === "phone") {
      const cleanPhone = mobilePhone.replace(/\D/g, "").slice(-10);
      setIsLoading(true);
      const verifyRes = verifyOtp(cleanPhone, code);
      setIsLoading(false);

      if (!verifyRes.success) {
        setErrorMsg(verifyRes.message);
        return;
      }

      toast.success("Mobile number verified! Now set your password.");
      setPassword("");
      setConfirmPassword("");
      setView("signup-password");
      return;
    }

    setVerifiedEmailOtp(code);
    toast.success("Code confirmed! Now set your password.");
    setPassword("");
    setConfirmPassword("");
    setView("signup-password");
  };

  const handleCompleteSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!password) {
      toast.error("Please create a password.");
      return;
    }
    if (!confirmPassword) {
      toast.error("Please confirm your password.");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    const check = validatePasswordStrength(password);
    if (!check.isValid) {
      toast.error(check.message);
      return;
    }

    setIsLoading(true);

    try {
      if (signupMethod === "phone") {
        const cleanPhone = mobilePhone.replace(/\D/g, "").slice(-10);
        const authEmail = `${cleanPhone}@screww.in`;
        const metadata = {
          full_name: fullName.trim(),
          role: selectedRole || "homeowner",
          phone: cleanPhone,
        };

        const { data: authData, error: signUpError } = await (supabase.auth as any).signUp({
          email: authEmail,
          password,
          options: { data: metadata },
        });

        if (signUpError && !signUpError.message?.includes("already registered")) {
          console.warn("Sign up warning:", signUpError);
        }

        const userId = authData?.user?.id || crypto.randomUUID();
        await supabase.from("profiles").upsert({
          id: userId,
          full_name: fullName.trim(),
          phone: cleanPhone,
          email: authEmail,
        });

        if (selectedRole === "contractor") {
          await supabase.from("contractor_profiles").upsert({
            user_id: userId,
            business_name: fullName.trim(),
            onboarding_completed: false,
            approval_status: "approved",
          } as any, { onConflict: "user_id" });
          localStorage.setItem(`screww_onboarding_completed_${userId}`, "false");
          localStorage.setItem(`screww_verified_phone_${userId}`, cleanPhone);
        }

        const customUser = {
          id: userId,
          email: authEmail,
          user_metadata: metadata,
          aud: "authenticated",
          created_at: new Date().toISOString(),
        };

        setAuthenticatedUser(customUser, selectedRole);
        setIsLoading(false);
        toast.success("Account created successfully!");
        handleClose();
        if (selectedRole === "contractor") {
          navigate("/onboarding");
        } else {
          onSuccess?.();
        }
      } else {
        const cleanEmail = email.trim().toLowerCase();
        const metadata = {
          full_name: fullName.trim(),
          role: selectedRole || "homeowner",
        };

        const { data, error } = await supabase.functions.invoke("send-email-otp", {
          body: { action: "verify", email: cleanEmail, otp: verifiedEmailOtp, password, metadata },
        });

        if (error || data?.error) {
          setIsLoading(false);
          setErrorMsg(data?.error || error?.message || "Verification failed. Please check code or try again.");
          return;
        }

        const { data: signInData, error: signInErr } = await (supabase.auth as any).signInWithPassword({
          email: cleanEmail,
          password,
        });

        const userId = signInData?.user?.id || crypto.randomUUID();
        await supabase.from("profiles").upsert({
          id: userId,
          full_name: fullName.trim(),
          email: cleanEmail,
        });

        if (selectedRole === "contractor") {
          await supabase.from("contractor_profiles").upsert({
            user_id: userId,
            business_name: fullName.trim(),
            onboarding_completed: false,
            approval_status: "approved",
          } as any, { onConflict: "user_id" });
          localStorage.setItem(`screww_onboarding_completed_${userId}`, "false");
        }

        const customUser = {
          id: userId,
          email: cleanEmail,
          user_metadata: metadata,
          aud: "authenticated",
          created_at: new Date().toISOString(),
        };

        setAuthenticatedUser(customUser, selectedRole);
        setIsLoading(false);
        toast.success("Account created successfully!");
        handleClose();
        if (selectedRole === "contractor") {
          navigate("/onboarding");
        } else {
          onSuccess?.();
        }
      }
    } catch (err: any) {
      setIsLoading(false);
      toast.error(err.message || "Failed to finalize registration.");
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="sm:max-w-[400px] p-0 overflow-hidden bg-white border border-gray-200 rounded-2xl shadow-xl">
        {/* Header */}
        <div className="p-6 pb-4 border-b border-gray-100">
          <div className="flex items-center gap-2 mb-2">
            <img src="/screww-logo-original.png" alt="SCREWW" className="h-6 w-auto object-contain" />
            <span className="font-display font-black text-sm tracking-wider text-black">SCREWW</span>
          </div>
          <DialogTitle className="text-lg font-bold font-display text-gray-900">
            {title || (view.startsWith("signup") ? "Create Account" : "Sign In")}
          </DialogTitle>
          <DialogDescription className="text-xs text-gray-500 mt-0.5">
            {description || (
              view.startsWith("signup")
                ? "Sign up to post your project and receive contractor quotes."
                : "Sign in with your password to continue."
            )}
          </DialogDescription>
        </div>

        <div className="p-6 pt-4">
          {/* Top Toggle: Sign In vs Sign Up */}
          <div className="grid grid-cols-2 bg-gray-100 p-1 rounded-xl mb-4 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setView("login-password");
              }}
              className={`py-1.5 rounded-lg text-center transition-all cursor-pointer ${
                !view.startsWith("signup")
                  ? "bg-white text-gray-900 shadow-xs font-bold"
                  : "text-gray-500 hover:text-gray-900"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setView("signup-details");
              }}
              className={`py-1.5 rounded-lg text-center transition-all cursor-pointer ${
                view.startsWith("signup")
                  ? "bg-white text-gray-900 shadow-xs font-bold"
                  : "text-gray-500 hover:text-gray-900"
              }`}
            >
              Sign Up
            </button>
          </div>

          {/* Clean Inline Error Alert */}
          {errorMsg && (
            <div className="p-3 mb-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-500 mt-0.5" />
              <div className="flex-1">
                <p className="font-medium leading-snug">{errorMsg}</p>
                {errorMsg.includes("already exists") && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setView("login-password");
                    }}
                    className="mt-1 font-bold text-red-700 underline block cursor-pointer"
                  >
                    Switch to Sign In →
                  </button>
                )}
                {errorMsg.includes("No account") && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setView("signup-details");
                    }}
                    className="mt-1 font-bold text-red-700 underline block cursor-pointer"
                  >
                    Switch to Sign Up →
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ───────────────────────────────────────────────────────────────────────── */}
          {/* VIEW: LOGIN PASSWORD */}
          {/* ───────────────────────────────────────────────────────────────────────── */}
          {view === "login-password" && (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="modalPasswordIdentifier" className="text-xs font-semibold text-gray-700">
                  Mobile Number or Email <span className="text-red-500">*</span>
                </Label>
                <div className="relative">
                  <User className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                  <Input
                    id="modalPasswordIdentifier"
                    placeholder="Mobile or email"
                    className="pl-10 h-10 text-sm border-gray-200 rounded-xl focus-visible:ring-black"
                    value={mobilePhone}
                    onChange={(e) => {
                      setMobilePhone(e.target.value);
                      setErrorMsg(null);
                    }}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <Label htmlFor="modalPasswordInput" className="text-xs font-semibold text-gray-700">
                    Password <span className="text-red-500">*</span>
                  </Label>
                  <a
                    href="/auth"
                    onClick={() => handleClose()}
                    className="text-xs text-gray-600 hover:text-black underline font-medium"
                  >
                    Forgot Password?
                  </a>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                  <Input
                    id="modalPasswordInput"
                    name="loginPassword"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter password"
                    className="pl-10 pr-10 h-10 text-sm border-gray-200 rounded-xl focus-visible:ring-black"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setErrorMsg(null);
                    }}
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-gray-400 hover:text-gray-700"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                className="w-full bg-black text-white hover:bg-neutral-800 font-bold h-10 rounded-xl shadow-xs cursor-pointer"
                disabled={isLoading}
              >
                {isLoading ? "Signing in..." : "Sign In"}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </form>
          )}


          {/* ───────────────────────────────────────────────────────────────────────── */}
          {/* VIEW: SIGNUP DETAILS */}
          {/* ───────────────────────────────────────────────────────────────────────── */}
          {view === "signup-details" && (
            <form onSubmit={handleSendSignupOtp} className="space-y-4">
              {/* Role Selection */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedRole("homeowner")}
                  className={`p-2.5 rounded-xl border text-center transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    selectedRole === "homeowner"
                      ? "border-black bg-black text-white font-bold shadow-xs"
                      : "border-gray-200 text-gray-700 hover:border-gray-300 bg-white"
                  }`}
                >
                  <Home className="h-4 w-4 shrink-0" />
                  <span className="text-xs font-semibold">Homeowner</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRole("contractor")}
                  className={`p-2.5 rounded-xl border text-center transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    selectedRole === "contractor"
                      ? "border-black bg-black text-white font-bold shadow-xs"
                      : "border-gray-200 text-gray-700 hover:border-gray-300 bg-white"
                  }`}
                >
                  <ScrewwIcon className={`h-4 w-4 shrink-0 ${selectedRole === "contractor" ? "text-white" : ""}`} />
                  <span className="text-xs font-semibold">Contractor</span>
                </button>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="modalSignupName" className="text-xs font-semibold text-gray-700">
                  Full Name <span className="text-red-500">*</span>
                </Label>
                <div className="relative">
                  <User className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                  <Input
                    id="modalSignupName"
                    placeholder="Your full name"
                    className="pl-10 h-10 text-sm border-gray-200 rounded-xl focus-visible:ring-black"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      setErrorMsg(null);
                    }}
                    required
                  />
                </div>
              </div>

              {/* Method Toggle: Mobile SMS vs Email */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-gray-700">Sign Up Using</Label>
                <div className="flex bg-gray-100 p-1 rounded-xl text-xs font-semibold border border-gray-200">
                  <button
                    type="button"
                    onClick={() => {
                      setSignupMethod("phone");
                      setErrorMsg(null);
                    }}
                    className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      signupMethod === "phone"
                        ? "bg-white text-gray-900 shadow-xs font-bold"
                        : "text-gray-500 hover:text-gray-900"
                    }`}
                  >
                    <Phone className="h-3.5 w-3.5" /> Mobile Number
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSignupMethod("email");
                      setErrorMsg(null);
                    }}
                    className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      signupMethod === "email"
                        ? "bg-white text-gray-900 shadow-xs font-bold"
                        : "text-gray-500 hover:text-gray-900"
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5" /> Email Address
                  </button>
                </div>
              </div>

              {signupMethod === "phone" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="modalSignupPhone" className="text-xs font-semibold text-gray-700">
                    Mobile Number <span className="text-red-500">*</span>
                  </Label>
                  <div className="flex gap-2">
                    <span className="h-10 px-3 bg-gray-100 rounded-xl flex items-center text-xs font-semibold text-gray-600 border border-gray-200">
                      +91
                    </span>
                    <div className="relative flex-1">
                      <Phone className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                      <Input
                        id="modalSignupPhone"
                        type="tel"
                        placeholder="10-digit mobile"
                        className="pl-10 h-10 text-sm border-gray-200 rounded-xl focus-visible:ring-black"
                        value={mobilePhone}
                        onChange={(e) => {
                          setMobilePhone(e.target.value.replace(/\D/g, "").slice(0, 10));
                          setErrorMsg(null);
                        }}
                        required
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="modalSignupEmail" className="text-xs font-semibold text-gray-700">
                    Email Address <span className="text-red-500">*</span>
                  </Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                    <Input
                      id="modalSignupEmail"
                      type="email"
                      placeholder="Enter your email"
                      className="pl-10 h-10 text-sm border-gray-200 rounded-xl focus-visible:ring-black"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setErrorMsg(null);
                      }}
                      required
                    />
                  </div>
                </div>
              )}

              <Button
                type="submit"
                className="w-full bg-black text-white hover:bg-neutral-800 font-bold h-10 rounded-xl shadow-xs cursor-pointer"
                disabled={
                  isLoading ||
                  !fullName.trim() ||
                  (signupMethod === "phone"
                    ? mobilePhone.replace(/\D/g, "").length !== 10
                    : (!email.trim() || !email.includes("@")))
                }
              >
                {isLoading ? "Sending Code..." : "Continue"}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </form>
          )}

          {/* ───────────────────────────────────────────────────────────────────────── */}
          {/* VIEW: SIGNUP OTP */}
          {/* ───────────────────────────────────────────────────────────────────────── */}
          {view === "signup-otp" && (
            <form onSubmit={handleVerifySignupOtp} className="space-y-4">
              <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between text-xs">
                <span className="text-gray-600">
                  Code sent to <strong className="text-gray-900">{signupMethod === "phone" ? `+91 ${mobilePhone}` : email}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setView("signup-details")}
                  className="text-black font-semibold hover:underline cursor-pointer"
                >
                  Edit
                </button>
              </div>

              <div className="space-y-2">
                <Label className="block text-xs font-semibold text-center text-gray-700">Enter 6-Digit Code</Label>
                <div className="flex justify-between gap-1.5 max-w-[280px] mx-auto py-1">
                  {enteredOtp.map((digit, idx) => (
                    <input
                      key={idx}
                      id={`modal-signup-otp-${idx}`}
                      type="text"
                      maxLength={1}
                      pattern="\d*"
                      value={digit}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, "");
                        const nextOtp = [...enteredOtp];
                        nextOtp[idx] = val;
                        setEnteredOtp(nextOtp);
                        setErrorMsg(null);
                        if (val && idx < 5) {
                          document.getElementById(`modal-signup-otp-${idx + 1}`)?.focus();
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Backspace" && !enteredOtp[idx] && idx > 0) {
                          document.getElementById(`modal-signup-otp-${idx - 1}`)?.focus();
                        }
                      }}
                      className="w-10 h-12 text-center text-lg font-bold rounded-xl border border-gray-300 focus:border-black focus:ring-1 focus:ring-black bg-white text-gray-900 outline-none"
                    />
                  ))}
                </div>
              </div>

              <Button
                type="submit"
                className="w-full bg-black text-white hover:bg-neutral-800 font-bold h-10 rounded-xl shadow-xs cursor-pointer"
                disabled={isLoading || enteredOtp.join("").length !== 6}
              >
                {isLoading ? "Verifying..." : "Verify Code"}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>

              <div className="text-center text-xs text-gray-500 pt-1">
                {otpTimer > 0 ? (
                  <span>Resend code in {otpTimer}s</span>
                ) : (
                  <button
                    type="button"
                    onClick={handleSendSignupOtp}
                    className="text-black font-semibold hover:underline cursor-pointer"
                  >
                    Resend Code
                  </button>
                )}
              </div>
            </form>
          )}

          {/* ───────────────────────────────────────────────────────────────────────── */}
          {/* VIEW: SIGNUP PASSWORD */}
          {/* ───────────────────────────────────────────────────────────────────────── */}
          {view === "signup-password" && (
            <form onSubmit={handleCompleteSignup} className="space-y-4">
              <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between text-xs">
                <span className="text-gray-900 font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-black" />
                  {signupMethod === "phone" ? `+91 ${mobilePhone}` : email}
                </span>
                <span className="capitalize font-medium text-gray-700 bg-white border border-gray-200 px-2 py-0.5 rounded-md text-[10px]">
                  {selectedRole}
                </span>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="modalCreatePassword" className="text-xs font-semibold text-gray-700">
                  Create Password <span className="text-red-500">*</span>
                </Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                  <Input
                    id="modalCreatePassword"
                    name="signupPassword"
                    type={showPassword ? "text" : "password"}
                    placeholder="Password (min. 8 characters)"
                    className="pl-10 pr-10 h-10 text-sm border-gray-200 rounded-xl focus-visible:ring-black"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-gray-400 hover:text-gray-700"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <PasswordStrengthMeter password={password} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="modalConfirmPassword" className="text-xs font-semibold text-gray-700">
                  Confirm Password <span className="text-red-500">*</span>
                </Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                  <Input
                    id="modalConfirmPassword"
                    name="signupConfirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    placeholder="Confirm password"
                    className={`pl-10 pr-10 h-10 text-sm border-gray-200 rounded-xl focus-visible:ring-black ${
                      confirmPassword && password !== confirmPassword ? "border-red-400" : ""
                    }`}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-3 text-gray-400 hover:text-gray-700"
                    tabIndex={-1}
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {confirmPassword && password !== confirmPassword && (
                  <p className="text-[11px] text-red-600 font-medium">Passwords do not match.</p>
                )}
              </div>

              <Button
                type="submit"
                className="w-full bg-black text-white hover:bg-neutral-800 font-bold h-10 rounded-xl shadow-xs cursor-pointer"
                disabled={isLoading}
              >
                {isLoading ? "Creating Account..." : "Complete & Continue"}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </form>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AuthModal;
