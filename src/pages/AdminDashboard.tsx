import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Layout from "@/components/Layout";
import {
  Users, ShieldCheck, ShieldAlert, UserX, CheckCircle2, XCircle,
  Search, AlertTriangle, Activity, Eye, Ban, Unlock, Wrench, RefreshCcw, Package, ExternalLink,
  MapPin, FileText, Phone, Mail, Calendar, Shield, Info, Edit, LogOut, Headphones, Trash2
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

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

const AdminDashboard = () => {
  const { user, role, loading, signOut } = useAuth();
  const navigate = useNavigate();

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
  const [supportTickets, setSupportTickets] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem("screww_support_tickets");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const updateTicketStatus = (ticketId: string, newStatus: string, adminReply?: string) => {
    setSupportTickets((prev) => {
      const updated = prev.map((t) =>
        t.id === ticketId
          ? { ...t, status: newStatus, admin_reply: adminReply || t.admin_reply, updated_at: new Date().toISOString() }
          : t
      );
      localStorage.setItem("screww_support_tickets", JSON.stringify(updated));
      return updated;
    });
    toast.success(`Ticket ${ticketId} updated to ${newStatus}`);
  };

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

  useEffect(() => {
    if (!loading) {
      if (!user) {
        navigate("/auth?mode=login");
      } else if (role !== null && role !== "admin") {
        const isAdminEmail = user.email?.startsWith("admin@") || user.email?.includes("admin") || user.user_metadata?.role === "admin";
        if (!isAdminEmail) {
          navigate("/");
          toast.error("Access denied. Admin only.");
        }
      }
    }
  }, [user, loading, role, navigate]);

  useEffect(() => {
    const isAdmin = role === "admin" || user?.email?.startsWith("admin@") || user?.user_metadata?.role === "admin";
    if (isAdmin) {
      fetchData();
    }
  }, [role, user]);

  const fetchData = async () => {
    setIsFetching(true);
    const [profilesRes, contractorsRes, logsRes, rolesRes] = await Promise.all([
      supabase.from("profiles").select("*"),
      supabase.from("contractor_profiles").select("*"),
      supabase.from("suspicious_activity_log").select("*").order("created_at", { ascending: false }),
      supabase.from("user_roles").select("*"),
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

      // 1. Call RPC if configured
      const { data, error } = await supabase.rpc("purge_test_launch_data");

      // 2. Direct database cleanup fallback
      try {
        await supabase.from("contractor_portfolio").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await supabase.from("contractor_reviews").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        await supabase.from("contractor_profiles").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      } catch { }

      if (error) {
        toast.info("Please execute clean_launch_data.sql in Supabase SQL editor: " + error.message, { duration: 8000 });
      } else {
        toast.success("All test data & contractor posts have been cleanly purged for launch!");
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
  if (role !== "admin") return null;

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
                <AlertTriangle className="h-5 w-5" /> Purge All Test Data for Launch?
              </DialogTitle>
              <DialogDescription className="space-y-2 pt-2 text-xs leading-relaxed">
                <p>
                  This action will permanently delete all test contractors, test suppliers, test customer reviews, test portfolios, and non-admin test profiles from the database.
                </p>
                <p className="font-semibold text-foreground">
                  The platform will start fresh, clean, and real for official launch.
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
                {isPurging ? "Purging data..." : "Yes, Purge Test Data"}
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
          <TabsList className="grid w-full grid-cols-5">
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
                          {c.aadhar_number && <><span>•</span><span className="font-mono text-foreground font-semibold">Aadhar: {c.aadhar_number}</span></>}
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
              <CardHeader>
                <div className="flex justify-between items-center">
                  <div>
                    <CardTitle className="text-lg font-bold flex items-center gap-2">
                      <Headphones className="h-5 w-5 text-primary" /> User Support Requests ({supportTickets.length})
                    </CardTitle>
                    <CardDescription>
                      Help tickets and inquiries submitted through the platform.
                    </CardDescription>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const saved = localStorage.getItem("screww_support_tickets");
                      setSupportTickets(saved ? JSON.parse(saved) : []);
                      toast.success("Support tickets refreshed");
                    }}
                    className="text-xs"
                  >
                    Refresh
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {supportTickets.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground text-sm">
                    No support tickets submitted yet. Tickets submitted via Contact Support will show here.
                  </div>
                ) : (
                  supportTickets.map((t) => (
                    <div key={t.id} className="p-4 rounded-xl border bg-card/60 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-primary">{t.id}</span>
                          <Badge variant="outline" className="text-[10px] font-semibold">
                            {t.category}
                          </Badge>
                          <Badge
                            className={`text-[10px] ${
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
                            <Badge className="bg-red-600 text-white text-[10px]">URGENT</Badge>
                          )}
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          {new Date(t.created_at).toLocaleString()}
                        </span>
                      </div>

                      <div>
                        <h4 className="font-bold text-sm text-foreground">{t.subject}</h4>
                        <p className="text-xs text-muted-foreground mt-1 whitespace-pre-wrap">{t.message}</p>
                      </div>

                      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground pt-2 border-t">
                        <span><strong>User:</strong> {t.user_name}</span>
                        <span><strong>Email:</strong> {t.user_email}</span>
                        <span><strong>Phone:</strong> {t.user_phone}</span>
                      </div>

                      {t.admin_reply && (
                        <div className="p-2.5 rounded-lg bg-primary/5 border border-primary/20 text-xs">
                          <strong className="text-primary">Admin Reply:</strong> {t.admin_reply}
                        </div>
                      )}

                      <div className="flex gap-2 pt-1 justify-end">
                        {t.status !== "in_progress" && t.status !== "resolved" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => updateTicketStatus(t.id, "in_progress")}
                            className="text-xs h-8"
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
                  ))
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
                        <p className="font-mono font-bold">{selectedUserForModal.contractor.aadhar_number}</p>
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
