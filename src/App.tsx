import { Component, ErrorInfo, ReactNode, useEffect, useRef, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, useNavigate, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { isContractorAccount } from "@/lib/roles";
import ScrollToTop from "@/components/ScrollToTop";
import { SwipeNavigationProvider } from "@/context/SwipeNavigationContext";
import { supabase } from "@/integrations/supabase/client";
import PullToRefresh from "@/components/PullToRefresh";
import { MobileAppBridge } from "@/components/MobileAppBridge";
import { UserStateSync } from "@/services/userStateSync";
import { NativeAppServices } from "@/components/NativeAppServices";
import { reportError } from "@/lib/errorReporting";
import { isChunkLoadError, lazyWithReload, reloadForNewVersion } from "@/lib/appUpdate";
import { SEOManager } from "@/components/SEOManager";

// Home and sign-in load with the first bundle. Feed and Contractors are split out (they are the
// largest pages) and prefetched right after the first screen renders, so tab switches stay instant.
import Index from "./pages/Index.tsx";
import Auth from "./pages/Auth.tsx";
const loadFeed = () => import("./pages/Feed.tsx");
const loadContractors = () => import("./pages/Contractors.tsx");
const Feed = lazyWithReload(loadFeed);
const Contractors = lazyWithReload(loadContractors);
if (typeof window !== "undefined") {
  const prefetchTabs = () => {
    void loadFeed();
    void loadContractors();
  };
  if ("requestIdleCallback" in window) window.requestIdleCallback(prefetchTabs, { timeout: 3000 });
  else setTimeout(prefetchTabs, 1500);
}

// Code-split heavy and secondary routes
const ContractorOnboarding = lazyWithReload(() => import("./pages/ContractorOnboarding.tsx"));
const AdminDashboard = lazyWithReload(() => import("./pages/AdminDashboard.tsx"));
const ContractorDashboard = lazyWithReload(() => import("./pages/ContractorDashboard.tsx"));
const ContractorProfile = lazyWithReload(() => import("./pages/ContractorProfile.tsx"));
const HomeownerDashboard = lazyWithReload(() => import("./pages/HomeownerDashboard.tsx"));
const JobBoard = lazyWithReload(() => import("./pages/JobBoard.tsx"));
const HowItWorks = lazyWithReload(() => import("./pages/HowItWorks.tsx"));
const AboutUs = lazyWithReload(() => import("./pages/AboutUs.tsx"));
const Terms = lazyWithReload(() => import("./pages/Terms.tsx"));
const PrivacyPolicy = lazyWithReload(() => import("./pages/PrivacyPolicy.tsx"));
const DeleteAccount = lazyWithReload(() => import("./pages/DeleteAccount.tsx"));
const ChildSafetyPolicy = lazyWithReload(() => import("./pages/ChildSafetyPolicy.tsx"));
const FeedAnalytics = lazyWithReload(() => import("./pages/FeedAnalytics.tsx"));
const ContractorFollowers = lazyWithReload(() => import("./pages/ContractorFollowers.tsx"));
const Settings = lazyWithReload(() => import("./pages/Settings.tsx"));
const Profile = lazyWithReload(() => import("./pages/Profile.tsx"));
const SavedContractors = lazyWithReload(() => import("./pages/SavedContractors.tsx"));
const LikedPosts = lazyWithReload(() => import("./pages/LikedPosts.tsx"));
const CommentedPosts = lazyWithReload(() => import("./pages/CommentedPosts.tsx"));
const SavedPosts = lazyWithReload(() => import("./pages/SavedPosts.tsx"));
const Notifications = lazyWithReload(() => import("./pages/Notifications.tsx"));
const NotFound = lazyWithReload(() => import("./pages/NotFound.tsx"));

const PageLoadingFallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-white text-slate-500 font-medium">
    Loading...
  </div>
);

const queryClient = new QueryClient();

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
  newVersion?: boolean;
}

class RootErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error, newVersion: isChunkLoadError(error) };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // A page file from before the latest deploy: reload into the new version (once).
    if (isChunkLoadError(error) && reloadForNewVersion()) return;
    console.error("RootErrorBoundary caught:", error, errorInfo);
    reportError(error, "RootErrorBoundary");
  }

  // Reload the page the user is on (keeps the URL); "/" would lose their place.
  handleReload = () => window.location.reload();

  handleHome = () => {
    window.location.href = "/";
  };

  render() {
    if (this.state.hasError) {
      const { newVersion } = this.state;
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-white px-4 text-center">
          <div className="max-w-md w-full p-8 bg-slate-50 rounded-2xl border border-slate-200 shadow-sm">
            <h1 className="text-xl font-bold text-slate-900 mb-2">
              {newVersion ? "SCREWW has been updated" : "Something went wrong"}
            </h1>
            <p className="text-sm text-slate-600 mb-6">
              {newVersion
                ? "A newer version is available. Reload to continue where you were."
                : "This page hit a problem. Reloading usually fixes it; the issue has been reported."}
            </p>
            <button
              onClick={this.handleReload}
              className="w-full py-3 px-4 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary/90 transition-colors shadow-sm"
            >
              Reload
            </button>
            <button onClick={this.handleHome} className="mt-3 w-full py-2 text-sm font-medium text-slate-600 hover:text-slate-900">
              Go to the home page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const RoutePreserver = () => {
  // Fresh start on cold app launch: purge saved active route keys so reopening after RAM clear starts at Home
  useEffect(() => {
    try {
      localStorage.removeItem("screww_last_active_route");
      sessionStorage.removeItem("screww_last_active_route");
      localStorage.removeItem("screww_has_skipped_onboarding");
    } catch { /* ignore */ }
  }, []);

  return null;
};

const OnboardingRouteGuard = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, role, loading } = useAuth();

  useEffect(() => {
    if (loading || !user) return;

    // Check if user is a contractor
    const isContractor = isContractorAccount(user, role);

    if (!isContractor) return;

    // Allow informational pages, auth flows, and contractor-only pages
    // (contractor dashboard is only reachable by authenticated contractors — no need to
    //  re-check onboarding status there; that causes a redirect loop on page refresh)
    const allowedPrefixes = [
      "/onboarding",
      "/auth",
      "/terms",
      "/privacy",
      "/delete-account",
      "/account-deletion",
      "/csae-standards",
      "/child-safety",
      "/csae",
      "/about",
      "/how-it-works",
      "/contractor-dashboard",
      "/dashboard",
      "/feed",
      "/profile",
      "/settings",
      "/notifications",
    ];
    const isAllowed = allowedPrefixes.some(
      (prefix) => location.pathname === prefix || location.pathname.startsWith(prefix)
    );
    if (isAllowed) return;

    // Fast check: If already explicitly marked incomplete locally, redirect immediately
    const localStatus = localStorage.getItem(`screww_onboarding_completed_${user.id}`);
    if (localStatus === "false") {
      navigate("/onboarding", { replace: true });
      return;
    }

    // If onboarding is confirmed complete (localStorage or sessionStorage), skip the
    // Supabase round-trip. This prevents page refreshes from triggering a redirect race
    // where the async DB check fires before the page fully renders and bounces the user
    // to /onboarding even though they are already fully onboarded.
    const sessionKey = `screww_guard_passed_${user.id}`;
    if (localStatus === "true" || sessionStorage.getItem(sessionKey) === "true") {
      sessionStorage.setItem(sessionKey, "true");
      return;
    }

    // Authoritative check against Supabase contractor_profiles (first run per session only)
    supabase
      .from("contractor_profiles")
      .select("onboarding_completed")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(
        ({ data, error }) => {
          if (error) {
            // Network/DB error — do NOT redirect; assume complete to avoid false lockouts
            return;
          }
          if (data && data.onboarding_completed === true) {
            localStorage.setItem(`screww_onboarding_completed_${user.id}`, "true");
            sessionStorage.setItem(sessionKey, "true");
          } else if (data && data.onboarding_completed === false) {
            // Only redirect when the DB explicitly says false
            localStorage.setItem(`screww_onboarding_completed_${user.id}`, "false");
            sessionStorage.removeItem(sessionKey);
            localStorage.removeItem(`screww_contractor_profile_${user.id}`);
            localStorage.removeItem("screww_contractor_profile");
            navigate("/onboarding", { replace: true });
          }
          // data === null means no profile row yet — do NOT redirect (profile may still be creating)
        },
        () => {
          // Promise rejection — silently ignore, do NOT redirect
        }
      );
  }, [user, role, loading, location.pathname, navigate]);

  return null;
};

const AuthRequiredGuard = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading || user) return;

    const publicAllowed = [
      "/auth",
      "/terms",
      "/privacy",
      "/delete-account",
      "/account-deletion",
      "/csae-standards",
      "/child-safety",
      "/csae",
      "/how-it-works",
    ];

    const isPublic = publicAllowed.some(
      (prefix) => location.pathname === prefix || location.pathname.startsWith(prefix)
    );
    if (isPublic) return;

    const targetUrl = location.pathname + location.search;
    if (targetUrl !== "/") {
      navigate(`/auth?redirect=${encodeURIComponent(targetUrl)}`, { replace: true });
    } else {
      navigate("/auth", { replace: true });
    }
  }, [user, loading, location.pathname, location.search, navigate]);

  return null;
};

const App = () => {
  useEffect(() => {
    // Purge legacy shared and contaminated cache keys
    try {
      localStorage.removeItem("screww_contractor_profile");
      localStorage.removeItem("screww_onboarding_completed");
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) {
          const val = localStorage.getItem(k) || "";
          if (
            val.includes("ewrtyui") ||
            val.includes("234566666") ||
            val.includes("dfg") ||
            val.includes("Hannan inall")
          ) {
            keysToRemove.push(k);
          }
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch { /* ignore */ }

    // Prevent Radix UI from locking body scroll and breaking sticky/fixed headers
    const observer = new MutationObserver(() => {
      if (document.body.hasAttribute("data-scroll-locked")) {
        document.body.removeAttribute("data-scroll-locked");
      }
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ["data-scroll-locked"] });
    return () => observer.disconnect();
  }, []);

  return (
    <RootErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <SEOManager />
            <MobileAppBridge />
            <RoutePreserver />
            <ScrollToTop />
            <AuthProvider>
              <SwipeNavigationProvider>
                <PullToRefresh />
                <UserStateSync />
                <NativeAppServices />
                <OnboardingRouteGuard />
                <AuthRequiredGuard />
                <Suspense fallback={<PageLoadingFallback />}>
                  <Routes>
                    <Route path="/" element={<Index />} />
                    <Route path="/contractors" element={<Contractors />} />
                    <Route path="/contractor" element={<Navigate to="/contractors" replace />} />
                    <Route path="/saved-contractors" element={<SavedContractors />} />
                    <Route path="/liked-posts" element={<LikedPosts />} />
                    <Route path="/commented-posts" element={<CommentedPosts />} />
                    <Route path="/saved-posts" element={<SavedPosts />} />
                    <Route path="/contractor/:id" element={<ContractorProfile />} />
                    <Route path="/contractors/:id" element={<ContractorProfile />} />
                    <Route path="/contractor-profile/:id" element={<ContractorProfile />} />
                    <Route path="/interior" element={<Navigate to="/contractors?trade=Interior+Designer" replace />} />
                    <Route path="/planner" element={<Navigate to="/contractors?trade=Planner" replace />} />
                    <Route path="/suppliers" element={<Navigate to="/contractors" replace />} />
                    <Route path="/supplier/:id" element={<Navigate to="/contractors" replace />} />
                    <Route path="/supplier-onboarding" element={<Navigate to="/onboarding" replace />} />
                    <Route path="/supplier-dashboard" element={<Navigate to="/dashboard" replace />} />
                    <Route path="/projects" element={<JobBoard />} />
                    <Route path="/job-board" element={<JobBoard />} />
                    <Route path="/post-project" element={<Navigate to="/projects?tab=post" replace />} />
                    <Route path="/post-a-project" element={<Navigate to="/projects?tab=post" replace />} />
                    <Route path="/how-it-works" element={<HowItWorks />} />
                    <Route path="/how-screww-works" element={<Navigate to="/how-it-works" replace />} />
                    <Route path="/auth" element={<Auth />} />
                    {/* Old Google / email-link addresses: sign-in is by mobile number now. */}
                    <Route path="/auth/callback" element={<Navigate to="/auth" replace />} />
                    <Route path="/auth/confirm" element={<Navigate to="/auth" replace />} />
                    <Route path="/onboarding" element={<ContractorOnboarding />} />
                    <Route path="/admin" element={<AdminDashboard />} />
                    <Route path="/dashboard" element={<ContractorDashboard />} />
                    <Route path="/contractor-dashboard" element={<ContractorDashboard />} />
                    <Route path="/homeowner-dashboard" element={<HomeownerDashboard />} />
                    <Route path="/about" element={<AboutUs />} />
                    <Route path="/terms" element={<Terms />} />
                    <Route path="/privacy" element={<PrivacyPolicy />} />
                    <Route path="/delete-account" element={<DeleteAccount />} />
                    <Route path="/account-deletion" element={<DeleteAccount />} />
                    <Route path="/csae-standards" element={<ChildSafetyPolicy />} />
                    <Route path="/child-safety" element={<ChildSafetyPolicy />} />
                    <Route path="/csae" element={<ChildSafetyPolicy />} />
                    <Route path="/feed" element={<Feed />} />
                    <Route path="/feed/:postId" element={<Feed />} />
                    <Route path="/post/:postId" element={<Feed />} />
                    <Route path="/feed/analytics" element={<FeedAnalytics />} />
                    <Route path="/feed/analytics/followers" element={<ContractorFollowers />} />
                    <Route path="/feed/followers" element={<ContractorFollowers />} />
                    <Route path="/feed-analytics" element={<FeedAnalytics />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/profile" element={<Profile />} />
                    <Route path="/notifications" element={<Notifications />} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              </SwipeNavigationProvider>
            </AuthProvider>
          </BrowserRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </RootErrorBoundary>
  );
};

export default App;
