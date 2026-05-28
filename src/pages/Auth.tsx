import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Shield, Wrench, Home, HardHat, Mail, Lock, User, ArrowRight, ArrowLeft, CheckCircle2, Package, Phone as PhoneIcon, Clock, ShieldCheck, MapPin, Building, Briefcase, FileText, Globe, Upload, Camera, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trades, indianCities } from "@/data/seedData";
import { Progress } from "@/components/ui/progress";
import { sendOtp, verifyOtp } from "@/services/otpService";

type AuthStep = "login" | "signup-role" | "signup-form" | "forgot-password-input" | "reset-password" | "pending-approval" | "otp-verify";
type SelectedRole = "homeowner" | "contractor" | "supplier" | null;

const Auth = () => {
  const [step, setStep] = useState<AuthStep>("login");
  const [selectedRole, setSelectedRole] = useState<SelectedRole>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  
  // OTP Verification States
  const [generatedOtp, setGeneratedOtp] = useState("");
  const [enteredOtp, setEnteredOtp] = useState(["", "", "", "", "", ""]);
  const [otpTimer, setOtpTimer] = useState(60);
  const [otpError, setOtpError] = useState("");
  
  // Contractor specific fields
  const [businessName, setBusinessName] = useState("");
  const [category, setCategory] = useState("general");
  const [yearsExperience, setYearsExperience] = useState("");
  const [bio, setBio] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [aadharNumber, setAadharNumber] = useState("");
  const [referenceDetails, setReferenceDetails] = useState("");
  const [occupation, setOccupation] = useState("");
  
  // Wizard & Media states
  const [signupSubStep, setSignupSubStep] = useState(0);
  const [contractorPhoto, setContractorPhoto] = useState<File | null>(null);
  const [portfolioPhotos, setPortfolioPhotos] = useState<File[]>([]);
  const [previews, setPreviews] = useState<{ contractorPhoto?: string, portfolio: string[] }>({ portfolio: [] });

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
    // Check if we just landed from a verification email
    const hash = window.location.hash;
    const searchParams = new URLSearchParams(window.location.search);
    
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

  const startOtpVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole) return;
    
    // 10-digit phone validation
    const phoneDigits = phone.replace(/\D/g, "");
    if (phoneDigits.length !== 10) {
      toast.error("Phone number must be exactly 10 digits");
      return;
    }

    // Contractor must select occupation
    if (selectedRole === "contractor" && !occupation) {
      toast.error("Please select your occupation/trade");
      return;
    }

    setIsLoading(true);
    setEnteredOtp(["", "", "", "", "", ""]);
    setOtpTimer(60);
    setOtpError("");

    try {
      const result = await sendOtp(phoneDigits);
      if (result.success) {
        setGeneratedOtp(result.otp);
        setStep("otp-verify");
        toast.success(result.message, { duration: 10000 });
      } else {
        toast.error(result.message);
      }
    } catch (err) {
      // Fallback: generate local OTP
      const fallbackOtp = Math.floor(100000 + Math.random() * 900000).toString();
      setGeneratedOtp(fallbackOtp);
      setStep("otp-verify");
      toast.success(`OTP: ${fallbackOtp} (SMS delivery pending)`, { duration: 15000 });
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtpAndSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    const enteredCode = enteredOtp.join("");
    if (enteredCode.length !== 6) {
      setOtpError("Please enter all 6 digits.");
      return;
    }
    if (enteredCode !== generatedOtp) {
      setOtpError("Invalid OTP code. Please try again.");
      toast.error("Incorrect verification code.");
      return;
    }

    setIsLoading(true);

    const signupMeta: Record<string, string> = {
      full_name: fullName,
      phone,
      role: selectedRole!
    };
    
    // Attach occupation for contractors
    if (selectedRole === "contractor" && occupation) {
      signupMeta.occupation = occupation;
    }

    const { data, error } = await signUp(email, password, signupMeta);
    
    if (error) {
      toast.error(error.message);
      setIsLoading(false);
      return;
    }

    toast.success("Phone verified and account created! Please login to complete your profile.");
    setStep("login");
    setIsLoading(false);
  };

  const handleResendOtp = async () => {
    const phoneDigits = phone.replace(/\D/g, "");
    setEnteredOtp(["", "", "", "", "", ""]);
    setOtpTimer(60);
    setOtpError("");
    setIsLoading(true);

    try {
      const result = await sendOtp(phoneDigits);
      if (result.success) {
        setGeneratedOtp(result.otp);
        toast.success(result.message, { duration: 10000 });
      } else {
        toast.error(result.message);
      }
    } catch (err) {
      const fallbackOtp = Math.floor(100000 + Math.random() * 900000).toString();
      setGeneratedOtp(fallbackOtp);
      toast.success(`OTP: ${fallbackOtp} (SMS delivery pending)`, { duration: 15000 });
    } finally {
      setIsLoading(false);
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
        <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary/90 to-accent/30" />
        <div className="relative z-10 text-primary-foreground max-w-lg">
          <div className="flex items-center gap-3 mb-8">
            <img src="/screww-logo.png" alt="SCREWW Logo" className="h-12 w-auto object-contain" />
            <span className="font-display text-3xl font-extrabold tracking-tight">SCREWW</span>
          </div>
          <h1 className="font-display text-4xl font-bold leading-tight mb-4">
            Build Smart.<br />Build Right.
          </h1>
          <p className="text-lg text-primary-foreground/80 mb-8">
            From foundation to finish — find verified contractors, quality materials, and expert guidance all in one place.
          </p>
          <div className="space-y-4">
            {[
              "10,000+ Verified Professionals",
              "Transparent Pricing & Reviews",
              "Secure & Trusted Platform",
            ].map((item) => (
              <div key={item} className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-accent" />
                <span className="text-primary-foreground/90">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right auth panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-2.5 mb-8">
            <img src="/screww-logo.png" alt="SCREWW Logo" className="h-9 w-auto object-contain" />
            <span className="font-display text-xl font-extrabold tracking-tight">SCREWW</span>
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
                  <Button type="submit" className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-semibold" size="lg" disabled={isLoading}>
                    {isLoading ? "Signing in..." : "Continue"}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>

                <div className="relative my-6">
                  <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border" /></div>
                  <div className="relative flex justify-center text-xs"><span className="bg-background px-2 text-muted-foreground">or</span></div>
                </div>

                <Button
                  variant="outline"
                  className="w-full"
                  size="lg"
                  onClick={async () => {
                    const { error } = await (supabase.auth as any).signInWithOAuth({
                      provider: "google",
                      options: {
                        redirectTo: window.location.origin + "/auth",
                      },
                    });
                    if (error) toast.error(error.message || "Google sign-in failed");
                  }}
                >
                  <svg className="h-5 w-5 mr-2" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                  Continue with Google
                </Button>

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
                    className="w-full flex items-center gap-4 p-5 rounded-xl border-2 border-border hover:border-accent hover:bg-accent/5 transition-all text-left group"
                  >
                    <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-accent/10 group-hover:bg-accent/20 transition-colors shrink-0">
                      <HardHat className="h-7 w-7 text-accent" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-0.5">
                        <p className="font-display font-bold text-foreground">I am a Contractor / Professional</p>
                        <Badge variant="outline" className="text-[9px] h-4 px-1.5 bg-accent/10 border-accent/20 text-accent uppercase font-bold tracking-tighter">Manual Review</Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">Get leads, showcase your work & grow</p>
                    </div>
                    <ArrowRight className="ml-auto h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                  </button>

                  <button
                    onClick={() => { setSelectedRole("supplier"); setSignupSubStep(0); setStep("signup-form"); }}
                    className="w-full flex items-center gap-4 p-5 rounded-xl border-2 border-border hover:border-amber-500 hover:bg-amber-500/5 transition-all text-left group"
                  >
                    <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-amber-500/10 group-hover:bg-amber-500/20 transition-colors shrink-0">
                      <Package className="h-7 w-7 text-amber-500" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-0.5">
                        <p className="font-display font-bold text-foreground">I am a Material Supplier</p>
                        <Badge variant="outline" className="text-[9px] h-4 px-1.5 bg-amber-500/10 border-amber-500/20 text-amber-600 uppercase font-bold tracking-tighter">Manual Review</Badge>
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
                      <Package className="h-5 w-5 text-amber-500" />
                    )}
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {selectedRole === "homeowner" ? "Homeowner" : selectedRole === "contractor" ? "Contractor" : "Supplier"} Account
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    Create your account
                  </h2>
                </div>

                <form onSubmit={startOtpVerification} className="space-y-4">
                  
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
                        <Input id="signupPassword" type="password" placeholder="Min 6 characters" className="pl-10" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="phone">Phone Number</Label>
                      <div className="relative">
                        <PhoneIcon className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input 
                          id="phone" 
                          type="tel" 
                          placeholder="9876543210" 
                          className="pl-10" 
                          value={phone} 
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, "").slice(0, 10);
                            setPhone(val);
                          }} 
                          required 
                        />
                      </div>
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

                  <Button type="submit" className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-semibold" size="lg" disabled={isLoading}>
                    {isLoading ? "Processing..." : "Verify & Sign Up"}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>

                <div className="relative my-6">
                  <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border" /></div>
                  <div className="relative flex justify-center text-xs"><span className="bg-background px-2 text-muted-foreground">or</span></div>
                </div>

                <Button
                  variant="outline"
                  className="w-full"
                  size="lg"
                  onClick={async () => {
                    localStorage.setItem("oauth_signup_role", selectedRole || "homeowner");
                    const { error } = await (supabase.auth as any).signInWithOAuth({
                      provider: "google",
                      options: {
                        redirectTo: window.location.origin + "/auth",
                      },
                    });
                    if (error) toast.error(error.message || "Google sign-in failed");
                  }}
                >
                  <svg className="h-5 w-5 mr-2" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                  Sign up with Google
                </Button>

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
                      Security Verification
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    Verify Phone Number
                  </h2>
                  <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                    We've sent a 6-digit verification code to <span className="font-semibold text-foreground">+91 {phone}</span>. Please enter it below.
                  </p>
                </div>

                <form onSubmit={handleVerifyOtpAndSignup} className="space-y-6">
                  <div className="space-y-2">
                    <Label className="text-center block text-sm font-semibold">Enter 6-Digit OTP</Label>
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

                  <Button type="submit" className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-semibold" size="lg" disabled={isLoading}>
                    {isLoading ? "Verifying..." : "Verify & Sign Up"}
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
                      <Input id="newPassword" type="password" placeholder="Min 6 characters" className="pl-10" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
                    </div>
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
