/**
 * The one sign-in / sign-up / password-reset flow, used by the /auth page and the auth modal.
 *
 * Mobile number only (India, +91):
 *   - sign-in:         mobile + password
 *   - sign-up:         role, name, mobile, password -> 6-digit SMS code
 *   - forgot password: mobile -> 6-digit SMS code -> new password
 * Every request that Supabase checks for a captcha carries a fresh Cloudflare Turnstile token.
 */
import { useEffect, useState } from "react";
import { z } from "zod";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Home, Lock, Phone, User, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import PasswordStrengthMeter from "@/components/PasswordStrengthMeter";
import { normalizeIndianMobile, validatePasswordStrength } from "@/lib/passwordPolicy";
import {
  AuthApiError,
  requestPasswordReset,
  resendSignupCode,
  setNewPassword,
  signInWithPhonePassword,
  signUpWithPhone,
  toAuthError,
  toE164,
  verifyPhoneCode,
} from "@/services/authApi";
import { Turnstile, useCaptcha } from "./Turnstile";

export type AuthView = "signin" | "signup" | "forgot" | "code" | "new-password";
type CodePurpose = "signup" | "recovery";
type Role = "homeowner" | "contractor";

export interface AuthFlowProps {
  initialView?: AuthView;
  roleHint?: Role;
  /** Kept for callers; where to go after sign-in is decided by the page that hosts the flow. */
  redirect?: string;
  onAuthenticated: (info: { isNewUser: boolean }) => void;
  /** Called just before a password-reset code is redeemed (a reset session is about to start). */
  onRecoveryStart?: () => void;
  compact?: boolean;
}

const RESEND_SECONDS = 60;

const mobileSchema = z
  .string()
  .trim()
  .min(1, "Please enter your mobile number.")
  .refine((v) => normalizeIndianMobile(v) !== null, "Please enter a valid 10-digit mobile number.");

const passwordSchema = z.string().superRefine((v, ctx) => {
  const res = validatePasswordStrength(v);
  if (!res.isValid) ctx.addIssue({ code: z.ZodIssueCode.custom, message: (res.message || "Weak password.").replace(/^Warning: /, "") });
});

const signUpSchema = z
  .object({
    fullName: z.string().trim().min(2, "Please enter your full name.").max(120, "Name is too long."),
    phone: mobileSchema,
    password: passwordSchema,
    confirm: z.string(),
    role: z.enum(["homeowner", "contractor"]),
    terms: z.literal(true, { errorMap: () => ({ message: "Please accept the Terms and Privacy Policy." }) }),
  })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Passwords do not match." });

const signInSchema = z.object({
  phone: mobileSchema,
  password: z.string().min(1, "Please enter your password.").max(200),
});

function firstError(result: z.SafeParseReturnType<unknown, unknown>): string | null {
  return result.success ? null : result.error.issues[0]?.message || "Please check the details you entered.";
}

/** "+919876543210" -> "+91 98765 43210" */
function displayPhone(e164: string): string {
  const d = e164.replace(/^\+91/, "");
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : e164;
}

export function AuthFlow({ initialView = "signin", roleHint, onAuthenticated, onRecoveryStart, compact }: AuthFlowProps) {
  const [view, setView] = useState<AuthView>(initialView);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // shared fields
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  // sign-up
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<Role>(roleHint || "homeowner");
  const [terms, setTerms] = useState(false);
  // code step
  const [codePhone, setCodePhone] = useState(""); // E.164 number the code went to
  const [code, setCode] = useState("");
  const [codePurpose, setCodePurpose] = useState<CodePurpose>("signup");
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  // sign-in with a number that was never verified
  const [unverified, setUnverified] = useState(false);

  const captcha = useCaptcha();

  useEffect(() => {
    if (view !== "code") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [view]);

  const go = (v: AuthView) => {
    setError(null);
    setInfo(null);
    setUnverified(false);
    setView(v);
  };

  /** Runs an auth call; always resets the (single-use) captcha afterwards. */
  const run = async (fn: () => Promise<void>) => {
    if (!captcha.ready) {
      setError("Please complete the security check.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      const err = e instanceof AuthApiError ? e : toAuthError(e);
      setError(err.message);
    } finally {
      setBusy(false);
      captcha.reset();
    }
  };

  const startCode = (target: string, purpose: CodePurpose, message?: string) => {
    setCodePhone(target);
    setCode("");
    setCodePurpose(purpose);
    setResendAt(Date.now() + RESEND_SECONDS * 1000);
    go("code");
    if (message) setInfo(message);
  };

  // ---------------------------------------------------------------- actions
  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    const msg = firstError(signInSchema.safeParse({ phone, password }));
    if (msg) return setError(msg);
    setUnverified(false);
    void run(async () => {
      try {
        await signInWithPhonePassword(phone, password, captcha.token);
        onAuthenticated({ isNewUser: false });
      } catch (err) {
        const a = toAuthError(err);
        if (a.code === "phone_not_confirmed") setUnverified(true);
        throw a;
      }
    });
  };

  /** Sign-up that was never finished: text a new code to the same number. */
  const handleFinishSignUp = () =>
    run(async () => {
      await resendSignupCode(phone, captcha.token);
      startCode(toE164(phone) ?? "", "signup");
      toast.success("We sent a new code by SMS.");
    });

  const handleSignUp = (e: React.FormEvent) => {
    e.preventDefault();
    const msg = firstError(signUpSchema.safeParse({ fullName, phone, password, confirm, role, terms }));
    if (msg) return setError(msg);
    void run(async () => {
      const res = await signUpWithPhone({ phone, password, fullName, role, captchaToken: captcha.token });
      if (res.signedIn) {
        onAuthenticated({ isNewUser: true });
        return;
      }
      startCode(res.phone, "signup");
      toast.success("We sent you a 6-digit code by SMS.");
    });
  };

  const handleForgot = (e: React.FormEvent) => {
    e.preventDefault();
    const msg = firstError(mobileSchema.safeParse(phone));
    if (msg) return setError(msg);
    void run(async () => {
      const target = await requestPasswordReset(phone, captcha.token);
      startCode(target, "recovery", "If an account exists for this number, a 6-digit code is on its way by SMS.");
    });
  };

  const handleResend = () =>
    run(async () => {
      if (codePurpose === "signup") await resendSignupCode(codePhone, captcha.token);
      else await requestPasswordReset(codePhone, captcha.token);
      setResendAt(Date.now() + RESEND_SECONDS * 1000);
      toast.success("A new code is on its way.");
    });

  const handleVerify = async (value: string) => {
    const token = value.replace(/\D/g, "");
    if (token.length !== 6) return setError("Please enter the 6-digit code.");
    setBusy(true);
    setError(null);
    try {
      if (codePurpose === "recovery") onRecoveryStart?.();
      await verifyPhoneCode(codePhone, token);
      if (codePurpose === "recovery") {
        setPassword("");
        setConfirm("");
        go("new-password");
      } else {
        onAuthenticated({ isNewUser: true });
      }
    } catch (e) {
      setError(toAuthError(e).message);
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  const handleNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = firstError(passwordSchema.safeParse(password)) || (password !== confirm ? "Passwords do not match." : null);
    if (msg) return setError(msg);
    setBusy(true);
    setError(null);
    try {
      await setNewPassword(password);
      toast.success("Your password has been changed.");
      onAuthenticated({ isNewUser: false });
    } catch (e2) {
      setError(toAuthError(e2).message);
    } finally {
      setBusy(false);
    }
  };

  // ---------------------------------------------------------------- UI pieces
  const fieldClass = "h-11 rounded-xl text-base";
  const primaryButton = "w-full h-11 rounded-xl font-bold";
  const captchaWidget = <Turnstile {...captcha.props} className="flex justify-center" />;

  const messages = (
    <>
      {error && (
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}
      {info && !error && (
        <div role="status" className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-foreground">
          {info}
        </div>
      )}
    </>
  );

  const mobileInput = (id: string, label: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs font-semibold">
        {label}
      </Label>
      <div className="flex max-w-md gap-2">
        <div className="flex h-11 shrink-0 select-none items-center rounded-xl border border-input bg-muted/60 px-3 text-xs font-bold">+91</div>
        <div className="relative w-full sm:w-64 max-w-[280px]">
          <Phone className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
          <Input
            id={id}
            type="tel"
            inputMode="numeric"
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(-10))}
            placeholder="98765 43210"
            autoComplete="tel-national"
            className={`${fieldClass} pl-10`}
          />
        </div>
      </div>
    </div>
  );

  const passwordInput = (id: string, value: string, onChange: (v: string) => void, placeholder: string, autoComplete: string) => (
    <div className="relative">
      <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
      <Input
        id={id}
        type={showPassword ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        maxLength={72}
        className={`${fieldClass} pl-10 pr-10`}
      />
      <button
        type="button"
        onClick={() => setShowPassword((s) => !s)}
        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
        aria-label={showPassword ? "Hide password" : "Show password"}
      >
        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );

  const legal = (
    <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
      By continuing you agree to Screww&apos;s{" "}
      <a href="/terms" target="_blank" rel="noopener noreferrer" className="font-semibold underline">
        Terms
      </a>{" "}
      and{" "}
      <a href="/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold underline">
        Privacy Policy
      </a>
      .
    </p>
  );

  const backTo = (v: AuthView, label = "Back") => (
    <button type="button" onClick={() => go(v)} className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" /> {label}
    </button>
  );

  const heading = (title: string, sub?: string) => (
    <div className={compact ? "mb-4 text-center" : "mb-6 text-center"}>
      <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">{title}</h2>
      {sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}
    </div>
  );

  // ---------------------------------------------------------------- views
  if (view === "signin") {
    return (
      <div className="space-y-4">
        {heading("Welcome back", "Sign in with your mobile number")}
        <form onSubmit={handleSignIn} className="space-y-3" noValidate>
          {mobileInput("auth-phone", "Mobile number")}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="auth-password" className="text-xs font-semibold">
                Password
              </Label>
              <button type="button" onClick={() => go("forgot")} className="text-xs font-semibold text-primary hover:underline">
                Forgot password?
              </button>
            </div>
            {passwordInput("auth-password", password, setPassword, "Your password", "current-password")}
          </div>
          {captchaWidget}
          {messages}
          {unverified && (
            <Button type="button" variant="secondary" className="w-full rounded-xl" onClick={() => void handleFinishSignUp()} disabled={busy}>
              Send a new code
            </Button>
          )}
          <Button type="submit" className={primaryButton} disabled={busy}>
            {busy ? "Signing in…" : "Sign in"} <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </form>
        <p className="border-t border-border/60 pt-3 text-center text-sm text-muted-foreground">
          New to Screww?{" "}
          <button type="button" onClick={() => go("signup")} className="font-bold text-primary hover:underline">
            Create an account
          </button>
        </p>
        {legal}
      </div>
    );
  }

  if (view === "signup") {
    return (
      <div className="space-y-4">
        {heading("Create your account", "Free for homeowners and professionals")}
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="I am a">
          {(
            [
              { value: "homeowner", label: "Homeowner", icon: Home },
              { value: "contractor", label: "Professional", icon: Wrench },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={role === opt.value}
              onClick={() => setRole(opt.value)}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                role === opt.value ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted"
              }`}
            >
              <opt.icon className="h-4 w-4" /> {opt.label}
            </button>
          ))}
        </div>
        <form onSubmit={handleSignUp} className="space-y-3" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="su-name" className="text-xs font-semibold">
              {role === "contractor" ? "Your name or business name" : "Full name"}
            </Label>
            <div className="relative">
              <User className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
              <Input id="su-name" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" maxLength={120} className={`${fieldClass} pl-10`} />
            </div>
          </div>
          {mobileInput("su-phone", "Mobile number")}
          <div className="space-y-1.5">
            <Label htmlFor="su-password" className="text-xs font-semibold">
              Password
            </Label>
            {passwordInput("su-password", password, setPassword, "At least 8 characters", "new-password")}
            {password && <PasswordStrengthMeter password={password} />}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="su-confirm" className="text-xs font-semibold">
              Confirm password
            </Label>
            {passwordInput("su-confirm", confirm, setConfirm, "Repeat your password", "new-password")}
          </div>
          <label className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <Checkbox checked={terms} onCheckedChange={(v) => setTerms(v === true)} className="mt-0.5" />
            <span>
              I agree to the{" "}
              <a href="/terms" target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                Terms
              </a>{" "}
              and{" "}
              <a href="/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                Privacy Policy
              </a>{" "}
              (DPDP Act 2023).
            </span>
          </label>
          {captchaWidget}
          {messages}
          <Button type="submit" className={primaryButton} disabled={busy}>
            {busy ? "Sending code…" : "Send verification code"} <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </form>
        <p className="border-t border-border/60 pt-3 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <button type="button" onClick={() => go("signin")} className="font-bold text-primary hover:underline">
            Sign in
          </button>
        </p>
      </div>
    );
  }

  if (view === "forgot") {
    return (
      <div className="space-y-4">
        {backTo("signin")}
        {heading("Reset your password", "We'll text a 6-digit code to your registered mobile number.")}
        <form onSubmit={handleForgot} className="space-y-3" noValidate>
          {mobileInput("fp-phone", "Registered mobile number")}
          {captchaWidget}
          {messages}
          <Button type="submit" className={primaryButton} disabled={busy}>
            {busy ? "Sending…" : "Send code"} <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </form>
      </div>
    );
  }

  if (view === "code") {
    const secondsLeft = Math.max(0, Math.ceil((resendAt - now) / 1000));
    return (
      <div className="space-y-4">
        {backTo(codePurpose === "signup" ? "signup" : "forgot", "Change number")}
        {heading("Enter the code", `We sent a 6-digit code by SMS to ${displayPhone(codePhone)}. It expires in 10 minutes.`)}
        <div className="flex justify-center">
          <InputOTP
            maxLength={6}
            value={code}
            onChange={(v) => setCode(v.replace(/\D/g, ""))}
            onComplete={(v: string) => void handleVerify(v)}
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="6-digit SMS code"
            disabled={busy}
          >
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <InputOTPSlot key={i} index={i} className="h-12 w-11 border-foreground/60 text-lg" />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </div>
        {messages}
        <Button type="button" className={primaryButton} disabled={busy || code.length !== 6} onClick={() => void handleVerify(code)}>
          {busy ? "Checking…" : "Continue"}
        </Button>
        <div className="space-y-2 text-center">
          {secondsLeft > 0 ? (
            <p className="text-xs text-muted-foreground">You can request a new code in {secondsLeft}s.</p>
          ) : (
            <>
              {captchaWidget}
              <button type="button" onClick={() => void handleResend()} disabled={busy} className="text-sm font-semibold text-primary hover:underline">
                Send a new code
              </button>
            </>
          )}
          {codePurpose === "signup" && (
            <p className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              No SMS? If this number already has a Screww account, no code is sent.{" "}
              <button type="button" onClick={() => go("signin")} className="font-semibold text-primary hover:underline">
                Sign in
              </button>{" "}
              or{" "}
              <button type="button" onClick={() => go("forgot")} className="font-semibold text-primary hover:underline">
                reset your password
              </button>
              .
            </p>
          )}
        </div>
      </div>
    );
  }

  // new-password
  return (
    <div className="space-y-4">
      {heading("Choose a new password")}
      <form onSubmit={handleNewPassword} className="space-y-3" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="np-password" className="text-xs font-semibold">
            New password
          </Label>
          {passwordInput("np-password", password, setPassword, "At least 8 characters", "new-password")}
          {password && <PasswordStrengthMeter password={password} />}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="np-confirm" className="text-xs font-semibold">
            Confirm new password
          </Label>
          {passwordInput("np-confirm", confirm, setConfirm, "Repeat your password", "new-password")}
        </div>
        {messages}
        <Button type="submit" className={primaryButton} disabled={busy}>
          {busy ? "Saving…" : "Save password"}
        </Button>
      </form>
    </div>
  );
}
