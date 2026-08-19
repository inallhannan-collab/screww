import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/hooks/useAuth";
import Index from "./pages/Index.tsx";
import Contractors from "./pages/Contractors.tsx";
import Suppliers from "./pages/Suppliers.tsx";
import Auth from "./pages/Auth.tsx";
import ContractorOnboarding from "./pages/ContractorOnboarding.tsx";
import SupplierOnboarding from "./pages/SupplierOnboarding.tsx";
import AdminDashboard from "./pages/AdminDashboard.tsx";
import ContractorDashboard from "./pages/ContractorDashboard.tsx";
import SupplierDashboard from "./pages/SupplierDashboard.tsx";
import ContractorProfile from "./pages/ContractorProfile.tsx";
import SupplierProfile from "./pages/SupplierProfile.tsx";
import HomeownerDashboard from "./pages/HomeownerDashboard.tsx";
import JobBoard from "./pages/JobBoard.tsx";
import NotFound from "./pages/NotFound.tsx";

import { RfqCartProvider } from "@/components/RfqCart.tsx";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <RfqCartProvider>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/contractors" element={<Contractors />} />
              <Route path="/contractor/:id" element={<ContractorProfile />} />
              <Route path="/suppliers" element={<Suppliers />} />
              <Route path="/supplier/:id" element={<SupplierProfile />} />
              <Route path="/projects" element={<JobBoard />} />
              <Route path="/job-board" element={<JobBoard />} />
              <Route path="/auth" element={<Auth />} />
              <Route path="/onboarding" element={<ContractorOnboarding />} />
              <Route path="/supplier-onboarding" element={<SupplierOnboarding />} />
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/dashboard" element={<ContractorDashboard />} />
              <Route path="/supplier-dashboard" element={<SupplierDashboard />} />
              <Route path="/homeowner-dashboard" element={<HomeownerDashboard />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </RfqCartProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
