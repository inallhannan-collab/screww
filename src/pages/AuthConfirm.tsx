/**
 * /auth/confirm?token_hash=…&type=email|recovery|email_change
 *
 * Landing page for the buttons in Screww's auth emails (supabase/templates/*.html). Verifying a
 * token hash needs no state from the device that requested it, so the link works in any browser and,
 * through Android App Links, inside the app.
 */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { resolvePostLoginPath } from "@/features/auth/postLogin";

const ALLOWED_TYPES: EmailOtpType[] = ["email", "signup", "magiclink", "recovery", "email_change", "invite"];

const AuthConfirm = () => {
  const navigate = useNavigate();
  const [message, setMessage] = useState("Checking your link…");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const params = new URLSearchParams(window.location.search);
      const tokenHash = params.get("token_hash") || "";
      const type = params.get("type") as EmailOtpType | null;
      // Remove the token from the address bar and history right away.
      window.history.replaceState({}, document.title, "/auth/confirm");

      if (!tokenHash || !type || !ALLOWED_TYPES.includes(type) || tokenHash.length > 512) {
        setMessage("This link is invalid. Please request a new one.");
        setTimeout(() => !cancelled && navigate("/auth", { replace: true }), 2500);
        return;
      }

      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      if (cancelled) return;
      if (error) {
        setMessage("This link has expired or was already used. Please request a new one, or type the code from the email.");
        setTimeout(() => !cancelled && navigate("/auth", { replace: true }), 3500);
        return;
      }
      if (type === "recovery") {
        navigate("/auth?mode=reset-password", { replace: true });
        return;
      }
      if (type === "email_change") {
        setMessage("Your email address is confirmed.");
      }
      navigate(await resolvePostLoginPath(), { replace: true });
    })().catch(() => {
      if (!cancelled) setMessage("Something went wrong. Please try again.");
    });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6 text-center">
      <p className="text-sm font-medium text-muted-foreground">{message}</p>
    </div>
  );
};

export default AuthConfirm;
