import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Shield, Home, HardHat, Mail, Lock, User, ArrowRight, ArrowLeft, CheckCircle2, Package, Clock, ShieldCheck, Globe, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trades } from "@/data/seedData";
import PasswordStrengthMeter from "@/components/PasswordStrengthMeter";

type AuthStep = "login" | "signup-role" | "signup-form" | "forgot-password-input" | "reset-password" | "pending-approval" | "otp-verify";
type SelectedRole = "homeowner" | "contractor" | "supplier" | null;

export const validatePasswordStrength = (pwd: string): { isValid: boolean; message?: string } => {
  if (!pwd || pwd.length < 8) {
    return { isValid: false, message: "Password must be at least 8 characters long." };
  }
  if (!/[A-Z]/.test(pwd)) {
    return { isValid: false, message: "Password must contain at least one uppercase letter (A-Z)." };
  }
  if (!/[a-z]/.test(pwd)) {
    return { isValid: false, message: "Password must contain at least one lowercase letter (a-z)." };
  }
  if (!/[0-9!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pwd)) {
    return { isValid: false, message: "Password must contain at least one number or special character." };
  }
  return { isValid: true };
};

const Auth = () => {
  const [step, setStep] = useState<AuthStep>("login");
  const [selectedRole, setSelectedRole] = useState<SelectedRole>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  // Email OTP Verification States
  const [enteredOtp, setEnteredOtp] = useState(["", "", "", "", "", ""]);
  const [otpTimer, setOtpTimer] = useState(60);
  const [otpError, setOtpError] = useState("");
  
  // Contractor specific fields
  const [occupation, setOccupation] = useState("");
  
  // Wizard state
  const [signupSubStep, setSignupSubStep] = useState(0);

  // Prevents redirect during email OTP verification flow
  const isSigningUpRef = useRef(false);

  const { signIn, signUp, setUserRole, resetPassword, updatePassword, authEvent, user, role, loading } = useAuth();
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
    const handleOAuthRedirect = async () => {
      // Block redirect while user is in the email OTP signup flow
      if (isSigningUpRef.current) return;

      if (authEvent === "SIGNED_IN" && user && role && !loading) {
        if (role === "contractor") {
          const { data: contractorProfile } = await supabase
            .from("contractor_profiles")
            .select("onboarding_completed")
            .eq("user_id", user.id)
            .single();
          
          if (contractorProfile?.onboarding_completed) {
            navigate("/dashboard");
          } else {
            navigate("/onboarding");
          }
        } else if (role === "supplier") {
          const { data: supplierProfile } = await supabase
            .from("supplier_profiles")
            .select("onboarding_completed")
            .eq("user_id", user.id)
            .single();
          
          navigate(supplierProfile?.onboarding_completed ? "/supplier-dashboard" : "/supplier-onboarding");
        } else if (role === "admin") {
          navigate("/admin");
        } else {
          navigate("/contractors");
        }
      }
    };

    handleOAuthRedirect();
  }, [authEvent, user, role, loading, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    const { error, role } = await signIn(email, password);
    setIsLoading(false);
    if (error) {
      if (error.message.includes("Email not confirmed")) {
        toast.error("Please verify your email/phone first.");
      } else {
        toast.error(error.message);
      }
    } else {
      toast.success("Welcome back!");
      if (role === "contractor") {
        // Check if contractor has completed onboarding
        const { data: contractorProfile } = await supabase
          .from("contractor_profiles")
          .select("onboarding_completed")
          .eq("user_id", (await supabase.auth.getUser()).data.user?.id || "")
          .single();
        
        if (contractorProfile?.onboarding_completed) {
          navigate("/dashboard");
        } else {
          navigate("/onboarding");
        }
      } else if (role === "supplier") {
        // Check if supplier has completed onboarding
        const { data: supplierProfile } = await supabase
          .from("supplier_profiles")
          .select("onboarding_completed")
          .eq("user_id", (await supabase.auth.getUser()).data.user?.id || "")
          .single();
        
        navigate(supplierProfile?.onboarding_completed ? "/supplier-dashboard" : "/supplier-onboarding");
      } else if (role === "admin") {
        navigate("/admin");
      } else {
        navigate("/contractors");
      }
    }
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
      toast.error("Please select a role");
      return;
    }
    if (!email || !password || !confirmPassword || !fullName) {
      toast.error("Please fill in all fields");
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

    // Block the redirect useEffect while in OTP flow
    isSigningUpRef.current = true;

    setIsLoading(true);

    const cleanEmail = email.trim().toLowerCase();

    // Check if an account with this email already exists in profiles
    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("id")
      .ilike("email", cleanEmail)
      .maybeSingle();

    if (existingProfile) {
      isSigningUpRef.current = false;
      setIsLoading(false);
      toast.error("An account with this email address already exists. Please log in instead.", { duration: 6000 });
      setStep("login");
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
      toast.error(errMsg);
      return;
    }

    setStep("otp-verify");
    toast.success(`Verification code sent to ${email}. Check your inbox!`, { duration: 8000 });
  };

  const handleVerifyEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const enteredCode = enteredOtp.join("");
    if (enteredCode.length !== 6) {
      setOtpError("Please enter all 6 digits.");
      return;
    }

    setIsLoading(true);
    setOtpError("");

    const metadata: Record<string, string> = {
      full_name: fullName,
      role: selectedRole!,
    };
    if (selectedRole === "contractor" && occupation) {
      metadata.occupation = occupation;
    }

    // Call edge function to verify OTP and create confirmed user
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

    toast.success("Email verified! Account created. Please sign in.");
    isSigningUpRef.current = false;
    setStep("login");
  };

  const handleResendEmailOtp = async () => {
    setEnteredOtp(["", "", "", "", "", ""]);
    setOtpTimer(60);
    setOtpError("");
    setIsLoading(true);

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
    const pwdCheck = validatePasswordStrength(password);
    if (!pwdCheck.isValid) {
      toast.error(pwdCheck.message);
      return;
    }
    setIsLoading(true);
    const { error } = await updatePassword(password);
    setIsLoading(false);
    
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Password updated successfully!");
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
      {/* Left branding panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-primary relative overflow-hidden items-center justify-center p-12">
        <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary/95 to-[hsl(224,58%,18%)]" />
        {/* Blue Tiles grid pattern */}
        <div className="absolute inset-0 opacity-10 pointer-events-none" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='48' height='48' viewBox='0 0 48 48' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%2360a5fa' fill-opacity='0.4'%3E%3Cpath d='M0 0h24v24H0zM24 24h24v24H24z'/%3E%3Cpath d='M24 0h24v24H0zM0 24h24v24H0z' fill='%233b82f6' fill-opacity='0.2'/%3E%3C/g%3E%3C/svg%3E")`,
        }} />
        <div className="relative z-10 text-primary-foreground max-w-lg">
          <div className="flex items-center gap-1.5 mb-8 -ml-2">
            <img src="/screww-logo.png" alt="SCREWW Logo" className="h-20 md:h-24 w-auto object-contain brightness-0 invert drop-shadow-md shrink-0" />
            <span className="font-display text-3xl md:text-4xl font-black tracking-tight text-white">SCREWW</span>
          </div>
          <h1 className="font-display text-4xl font-bold leading-tight text-white mb-4">
            Build Smart.<br />Build Right.
          </h1>
          <p className="text-lg text-white/90 font-medium mb-8">
            From foundation to finish — find verified contractors, quality materials, and expert guidance all in one place.
          </p>
          <div className="space-y-4">
            {[
              "Transparent Pricing & Reviews",
              "Secure & Trusted Platform",
            ].map((item) => (
              <div key={item} className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-white" />
                <span className="text-white font-medium">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right auth panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-1.5 mb-8 -ml-2">
            <img src="/screww-logo.png" alt="SCREWW Logo" className="h-16 w-auto object-contain shrink-0" />
            <span className="font-display text-2xl font-black tracking-tight">SCREWW</span>
          </div>

          <AnimatePresence mode="wait">
            {step === "login" && (
              <motion.div key="login" {...fadeVariants} transition={{ duration: 0.2 }}>
                <div className="mb-8">
                  <h2 className="font-display text-2xl font-bold text-foreground">Welcome back</h2>
                  <p className="text-muted-foreground mt-1">Sign in to your account</p>
                </div>

                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input id="email" type="email" placeholder="you@example.com" className="pl-10" value={email} onChange={(e) => setEmail(e.target.value)} required />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <Label htmlFor="password">Password</Label>
                       <button 
                         type="button" 
                         onClick={() => setStep("forgot-password-input")}
                         className="text-xs text-primary font-medium hover:underline"
                       >
                        Forgot Password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input id="password" type="password" placeholder="••••••••" className="pl-10" value={password} onChange={(e) => setPassword(e.target.value)} required />
                    </div>
                  </div>
                  <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold" size="lg" disabled={isLoading}>
                    {isLoading ? "Signing in..." : "Continue"}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>

                <div className="mt-6 flex items-center gap-3 rounded-lg bg-muted/50 p-3">
                  <Shield className="h-5 w-5 text-primary" />
                  <span className="text-xs text-muted-foreground">Verified & Secure Platform — Trusted by homeowners & professionals</span>
                </div>

                <p className="mt-6 text-center text-sm text-muted-foreground">
                  Don't have an account?{" "}
                  <button onClick={() => setStep("signup-role")} className="text-primary font-semibold hover:underline">
                    Sign up free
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

                <div className="space-y-4">
                  <button
                    onClick={() => { setSelectedRole("homeowner"); setSignupSubStep(0); setStep("signup-form"); }}
                    className="w-full flex items-center gap-4 p-5 rounded-xl border-2 border-border hover:border-primary hover:bg-primary/5 transition-all text-left group"
                  >
                    <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10 group-hover:bg-primary/20 transition-colors">
                      <Home className="h-7 w-7 text-primary" />
                    </div>
                    <div>
                      <p className="font-display font-bold text-foreground">I want to build my home</p>
                      <p className="text-sm text-muted-foreground">Find contractors, materials & guidance</p>
                    </div>
                    <ArrowRight className="ml-auto h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
                  </button>

                  <button
                    onClick={() => { setSelectedRole("contractor"); setSignupSubStep(0); setStep("signup-form"); }}
                    className="w-full flex items-center gap-4 p-5 rounded-xl border-2 border-border hover:border-primary hover:bg-primary/5 transition-all text-left group"
                  >
                    <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10 group-hover:bg-primary/20 transition-colors shrink-0">
                      <HardHat className="h-7 w-7 text-primary" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-0.5">
                        <p className="font-display font-bold text-foreground">I am a Contractor / Professional</p>
                        <Badge variant="outline" className="text-[9px] h-4 px-1.5 bg-primary/10 border-primary/20 text-primary uppercase font-bold tracking-tighter">Manual Review</Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">Get leads, showcase your work & grow</p>
                    </div>
                    <ArrowRight className="ml-auto h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                  </button>

                  <button
                    onClick={() => { setSelectedRole("supplier"); setSignupSubStep(0); setStep("signup-form"); }}
                    className="w-full flex items-center gap-4 p-5 rounded-xl border-2 border-border hover:border-primary hover:bg-primary/5 transition-all text-left group"
                  >
                    <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10 group-hover:bg-primary/20 transition-colors shrink-0">
                      <Package className="h-7 w-7 text-primary" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-0.5">
                        <p className="font-display font-bold text-foreground">I am a Material Supplier</p>
                        <Badge variant="outline" className="text-[9px] h-4 px-1.5 bg-primary/10 border-primary/20 text-primary uppercase font-bold tracking-tighter">Manual Review</Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">List products & manage bulk orders</p>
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
                      <Home className="h-5 w-5 text-primary" />
                    ) : selectedRole === "contractor" ? (
                      <HardHat className="h-5 w-5 text-accent" />
                    ) : (
                      <Package className="h-5 w-5 text-primary" />
                    )}
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {selectedRole === "homeowner" ? "Homeowner" : selectedRole === "contractor" ? "Contractor" : "Supplier"} Account
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    Create your account
                  </h2>
                </div>

                <form onSubmit={handleSignUp} className="space-y-4">
                  
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="fullName">Full Name</Label>
                      <div className="relative">
                        <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input id="fullName" placeholder="Your full name" className="pl-10" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="signupEmail">Email</Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input id="signupEmail" type="email" placeholder="you@example.com" className="pl-10" value={email} onChange={(e) => setEmail(e.target.value)} required />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="signupPassword">Password</Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="signupPassword"
                          type={showPassword ? "text" : "password"}
                          placeholder="Min 8 chars, upper, lower & number"
                          className="pl-10 pr-10"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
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
                      <PasswordStrengthMeter password={password} />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="confirmPassword">Confirm Password</Label>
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
                        <p className="text-xs text-green-600 font-medium flex items-center gap-1">
                          <span>✓</span> Passwords match
                        </p>
                      )}
                    </div>
                  </div>

                  {selectedRole === "contractor" && (
                    <div className="space-y-2">
                      <Label htmlFor="occupation">Occupation / Trade *</Label>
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

                  {(selectedRole === "contractor" || selectedRole === "supplier") && (
                    <div className="mt-4 p-4 rounded-xl bg-primary/5 border border-primary/10 text-xs text-muted-foreground">
                      <p className="font-semibold text-foreground flex items-center gap-2 mb-1">
                        <Shield className="h-4 w-4 text-primary" /> Professional Onboarding
                      </p>
                      <p>As a {selectedRole}, you'll complete your professional profile and verification steps (Aadhar, Work Photos, Business Info) after your first login.</p>
                    </div>
                  )}

                  <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold shadow-md shadow-primary/25" size="lg" disabled={isLoading}>
                    {isLoading ? "Sending code..." : "Continue with Email"}
                    <Mail className="ml-2 h-4 w-4" />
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
                    <ShieldCheck className="h-5 w-5 text-accent animate-pulse" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Email Verification
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    Check your Email
                  </h2>
                  <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                    We've sent a 6-digit verification code to{" "}
                    <span className="font-semibold text-foreground">{email}</span>.{" "}
                    Please enter it below.
                  </p>
                </div>

                <form onSubmit={handleVerifyEmailOtp} className="space-y-6">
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
                    {isLoading ? "Verifying..." : "Verify Email & Create Account"}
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
                      onClick={handleResendEmailOtp}
                      type="button"
                      className="text-primary font-semibold hover:underline"
                    >
                      Resend Verification Code
                    </button>
                  )}
                </div>

                <div className="mt-4 flex items-center gap-2 rounded-lg bg-muted/50 p-3">
                  <Mail className="h-4 w-4 text-primary shrink-0" />
                  <span className="text-xs text-muted-foreground">Check your spam/junk folder if you don't see it in your inbox.</span>
                </div>
              </motion.div>
            )}

            {step === "forgot-password-input" && (
              <motion.div key="forgot-input" {...fadeVariants} transition={{ duration: 0.2 }}>
                <button onClick={() => setStep("login")} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6">
                  <ArrowLeft className="h-4 w-4" /> Back to login
                </button>
                <div className="mb-8">
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    Reset Password
                  </h2>
                  <p className="text-muted-foreground mt-1">
                    Enter your registered email address
                  </p>
                </div>

                <form onSubmit={handleForgotPassword} className="space-y-4">
                  <div className="space-y-2">
                    <Label>Email Address</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input 
                        type="email" 
                        placeholder="you@example.com" 
                        className="pl-10 h-12 rounded-xl" 
                        value={email} 
                        onChange={(e) => setEmail(e.target.value)} 
                        required 
                      />
                    </div>
                  </div>
                  <Button type="submit" className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-semibold" size="lg" disabled={isLoading}>
                    {isLoading ? "Sending..." : "Send Reset Code"}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>
              </motion.div>
            )}
            {step === "reset-password" && (
              <motion.div key="reset" {...fadeVariants} transition={{ duration: 0.2 }}>
                <div className="mb-8">
                  <h2 className="font-display text-2xl font-bold text-foreground">Set New Password</h2>
                  <p className="text-muted-foreground mt-1">Please enter your new password</p>
                </div>
                <form onSubmit={handleUpdatePassword} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="newPassword">New Password</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input id="newPassword" type="password" placeholder="Min 8 chars, upper, lower & number" className="pl-10" value={password} onChange={(e) => setPassword(e.target.value)} required />
                    </div>
                    <PasswordStrengthMeter password={password} />
                  </div>
                  <Button type="submit" className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-semibold" size="lg" disabled={isLoading}>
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
