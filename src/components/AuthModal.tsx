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
import { Phone, Mail, Lock, User, ArrowRight, CheckCircle2, ShieldCheck, KeyRound, AlertTriangle, Eye, EyeOff, Sparkles, HardHat, Home } from "lucide-react";
import { toast } from "sonner";

export interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  title?: string;
  description?: string;
  initialMode?: "login" | "signup";
  roleHint?: UserRole;
}

type ModalView = "login-phone" | "login-phone-otp" | "login-password" | "signup-details" | "signup-otp" | "signup-password";

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  title,
  description,
  initialMode = "login",
  roleHint,
}) => {
  const { signIn, setAuthenticatedUser } = useAuth();

  // Navigation / View State within Modal
  const [view, setView] = useState<ModalView>(initialMode === "signup" ? "signup-details" : "login-phone");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Common Fields
  const [mobilePhone, setMobilePhone] = useState("");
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
      setView(initialMode === "signup" ? "signup-details" : "login-phone");
      setErrorMsg(null);
      setEnteredOtp(["", "", "", "", "", ""]);
      setPassword("");
      setConfirmPassword("");
      if (roleHint) setSelectedRole(roleHint);
    }
  }, [isOpen, initialMode, roleHint]);

  // Timer countdown
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if ((view === "login-phone-otp" || view === "signup-otp") && otpTimer > 0) {
      interval = setInterval(() => setOtpTimer((t) => t - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [view, otpTimer]);

  const handleClose = () => {
    setErrorMsg(null);
    onClose();
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. LOGIN VIA PHONE OTP
  // ─────────────────────────────────────────────────────────────────────────────
  const handleSendLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanDigits = mobilePhone.replace(/\D/g, "").slice(-10);
    if (cleanDigits.length !== 10) {
      toast.error("Please enter a valid 10-digit mobile number.");
      return;
    }

    setIsLoading(true);

    try {
      // Check if user exists in profiles
      const { data: matchedProfiles } = await supabase
        .from("profiles")
        .select("id, phone")
        .or(`phone.eq.${cleanDigits},phone.eq.+91${cleanDigits},email.eq.${cleanDigits}@screww.in`)
        .limit(1);

      if (!matchedProfiles || matchedProfiles.length === 0) {
        setIsLoading(false);
        setErrorMsg(`No account registered with +91 ${cleanDigits}. Please switch to Sign Up to create your account.`);
        return;
      }

      const res = await sendOtp(cleanDigits);
      setIsLoading(false);

      if (res.success) {
        setOtpTimer(60);
        setEnteredOtp(["", "", "", "", "", ""]);
        setView("login-phone-otp");
        toast.success(`Verification code sent to +91 ${cleanDigits}`);
      } else {
        toast.error(res.message || "Failed to send SMS OTP.");
      }
    } catch (err: any) {
      setIsLoading(false);
      toast.error(err.message || "Network error sending OTP.");
    }
  };

  const handleVerifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanDigits = mobilePhone.replace(/\D/g, "").slice(-10);
    const code = enteredOtp.join("");

    if (code.length !== 6) {
      setErrorMsg("Please enter the complete 6-digit code.");
      return;
    }

    setIsLoading(true);

    try {
      const result = verifyOtp(cleanDigits, code);
      if (!result.success) {
        setIsLoading(false);
        setErrorMsg(result.message);
        return;
      }

      // Find user profile
      const { data: matchedProfiles } = await supabase
        .from("profiles")
        .select("id, full_name, email, phone")
        .or(`phone.eq.${cleanDigits},phone.eq.+91${cleanDigits},email.eq.${cleanDigits}@screww.in`)
        .order("created_at", { ascending: false });

      const profileUser = matchedProfiles && matchedProfiles.length > 0 ? matchedProfiles[0] : null;

      if (!profileUser) {
        setIsLoading(false);
        setErrorMsg(`No profile found. Please complete signup.`);
        return;
      }

      // Check if contractor
      const candidateIds = matchedProfiles?.map((p) => p.id) || [profileUser.id];
      const { data: contractorProfiles } = await supabase
        .from("contractor_profiles")
        .select("id, user_id")
        .in("user_id", candidateIds)
        .limit(1);

      const resolvedRole: UserRole = contractorProfiles && contractorProfiles.length > 0 ? "contractor" : "homeowner";

      const customUser = {
        id: profileUser.id,
        email: profileUser.email || `${cleanDigits}@screww.in`,
        user_metadata: {
          full_name: profileUser.full_name,
          phone: cleanDigits,
          role: resolvedRole,
        },
        aud: "authenticated",
        created_at: new Date().toISOString(),
      };

      setAuthenticatedUser(customUser, resolvedRole);
      setIsLoading(false);
      toast.success("Welcome back! Signed in successfully.");
      handleClose();
      onSuccess?.();
    } catch (err: any) {
      setIsLoading(false);
      toast.error("Error verifying login code. Please try again.");
    }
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
  };

  const handleVerifySignupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanPhone = mobilePhone.replace(/\D/g, "").slice(-10);
    const code = enteredOtp.join("");

    if (code.length !== 6) {
      setErrorMsg("Please enter all 6 digits.");
      return;
    }

    setIsLoading(true);
    const verifyRes = verifyOtp(cleanPhone, code);
    setIsLoading(false);

    if (!verifyRes.success) {
      setErrorMsg(verifyRes.message);
      return;
    }

    toast.success("Mobile number verified! Now set your password.");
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
      onSuccess?.();
    } catch (err: any) {
      setIsLoading(false);
      toast.error(err.message || "Failed to finalize registration.");
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="sm:max-w-[440px] p-0 overflow-hidden bg-white border border-border/80 rounded-2xl shadow-2xl">
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-6 pb-4 border-b border-border/50">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <img src="/screww-logo-original.png" alt="SCREWW" className="h-7 w-auto object-contain" />
              <span className="font-display font-black text-sm tracking-wider text-black">SCREWW</span>
            </div>
          </div>
          <DialogTitle className="text-xl font-bold font-display text-foreground">
            {title || (view.startsWith("signup") ? "Create Your Account" : "Sign In to Continue")}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground mt-1 leading-relaxed">
            {description || (
              view.startsWith("signup")
                ? "Sign up in 30 seconds. Your form details are saved and ready to submit."
                : "Sign in with your mobile number. Your form details remain saved!"
            )}
          </DialogDescription>
        </div>

        <div className="p-6 pt-4">
          {/* Top Toggle: Sign In vs Sign Up */}
          <div className="flex bg-muted/60 p-1 rounded-xl mb-5 text-xs font-semibold border border-border/50">
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setView("login-phone");
              }}
              className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition-all ${!view.startsWith("signup")
                  ? "bg-white text-foreground shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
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
              className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition-all ${view.startsWith("signup")
                  ? "bg-white text-foreground shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
                }`}
            >
              Sign Up (New User)
            </button>
          </div>

          {/* Prominent Red Error / Alert Box */}
          {errorMsg && (
            <div className="p-3.5 mb-4 rounded-xl bg-red-50 border-2 border-red-300 text-red-700 text-xs space-y-2 animate-in fade-in shadow-xs">
              <div className="flex items-center gap-2 font-bold text-xs text-red-700">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                Alert
              </div>
              <p className="text-red-700 font-medium leading-relaxed">{errorMsg}</p>
              {errorMsg.includes("already exists") && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    setErrorMsg(null);
                    setView("login-phone");
                  }}
                  className="w-full text-xs font-bold h-8 bg-red-600 hover:bg-red-700 text-white"
                >
                  Click here to Log In
                </Button>
              )}
              {errorMsg.includes("No account") && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setErrorMsg(null);
                    setView("signup-details");
                  }}
                  className="w-full text-xs font-bold h-8 border-red-300 text-red-700 hover:bg-red-100"
                >
                  Click here to Sign Up
                </Button>
              )}
              {errorMsg.includes("Incorrect password") && (
                <div className="flex flex-col gap-1.5 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setErrorMsg(null);
                      setView("login-phone");
                    }}
                    className="w-full text-xs font-bold h-8 border-red-300 text-red-700 hover:bg-red-100 bg-white"
                  >
                    Log In with Mobile OTP Instead
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      window.location.href = "/auth?forgot=true";
                    }}
                    className="text-[11px] font-bold text-red-700 hover:underline text-center pt-0.5"
                  >
                    Or reset password via Forgot Password →
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ───────────────────────────────────────────────────────────────────────── */}
          {/* VIEW: LOGIN PHONE */}
          {/* ───────────────────────────────────────────────────────────────────────── */}
          {view === "login-phone" && (
            <form onSubmit={handleSendLoginOtp} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="modalLoginPhone" className="text-xs font-semibold">
                  Mobile Number <span className="text-red-500 font-bold">*</span>
                </Label>
                <div className="flex gap-2">
                  <span className="h-10 px-3 bg-muted rounded-md flex items-center text-xs font-semibold text-gray-600 border border-input">
                    +91
                  </span>
                  <div className="relative flex-1">
                    <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="modalLoginPhone"
                      type="tel"
                      placeholder="Enter 10-digit mobile"
                      className="pl-10 h-10 text-sm font-medium"
                      value={mobilePhone}
                      onChange={(e) => {
                        setMobilePhone(e.target.value.replace(/\D/g, "").slice(0, 10));
                        setErrorMsg(null);
                      }}
                      required
                      autoFocus
                    />
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">We'll send a 6-digit SMS verification code to sign you in.</p>
              </div>

              <Button
                type="submit"
                className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-bold h-10 shadow-sm"
                disabled={isLoading || mobilePhone.replace(/\D/g, "").length !== 10}
              >
                {isLoading ? "Sending Code..." : "Send Verification Code"}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setView("login-password");
                  }}
                  className="text-xs text-muted-foreground hover:text-foreground underline font-medium"
                >
                  Or sign in with password instead
                </button>
              </div>
            </form>
          )}

          {/* ───────────────────────────────────────────────────────────────────────── */}
          {/* VIEW: LOGIN OTP */}
          {/* ───────────────────────────────────────────────────────────────────────── */}
          {view === "login-phone-otp" && (
            <form onSubmit={handleVerifyLoginOtp} className="space-y-4">
              <div className="p-2.5 rounded-lg bg-primary/5 border border-primary/15 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">
                  OTP sent to <strong className="text-foreground">+91 {mobilePhone}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setView("login-phone");
                  }}
                  className="text-primary font-bold hover:underline"
                >
                  Change
                </button>
              </div>

              <div className="space-y-2">
                <Label className="block text-xs font-semibold text-center">Enter 6-Digit Code</Label>
                <div className="flex justify-between gap-1.5 max-w-[280px] mx-auto py-1">
                  {enteredOtp.map((digit, idx) => (
                    <input
                      key={idx}
                      id={`modal-otp-input-${idx}`}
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
                          document.getElementById(`modal-otp-input-${idx + 1}`)?.focus();
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Backspace" && !enteredOtp[idx] && idx > 0) {
                          document.getElementById(`modal-otp-input-${idx - 1}`)?.focus();
                        }
                      }}
                      className="w-10 h-12 text-center text-lg font-bold rounded-lg border-2 border-border focus:border-primary focus:ring-1 focus:ring-primary/20 bg-background text-foreground outline-none"
                    />
                  ))}
                </div>
              </div>

              <Button
                type="submit"
                className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-bold h-10 shadow-sm"
                disabled={isLoading || enteredOtp.join("").length !== 6}
              >
                {isLoading ? "Verifying..." : "Verify & Sign In"}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>

              <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
                {otpTimer > 0 ? (
                  <span>Resend in {otpTimer}s</span>
                ) : (
                  <button
                    type="button"
                    onClick={handleSendLoginOtp}
                    className="text-primary font-bold hover:underline"
                  >
                    Resend Code
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setView("login-password")}
                  className="hover:underline"
                >
                  Use password
                </button>
              </div>
            </form>
          )}

          {/* ───────────────────────────────────────────────────────────────────────── */}
          {/* VIEW: LOGIN PASSWORD */}
          {/* ───────────────────────────────────────────────────────────────────────── */}
          {view === "login-password" && (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="modalPasswordIdentifier" className="text-xs font-semibold">
                  Mobile Number or Email <span className="text-red-500 font-bold">*</span>
                </Label>
                <div className="relative">
                  <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="modalPasswordIdentifier"
                    placeholder="Mobile or email"
                    className="pl-10 h-10 text-sm"
                    value={mobilePhone}
                    onChange={(e) => {
                      setMobilePhone(e.target.value);
                      setErrorMsg(null);
                    }}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="modalPasswordInput" className="text-xs font-semibold">
                  Password <span className="text-red-500 font-bold">*</span>
                </Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="modalPasswordInput"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter password"
                    className="pl-10 pr-10 h-10 text-sm"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setErrorMsg(null);
                    }}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-bold h-10 shadow-sm"
                disabled={isLoading}
              >
                {isLoading ? "Signing in..." : "Sign In"}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setView("login-phone");
                  }}
                  className="text-xs text-muted-foreground hover:text-foreground underline font-medium"
                >
                  Or sign in with SMS OTP instead
                </button>
              </div>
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
                  className={`p-2.5 rounded-xl border text-left transition-all flex items-center gap-2 ${selectedRole === "homeowner"
                      ? "border-primary bg-primary/10 text-foreground font-bold"
                      : "border-border text-muted-foreground hover:bg-muted/40"
                    }`}
                >
                  <Home className="h-4 w-4 text-primary shrink-0" />
                  <div>
                    <p className="text-xs leading-none">Homeowner</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Post projects</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRole("contractor")}
                  className={`p-2.5 rounded-xl border text-left transition-all flex items-center gap-2 ${selectedRole === "contractor"
                      ? "border-primary bg-primary/10 text-foreground font-bold"
                      : "border-border text-muted-foreground hover:bg-muted/40"
                    }`}
                >
                  <HardHat className="h-4 w-4 text-primary shrink-0" />
                  <div>
                    <p className="text-xs leading-none">Contractor / Trade</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Builders, Electricians, Plumbers, Interior Designers, Planners & all trades</p>
                  </div>
                </button>
              </div>

              {selectedRole === "contractor" && (
                <div className="p-2.5 rounded-xl bg-gray-100 border border-gray-200 text-gray-700 text-xs flex items-start gap-2 animate-in fade-in">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-gray-500 mt-0.5" />
                  <div className="leading-relaxed">
                    <span className="font-bold text-gray-900">Note: </span>
                    <span>Only contractors with their own dedicated work teams are allowed to sign up. Individual workers are not eligible for onboarding at this stage.</span>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="modalSignupName" className="text-xs font-semibold">
                  Full Name <span className="text-red-500 font-bold">*</span>
                </Label>
                <div className="relative">
                  <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="modalSignupName"
                    placeholder="Your full name"
                    className="pl-10 h-10 text-sm"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      setErrorMsg(null);
                    }}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="modalSignupPhone" className="text-xs font-semibold">
                  Mobile Number <span className="text-red-500 font-bold">*</span>
                </Label>
                <div className="flex gap-2">
                  <span className="h-10 px-3 bg-muted rounded-md flex items-center text-xs font-semibold text-gray-600 border border-input">
                    +91
                  </span>
                  <div className="relative flex-1">
                    <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="modalSignupPhone"
                      type="tel"
                      placeholder="10-digit mobile"
                      className="pl-10 h-10 text-sm"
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

              <Button
                type="submit"
                className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-bold h-10 shadow-sm"
                disabled={isLoading || !fullName.trim() || mobilePhone.replace(/\D/g, "").length !== 10}
              >
                {isLoading ? "Sending Code..." : "Send Verification Code"}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </form>
          )}

          {/* ───────────────────────────────────────────────────────────────────────── */}
          {/* VIEW: SIGNUP OTP */}
          {/* ───────────────────────────────────────────────────────────────────────── */}
          {view === "signup-otp" && (
            <form onSubmit={handleVerifySignupOtp} className="space-y-4">
              <div className="p-2.5 rounded-lg bg-primary/5 border border-primary/15 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">
                  Code sent to <strong className="text-foreground">+91 {mobilePhone}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setView("signup-details")}
                  className="text-primary font-bold hover:underline"
                >
                  Edit
                </button>
              </div>

              <div className="space-y-2">
                <Label className="block text-xs font-semibold text-center">Enter 6-Digit Code</Label>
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
                      className="w-10 h-12 text-center text-lg font-bold rounded-lg border-2 border-border focus:border-primary focus:ring-1 focus:ring-primary/20 bg-background text-foreground outline-none"
                    />
                  ))}
                </div>
              </div>

              <Button
                type="submit"
                className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-bold h-10 shadow-sm"
                disabled={isLoading || enteredOtp.join("").length !== 6}
              >
                {isLoading ? "Verifying..." : "Verify Code & Set Password"}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>

              <div className="text-center text-xs text-muted-foreground pt-1">
                {otpTimer > 0 ? (
                  <span>Resend code in {otpTimer}s</span>
                ) : (
                  <button
                    type="button"
                    onClick={handleSendSignupOtp}
                    className="text-primary font-bold hover:underline"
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
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs">
                <span className="text-emerald-800 font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  +91 {mobilePhone} Verified
                </span>
                <span className="capitalize font-medium text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full text-[10px]">
                  {selectedRole}
                </span>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="modalCreatePassword" className="text-xs font-semibold">
                  Create Password <span className="text-red-500 font-bold">*</span>
                </Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="modalCreatePassword"
                    type={showPassword ? "text" : "password"}
                    placeholder="Min 8 chars, mixed letters & numbers"
                    className="pl-10 pr-10 h-10 text-sm"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <PasswordStrengthMeter password={password} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="modalConfirmPassword" className="text-xs font-semibold">
                  Confirm Password <span className="text-red-500 font-bold">*</span>
                </Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="modalConfirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    placeholder="Re-enter password"
                    className={`pl-10 pr-10 h-10 text-sm ${confirmPassword && password !== confirmPassword ? "border-destructive" : ""
                      }`}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
                    tabIndex={-1}
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {confirmPassword && password !== confirmPassword && (
                  <p className="text-[11px] text-destructive font-medium">Passwords do not match.</p>
                )}
                {confirmPassword && password === confirmPassword && (
                  <p className="text-[11px] text-green-600 font-medium">✓ Passwords match</p>
                )}
              </div>

              <Button
                type="submit"
                className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-bold h-10 shadow-sm"
                disabled={isLoading}
              >
                {isLoading ? "Creating Account..." : "Complete & Continue"}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </form>
          )}

          <div className="mt-4 pt-3 border-t border-border/40 text-center space-y-1">
            <span className="text-[11px] text-muted-foreground flex items-center justify-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              Your filled details on the page remain safe and intact
            </span>
            <div className="pt-0.5">
              <a
                href="/auth?mode=login"
                onClick={() => handleClose()}
                className="text-[11px] text-muted-foreground hover:text-foreground underline transition-colors"
              >
                Prefer full screen? Open full sign in page →
              </a>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AuthModal;
