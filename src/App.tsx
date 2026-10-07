import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/hooks/useAuth";
import Index from "./pages/Index.tsx";
import Contractors from "./pages/Contractors.tsx";
import Auth from "./pages/Auth.tsx";
import Interior from "./pages/Interior.tsx";
import Planner from "./pages/Planner.tsx";
import ContractorOnboarding from "./pages/ContractorOnboarding.tsx";
import AdminDashboard from "./pages/AdminDashboard.tsx";
import ContractorDashboard from "./pages/ContractorDashboard.tsx";
import ContractorProfile from "./pages/ContractorProfile.tsx";
import HomeownerDashboard from "./pages/HomeownerDashboard.tsx";
import JobBoard from "./pages/JobBoard.tsx";
import AboutUs from "./pages/AboutUs.tsx";
import Terms from "./pages/Terms.tsx";
import Feed from "./pages/Feed.tsx";
import NotFound from "./pages/NotFound.tsx";

import ScrollToTop from "@/components/ScrollToTop";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <ScrollToTop />
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/contractors" element={<Contractors />} />
            <Route path="/contractor/:id" element={<ContractorProfile />} />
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
            <Route path="/auth" element={<Auth />} />
            <Route path="/onboarding" element={<ContractorOnboarding />} />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/dashboard" element={<ContractorDashboard />} />
            <Route path="/homeowner-dashboard" element={<HomeownerDashboard />} />
            <Route path="/about" element={<AboutUs />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/feed" element={<Feed />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
