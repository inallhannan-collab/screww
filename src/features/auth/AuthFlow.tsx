/**
 * The one sign-in / sign-up / password-reset flow, used by the /auth page and the auth modal.
 *
 * Methods (all free): Google, email + password, email 6-digit code, and mobile + password for
 * accounts whose number was verified by SMS in the past. Every request that Supabase checks for a
 * captcha carries a fresh Cloudflare Turnstile token.
 */
import { useEffect, useState } from "react";
import { z } from "zod";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Home, Lock, Mail, Phone, User, Wrench } from "lucide-react";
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
  normalizeEmail,
  requestPasswordReset,
  resendSignupCode,
  sendSignInCode,
  setNewPassword,
  signInWithGoogle,
  signInWithIdentifier,
  signUpWithEmail,
  toAuthError,
  verifyEmailCode,
} from "@/services/authApi";
import { Turnstile, useCaptcha } from "./Turnstile";

export type AuthView = "signin" | "signup" | "email-code" | "forgot" | "code" | "new-password";
type CodePurpose = "signup" | "signin" | "recovery";
type Role = "homeowner" | "contractor";

export interface AuthFlowProps {
  initialView?: AuthView;
  roleHint?: Role;
  /** Path to open after Google sign-in returns (validated by safeRedirectPath on arrival). */
  redirect?: string;
  onAuthenticated: (info: { isNewUser: boolean }) => void;
  /** Called just before a password-reset code is redeemed (a recovery session is about to start). */
  onRecoveryStart?: () => void;
  compact?: boolean;
}

const RESEND_SECONDS = 60;

const emailSchema = z
  .string()
  .trim()
  .min(1, "Please enter your email address.")
  .max(254, "That email address is too long.")
  .refine((v) => normalizeEmail(v) !== null, "Please enter a valid email address.");

const passwordSchema = z.string().superRefine((v, ctx) => {
  const res = validatePasswordStrength(v);
  if (!res.isValid) ctx.addIssue({ code: z.ZodIssueCode.custom, message: (res.message || "Weak password.").replace(/^Warning: /, "") });
});

const signUpSchema = z
  .object({
    fullName: z.string().trim().min(2, "Please enter your full name.").max(120, "Name is too long."),
    email: emailSchema,
    phone: z
      .string()
      .trim()
      .refine((v) => v === "" || normalizeIndianMobile(v) !== null, "Enter a valid 10-digit mobile number, or leave it empty."),
    password: passwordSchema,
    confirm: z.string(),
    role: z.enum(["homeowner", "contractor"]),
    terms: z.literal(true, { errorMap: () => ({ message: "Please accept the Terms and Privacy Policy." }) }),
  })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Passwords do not match." });

const signInSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Enter your email or mobile number.")
    .refine(
      (v) => (v.includes("@") ? normalizeEmail(v) !== null : normalizeIndianMobile(v) !== null),
      "Enter a valid email or 10-digit mobile number.",
    ),
  password: z.string().min(1, "Enter your password.").max(200),
});

function firstError(result: z.SafeParseReturnType<unknown, unknown>): string | null {
  return result.success ? null : result.error.issues[0]?.message || "Please check the details you entered.";
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function AuthFlow({ initialView = "signin", roleHint, redirect, onAuthenticated, onRecoveryStart, compact }: AuthFlowProps) {
  const [view, setView] = useState<AuthView>(initialView);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // shared fields
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  // sign-up
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<Role>(roleHint || "homeowner");
  const [terms, setTerms] = useState(false);
  // code step
  const [code, setCode] = useState("");
  const [codePurpose, setCodePurpose] = useState<CodePurpose>("signin");
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now());

  const captcha = useCaptcha();

  useEffect(() => {
    if (view !== "code") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [view]);

  const go = (v: AuthView) => {
    setError(null);
    setInfo(null);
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

  const startCode = (target: string, purpose: CodePurpose) => {
    setEmail(target);
    setCode("");
    setCodePurpose(purpose);
    setResendAt(Date.now() + RESEND_SECONDS * 1000);
    go("code");
  };

  // ---------------------------------------------------------------- actions
  const handleGoogle = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle({ role: view === "signup" ? role : roleHint, redirect });
    } catch (e) {
      setError(toAuthError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    const msg = firstError(signInSchema.safeParse({ identifier, password }));
    if (msg) return setError(msg);
    void run(async () => {
      try {
        await signInWithIdentifier(identifier, password, captcha.token);
        onAuthenticated({ isNewUser: false });
      } catch (err) {
        const a = toAuthError(err);
        if (a.code === "email_not_confirmed" && identifier.includes("@")) {
          setEmail(identifier.trim().toLowerCase());
          setInfo("Your email is not confirmed yet. Tap “Send a new code” to finish signing up.");
        }
        throw a;
      }
    });
  };

  const handleResendConfirmation = () =>
    run(async () => {
      await resendSignupCode(email, captcha.token);
      startCode(email, "signup");
      toast.success("We sent a new code to your email.");
    });

  const handleSignUp = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = signUpSchema.safeParse({ fullName, email, phone, password, confirm, role, terms });
    const msg = firstError(parsed);
    if (msg) return setError(msg);
    void run(async () => {
      const target = normalizeEmail(email)!;
      const res = await signUpWithEmail({
        email: target,
        password,
        fullName,
        role,
        phone: phone || undefined,
        captchaToken: captcha.token,
      });
      if (res.signedIn) {
        onAuthenticated({ isNewUser: true });
        return;
      }
      startCode(target, "signup");
      toast.success("Check your email for a 6-digit code.");
    });
  };

  const handleSendSignInCode = (e: React.FormEvent) => {
    e.preventDefault();
    const msg = firstError(emailSchema.safeParse(email));
    if (msg) return setError(msg);
    void run(async () => {
      const target = normalizeEmail(email)!;
      await sendSignInCode(target, captcha.token);
      startCode(target, "signin");
      setInfo("If an account exists for this email, a 6-digit code is on its way.");
    });
  };

  const handleForgot = (e: React.FormEvent) => {
    e.preventDefault();
    const msg = firstError(emailSchema.safeParse(email));
    if (msg) return setError(msg);
    void run(async () => {
      const target = normalizeEmail(email)!;
      await requestPasswordReset(target, captcha.token);
      startCode(target, "recovery");
      setInfo("If an account exists for this email, a 6-digit code is on its way.");
    });
  };

  const handleResend = () =>
    run(async () => {
      if (codePurpose === "signup") await resendSignupCode(email, captcha.token);
      else if (codePurpose === "recovery") await requestPasswordReset(email, captcha.token);
      else await sendSignInCode(email, captcha.token);
      setResendAt(Date.now() + RESEND_SECONDS * 1000);
      toast.success("A new code is on its way.");
    });

  const handleVerify = async (value: string) => {
    const token = value.replace(/\D/g, "");
    if (token.length !== 6) return setError("Please enter the 6-digit code.");
    setBusy(true);
    setError(null);
    try {
      const type = codePurpose === "recovery" ? "recovery" : codePurpose === "signup" ? "signup" : "email";
      if (codePurpose === "recovery") onRecoveryStart?.();
      await verifyEmailCode(email, token, type);
      if (codePurpose === "recovery") {
        setPassword("");
        setConfirm("");
        go("new-password");
      } else {
        onAuthenticated({ isNewUser: codePurpose === "signup" });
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

  const googleButton = (
    <Button type="button" variant="outline" className={`${primaryButton} gap-2`} onClick={handleGoogle} disabled={busy}>
      <GoogleIcon /> Continue with Google
    </Button>
  );

  const divider = (
    <div className="flex items-center gap-3 text-xs text-muted-foreground">
      <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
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
        {heading("Welcome back", "Sign in to continue to Screww")}
        {googleButton}
        {divider}
        <form onSubmit={handleSignIn} className="space-y-3" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="auth-identifier" className="text-xs font-semibold">
              Email or mobile number
            </Label>
            <div className="relative">
              <User className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="auth-identifier"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="you@example.com or 98xxxxxxxx"
                autoComplete="username"
                inputMode="email"
                maxLength={254}
                className={`${fieldClass} pl-10`}
              />
            </div>
          </div>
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
          {info && email && codePurpose !== "recovery" && (
            <Button type="button" variant="secondary" className="w-full rounded-xl" onClick={handleResendConfirmation} disabled={busy}>
              Send a new code
            </Button>
          )}
          <Button type="submit" className={primaryButton} disabled={busy}>
            {busy ? "Signing in…" : "Sign in"} <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </form>
        <button type="button" onClick={() => go("email-code")} className="w-full text-center text-sm font-semibold text-primary hover:underline">
          Sign in with a code sent to my email
        </button>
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
        {googleButton}
        {divider}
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
          <div className="space-y-1.5">
            <Label htmlFor="su-email" className="text-xs font-semibold">
              Email
            </Label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="su-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                maxLength={254}
                className={`${fieldClass} pl-10`}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="su-phone" className="text-xs font-semibold">
              Mobile number <span className="font-normal text-muted-foreground">(optional, kept private)</span>
            </Label>
            <div className="flex max-w-md gap-2">
              <div className="flex h-11 shrink-0 select-none items-center rounded-xl border border-input bg-muted/60 px-3 text-xs font-bold">+91</div>
              <div className="relative w-full sm:w-64 max-w-[280px]">
                <Phone className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="su-phone"
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  autoComplete="tel-national"
                  className={`${fieldClass} pl-10`}
                />
              </div>
            </div>
          </div>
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
            {busy ? "Creating account…" : "Create account"} <ArrowRight className="ml-2 h-4 w-4" />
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

  if (view === "email-code" || view === "forgot") {
    const isForgot = view === "forgot";
    return (
      <div className="space-y-4">
        {backTo("signin")}
        {heading(isForgot ? "Reset your password" : "Sign in with a code", "We'll email you a 6-digit code.")}
        <form onSubmit={isForgot ? handleForgot : handleSendSignInCode} className="space-y-3" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="code-email" className="text-xs font-semibold">
              Email
            </Label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="code-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                maxLength={254}
                className={`${fieldClass} pl-10`}
              />
            </div>
          </div>
          {captchaWidget}
          {messages}
          <Button type="submit" className={primaryButton} disabled={busy}>
            {busy ? "Sending…" : "Send code"} <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </form>
        {isForgot && (
          <p className="rounded-xl bg-muted/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            Signed up with only a mobile number and no email? Sign in with your mobile number and password, then add your
            email. If you have forgotten that password, write to{" "}
            <a href="mailto:support@screww.in" className="font-semibold underline">
              support@screww.in
            </a>{" "}
            from any email address with your registered mobile number.
          </p>
        )}
      </div>
    );
  }

  if (view === "code") {
    const secondsLeft = Math.max(0, Math.ceil((resendAt - now) / 1000));
    return (
      <div className="space-y-4">
        {backTo(codePurpose === "signup" ? "signup" : codePurpose === "recovery" ? "forgot" : "email-code")}
        {heading("Enter the code", `We sent a 6-digit code to ${email}. It expires in 10 minutes.`)}
        <div className="flex justify-center">
          <InputOTP
            maxLength={6}
            value={code}
            onChange={(v) => setCode(v.replace(/\D/g, ""))}
            onComplete={(v: string) => void handleVerify(v)}
            inputMode="numeric"
            autoComplete="one-time-code"
            disabled={busy}
          >
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <InputOTPSlot key={i} index={i} className="h-12 w-11 text-lg" />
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
          <p className="text-xs text-muted-foreground">Can&apos;t find it? Check your spam folder.</p>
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
