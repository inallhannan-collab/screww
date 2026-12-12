/**
 * /auth/callback: return point for Google sign-in (web). supabase-js exchanges the PKCE ?code= for a
 * session on load (detectSessionInUrl). Inside the Android app the deep link handler
 * (src/lib/nativeAuth.ts) exchanges the code and then opens this page.
 */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { applyOAuthIntent, resolvePostLoginPath } from "@/features/auth/postLogin";

const AuthCallback = () => {
  const navigate = useNavigate();
  const [message, setMessage] = useState("Signing you in…");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const params = new URLSearchParams(window.location.search);
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const oauthError = params.get("error_description") || hash.get("error_description");
      if (oauthError) {
        setMessage("Sign-in was cancelled or failed. Please try again.");
        setTimeout(() => !cancelled && navigate("/auth", { replace: true }), 2500);
        return;
      }

      // getSession() waits for supabase-js to finish exchanging the ?code= (if any).
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (!data.session) {
        setMessage("This sign-in link has expired. Please try again.");
        setTimeout(() => !cancelled && navigate("/auth", { replace: true }), 2500);
        return;
      }
      const { redirect } = await applyOAuthIntent();
      const path = await resolvePostLoginPath(redirect);
      if (!cancelled) navigate(path, { replace: true });
    })().catch(() => {
      if (!cancelled) {
        setMessage("Something went wrong. Please sign in again.");
        setTimeout(() => navigate("/auth", { replace: true }), 2500);
      }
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

export default AuthCallback;
