import { Component, ErrorInfo, ReactNode, useEffect, useRef, lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, useNavigate, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import ScrollToTop from "@/components/ScrollToTop";
import { SwipeNavigationProvider } from "@/context/SwipeNavigationContext";
import { supabase } from "@/integrations/supabase/client";
import PullToRefresh from "@/components/PullToRefresh";
import { MobileAppBridge } from "@/components/MobileAppBridge";
import { SEOManager } from "@/components/SEOManager";

// Core routes loaded directly for instant rendering without loading screens
import Index from "./pages/Index.tsx";
import Contractors from "./pages/Contractors.tsx";
import Feed from "./pages/Feed.tsx";
import Auth from "./pages/Auth.tsx";

// Code-split heavy and secondary routes
const ContractorOnboarding = lazy(() => import("./pages/ContractorOnboarding.tsx"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard.tsx"));
const ContractorDashboard = lazy(() => import("./pages/ContractorDashboard.tsx"));
const ContractorProfile = lazy(() => import("./pages/ContractorProfile.tsx"));
const HomeownerDashboard = lazy(() => import("./pages/HomeownerDashboard.tsx"));
const JobBoard = lazy(() => import("./pages/JobBoard.tsx"));
const HowItWorks = lazy(() => import("./pages/HowItWorks.tsx"));
const AboutUs = lazy(() => import("./pages/AboutUs.tsx"));
const Terms = lazy(() => import("./pages/Terms.tsx"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy.tsx"));
const DeleteAccount = lazy(() => import("./pages/DeleteAccount.tsx"));
const ChildSafetyPolicy = lazy(() => import("./pages/ChildSafetyPolicy.tsx"));
const FeedAnalytics = lazy(() => import("./pages/FeedAnalytics.tsx"));
const ContractorFollowers = lazy(() => import("./pages/ContractorFollowers.tsx"));
const Settings = lazy(() => import("./pages/Settings.tsx"));
const Profile = lazy(() => import("./pages/Profile.tsx"));
const SavedContractors = lazy(() => import("./pages/SavedContractors.tsx"));
const LikedPosts = lazy(() => import("./pages/LikedPosts.tsx"));
const CommentedPosts = lazy(() => import("./pages/CommentedPosts.tsx"));
const SavedPosts = lazy(() => import("./pages/SavedPosts.tsx"));
const Notifications = lazy(() => import("./pages/Notifications.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));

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
}

class RootErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("RootErrorBoundary caught:", error, errorInfo);
  }

  handleReload = () => {
    try {
      localStorage.removeItem("screww_custom_user");
      sessionStorage.clear();
    } catch {}
    window.location.href = "/";
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-white px-4 text-center">
          <div className="max-w-md w-full p-8 bg-slate-50 rounded-2xl border border-slate-200 shadow-sm">
            <h1 className="text-xl font-bold text-slate-900 mb-2">Connecting to SCREWW...</h1>
            <p className="text-sm text-slate-600 mb-6">
              A newer version of SCREWW is ready. Click below to load the latest update.
            </p>
            <button
              onClick={this.handleReload}
              className="w-full py-3 px-4 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary/90 transition-colors shadow-sm"
            >
              Refresh to Latest Version
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const RoutePreserver = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const hasRestoredRef = useRef(false);

  // Restore active route on initial app mount (e.g. cold start, warm resume, or background process recreation)
  useEffect(() => {
    if (hasRestoredRef.current) return;
    hasRestoredRef.current = true;

    const isRoot = location.pathname === "/" && !location.search && !location.hash;
    if (isRoot) {
      try {
        const savedRoute =
          sessionStorage.getItem("screww_last_active_route") ||
          localStorage.getItem("screww_last_active_route");

        if (
          savedRoute &&
          savedRoute !== "/" &&
          savedRoute.startsWith("/") &&
          !savedRoute.includes("type=recovery") &&
          !savedRoute.includes("mode=reset-password") &&
          !savedRoute.includes("/delete-account")
        ) {
          navigate(savedRoute, { replace: true });
        }
      } catch {}
    }
  }, [location.pathname, location.search, location.hash, navigate]);

  // Persist current route on every navigation
  useEffect(() => {
    const fullPath = location.pathname + location.search + location.hash;
    if (
      fullPath.includes("type=recovery") ||
      fullPath.includes("mode=reset-password") ||
      fullPath.includes("/delete-account")
    ) {
      return;
    }

    try {
      sessionStorage.setItem("screww_last_active_route", fullPath);
      localStorage.setItem("screww_last_active_route", fullPath);
    } catch {}
  }, [location.pathname, location.search, location.hash]);

  return null;
};

const AuthRecoveryRedirector = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { authEvent } = useAuth();

  useEffect(() => {
    const hash = window.location.hash || "";
    const search = window.location.search || "";
    const isRecovery =
      hash.includes("type=recovery") ||
      search.includes("type=recovery") ||
      search.includes("mode=reset-password") ||
      search.includes("step=reset-password") ||
      authEvent === "PASSWORD_RECOVERY";

    if (isRecovery && location.pathname !== "/auth") {
      navigate("/auth?mode=reset-password", { replace: true });
    }
  }, [authEvent, location.pathname, navigate]);

  return null;
};

const OnboardingRouteGuard = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, role, loading } = useAuth();

  useEffect(() => {
    if (loading || !user) return;

    // Check if user is a contractor
    const isContractor =
      role === "contractor" ||
      user.user_metadata?.role === "contractor" ||
      localStorage.getItem("screww_cached_role") === "contractor";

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

const FirstTimeOnboardingGuard = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading || user) return;

    // Check if user has already skipped or has a session/cached identity
    const hasSkipped = localStorage.getItem("screww_has_skipped_onboarding") === "true";
    const hasCachedUser = Boolean(
      localStorage.getItem("screww_custom_user") ||
      localStorage.getItem("screww_user_id") ||
      localStorage.getItem("screww_cached_role")
    );

    if (hasSkipped || hasCachedUser) return;

    // Do not redirect if opening deep link, shared post, or contractor profile
    const query = location.search || "";
    if (
      query.includes("post=") ||
      query.includes("returnUrl=") ||
      query.includes("redirect=") ||
      location.pathname.startsWith("/contractor/") ||
      location.pathname.startsWith("/feed/") ||
      location.pathname.startsWith("/post/")
    ) {
      return;
    }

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

    if (publicAllowed.some((prefix) => location.pathname === prefix || location.pathname.startsWith(prefix))) {
      return;
    }

    // Direct first-time cold install visitor at root to Zomato onboarding
    if (location.pathname === "/") {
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
    } catch {}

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
                <AuthRecoveryRedirector />
                <OnboardingRouteGuard />
                <FirstTimeOnboardingGuard />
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
