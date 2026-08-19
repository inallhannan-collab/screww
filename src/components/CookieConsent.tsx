import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Cookie, Shield, X, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCookie, setCookie } from "@/lib/cookies";

const CONSENT_COOKIE = "screww_cookie_consent";

const CookieConsent = () => {
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    // Show banner only if the user hasn't made a choice yet
    const existingConsent = getCookie(CONSENT_COOKIE);
    if (!existingConsent) {
      // Slight delay so page renders first
      const t = setTimeout(() => setVisible(true), 800);
      return () => clearTimeout(t);
    }
  }, []);

  const accept = () => {
    setCookie(CONSENT_COOKIE, "accepted", 365);
    setVisible(false);
  };

  const decline = () => {
    setCookie(CONSENT_COOKIE, "declined", 365);
    // Clear any already-stored preference cookies
    setCookie("screww_user_location", "", -1);
    setCookie("screww_recent_searches", "", -1);
    setVisible(false);
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 120, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 120, opacity: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 28 }}
          className="fixed bottom-4 left-1/2 z-[9999] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2" style={{bottom: 'max(1rem, env(safe-area-inset-bottom, 1rem))'}}
        >
          <div className="relative rounded-2xl border border-border/80 bg-card shadow-2xl shadow-black/20 backdrop-blur-xl overflow-hidden">
            {/* Gradient accent strip */}
            <div className="h-1 w-full bg-gradient-to-r from-primary via-accent to-primary" />

            <div className="p-5">
              {/* Header row */}
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/10">
                  <Cookie className="h-5 w-5 text-accent" />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="font-display font-bold text-foreground text-base leading-tight">
                    We use cookies 🍪
                  </p>
                  <p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">
                    SCREWW uses cookies to remember your location preference and
                    recent searches, giving you a personalised experience.
                  </p>
                </div>

                <button
                  onClick={decline}
                  className="shrink-0 rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Expandable details */}
              <button
                onClick={() => setExpanded(!expanded)}
                className="mt-3 ml-[52px] flex items-center gap-1 text-xs text-primary font-semibold hover:underline"
              >
                {expanded ? (
                  <>
                    <ChevronUp className="h-3 w-3" /> Hide details
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3 w-3" /> What we store
                  </>
                )}
              </button>

              <AnimatePresence>
                {expanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="ml-[52px] mt-3 space-y-2">
                      {[
                        {
                          name: "screww_cookie_consent",
                          desc: "Remembers your cookie preference (1 year).",
                          essential: true,
                        },
                        {
                          name: "screww_user_location",
                          desc: "Saves your preferred city so we show local contractors by default (7 days).",
                          essential: false,
                        },
                        {
                          name: "screww_recent_searches",
                          desc: "Stores your last 5 search terms for quick access (7 days).",
                          essential: false,
                        },
                      ].map((c) => (
                        <div
                          key={c.name}
                          className="flex items-start gap-2 rounded-lg bg-muted/50 p-2.5"
                        >
                          <Shield
                            className={`h-4 w-4 shrink-0 mt-0.5 ${
                              c.essential ? "text-primary" : "text-accent"
                            }`}
                          />
                          <div>
                            <p className="text-xs font-mono font-semibold text-foreground">
                              {c.name}
                              {c.essential && (
                                <span className="ml-1 rounded bg-primary/10 px-1 py-0.5 text-[10px] font-bold uppercase text-primary tracking-wider">
                                  Essential
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              {c.desc}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Action buttons */}
              <div className="mt-4 flex flex-col sm:flex-row items-center justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={decline}
                  className="w-full sm:w-auto font-semibold text-muted-foreground"
                >
                  Decline Non-Essential
                </Button>
                <Button
                  size="sm"
                  onClick={accept}
                  className="w-full sm:w-auto bg-accent text-accent-foreground hover:bg-accent/90 font-bold shadow-md shadow-accent/20"
                >
                  Accept All Cookies
                </Button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default CookieConsent;
