import React, { useEffect, useState, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";
import { Network } from "@capacitor/network";
import { toast } from "sonner";
import { WifiOff } from "lucide-react";

export const MobileAppBridge: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [showSplash, setShowSplash] = useState(() => {
    // Only show the 2.5s branded splash screen once on cold start per session
    if (typeof window !== "undefined") {
      try {
        const alreadyShown = sessionStorage.getItem("screww_splash_shown");
        return !alreadyShown;
      } catch {
        return false;
      }
    }
    return false;
  });
  const [isOffline, setIsOffline] = useState(false);
  const lastBackPressTime = useRef<number>(0);

  // 1. Initial 2.5s Brand Splash Screen (cold start only)
  useEffect(() => {
    if (!showSplash) {
      if (Capacitor.isNativePlatform()) {
        SplashScreen.hide({ fadeOutDuration: 200 }).catch(() => {});
      }
      return;
    }

    try {
      sessionStorage.setItem("screww_splash_shown", "true");
    } catch {}

    const timer = setTimeout(async () => {
      setShowSplash(false);
      if (Capacitor.isNativePlatform()) {
        try {
          await SplashScreen.hide({ fadeOutDuration: 400 });
        } catch {
          // Native bridge fallback
        }
      }
    }, 2500);

    return () => clearTimeout(timer);
  }, [showSplash]);

  // 1b. App State Resume Listener (when user switches back from Home or another app)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let appStateSub: any = null;
    CapacitorApp.addListener("appStateChange", ({ isActive }) => {
      if (isActive) {
        // App resumed from background — ensure native splash is hidden and broadcast resume
        SplashScreen.hide({ fadeOutDuration: 100 }).catch(() => {});
        window.dispatchEvent(new CustomEvent("screww:app-resume", { detail: { timestamp: Date.now() } }));
      }
    }).then((sub) => {
      appStateSub = sub;
    }).catch(() => {});

    return () => {
      if (appStateSub?.remove) {
        appStateSub.remove();
      }
    };
  }, []);

  // 2. Instant Real-Time System Dark / Light Mode Sync
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const syncTheme = (isDark: boolean) => {
      if (isDark) {
        document.documentElement.classList.add("dark");
        document.documentElement.style.colorScheme = "dark";
        if (Capacitor.isNativePlatform()) {
          try {
            StatusBar.setStyle({ style: Style.Dark });
            StatusBar.setBackgroundColor({ color: "#121212" });
            StatusBar.setOverlaysWebView({ overlay: false });
          } catch {}
        }
      } else {
        document.documentElement.classList.remove("dark");
        document.documentElement.style.colorScheme = "light";
        if (Capacitor.isNativePlatform()) {
          try {
            StatusBar.setStyle({ style: Style.Light });
            StatusBar.setBackgroundColor({ color: "#FFFFFF" });
            StatusBar.setOverlaysWebView({ overlay: false });
          } catch {}
        }
      }
    };

    // Instant initial check
    syncTheme(mediaQuery.matches);

    // Instant real-time listener whenever device/system toggles dark mode
    const handler = (e: MediaQueryListEvent) => {
      syncTheme(e.matches);
    };

    try {
      mediaQuery.addEventListener("change", handler);
    } catch {
      // Legacy browser fallback
      (mediaQuery as any).addListener(handler);
    }

    return () => {
      try {
        mediaQuery.removeEventListener("change", handler);
      } catch {
        (mediaQuery as any).removeListener(handler);
      }
    };
  }, []);

  // 3. Android Hardware & Gesture Back Button Handling
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const backListener = CapacitorApp.addListener("backButton", ({ canGoBack }) => {
      // Priority 1: Check for any open modals / dialogs / sheets
      const openDialogCloseBtn = document.querySelector<HTMLElement>(
        '[role="dialog"] button[aria-label="Close"], [role="dialog"] .lucide-x, [data-state="open"] button.close, [role="dialog"] button:has(.lucide-x)'
      );

      if (openDialogCloseBtn) {
        openDialogCloseBtn.click();
        return;
      }

      // Priority 2: Check for any generic backdrop / modal overlay
      const dialogBackdrop = document.querySelector<HTMLElement>('[role="dialog"]');
      if (dialogBackdrop) {
        // Press escape key event to dismiss Radix / standard modals
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return;
      }

      // Priority 3: Navigate back in history if not at the root route
      const currentPath = location.pathname;
      const isRootRoute = currentPath === "/" || currentPath === "/feed" || currentPath === "/contractors";

      if (canGoBack && !isRootRoute) {
        navigate(-1);
        return;
      }

      // Priority 4: Double-tap back button to exit on top-level routes
      const now = Date.now();
      if (now - lastBackPressTime.current < 2000) {
        CapacitorApp.exitApp();
      } else {
        lastBackPressTime.current = now;
        toast("Press back again to exit SCREWW", {
          duration: 2000,
        });
      }
    });

    return () => {
      backListener.then((sub) => sub.remove()).catch(() => {});
    };
  }, [location.pathname, navigate]);

  // 4. Network Offline / Online Monitoring
  useEffect(() => {
    let networkListener: any = null;

    const checkInitialStatus = async () => {
      try {
        const status = await Network.getStatus();
        setIsOffline(!status.connected);
      } catch {
        // Browser fallback
        setIsOffline(!navigator.onLine);
      }
    };

    checkInitialStatus();

    try {
      networkListener = Network.addListener("networkStatusChange", (status) => {
        setIsOffline(!status.connected);
        if (!status.connected) {
          toast.error("No Internet Connection", {
            description: "Some features may be limited while offline.",
            duration: 4000,
          });
        } else {
          toast.success("Back Online", {
            description: "Connected to SCREWW network.",
            duration: 2500,
          });
        }
      });
    } catch {
      // Browser fallback
      const handleOnline = () => {
        setIsOffline(false);
        toast.success("Back Online");
      };
      const handleOffline = () => {
        setIsOffline(true);
        toast.error("No Internet Connection");
      };
      window.addEventListener("online", handleOnline);
      window.addEventListener("offline", handleOffline);
      return () => {
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("offline", handleOffline);
      };
    }

    return () => {
      if (networkListener) {
        networkListener.then((sub: any) => sub.remove()).catch(() => {});
      }
    };
  }, []);

  return (
    <>
      {/* Offline Banner Indicator */}
      {isOffline && (
        <div className="fixed top-0 left-0 right-0 z-[99999] bg-amber-500 text-white text-xs font-semibold py-1.5 px-3 flex items-center justify-center gap-2 shadow-md animate-in slide-in-from-top duration-200">
          <WifiOff className="w-3.5 h-3.5" />
          <span>You are offline. Showing cached information.</span>
        </div>
      )}

      {/* Branded Logo Splash Screen for initial 2.5s */}
      {showSplash && (
        <div
          className={`fixed inset-0 z-[999999] bg-white dark:bg-[#121212] flex flex-col items-center justify-center transition-opacity duration-500 ${
            showSplash ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
          style={{
            paddingTop: "env(safe-area-inset-top, 0px)",
            paddingBottom: "env(safe-area-inset-bottom, 0px)",
          }}
        >
          <div className="flex flex-col items-center justify-center gap-4 animate-in fade-in zoom-in-95 duration-500">
            <img
              src="/screww-logo-full.png"
              alt="SCREWW"
              className="w-48 max-w-[70vw] h-auto object-contain dark:brightness-0 dark:invert"
              onError={(e) => {
                // Fallback if full logo missing
                (e.currentTarget as HTMLImageElement).src = "/screww-logo.png";
              }}
            />
            <div className="flex items-center gap-1.5 mt-2">
              <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white animate-bounce [animation-delay:-0.3s]"></span>
              <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white animate-bounce [animation-delay:-0.15s]"></span>
              <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white animate-bounce"></span>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

