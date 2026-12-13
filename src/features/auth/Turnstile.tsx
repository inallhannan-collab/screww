/**
 * Cloudflare Turnstile (free CAPTCHA). Supabase Auth verifies the token server-side when captcha
 * protection is enabled in the dashboard (Auth -> Attack Protection). It is what stops bots from
 * using the sign-up and forgot-password screens to send SMS. Without VITE_TURNSTILE_SITE_KEY (local
 * dev) nothing is rendered and calls go out without a token.
 *
 * Tokens are single use: call reset() after every request that consumed one.
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || "";
export const captchaEnabled = SITE_KEY.length > 0;

let scriptPromise: Promise<void> | null = null;

function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true;
      s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => {
        scriptPromise = null;
        reject(new Error("Could not load the security check."));
      };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

export interface TurnstileHandle {
  reset: () => void;
}

interface TurnstileProps {
  onToken: (token: string | null) => void;
  action?: string;
  className?: string;
}

export const Turnstile = forwardRef<TurnstileHandle, TurnstileProps>(function Turnstile({ onToken, action, className }, ref) {
  const container = useRef<HTMLDivElement | null>(null);
  const widgetId = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const [loadError, setLoadError] = useState<string | null>(null);
  onTokenRef.current = onToken;

  useImperativeHandle(ref, () => ({
    reset: () => {
      onTokenRef.current(null);
      if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current);
    },
  }));

  useEffect(() => {
    if (!captchaEnabled) return;
    let cancelled = false;
    loadTurnstile()
      .then(() => {
        if (cancelled || !container.current || !window.turnstile) return;
        widgetId.current = window.turnstile.render(container.current, {
          sitekey: SITE_KEY,
          action,
          theme: "auto",
          size: "flexible",
          callback: (token: string) => onTokenRef.current(token),
          "expired-callback": () => onTokenRef.current(null),
          "error-callback": () => onTokenRef.current(null),
        });
      })
      .catch((e: Error) => !cancelled && setLoadError(e.message));
    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetId.current);
        } catch {
          /* already gone */
        }
      }
      widgetId.current = null;
    };
  }, [action]);

  if (!captchaEnabled) return null;
  return (
    <div className={className}>
      <div ref={container} />
      {loadError && <p className="text-xs text-destructive mt-1">{loadError} Check your connection and reload.</p>}
    </div>
  );
});

/** Convenience hook: token state + a ref to reset the widget. `ready` is true when a call may be made. */
export function useCaptcha() {
  const [token, setToken] = useState<string | null>(null);
  const ref = useRef<TurnstileHandle | null>(null);
  const reset = useCallback(() => ref.current?.reset(), []);
  return {
    token: token ?? undefined,
    ready: !captchaEnabled || Boolean(token),
    reset,
    props: { ref, onToken: setToken },
  };
}
