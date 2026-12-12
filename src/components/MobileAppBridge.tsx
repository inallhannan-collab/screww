import React, { useEffect, useState, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";
import { Network } from "@capacitor/network";
import { toast } from "sonner";
import { WifiOff, RefreshCw, CheckCircle2, Bookmark } from "lucide-react";
import { registerDeepLinks } from "@/lib/nativeAuth";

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
  const [isCheckingConnection, setIsCheckingConnection] = useState(false);
  const [justReconnected, setJustReconnected] = useState(false);
  const [dismissedOfflineScreen, setDismissedOfflineScreen] = useState(false);
  const lastBackPressTime = useRef<number>(0);
  const isOfflineRef = useRef<boolean>(false);
  const lastOnlineToastRef = useRef<number>(0);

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
    } catch { /* ignore */ }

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
          } catch { /* ignore */ }
        }
      } else {
        document.documentElement.classList.remove("dark");
        document.documentElement.style.colorScheme = "light";
        if (Capacitor.isNativePlatform()) {
          try {
            StatusBar.setStyle({ style: Style.Light });
            StatusBar.setBackgroundColor({ color: "#FFFFFF" });
            StatusBar.setOverlaysWebView({ overlay: false });
          } catch { /* ignore */ }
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

  // 2b. Deep links: Google sign-in return, email links (App Links), shared profiles and posts
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  useEffect(() => registerDeepLinks((path, opts) => navigateRef.current(path, opts)), []);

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

      // Priority 3: Double-tap back button to exit when on root home route ("/") or entry gate ("/auth")
      const currentPath = location.pathname;
      const isRootEntry = currentPath === "/" || currentPath === "/auth";

      if (isRootEntry) {
        const now = Date.now();
        if (now - lastBackPressTime.current < 2000) {
          CapacitorApp.exitApp();
        } else {
          lastBackPressTime.current = now;
          toast("Press back again to exit SCREWW", {
            duration: 2000,
          });
        }
        return;
      }

      // Priority 4: Navigate back in history for secondary routes
      if (canGoBack) {
        navigate(-1);
      } else {
        navigate("/", { replace: true });
      }
      return;
    });

    return () => {
      backListener.then((sub) => sub.remove()).catch(() => {});
    };
  }, [location.pathname, navigate]);

  // 4. Network Offline / Online Monitoring with Instant Auto-Reconnection
  useEffect(() => {
    let networkListener: any = null;

    const handleOnlineDetected = () => {
      // Only transition if currently marked offline to prevent duplicate loops
      if (!isOfflineRef.current) return;
      isOfflineRef.current = false;

      setJustReconnected(true);
      setTimeout(() => {
        setIsOffline(false);
        setJustReconnected(false);
        setDismissedOfflineScreen(false);
        try {
          window.dispatchEvent(
            new CustomEvent("screww:app-resume", { detail: { reconnected: true, timestamp: Date.now() } })
          );
        } catch { /* ignore */ }

        // Single deduplicated toast with 10-second debounce
        const now = Date.now();
        if (now - lastOnlineToastRef.current > 10000) {
          lastOnlineToastRef.current = now;
          toast.success("Back Online", {
            id: "screww-back-online-toast",
            description: "Connected to SCREWW network.",
            duration: 3000,
          });
        }
      }, 900);
    };

    const handleOfflineDetected = () => {
      isOfflineRef.current = true;
      setIsOffline(true);
      setJustReconnected(false);
    };

    const checkInitialStatus = async () => {
      try {
        const status = await Network.getStatus();
        const offline = !status.connected;
        isOfflineRef.current = offline;
        setIsOffline(offline);
      } catch {
        // Browser fallback
        const offline = !navigator.onLine;
        isOfflineRef.current = offline;
        setIsOffline(offline);
      }
    };

    checkInitialStatus();

    try {
      networkListener = Network.addListener("networkStatusChange", (status) => {
        if (status.connected) {
          handleOnlineDetected();
        } else {
          handleOfflineDetected();
        }
      });
    } catch {
      // Browser fallback
    }

    const onOnline = () => handleOnlineDetected();
    const onOffline = () => handleOfflineDetected();
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    return () => {
      if (networkListener) {
        networkListener.then((sub: any) => sub.remove()).catch(() => {});
      }
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const handleManualRetry = async () => {
    setIsCheckingConnection(true);
    try {
      let isConnected = false;
      if (Capacitor.isNativePlatform()) {
        const status = await Network.getStatus();
        isConnected = Boolean(status.connected);
      } else {
        isConnected = navigator.onLine;
      }

      if (isConnected) {
        const wasOffline = isOfflineRef.current || isOffline;
        isOfflineRef.current = false;
        if (wasOffline) {
          setJustReconnected(true);
          setTimeout(() => {
            setIsOffline(false);
            setJustReconnected(false);
            setDismissedOfflineScreen(false);
            try {
              window.dispatchEvent(
                new CustomEvent("screww:app-resume", { detail: { reconnected: true, timestamp: Date.now() } })
              );
            } catch { /* ignore */ }
            const now = Date.now();
            if (now - lastOnlineToastRef.current > 10000) {
              lastOnlineToastRef.current = now;
              toast.success("Back Online", {
                id: "screww-back-online-toast",
                description: "Connected to SCREWW network.",
                duration: 3000,
              });
            }
          }, 900);
        } else {
          const now = Date.now();
          if (now - lastOnlineToastRef.current > 10000) {
            lastOnlineToastRef.current = now;
            toast.success("Online", {
              id: "screww-back-online-toast",
              description: "Connected to SCREWW network.",
              duration: 2500,
            });
          }
        }
      } else {
        isOfflineRef.current = true;
        setIsOffline(true);
        toast.error("Still Offline", {
          description: "No active internet connection found. Please check Wi-Fi or mobile data.",
          duration: 3000,
        });
      }
    } catch {
      toast.error("Network check failed", {
        description: "Please check your network settings.",
      });
    } finally {
      setTimeout(() => {
        setIsCheckingConnection(false);
      }, 600);
    }
  };

  const handleViewBookmarks = () => {
    setDismissedOfflineScreen(true);
    navigate("/saved-contractors");
  };

  return (
    <>
      {/* Offline Banner Indicator (shown when full-screen is dismissed to browse saved bookmarks) */}
      {isOffline && dismissedOfflineScreen && (
        <div className="fixed top-0 left-0 right-0 z-[99999] bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-semibold py-1.5 px-3 flex items-center justify-between shadow-md animate-in slide-in-from-top duration-200">
          <div className="flex items-center gap-2">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">You are offline. Showing cached information.</span>
          </div>
          <button
            type="button"
            onClick={() => setDismissedOfflineScreen(false)}
            className="underline text-[11px] font-bold hover:opacity-80 ml-2 shrink-0 cursor-pointer"
          >
            Connection Status
          </button>
        </div>
      )}

      {/* Dedicated Auto-Reconnecting Offline Screen */}
      {!showSplash && (isOffline || justReconnected) && !dismissedOfflineScreen && (
        <div
          className="fixed inset-0 z-[99998] bg-white dark:bg-[#121212] flex flex-col justify-between items-center px-6 py-10 transition-colors duration-300 select-none"
          style={{
            paddingTop: "max(2.5rem, env(safe-area-inset-top, 2.5rem))",
            paddingBottom: "max(2rem, env(safe-area-inset-bottom, 2rem))",
          }}
        >
          {/* Header Brand Logo */}
          <div className="w-full flex justify-center pt-2">
            <img
              src="/screww-logo-full.png"
              alt="SCREWW"
              className="w-36 max-w-[50vw] h-auto object-contain dark:brightness-0 dark:invert opacity-90"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = "/screww-logo.png";
              }}
            />
          </div>

          {/* Center Card / Illustration */}
          <div className="flex flex-col items-center text-center max-w-sm px-4 my-auto">
            {justReconnected ? (
              <div className="relative mb-6">
                <div className="w-24 h-24 rounded-full bg-neutral-100 dark:bg-neutral-800 border-2 border-neutral-900 dark:border-white flex items-center justify-center text-neutral-900 dark:text-white shadow-lg animate-in zoom-in duration-300">
                  <CheckCircle2 className="w-12 h-12" />
                </div>
              </div>
            ) : (
              <div className="relative mb-6">
                <span className="animate-ping absolute inset-0 rounded-full bg-neutral-900/15 dark:bg-white/20 scale-125"></span>
                <div className="relative w-24 h-24 rounded-full bg-neutral-100 dark:bg-neutral-900 border-2 border-neutral-300 dark:border-neutral-700 flex items-center justify-center text-neutral-900 dark:text-neutral-100 shadow-xl">
                  <WifiOff className="w-12 h-12" />
                </div>
              </div>
            )}

            {justReconnected ? (
              <>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight animate-in fade-in duration-200">
                  Back Online!
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 font-medium">
                  Connected to network. Resuming SCREWW...
                </p>
                <div className="flex items-center gap-1.5 mt-4">
                  <span className="w-2 h-2 rounded-full bg-neutral-900 dark:bg-white animate-bounce [animation-delay:-0.3s]"></span>
                  <span className="w-2 h-2 rounded-full bg-neutral-900 dark:bg-white animate-bounce [animation-delay:-0.15s]"></span>
                  <span className="w-2 h-2 rounded-full bg-neutral-900 dark:bg-white animate-bounce"></span>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  No Internet Connection
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2.5 leading-relaxed">
                  Please connect to mobile data or Wi-Fi. The app will automatically resume as soon as you're online.
                </p>

                {/* Live Auto-detecting Radar Pill */}
                <div className="inline-flex items-center gap-2 mt-5 px-3.5 py-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-neutral-500 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-neutral-900 dark:bg-white"></span>
                  </span>
                  <span>Waiting for connection...</span>
                </div>

                {/* Actions */}
                <div className="flex flex-col gap-2.5 w-full mt-8">
                  <button
                    type="button"
                    onClick={handleManualRetry}
                    disabled={isCheckingConnection}
                    className="w-full py-3 px-5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-sm rounded-xl hover:bg-slate-800 dark:hover:bg-slate-100 active:scale-[0.98] transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
                  >
                    <RefreshCw className={`w-4 h-4 ${isCheckingConnection ? "animate-spin" : ""}`} />
                    <span>{isCheckingConnection ? "Checking Connection..." : "Retry Connection"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleViewBookmarks}
                    className="w-full py-2.5 px-4 bg-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>Browse Saved Contractors Offline</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Bottom Footnote */}
          <div className="text-center">
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              SCREWW auto-detects Wi-Fi and 4G/5G mobile networks
            </p>
          </div>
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

