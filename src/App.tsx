import { useEffect, lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, useNavigate, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import ScrollToTop from "@/components/ScrollToTop";
import { SwipeNavigationProvider } from "@/context/SwipeNavigationContext";
import { supabase } from "@/integrations/supabase/client";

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
const FeedAnalytics = lazy(() => import("./pages/FeedAnalytics.tsx"));
const ContractorFollowers = lazy(() => import("./pages/ContractorFollowers.tsx"));
const Settings = lazy(() => import("./pages/Settings.tsx"));
const Profile = lazy(() => import("./pages/Profile.tsx"));
const SavedContractors = lazy(() => import("./pages/SavedContractors.tsx"));
const Notifications = lazy(() => import("./pages/Notifications.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));

const PageLoadingFallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-white text-slate-500 font-medium">
    Loading...
  </div>
);

const queryClient = new QueryClient();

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

    // Allow informational pages and auth flows
    const allowedPrefixes = ["/onboarding", "/auth", "/terms", "/about", "/how-it-works"];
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

    // Authoritative check against Supabase contractor_profiles
    supabase
      .from("contractor_profiles")
      .select("onboarding_completed")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(
        ({ data }) => {
          if (!data || data.onboarding_completed !== true) {
            localStorage.setItem(`screww_onboarding_completed_${user.id}`, "false");
            localStorage.removeItem(`screww_contractor_profile_${user.id}`);
            localStorage.removeItem("screww_contractor_profile");
            navigate("/onboarding", { replace: true });
          } else {
            localStorage.setItem(`screww_onboarding_completed_${user.id}`, "true");
          }
        },
        () => {}
      );
  }, [user, role, loading, location.pathname, navigate]);

  return null;
};

const App = () => {
  useEffect(() => {
    document.documentElement.classList.remove("dark");
    localStorage.removeItem("screww_theme");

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
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ScrollToTop />
          <AuthProvider>
            <SwipeNavigationProvider>
              <AuthRecoveryRedirector />
              <OnboardingRouteGuard />
              <Suspense fallback={<PageLoadingFallback />}>
                <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/contractors" element={<Contractors />} />
                  <Route path="/saved-contractors" element={<SavedContractors />} />
                  <Route path="/saved-posts" element={<Navigate to="/profile?section=saved-posts" replace />} />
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
  );
};

export default App;
