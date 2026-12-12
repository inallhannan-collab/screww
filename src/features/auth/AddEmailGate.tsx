/**
 * One-time migration for accounts created by the old SMS sign-up. Their login email is an
 * undeliverable "<phone>@screww.in", so they could never reset a password or receive a code. After
 * signing in with mobile + password they must add and confirm a real email before using the app.
 * The phone number keeps working for password sign-in (public.verified_phones).
 */
import { useState } from "react";
import { Mail } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { confirmEmailChange, isLegacyPhoneEmail, startEmailChange, toAuthError } from "@/services/authApi";
import { useAuth } from "@/hooks/useAuth";

export function AddEmailGate() {
  const { user, refreshUser, signOut } = useAuth();
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user || !isLegacyPhoneEmail(user.email)) return null;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const target = await startEmailChange(email);
      setPending(target);
      setCode("");
      toast.success("We sent a 6-digit code to your email.");
    } catch (err) {
      setError(toAuthError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (value: string) => {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      await confirmEmailChange(pending, value);
      await refreshUser();
      toast.success("Email added. You can now sign in with your email or your mobile number.");
    } catch (err) {
      setError(toAuthError(err).message);
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open>
      <DialogContent
        className="max-w-md rounded-2xl [&>button]:hidden"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogTitle className="flex items-center gap-2 text-lg font-bold">
          <Mail className="h-5 w-5" /> Add your email to continue
        </DialogTitle>
        <DialogDescription className="text-sm leading-relaxed">
          Screww no longer sends SMS codes. Add an email address so you can reset your password and receive sign-in codes. You
          can keep signing in with your mobile number and password.
        </DialogDescription>

        {!pending ? (
          <form onSubmit={send} className="mt-2 space-y-3" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="gate-email" className="text-xs font-semibold">
                Email address
              </Label>
              <Input
                id="gate-email"
                type="email"
                autoComplete="email"
                value={email}
                maxLength={254}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="h-11 w-full rounded-xl font-bold" disabled={busy}>
              {busy ? "Sending…" : "Send code"}
            </Button>
          </form>
        ) : (
          <div className="mt-2 space-y-3">
            <p className="text-sm text-muted-foreground">Enter the 6-digit code we sent to {pending}.</p>
            <div className="flex justify-center">
              <InputOTP maxLength={6} value={code} onChange={setCode} onComplete={(v: string) => void verify(v)} disabled={busy}>
                <InputOTPGroup>
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <InputOTPSlot key={i} index={i} className="h-12 w-11 text-lg" />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button className="h-11 w-full rounded-xl font-bold" disabled={busy || code.length !== 6} onClick={() => void verify(code)}>
              {busy ? "Checking…" : "Confirm email"}
            </Button>
            <button type="button" className="w-full text-sm font-semibold text-primary hover:underline" onClick={() => setPending(null)}>
              Use a different email
            </button>
          </div>
        )}
        <button type="button" onClick={() => void signOut()} className="mt-1 text-xs text-muted-foreground underline">
          Sign out
        </button>
      </DialogContent>
    </Dialog>
  );
}
