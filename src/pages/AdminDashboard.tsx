import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  useAuth,
  checkIsAdmin,
  AUTHORIZED_ADMIN_PHONES,
  AUTHORIZED_ADMIN_EMAILS,
  ADMIN_MASTER_PASSWORD,
} from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Layout from "@/components/Layout";
import {
  Users, ShieldCheck, ShieldAlert, UserX, CheckCircle2, XCircle,
  Search, AlertTriangle, Activity, Eye, EyeOff, Lock, Ban, Unlock, Wrench, RefreshCcw, Package, ExternalLink,
  MapPin, FileText, Phone, Mail, Calendar, Shield, Info, Edit, LogOut, Headphones, Trash2, Bug
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { purgeAllStorageBuckets } from "@/lib/storageCleanup";
import {
  fetchAllSupportTickets,
  updateSupportTicket,
  deleteSupportTicket,
  SupportTicket,
  SUPPORT_TICKETS_UPDATED_EVENT,
} from "@/services/supportTicketService";
import {
  fetchAllBugReports,
  getAllBugReports,
  updateBugReport,
  deleteBugReport,
  BugReport,
  BUG_REPORTS_UPDATED_EVENT,
} from "@/services/bugReportService";

interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  is_blocked: boolean;
  is_suspicious: boolean;
  created_at: string;
}

interface ContractorProfile {
  id: string;
  user_id: string;
  business_name: string;
  category: string;
  approval_status: string;
  is_verified: boolean | null;
  trust_score: number | null;
  created_at: string;
  years_experience: number | null;
  areas_served: string[] | null;
  address?: string | null;
  city?: string | null;
  aadhar_number?: string | null;
  reference_details?: string | null;
}

interface SupplierProfile {
  id: string;
  user_id: string;
  business_name: string;
  phone: string | null;
  location: string | null;
  approval_status: string;
  is_verified: boolean | null;
  verification_docs_url: string | null;
  created_at: string;
}

interface SuspiciousLog {
  id: string;
  user_id: string | null;
  activity_type: string;
  description: string | null;
  ip_address: string | null;
  resolved: boolean;
  created_at: string;
}

interface UserRole {
  user_id: string;
  role: string;
}

const maskAadhaar = (aadhar?: string | null): string => {
  if (!aadhar) return "";
  const cleaned = aadhar.replace(/[\s-]/g, "");
  if (cleaned.length < 4) return "XXXX-XXXX-XXXX";
  const last4 = cleaned.slice(-4);
  return `XXXX-XXXX-${last4}`;
};

const AdminDashboard = () => {
  const { user, role, loading, signOut, signIn } = useAuth();
  const navigate = useNavigate();

  // Admin Portal Gate State
  const [adminPhoneInput, setAdminPhoneInput] = useState("");
  const [adminPassInput, setAdminPassInput] = useState("");
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [adminLoginError, setAdminLoginError] = useState<string | null>(null);
  const [isAdminSubmitting, setIsAdminSubmitting] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
  };
  const queryClient = useQueryClient();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [contractors, setContractors] = useState<ContractorProfile[]>([]);
  const [suspiciousLogs, setSuspiciousLogs] = useState<SuspiciousLog[]>([]);
  const [userRoles, setUserRoles] = useState<UserRole[]>([]);
  const [activeTab, setActiveTab] = useState("overview");
  const [searchTerm, setSearchTerm] = useState("");
  const [userSearchTerm, setUserSearchTerm] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("all");
  const [selectedUserForModal, setSelectedUserForModal] = useState<any | null>(null);
  const [isChangingRole, setIsChangingRole] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>(() => {
    try {
      const saved = localStorage.getItem("screww_support_tickets");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [ticketStatusFilter, setTicketStatusFilter] = useState("all");
  const [ticketSearchTerm, setTicketSearchTerm] = useState("");
  const [ticketReplyTexts, setTicketReplyTexts] = useState<Record<string, string>>({});

  const updateTicketStatus = async (ticketId: string, newStatus: string, adminReply?: string) => {
    await updateSupportTicket(ticketId, {
      status: newStatus as any,
      adminReply,
    });
    toast.success(`Ticket ${ticketId} updated to ${newStatus}`);
    const refreshed = await fetchAllSupportTickets();
    setSupportTickets(refreshed);
  };

  const handleSaveTicketReply = async (ticketId: string) => {
    const reply = ticketReplyTexts[ticketId]?.trim();
    if (!reply) {
      toast.error("Please enter a reply before saving");
      return;
    }
    await updateSupportTicket(ticketId, { adminReply: reply });
    toast.success("Admin reply saved to support ticket");
    const refreshed = await fetchAllSupportTickets();
    setSupportTickets(refreshed);
  };

  const handleDeleteTicket = async (ticketId: string) => {
    if (window.confirm(`Are you sure you want to delete ticket ${ticketId}?`)) {
      await deleteSupportTicket(ticketId);
      toast.success("Ticket deleted");
      const refreshed = await fetchAllSupportTickets();
      setSupportTickets(refreshed);
    }
  };

  // Bug Reports State & Handlers
  const [bugReports, setBugReports] = useState<BugReport[]>(() => getAllBugReports());
  const [bugStatusFilter, setBugStatusFilter] = useState<string>("all");
  const [bugSeverityFilter, setBugSeverityFilter] = useState<string>("all");
  const [bugSearchTerm, setBugSearchTerm] = useState<string>("");
  const [adminReplyTexts, setAdminReplyTexts] = useState<Record<string, string>>({});

  const loadAllTicketsAndBugs = async () => {
    try {
      const [tickets, bugs] = await Promise.all([
        fetchAllSupportTickets(),
        fetchAllBugReports(),
      ]);
      setSupportTickets(tickets);
      setBugReports(bugs);
    } catch (err) {
      console.warn("Could not load support tickets or bug reports from Supabase:", err);
    }
  };

  useEffect(() => {
    loadAllTicketsAndBugs();

    const handleDataUpdate = () => {
      loadAllTicketsAndBugs();
    };

    window.addEventListener(SUPPORT_TICKETS_UPDATED_EVENT, handleDataUpdate);
    window.addEventListener(BUG_REPORTS_UPDATED_EVENT, handleDataUpdate);
    window.addEventListener("storage", handleDataUpdate);
    return () => {
      window.removeEventListener(SUPPORT_TICKETS_UPDATED_EVENT, handleDataUpdate);
      window.removeEventListener(BUG_REPORTS_UPDATED_EVENT, handleDataUpdate);
      window.removeEventListener("storage", handleDataUpdate);
    };
  }, []);

  const handleUpdateBugStatus = async (bugId: string, status: BugReport["status"]) => {
    await updateBugReport(bugId, { status });
    toast.success(`Bug report ${bugId} updated to ${status}`);
    const refreshed = await fetchAllBugReports();
    setBugReports(refreshed);
  };

  const handleSaveBugNote = async (bugId: string) => {
    const note = adminReplyTexts[bugId]?.trim();
    if (!note) {
      toast.error("Please enter a note or reply before saving");
      return;
    }
    await updateBugReport(bugId, { admin_notes: note });
    toast.success("Admin reply saved to bug report");
    const refreshed = await fetchAllBugReports();
    setBugReports(refreshed);
  };

  const handleDeleteBugReport = async (bugId: string) => {
    if (window.confirm(`Are you sure you want to delete bug report ${bugId}?`)) {
      await deleteBugReport(bugId);
      toast.success("Bug report deleted");
      const refreshed = await fetchAllBugReports();
      setBugReports(refreshed);
    }
  };

  const filteredTickets = supportTickets.filter((t) => {
    const matchesStatus = ticketStatusFilter === "all" || t.status === ticketStatusFilter;
    const q = ticketSearchTerm.toLowerCase().trim();
    const matchesSearch =
      !q ||
      (t.id && t.id.toLowerCase().includes(q)) ||
      (t.subject && t.subject.toLowerCase().includes(q)) ||
      (t.message && t.message.toLowerCase().includes(q)) ||
      (t.category && t.category.toLowerCase().includes(q)) ||
      (t.user_name && t.user_name.toLowerCase().includes(q)) ||
      (t.user_email && t.user_email.toLowerCase().includes(q)) ||
      (t.user_phone && t.user_phone.toLowerCase().includes(q));
    return matchesStatus && matchesSearch;
  });

  const filteredBugs = bugReports.filter((bug) => {
    const matchesStatus = bugStatusFilter === "all" || bug.status === bugStatusFilter;
    const matchesSeverity = bugSeverityFilter === "all" || bug.severity === bugSeverityFilter;
    const q = bugSearchTerm.toLowerCase().trim();
    const matchesSearch =
      !q ||
      bug.title.toLowerCase().includes(q) ||
      bug.description.toLowerCase().includes(q) ||
      bug.feature_area.toLowerCase().includes(q) ||
      (bug.user_name && bug.user_name.toLowerCase().includes(q)) ||
      (bug.user_email && bug.user_email.toLowerCase().includes(q)) ||
      bug.id.toLowerCase().includes(q);
    return matchesStatus && matchesSeverity && matchesSearch;
  });

  const changeUserRole = async (userId: string, newRole: string) => {
    setIsChangingRole(true);
    try {
      const { error } = await supabase
        .from("user_roles")
        .upsert({ user_id: userId, role: newRole as any }, { onConflict: 'user_id' });
      if (error) throw error;
      toast.success(`User role updated to ${newRole}`);
      fetchData();
      if (selectedUserForModal && selectedUserForModal.id === userId) {
        setSelectedUserForModal((prev: any) => ({ ...prev, role: newRole }));
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to update role");
    } finally {
      setIsChangingRole(false);
    }
  };

  const isAuthorizedAdmin = (email?: string | null, _userRole?: string | null, phone?: string | null) => {
    const cleanPhone = (phone || (email?.includes("@screww.in") ? email.split("@")[0] : "") || "").replace(/\D/g, "").slice(-10);
    const cleanEmail = (email || "").trim().toLowerCase();

    // STRICT: Only the 2 designated admin mobile numbers (or their @screww.in emails) are authorized
    if (AUTHORIZED_ADMIN_PHONES.includes(cleanPhone)) return true;
    if (AUTHORIZED_ADMIN_EMAILS.includes(cleanEmail)) return true;
    return false;
  };

  const handleAdminGateLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminLoginError(null);
    const clean = adminPhoneInput.replace(/\D/g, "").slice(-10);
    if (!AUTHORIZED_ADMIN_PHONES.includes(clean)) {
      setAdminLoginError("Access Denied: Only authorized mobile numbers (8143813994, 7032964717) can access the admin portal.");
      return;
    }
    const trimmed = adminPassInput.trim();
    if (trimmed !== ADMIN_MASTER_PASSWORD && adminPassInput !== " Screww@26032026 ") {
      setAdminLoginError("Invalid password. Please enter the authorized admin password.");
      return;
    }

    setIsAdminSubmitting(true);
    const { error } = await signIn(clean, adminPassInput);
    setIsAdminSubmitting(false);

    if (error) {
      setAdminLoginError(error.message || "Failed to authenticate admin.");
    } else {
      toast.success("Admin portal unlocked successfully!");
    }


  };




  useEffect(() => {
    const uPhone = user?.phone || (user?.user_metadata as any)?.phone;
    const hasAdminAccess = isAuthorizedAdmin(user?.email, role, uPhone);
    if (hasAdminAccess) {
      fetchData();
    }
  }, [role, user]);

  const fetchData = async () => {
    setIsFetching(true);
    const [profilesRes, contractorsRes, logsRes, rolesRes] = await Promise.all([
      supabase.from("profiles").select("*").limit(200),
      supabase.from("contractor_profiles").select("*").limit(200),
      supabase.from("suspicious_activity_log").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.from("user_roles").select("*").limit(200),
    ]);

    if (profilesRes.error) console.error("Error fetching profiles:", profilesRes.error);
    if (contractorsRes.error) console.error("Error fetching contractors:", contractorsRes.error);
    if (logsRes.error) console.error("Error fetching logs:", logsRes.error);
    if (rolesRes.error) console.error("Error fetching roles:", rolesRes.error);

    if (profilesRes.data) setProfiles(profilesRes.data as Profile[]);
    if (contractorsRes.data) setContractors(contractorsRes.data as ContractorProfile[]);
    if (logsRes.data) setSuspiciousLogs(logsRes.data as SuspiciousLog[]);
    if (rolesRes.data) setUserRoles(rolesRes.data as UserRole[]);
    setIsFetching(false);
  };

  const verifyContractor = async (id: string) => {
    const { error } = await supabase
      .from("contractor_profiles")
      .update({ approval_status: "approved", is_verified: true })
      .eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Contractor verified successfully!");
    queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
    fetchData();
  };

  const rejectContractor = async (id: string) => {
    const { error } = await supabase
      .from("contractor_profiles")
      .update({ approval_status: "rejected", is_verified: false })
      .eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Contractor rejected.");
    fetchData();
  };

  const blockContractor = async (id: string) => {
    const { error } = await supabase
      .from("contractor_profiles")
      .update({ approval_status: "blocked", is_verified: false })
      .eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Contractor blocked.");
    fetchData();
  };

  const toggleBlockUser = async (profileId: string, currentlyBlocked: boolean) => {
    const { error } = await supabase
      .from("profiles")
      .update({ is_blocked: !currentlyBlocked })
      .eq("id", profileId);
    if (error) { toast.error(error.message); return; }
    toast.success(currentlyBlocked ? "User unblocked" : "User blocked");
    fetchData();
  };

  const resolveFlag = async (logId: string) => {
    const { error } = await supabase
      .from("suspicious_activity_log")
      .update({ resolved: true })
      .eq("id", logId);
    if (error) { toast.error(error.message); return; }
    toast.success("Flag resolved");
    fetchData();
  };

  const getRoleForUser = (userId: string) => {
    return userRoles.find(r => r.user_id === userId)?.role || "unknown";
  };

  const pendingContractors = contractors.filter(c => (c.approval_status === "pending" || c.approval_status === "approved") && !c.is_verified);
  const totalPending = pendingContractors.length;
  const unresolvedFlags = suspiciousLogs.filter(l => !l.resolved);

  const filteredProfiles = profiles.filter(p =>
    p.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const [isPurging, setIsPurging] = useState(false);
  const [showPurgeConfirm, setShowPurgeConfirm] = useState(false);

  const handlePurgeTestData = async () => {
    setIsPurging(true);
    try {
      const nowIso = new Date().toISOString();
      localStorage.setItem("screww_last_purge_at", nowIso);

      // Clean all local storage test keys and contractor posts
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (
          k &&
          (k.startsWith("screww_contractor_posts_") ||
            k.startsWith("screww_contractor_profile_") ||
            k.startsWith("screww_profile_views_") ||
            k.startsWith("screww_onboarding_completed_") ||
            k.startsWith("screww_feed_like_") ||
            k.startsWith("screww_feed_comments_") ||
            k.startsWith("screww_verified_phone_") ||
            k === "screww_contractor_profile" ||
            k === "screww_project_draft" ||
            k === "screww_support_tickets")
        ) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));

      // 1. Purge all uploaded files from Supabase storage buckets (avatars, portfolio, banners, docs)
      try {
        const storageResult = await purgeAllStorageBuckets(["contractor-uploads", "avatars", "portfolio"]);
        console.log("Storage purge completed:", storageResult);
      } catch (storageErr) {
        console.warn("Storage purge warning:", storageErr);
      }

      // 2. Call RPC if configured (purges candidate tables and storage.objects)
      const { data, error } = await supabase.rpc("purge_test_launch_data");

      // 3. Direct database cleanup fallback in cascading foreign-key safe order
      try {
        // Child tables first (tables that reference other records)
        await supabase.from("contractor_projects" as any).delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await supabase.from("contractor_portfolio").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await supabase.from("contractor_reviews").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await supabase.from("job_interests" as any).delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await supabase.from("job_bids" as any).delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await supabase.from("project_requests").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await supabase.from("contractor_leads" as any).delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await supabase.from("supplier_inquiries" as any).delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await supabase.from("supplier_reviews" as any).delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await supabase.from("supplier_products" as any).delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await supabase.from("notifications").delete().neq("id", "00000000-0000-0000-0000-000000000000");

        // Parent contractor & supplier profiles next
        await supabase.from("contractor_profiles").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await supabase.from("supplier_profiles" as any).delete().neq("id", "00000000-0000-0000-0000-000000000000");
      } catch (err) {
        console.warn("Direct DB cleanup note:", err);
      }

      if (error) {
        toast.info("Please execute clean_launch_data.sql in Supabase SQL editor: " + error.message, { duration: 8000 });
      } else {
        toast.success("All test data, contractor posts & Supabase storage media have been cleanly purged for launch!");
      }

      queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
      queryClient.invalidateQueries({ queryKey: ["contractor-profile"] });
      queryClient.invalidateQueries({ queryKey: ["featured-contractors"] });
      fetchData();

      window.dispatchEvent(new CustomEvent("screww_data_purged", { detail: { timestamp: nowIso } }));
    } catch (e: any) {
      toast.info("Please run clean_launch_data.sql directly in your Supabase SQL editor.", { duration: 8000 });
    } finally {
      setIsPurging(false);
      setShowPurgeConfirm(false);
    }
  };

  if (loading) return <Layout><div className="container py-20 text-center">Loading...</div></Layout>;
  const uPhone = user?.phone || (user?.user_metadata as any)?.phone;
  const hasAdminAccess = isAuthorizedAdmin(user?.email, role, uPhone);

  if (!hasAdminAccess) {
    return (
      <Layout>
        <div className="min-h-[80vh] flex items-center justify-center py-12 px-4 sm:px-6">
          <Card className="max-w-md w-full shadow-2xl border-neutral-200 rounded-2xl overflow-hidden bg-white">
            <div className="bg-neutral-950 text-white p-6 sm:p-8 text-center relative">
              <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center mx-auto mb-4 border border-white/20">
                <ShieldCheck className="h-7 w-7 text-amber-400" />
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">SCREWW Admin Portal</h1>
              <p className="text-xs text-neutral-400 mt-1.5">
                Restricted access for authorized administrators only.
              </p>
              <div className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                <Lock className="h-3 w-3" /> Protected System
              </div>
            </div>

            <CardContent className="p-6 sm:p-8">
              <form onSubmit={handleAdminGateLogin} className="space-y-4">
                {adminLoginError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-800 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{adminLoginError}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="admin-phone" className="text-xs font-bold text-neutral-700">
                    Admin Mobile Number
                  </Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-neutral-500">
                      +91
                    </span>
                    <Input
                      id="admin-phone"
                      type="tel"
                      maxLength={10}
                      value={adminPhoneInput}
                      onChange={(e) => setAdminPhoneInput(e.target.value.replace(/\D/g, "").slice(0, 10))}
                      placeholder="8143813994 or 7032964717"
                      className="pl-11 h-11 text-sm font-medium rounded-xl border-neutral-300 focus-visible:ring-black"
                      required
                    />
                  </div>
                  <p className="text-[10px] text-neutral-500">
                    Access restricted strictly to 8143813994 &amp; 7032964717
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="admin-password" className="text-xs font-bold text-neutral-700">
                    Admin Password
                  </Label>
                  <div className="relative">
                    <Input
                      id="admin-password"
                      type={showAdminPass ? "text" : "password"}
                      value={adminPassInput}
                      onChange={(e) => setAdminPassInput(e.target.value)}
                      placeholder="Enter admin password"
                      className="pr-10 h-11 text-sm font-medium rounded-xl border-neutral-300 focus-visible:ring-black"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPass(!showAdminPass)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                    >
                      {showAdminPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={isAdminSubmitting}
                  className="w-full h-11 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white font-semibold text-sm shadow-md transition-all mt-2 cursor-pointer"
                >
                  {isAdminSubmitting ? (
                    <span className="flex items-center gap-2">
                      <RefreshCcw className="h-4 w-4 animate-spin" /> Verifying Credentials...
                    </span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <Unlock className="h-4 w-4" /> Access Admin Portal
                    </span>
                  )}
                </Button>

                <div className="text-center pt-2">
                  <button
                    type="button"
                    onClick={() => navigate("/")}
                    className="text-xs text-neutral-500 hover:text-neutral-900 font-medium underline underline-offset-4 cursor-pointer"
                  >
                    Return to Homepage
                  </button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="container py-8 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-3xl font-bold">Admin Dashboard</h1>
            <p className="text-muted-foreground">Manage users, contractors, and platform safety</p>
          </div>
          <div className="flex items-center gap-2">
            <Button 
              variant="outline" 
              size="sm" 
              className="gap-2 text-destructive border-destructive/30 hover:bg-destructive/10" 
              onClick={() => setShowPurgeConfirm(true)}
            >
              <Trash2 className="h-4 w-4" />
              Reset Launch Data
            </Button>
            <Button 
              variant="outline" 
              size="sm" 
              className="gap-2" 
              onClick={fetchData}
              disabled={isFetching}
            >
              <RefreshCcw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Badge variant="outline" className="border-primary text-primary gap-1.5 px-3 py-1.5">
              <ShieldCheck className="h-4 w-4" /> Admin
            </Badge>
          </div>
        </div>

        {/* Confirmation Modal for Resetting Launch Data */}
        <Dialog open={showPurgeConfirm} onOpenChange={setShowPurgeConfirm}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="h-5 w-5" /> Purge All Test Data & Storage for Launch?
              </DialogTitle>
              <DialogDescription className="space-y-2 pt-2 text-xs leading-relaxed">
                <p>
                  This action will permanently delete all test contractors, test suppliers, test customer reviews, test portfolios, uploaded photos and media from Supabase storage, and non-admin test profiles from the database.
                </p>
                <p className="font-semibold text-foreground">
                  The platform and Supabase storage will start completely fresh and clean for official launch.
                </p>
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 sm:gap-0 mt-4">
              <Button variant="outline" size="sm" onClick={() => setShowPurgeConfirm(false)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={handlePurgeTestData}
                disabled={isPurging}
                className="font-bold"
              >
                {isPurging ? "Purging data & storage..." : "Yes, Purge Test Data & Storage"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: "Total Users", value: profiles.length, icon: Users, color: "text-primary" },
            { label: "Pending Approval", value: totalPending, icon: ShieldAlert, color: "text-accent" },
            { label: "Spam & Flags", value: unresolvedFlags.length, icon: AlertTriangle, color: "text-destructive" },
            { label: "Live Contractors", value: contractors.filter(c => c.approval_status === "approved").length, icon: Wrench, color: "text-primary" },
          ].map((stat) => (
            <Card key={stat.label}>
              <CardContent className="p-4 flex items-center gap-3">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-muted ${stat.color}`}>
                  <stat.icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stat.value}</p>
                  <p className="text-xs text-muted-foreground">{stat.label}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 h-auto p-1 gap-1">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="approvals">
              Contractors {pendingContractors.length > 0 && <Badge className="ml-1.5 h-5 min-w-5 px-1 bg-accent text-accent-foreground text-[10px]">{pendingContractors.length}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="users">Users</TabsTrigger>
            <TabsTrigger value="flags">
              Spam & Flags {unresolvedFlags.length > 0 && <Badge className="ml-1.5 h-5 min-w-5 px-1 bg-destructive text-destructive-foreground text-[10px]">{unresolvedFlags.length}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="tickets">
              Support {supportTickets.filter(t => t.status === "open").length > 0 && (
                <Badge className="ml-1.5 h-5 min-w-5 px-1 bg-blue-600 text-white text-[10px]">
                  {supportTickets.filter(t => t.status === "open").length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="bugs" className="flex items-center gap-1.5">
              <Bug className="h-3.5 w-3.5 text-rose-500" />
              <span>Bugs</span>
              {bugReports.filter(b => b.status === "open").length > 0 && (
                <Badge className="ml-1.5 h-5 min-w-5 px-1 bg-rose-600 text-white text-[10px] font-bold">
                  {bugReports.filter(b => b.status === "open").length}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-4">
            <div className="grid md:grid-cols-2 gap-6">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <ShieldAlert className="h-5 w-5 text-accent" /> Contractors Pending Verification
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {pendingContractors.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-2 text-center border rounded-lg border-dashed">No contractors pending verification</p>
                  ) : pendingContractors.slice(0, 5).map((c) => (
                    <div key={c.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border/50">
                      <div>
                        <p className="font-medium text-sm">{c.business_name}</p>
                        <p className="text-xs text-muted-foreground capitalize">{c.category.replace("_", " ")}</p>
                      </div>
                      <div className="flex gap-1">
                        <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-primary hover:text-primary hover:bg-emerald-50" onClick={() => verifyContractor(c.id)} title="Verify Contractor">
                          <CheckCircle2 className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/5" onClick={() => rejectContractor(c.id)} title="Reject Application">
                          <XCircle className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  {pendingContractors.length > 5 && (
                    <Button variant="link" className="w-full text-xs text-muted-foreground" onClick={() => setActiveTab("approvals")}>
                      View all contractors ({pendingContractors.length})
                    </Button>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-destructive" /> Recent Flags
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {unresolvedFlags.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No flagged activity</p>
                  ) : unresolvedFlags.slice(0, 5).map((log) => (
                    <div key={log.id} className="flex items-center justify-between p-3 rounded-lg bg-destructive/5">
                      <div>
                        <p className="font-medium text-sm">{log.activity_type}</p>
                        <p className="text-xs text-muted-foreground">{log.description}</p>
                      </div>
                      <Button size="sm" variant="ghost" className="h-8" onClick={() => resolveFlag(log.id)}>
                        <CheckCircle2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Approvals Tab */}
          <TabsContent value="approvals" className="space-y-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Contractor Management</CardTitle>
                <div className="relative max-w-xs">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input 
                    placeholder="Search contractors..." 
                    className="pl-9 h-9" 
                    value={searchTerm} 
                    onChange={(e) => setSearchTerm(e.target.value)} 
                  />
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {contractors.filter(c => 
                    c.business_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    c.category?.toLowerCase().includes(searchTerm.toLowerCase())
                  ).map((c) => (
                    <motion.div
                      key={c.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl border border-border bg-card hover:border-primary/20 transition-colors gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold">{c.business_name}</p>
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-6 w-6 text-primary"
                            onClick={() => navigate(`/contractor/${c.id}`)}
                            title="View Public Profile"
                          >
                            <ExternalLink className="h-3 w-3" />
                          </Button>
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                          <span className="capitalize px-1.5 py-0.5 bg-muted rounded">{c.category.replace("_", " ")}</span>
                          <span>•</span>
                          <span>{c.city || "All Areas"}</span>
                          {(c as any).phone && <><span>•</span><span>{(c as any).phone}</span></>}
                          {c.aadhar_number && <><span>•</span><span className="font-mono text-foreground font-semibold">Aadhar: {maskAadhaar(c.aadhar_number)}</span></>}
                          {c.years_experience && <><span>•</span><span>{c.years_experience} yrs exp</span></>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs font-bold gap-1 rounded-lg"
                          onClick={() => {
                            const linkedProfile = profiles.find(p => p.id === c.user_id);
                            setSelectedUserForModal({
                              id: c.user_id,
                              full_name: linkedProfile?.full_name || c.business_name,
                              email: linkedProfile?.email || null,
                              phone: linkedProfile?.phone || (c as any).phone || null,
                              created_at: c.created_at,
                              is_blocked: linkedProfile?.is_blocked || false,
                              role: "contractor",
                              contractor: c
                            });
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" /> Details
                        </Button>
                        <Badge variant={
                          c.approval_status === "approved" ? "default" :
                          c.approval_status === "rejected" ? "destructive" :
                          c.approval_status === "blocked" ? "destructive" : "secondary"
                        } className={c.approval_status === "approved" ? "bg-emerald-600 hover:bg-emerald-700" : ""}>
                          {c.approval_status}
                        </Badge>
                        {c.approval_status === "approved" && (
                          <Badge variant="outline" className={c.is_verified ? "bg-emerald-50 text-emerald-700 border-emerald-300" : "bg-amber-50 text-amber-700 border-amber-300"}>
                            {c.is_verified ? "Verified" : "Unverified"}
                          </Badge>
                        )}
                        {(c.approval_status === "pending" || (c.approval_status === "approved" && !c.is_verified)) && (
                          <div className="flex gap-1 ml-2">
                            <Button size="sm" onClick={() => verifyContractor(c.id)} className="bg-emerald-600 hover:bg-emerald-700 text-white h-8">
                              <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Verify
                            </Button>
                            {c.approval_status === "pending" && (
                              <Button size="sm" variant="destructive" onClick={() => rejectContractor(c.id)} className="h-8">
                                <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                              </Button>
                            )}
                          </div>
                        )}
                        {c.approval_status === "approved" && (
                          <Button size="sm" variant="outline" className="h-8 text-destructive border-destructive px-2 ml-2" onClick={() => blockContractor(c.id)}>
                            <Ban className="h-3.5 w-3.5 mr-1" /> Block
                          </Button>
                        )}
                        {c.approval_status === "blocked" && (
                          <Button size="sm" variant="outline" className="h-8 text-primary border-emerald-500 px-2 ml-2" onClick={() => verifyContractor(c.id)}>
                            <Unlock className="h-3.5 w-3.5 mr-1" /> Unblock
                          </Button>
                        )}
                      </div>
                    </motion.div>
                  ))}
                  {contractors.length === 0 && (
                    <p className="text-center text-muted-foreground py-8">No contractor applications yet</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Users Tab */}
          <TabsContent value="users" className="space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: "all", label: "All Users", count: profiles.length },
                  { id: "homeowner", label: "Homeowners", count: profiles.filter(p => getRoleForUser(p.id) === "homeowner").length },
                  { id: "contractor", label: "Contractors", count: profiles.filter(p => getRoleForUser(p.id) === "contractor").length },
                  { id: "admin", label: "Admins", count: profiles.filter(p => getRoleForUser(p.id) === "admin").length },
                ].map((rf) => (
                  <button
                    key={rf.id}
                    onClick={() => setUserRoleFilter(rf.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      userRoleFilter === rf.id
                        ? "bg-primary text-white shadow-xs"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                    }`}
                  >
                    {rf.label} ({rf.count})
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input 
                  placeholder="Search by name, email, phone..." 
                  className="pl-9 h-9 text-xs" 
                  value={searchTerm} 
                  onChange={(e) => setSearchTerm(e.target.value)} 
                />
              </div>
            </div>

            <Card className="border shadow-sm overflow-hidden">
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/40 text-left text-xs font-bold text-muted-foreground">
                        <th className="p-4">User</th>
                        <th className="p-4">Contact Info</th>
                        <th className="p-4">Role</th>
                        <th className="p-4">Joined On</th>
                        <th className="p-4">Status</th>
                        <th className="p-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profiles
                        .filter(p => {
                          const userRole = getRoleForUser(p.id);
                          const matchesRole = userRoleFilter === "all" || userRole === userRoleFilter;
                          const matchesSearch = !searchTerm.trim() ||
                            (p.full_name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                            (p.email || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                            (p.phone || "").toLowerCase().includes(searchTerm.toLowerCase());
                          return matchesRole && matchesSearch;
                        })
                        .map((p) => {
                          const userRole = getRoleForUser(p.id);
                          const linkedContractor = contractors.find(c => c.user_id === p.id);
                          return (
                            <tr key={p.id} className="border-b hover:bg-muted/20 transition-colors">
                              <td className="p-4">
                                <div className="flex items-center gap-3">
                                  <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary font-bold flex items-center justify-center text-xs shrink-0">
                                    {p.full_name?.charAt(0).toUpperCase() || "U"}
                                  </div>
                                  <div>
                                    <p className="font-bold text-foreground text-sm leading-tight">{p.full_name || "Anonymous User"}</p>
                                    <p className="text-[10px] text-muted-foreground font-mono mt-0.5">{p.id.slice(0, 8)}...</p>
                                  </div>
                                </div>
                              </td>
                              <td className="p-4">
                                <p className="text-xs font-medium text-foreground flex items-center gap-1.5">
                                  <Mail className="h-3 w-3 text-muted-foreground" /> {p.email || "No email"}
                                </p>
                                {p.phone && (
                                  <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                                    <Phone className="h-3 w-3 text-muted-foreground" /> {p.phone}
                                  </p>
                                )}
                              </td>
                              <td className="p-4">
                                <div className="flex flex-col gap-1 items-start">
                                  <Badge variant="outline" className="capitalize font-bold text-[11px]">
                                    {userRole}
                                  </Badge>
                                  {linkedContractor && (
                                    <span className="text-[10px] text-muted-foreground truncate max-w-[120px]">
                                      {linkedContractor.business_name}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="p-4 text-xs text-muted-foreground">
                                {p.created_at ? new Date(p.created_at).toLocaleDateString() : "—"}
                              </td>
                              <td className="p-4">
                                {p.is_blocked ? (
                                  <Badge variant="destructive" className="text-[10px]">Blocked</Badge>
                                ) : p.is_suspicious ? (
                                  <Badge variant="secondary" className="text-amber-600 bg-amber-50 border-amber-200 text-[10px]">Suspicious</Badge>
                                ) : (
                                  <Badge variant="outline" className="text-emerald-700 bg-emerald-50 border-emerald-200 text-[10px]">Active</Badge>
                                )}
                              </td>
                              <td className="p-4 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 text-xs font-bold gap-1 rounded-lg"
                                    onClick={() => setSelectedUserForModal({
                                      ...p,
                                      role: userRole,
                                      contractor: linkedContractor
                                    })}
                                  >
                                    <Eye className="h-3.5 w-3.5" /> Details
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant={p.is_blocked ? "outline" : "ghost"}
                                    className={`h-8 text-xs px-2.5 rounded-lg ${p.is_blocked ? 'text-emerald-600 border-emerald-300' : 'text-destructive hover:bg-destructive/10'}`}
                                    onClick={() => toggleBlockUser(p.id, p.is_blocked)}
                                    title={p.is_blocked ? "Unblock user" : "Block user"}
                                  >
                                    {p.is_blocked ? <Unlock className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Flags Tab */}
          <TabsContent value="flags" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-5 w-5" /> Spam & Suspicious Activity Log
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {suspiciousLogs.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">No suspicious activity recorded</p>
                ) : suspiciousLogs.map((log) => (
                  <div key={log.id} className={`flex items-center justify-between p-4 rounded-xl border ${log.resolved ? "border-border opacity-60" : "border-destructive/30 bg-destructive/5"}`}>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className={`h-4 w-4 ${log.resolved ? "text-muted-foreground" : "text-destructive"}`} />
                        <p className="font-medium text-sm">{log.activity_type}</p>
                      </div>
                      <p className="text-xs text-muted-foreground">{log.description}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(log.created_at).toLocaleString()}
                        {log.ip_address && ` • IP: ${log.ip_address}`}
                      </p>
                    </div>
                    {!log.resolved && (
                      <Button size="sm" variant="outline" onClick={() => resolveFlag(log.id)}>
                        <CheckCircle2 className="h-4 w-4 mr-1" /> Resolve
                      </Button>
                    )}
                    {log.resolved && <Badge variant="outline" className="text-primary">Resolved</Badge>}
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Support Tickets Tab */}
          <TabsContent value="tickets" className="space-y-4">
            <Card>
              <CardHeader className="pb-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-lg font-bold flex items-center gap-2">
                    <Headphones className="h-5 w-5 text-primary" /> User Support Requests & Help Inquiries
                  </CardTitle>
                  <CardDescription>
                    All help tickets, client questions, and dispute submissions from Contact Support and Help Center across the platform.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground mr-1">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold text-[11px]">
                      Open: {supportTickets.filter((t) => t.status === "open").length}
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 font-semibold text-[11px]">
                      In Progress: {supportTickets.filter((t) => t.status === "in_progress").length}
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold text-[11px]">
                      Resolved: {supportTickets.filter((t) => t.status === "resolved").length}
                    </span>
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await loadAllTicketsAndBugs();
                      toast.success("Support tickets and bug reports refreshed from database");
                    }}
                    className="text-xs h-8"
                  >
                    <RefreshCcw className="h-3.5 w-3.5 mr-1" /> Refresh
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Search & Status Filters */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-3 rounded-xl bg-muted/40 border">
                  <div className="sm:col-span-8 relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search tickets by ID, subject, message, user name, email, or phone..."
                      value={ticketSearchTerm}
                      onChange={(e) => setTicketSearchTerm(e.target.value)}
                      className="pl-9 text-xs h-9 bg-background"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <Select value={ticketStatusFilter} onValueChange={setTicketStatusFilter}>
                      <SelectTrigger className="text-xs h-9 bg-background">
                        <SelectValue placeholder="Status: All" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Ticket Statuses</SelectItem>
                        <SelectItem value="open">🟡 Open Tickets</SelectItem>
                        <SelectItem value="in_progress">🔵 In Progress</SelectItem>
                        <SelectItem value="resolved">🟢 Resolved Tickets</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Ticket Cards List */}
                {filteredTickets.length === 0 ? (
                  <div className="text-center py-12 border-2 border-dashed rounded-xl space-y-2">
                    <div className="w-12 h-12 rounded-full bg-blue-50 flex items-center justify-center mx-auto text-primary">
                      <Headphones className="h-6 w-6" />
                    </div>
                    <p className="text-sm font-semibold text-foreground">No support tickets match your filter</p>
                    <p className="text-xs text-muted-foreground max-w-md mx-auto">
                      {supportTickets.length === 0
                        ? "No support tickets submitted yet. All submissions from Contact Support and Help Center will appear here in real time."
                        : "Try adjusting your search terms or status filter."}
                    </p>
                  </div>
                ) : (
                  filteredTickets.map((t) => (
                    <div key={t.id} className="p-4 sm:p-5 rounded-xl border bg-card/70 hover:bg-card transition-colors space-y-4 shadow-xs">
                      {/* Top Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border/60">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded border border-primary/20 flex items-center gap-1">
                            <Headphones className="h-3 w-3" /> #{t.id}
                          </span>
                          <Badge variant="outline" className="text-[10px] font-semibold bg-muted/50">
                            {t.category}
                          </Badge>
                          <Badge
                            className={`text-[10px] font-bold ${
                              t.status === "resolved"
                                ? "bg-emerald-600 text-white"
                                : t.status === "in_progress"
                                ? "bg-blue-600 text-white"
                                : "bg-amber-500 text-white"
                            }`}
                          >
                            {t.status.toUpperCase()}
                          </Badge>
                          {t.urgency === "high" && (
                            <Badge className="bg-red-600 text-white text-[10px] font-bold">URGENT</Badge>
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {new Date(t.created_at).toLocaleString()}
                        </span>
                      </div>

                      {/* Submitter Details */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground bg-muted/30 p-2.5 rounded-lg border">
                        <span className="font-medium text-foreground">
                          <strong>User:</strong> {t.user_name || "User"}
                        </span>
                        {t.user_email && (
                          <span className="flex items-center gap-1">
                            <Mail className="h-3 w-3 text-muted-foreground" /> {t.user_email}
                          </span>
                        )}
                        {t.user_phone && (
                          <span className="flex items-center gap-1">
                            <Phone className="h-3 w-3 text-muted-foreground" /> {t.user_phone}
                          </span>
                        )}
                      </div>

                      {/* Subject and Message */}
                      <div>
                        <h4 className="font-bold text-base text-foreground mb-1">{t.subject}</h4>
                        <p className="text-xs text-foreground/90 whitespace-pre-wrap leading-relaxed bg-muted/15 p-3 rounded-lg border border-dashed">
                          {t.message}
                        </p>
                      </div>

                      {/* Visible Admin Reply Display */}
                      {t.admin_reply && (
                        <div className="p-3 rounded-lg bg-primary/5 border border-primary/20 space-y-1">
                          <span className="font-bold text-xs text-primary flex items-center gap-1">
                            <Shield className="h-3.5 w-3.5" /> Admin Reply (Visible to User in Help History)
                          </span>
                          <p className="text-xs text-foreground/90 whitespace-pre-wrap">{t.admin_reply}</p>
                        </div>
                      )}

                      {/* Admin Reply Input Box */}
                      <div className="space-y-2 pt-2 border-t border-border/60">
                        <Label className="text-xs font-semibold text-muted-foreground">
                          {t.admin_reply ? "Update Admin Reply to User:" : "Send / Attach Admin Reply to User:"}
                        </Label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <Textarea
                            placeholder="Type response or instructions for the user..."
                            value={
                              ticketReplyTexts[t.id] !== undefined
                                ? ticketReplyTexts[t.id]
                                : t.admin_reply || ""
                            }
                            onChange={(e) =>
                              setTicketReplyTexts((prev) => ({ ...prev, [t.id]: e.target.value }))
                            }
                            className="text-xs min-h-[64px] bg-background"
                          />
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleSaveTicketReply(t.id)}
                            className="sm:self-end text-xs font-semibold shrink-0"
                          >
                            Save Reply
                          </Button>
                        </div>
                      </div>

                      {/* Actions Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/60">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDeleteTicket(t.id)}
                          className="text-xs text-destructive hover:bg-destructive/10 h-8"
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
                        </Button>

                        <div className="flex flex-wrap gap-2">
                          {t.status !== "in_progress" && t.status !== "resolved" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => updateTicketStatus(t.id, "in_progress")}
                              className="text-xs h-8 text-blue-600 border-blue-200 hover:bg-blue-50"
                            >
                              Mark In Progress
                            </Button>
                          )}
                          {t.status !== "resolved" ? (
                            <Button
                              size="sm"
                              onClick={() => updateTicketStatus(t.id, "resolved")}
                              className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Mark Resolved
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => updateTicketStatus(t.id, "open")}
                              className="text-xs h-8 text-muted-foreground"
                            >
                              Reopen
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Bugs Tab */}
          <TabsContent value="bugs" className="space-y-4">
            <Card>
              <CardHeader className="pb-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Bug className="h-5 w-5 text-rose-500" /> Bug Reports & Technical Issues
                  </CardTitle>
                  <CardDescription>
                    Review, investigate, respond to, and resolve technical glitches submitted directly by users and contractors.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground mr-1">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-semibold text-[11px]">
                      Open: {bugReports.filter((b) => b.status === "open").length}
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 font-semibold text-[11px]">
                      Investigating: {bugReports.filter((b) => b.status === "investigating").length}
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold text-[11px]">
                      Resolved: {bugReports.filter((b) => b.status === "resolved").length}
                    </span>
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setBugReports(getAllBugReports());
                      toast.success("Bug reports refreshed");
                    }}
                    className="text-xs h-8"
                  >
                    <RefreshCcw className="h-3.5 w-3.5 mr-1" /> Refresh
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Search & Filter Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-3 rounded-xl bg-muted/40 border">
                  <div className="sm:col-span-6 relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search bugs by ID, title, description, user, or area..."
                      value={bugSearchTerm}
                      onChange={(e) => setBugSearchTerm(e.target.value)}
                      className="pl-9 text-xs h-9 bg-background"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <Select value={bugStatusFilter} onValueChange={setBugStatusFilter}>
                      <SelectTrigger className="text-xs h-9 bg-background">
                        <SelectValue placeholder="Status: All" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Statuses</SelectItem>
                        <SelectItem value="open">🔴 Open Only</SelectItem>
                        <SelectItem value="investigating">🔵 Investigating Only</SelectItem>
                        <SelectItem value="resolved">🟢 Resolved Only</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="sm:col-span-3">
                    <Select value={bugSeverityFilter} onValueChange={setBugSeverityFilter}>
                      <SelectTrigger className="text-xs h-9 bg-background">
                        <SelectValue placeholder="Severity: All" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Severities</SelectItem>
                        <SelectItem value="critical">Critical (Blocking)</SelectItem>
                        <SelectItem value="high">High Severity</SelectItem>
                        <SelectItem value="medium">Medium Severity</SelectItem>
                        <SelectItem value="low">Low Severity</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Bug Reports Cards */}
                {filteredBugs.length === 0 ? (
                  <div className="text-center py-12 border-2 border-dashed rounded-xl space-y-2">
                    <div className="w-12 h-12 rounded-full bg-rose-50 flex items-center justify-center mx-auto text-rose-500">
                      <Bug className="h-6 w-6" />
                    </div>
                    <p className="text-sm font-semibold text-foreground">No bug reports match your filter</p>
                    <p className="text-xs text-muted-foreground max-w-md mx-auto">
                      {bugReports.length === 0
                        ? "No bug reports have been submitted yet. When users submit glitches from Settings, they will show up here automatically."
                        : "Try adjusting your search terms or filters above."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredBugs.map((bug) => {
                      const severityClass =
                        bug.severity === "critical"
                          ? "bg-red-600 text-white"
                          : bug.severity === "high"
                          ? "bg-orange-600 text-white"
                          : bug.severity === "medium"
                          ? "bg-amber-500 text-white"
                          : "bg-slate-500 text-white";

                      const statusClass =
                        bug.status === "resolved"
                          ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                          : bug.status === "investigating"
                          ? "bg-blue-100 text-blue-800 border-blue-300"
                          : "bg-rose-100 text-rose-800 border-rose-300";

                      return (
                        <div
                          key={bug.id}
                          className="p-4 sm:p-5 rounded-xl border bg-card/70 hover:bg-card transition-colors space-y-4 shadow-xs"
                        >
                          {/* Header row */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border/60">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 flex items-center gap-1">
                                <Bug className="h-3 w-3" /> #{bug.id}
                              </span>
                              <Badge className={`text-[10px] font-bold uppercase tracking-wider ${severityClass}`}>
                                {bug.severity}
                              </Badge>
                              <Badge variant="outline" className={`text-[10px] font-bold capitalize ${statusClass}`}>
                                {bug.status}
                              </Badge>
                              <Badge variant="outline" className="text-[10px] bg-muted/60 text-muted-foreground">
                                Area: {bug.feature_area}
                              </Badge>
                            </div>
                            <span className="text-xs text-muted-foreground">
                              {new Date(bug.created_at).toLocaleString()}
                            </span>
                          </div>

                          {/* Submitter Info */}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground bg-muted/30 p-2.5 rounded-lg border">
                            <span className="font-medium text-foreground flex items-center gap-1">
                              <strong>Reported by:</strong> {bug.user_name || "Anonymous User"}
                              <Badge variant="outline" className="text-[9px] uppercase px-1 py-0 font-bold ml-1">
                                {bug.user_role || "user"}
                              </Badge>
                            </span>
                            {bug.user_email && (
                              <span className="flex items-center gap-1">
                                <Mail className="h-3 w-3 text-muted-foreground" /> {bug.user_email}
                              </span>
                            )}
                            {bug.user_phone && (
                              <span className="flex items-center gap-1">
                                <Phone className="h-3 w-3 text-muted-foreground" /> {bug.user_phone}
                              </span>
                            )}
                            {bug.page_url && (
                              <span className="font-mono text-[11px] text-primary truncate max-w-[280px]">
                                Page: {bug.page_url}
                              </span>
                            )}
                          </div>

                          {/* Bug Title & Description */}
                          <div>
                            <h4 className="font-bold text-base text-foreground mb-1.5">{bug.title}</h4>
                            <p className="text-xs text-foreground/90 whitespace-pre-wrap leading-relaxed bg-muted/15 p-3 rounded-lg border border-dashed">
                              {bug.description}
                            </p>
                          </div>

                          {/* Device / Browser Details */}
                          {bug.device_info && (
                            <div className="text-[11px] text-muted-foreground font-mono bg-muted/20 px-2.5 py-1 rounded">
                              Device/Browser: {bug.device_info}
                            </div>
                          )}

                          {/* Existing Admin Note / Reply */}
                          {bug.admin_notes && (
                            <div className="p-3 rounded-lg bg-primary/5 border border-primary/20 space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-primary flex items-center gap-1">
                                  <Shield className="h-3.5 w-3.5" /> Admin Note / Reply (Visible to User in Settings)
                                </span>
                                {bug.resolved_at && (
                                  <span className="text-[10px] text-muted-foreground">
                                    Resolved: {new Date(bug.resolved_at).toLocaleDateString()}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-foreground/90 whitespace-pre-wrap">{bug.admin_notes}</p>
                            </div>
                          )}

                          {/* Admin Reply Input */}
                          <div className="space-y-2 pt-2 border-t border-border/60">
                            <Label className="text-xs font-semibold text-muted-foreground">
                              {bug.admin_notes ? "Update Admin Reply to User:" : "Add / Send Admin Reply to User:"}
                            </Label>
                            <div className="flex flex-col sm:flex-row gap-2">
                              <Textarea
                                placeholder="Explain fix status, resolution details, or guidance for the user..."
                                value={
                                  adminReplyTexts[bug.id] !== undefined
                                    ? adminReplyTexts[bug.id]
                                    : bug.admin_notes || ""
                                }
                                onChange={(e) =>
                                  setAdminReplyTexts((prev) => ({ ...prev, [bug.id]: e.target.value }))
                                }
                                className="text-xs min-h-[64px] bg-background"
                              />
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => handleSaveBugNote(bug.id)}
                                className="sm:self-end text-xs font-semibold shrink-0"
                              >
                                Save Reply
                              </Button>
                            </div>
                          </div>

                          {/* Actions Bar */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/60">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDeleteBugReport(bug.id)}
                              className="text-xs text-destructive hover:bg-destructive/10 h-8"
                            >
                              <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
                            </Button>

                            <div className="flex flex-wrap gap-2">
                              {bug.status !== "investigating" && bug.status !== "resolved" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleUpdateBugStatus(bug.id, "investigating")}
                                  className="text-xs h-8 text-blue-600 border-blue-200 hover:bg-blue-50"
                                >
                                  Mark Investigating
                                </Button>
                              )}

                              {bug.status !== "resolved" ? (
                                <Button
                                  size="sm"
                                  onClick={() => handleUpdateBugStatus(bug.id, "resolved")}
                                  className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Mark Resolved
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleUpdateBugStatus(bug.id, "open")}
                                  className="text-xs h-8 text-muted-foreground"
                                >
                                  Reopen Bug
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Bottom Sign Out Section */}
        <div className="mt-12 pt-8 pb-4 border-t border-border/60 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-foreground">Signed in as Admin ({user?.email})</p>
            <p className="text-xs text-muted-foreground">Manage platform verifications, user roles, reports, and settings</p>
          </div>
          <Button
            onClick={handleSignOut}
            variant="outline"
            className="border-red-200 bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700 font-bold px-6 h-11 rounded-xl shadow-xs"
          >
            <LogOut className="h-4 w-4 mr-2" /> Sign Out
          </Button>
        </div>
      </div>

      {/* Full User Details Dialog Modal */}
      <Dialog open={!!selectedUserForModal} onOpenChange={(open) => !open && setSelectedUserForModal(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl">
          {selectedUserForModal && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-2xl bg-primary text-white font-bold flex items-center justify-center text-lg shadow-sm">
                    {selectedUserForModal.full_name?.charAt(0).toUpperCase() || "U"}
                  </div>
                  <div>
                    <DialogTitle className="text-xl font-bold flex items-center gap-2">
                      {selectedUserForModal.full_name || "User Details"}
                      <Badge variant="outline" className="capitalize text-xs font-bold bg-primary/10 text-primary border-primary/20">
                        {selectedUserForModal.role}
                      </Badge>
                    </DialogTitle>
                    <DialogDescription className="text-xs font-mono">
                      User ID: {selectedUserForModal.id}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-6 pt-2">
                {/* Account & Contact Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-muted/40 border">
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground">Email Address</span>
                    <p className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-primary" /> {selectedUserForModal.email || "No email listed"}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground">Phone Number</span>
                    <p className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-primary" /> {selectedUserForModal.phone || "No phone listed"}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground">Registration Date</span>
                    <p className="text-xs font-medium text-foreground flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                      {selectedUserForModal.created_at ? new Date(selectedUserForModal.created_at).toLocaleString() : "Unknown"}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground">Account Status</span>
                    <div className="flex items-center gap-2 mt-0.5">
                      {selectedUserForModal.is_blocked ? (
                        <Badge variant="destructive">Blocked</Badge>
                      ) : (
                        <Badge variant="outline" className="text-emerald-700 bg-emerald-50 border-emerald-300">Active</Badge>
                      )}
                    </div>
                  </div>
                </div>

                {/* Role Switcher */}
                <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="font-bold text-xs flex items-center gap-1.5">
                      <Shield className="h-4 w-4 text-primary" /> Modify Account Role
                    </Label>
                    <span className="text-[10px] text-muted-foreground">Instant permission update</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Select
                      value={selectedUserForModal.role}
                      onValueChange={(newRole) => changeUserRole(selectedUserForModal.id, newRole)}
                      disabled={isChangingRole}
                    >
                      <SelectTrigger className="bg-white h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="homeowner">🏠 Homeowner (Client)</SelectItem>
                        <SelectItem value="contractor">🔨 Contractor / Professional</SelectItem>
                        <SelectItem value="admin">🛡️ Administrator</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Contractor Business Info (if contractor) */}
                {selectedUserForModal.contractor && (
                  <div className="space-y-3 p-4 rounded-xl border bg-card">
                    <div className="flex items-center justify-between pb-2 border-b">
                      <h4 className="font-bold text-sm flex items-center gap-1.5">
                        <Wrench className="h-4 w-4 text-accent" /> Contractor Business Profile
                      </h4>
                      <Badge variant={selectedUserForModal.contractor.is_verified ? "default" : "outline"} className={selectedUserForModal.contractor.is_verified ? "bg-emerald-600" : "text-amber-600 border-amber-300"}>
                        {selectedUserForModal.contractor.is_verified ? "Verified Pro" : "Unverified"}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-muted-foreground font-semibold">Business Name:</span>
                        <p className="font-bold text-foreground">{selectedUserForModal.contractor.business_name}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground font-semibold">Trade Category:</span>
                        <p className="font-bold capitalize">{selectedUserForModal.contractor.category?.replace("_", " ")}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground font-semibold">Experience:</span>
                        <p className="font-bold">{selectedUserForModal.contractor.years_experience || 0} Years</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground font-semibold">Service Cities:</span>
                        <p className="font-bold">{selectedUserForModal.contractor.areas_served?.join(", ") || selectedUserForModal.contractor.city || "All"}</p>
                      </div>
                    </div>

                    {selectedUserForModal.contractor.aadhar_number && (
                      <div className="text-xs pt-2 border-t">
                        <span className="text-muted-foreground font-semibold">Aadhar / ID:</span>
                        <p className="font-mono font-bold">{maskAadhaar(selectedUserForModal.contractor.aadhar_number)}</p>
                      </div>
                    )}

                    {selectedUserForModal.contractor.address && (
                      <div className="text-xs">
                        <span className="text-muted-foreground font-semibold">Physical Address:</span>
                        <p className="font-medium text-foreground">{selectedUserForModal.contractor.address}</p>
                      </div>
                    )}

                    {selectedUserForModal.contractor.reference_details && (
                      <div className="text-xs">
                        <span className="text-muted-foreground font-semibold">Client References:</span>
                        <p className="font-medium text-foreground">{selectedUserForModal.contractor.reference_details}</p>
                      </div>
                    )}

                    <div className="flex gap-2 pt-2">
                      {!selectedUserForModal.contractor.is_verified ? (
                        <Button
                          size="sm"
                          onClick={() => {
                            verifyContractor(selectedUserForModal.contractor.id);
                            setSelectedUserForModal((prev: any) => ({
                              ...prev,
                              contractor: { ...prev.contractor, is_verified: true, approval_status: 'approved' }
                            }));
                          }}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold h-8"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve & Verify Contractor
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            rejectContractor(selectedUserForModal.contractor.id);
                            setSelectedUserForModal((prev: any) => ({
                              ...prev,
                              contractor: { ...prev.contractor, is_verified: false, approval_status: 'pending' }
                            }));
                          }}
                          className="text-amber-700 border-amber-300 text-xs font-bold h-8"
                        >
                          Revoke Verification
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter className="flex justify-between items-center pt-4 border-t">
                <Button
                  variant={selectedUserForModal.is_blocked ? "outline" : "destructive"}
                  size="sm"
                  onClick={() => {
                    toggleBlockUser(selectedUserForModal.id, selectedUserForModal.is_blocked);
                    setSelectedUserForModal((prev: any) => ({
                      ...prev,
                      is_blocked: !prev.is_blocked
                    }));
                  }}
                  className="font-bold text-xs"
                >
                  {selectedUserForModal.is_blocked ? (
                    <><Unlock className="h-3.5 w-3.5 mr-1" /> Unblock Account</>
                  ) : (
                    <><Ban className="h-3.5 w-3.5 mr-1" /> Block Account</>
                  )}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setSelectedUserForModal(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Layout>
  );
};

export default AdminDashboard;
