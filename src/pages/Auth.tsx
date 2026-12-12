import { useEffect, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { AuthFlow, type AuthView } from "@/features/auth/AuthFlow";
import { resolvePostLoginPath } from "@/features/auth/postLogin";
import { validatePasswordStrength } from "@/lib/passwordPolicy";

// Re-exported for existing importers; the policy lives in src/lib/passwordPolicy.ts
export { validatePasswordStrength };

function initialViewFrom(params: URLSearchParams): AuthView {
  const mode = params.get("mode") || params.get("step");
  if (mode === "reset-password") return "new-password";
  if (mode === "forgot-password") return "forgot";
  if (mode === "signup") return "signup";
  return "signin";
}

const Auth = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, loading, authEvent } = useAuth();
  const initialView = useMemo(() => initialViewFrom(searchParams), [searchParams]);
  const redirectParam = searchParams.get("redirect") || searchParams.get("returnUrl");
  // While a password-recovery session is active, stay here until the new password is saved.
  const recovering = useRef(initialView === "new-password" || authEvent === "PASSWORD_RECOVERY");
  if (authEvent === "PASSWORD_RECOVERY") recovering.current = true;

  useEffect(() => {
    if (searchParams.get("error") === "oauth") toast.error("Google sign-in was cancelled or failed. Please try again.");
  }, [searchParams]);

  // Already signed in (and not resetting a password): go where this user belongs.
  useEffect(() => {
    if (loading || !user || recovering.current) return;
    let cancelled = false;
    void resolvePostLoginPath(redirectParam).then((path) => !cancelled && navigate(path, { replace: true }));
    return () => {
      cancelled = true;
    };
  }, [user, loading, navigate, redirectParam]);

  const handleAuthenticated = async () => {
    recovering.current = false;
    navigate(await resolvePostLoginPath(redirectParam), { replace: true });
  };

  // Reset links open this page with a recovery session; without one, ask for the email again.
  const view: AuthView = initialView === "new-password" && !loading && !user ? "forgot" : initialView;

  return (
    <div className="relative flex min-h-screen bg-background">
      <div
        className="relative hidden items-center justify-center overflow-hidden p-10 lg:flex lg:w-[45%]"
        style={{ backgroundImage: "url('/screww/5.png')", backgroundSize: "cover", backgroundPosition: "center" }}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/25" />
        <div className="relative z-10 my-auto flex max-w-sm flex-col justify-center">
          <img src="/screww-logo-original.png" alt="SCREWW Logo" className="mb-6 h-14 w-auto shrink-0 object-contain drop-shadow-md" />
          <h1 className="mb-2 font-display text-3xl font-bold leading-tight text-white">Welcome to SCREWW</h1>
          <p className="mb-6 text-sm font-medium leading-relaxed text-white/85">
            India&apos;s construction &amp; renovation network. Join homeowners and verified trade professionals across the country.
          </p>
          <div className="mb-6 space-y-4 rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-md">
            {[
              { label: "Find Trusted Contractors", sub: "Connect with verified & experienced professionals." },
              { label: "Post Projects for Free", sub: "Get multiple competitive quotes & compare easily." },
              { label: "Track Your Projects", sub: "Manage briefs, updates, and portfolios in one place." },
            ].map((item) => (
              <div key={item.label} className="border-b border-white/10 pb-3 last:border-b-0 last:pb-0">
                <p className="text-sm font-bold text-white">{item.label}</p>
                <p className="mt-0.5 text-xs text-white/70">{item.sub}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="mb-4 flex justify-center lg:hidden">
            <img src="/screww-logo-original.png" alt="SCREWW Logo" className="h-14 w-auto object-contain" />
          </div>
          {!loading && (
            <AuthFlow
              key={view}
              initialView={view}
              redirect={redirectParam || undefined}
              onAuthenticated={() => void handleAuthenticated()}
              onRecoveryStart={() => {
                recovering.current = true;
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default Auth;
