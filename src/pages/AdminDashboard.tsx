import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import Layout from "@/components/Layout";
import {
  Users, ShieldCheck, ShieldAlert, UserX, CheckCircle2, XCircle,
  Search, AlertTriangle, Activity, Eye, Ban, Unlock, Wrench, RefreshCcw, Package, ExternalLink,
  MapPin, FileText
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
  const { user, role, loading } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [contractors, setContractors] = useState<ContractorProfile[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierProfile[]>([]);
  const [suspiciousLogs, setSuspiciousLogs] = useState<SuspiciousLog[]>([]);
  const [userRoles, setUserRoles] = useState<UserRole[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState("overview");
  const [isFetching, setIsFetching] = useState(false);

  useEffect(() => {
    if (!loading) {
      if (!user) {
        // Just silently route home or auth if they logged out
        navigate("/");
      } else if (role !== "admin") {
        navigate("/");
        toast.error("Access denied. Admin only.");
      }
    }
  }, [user, loading, role, navigate]);

  useEffect(() => {
    if (role === "admin") {
      fetchData();
    }
  }, [role]);

  const fetchData = async () => {
    setIsFetching(true);
    const [profilesRes, contractorsRes, suppliersRes, logsRes, rolesRes] = await Promise.all([
      supabase.from("profiles").select("*"),
      supabase.from("contractor_profiles").select("*"),
      supabase.from("supplier_profiles").select("*"),
      supabase.from("suspicious_activity_log").select("*").order("created_at", { ascending: false }),
      supabase.from("user_roles").select("*"),
    ]);

    if (profilesRes.error) console.error("Error fetching profiles:", profilesRes.error);
    if (contractorsRes.error) console.error("Error fetching contractors:", contractorsRes.error);
    if (suppliersRes.error) console.error("Error fetching suppliers:", suppliersRes.error);
    if (logsRes.error) console.error("Error fetching logs:", logsRes.error);
    if (rolesRes.error) console.error("Error fetching roles:", rolesRes.error);

    if (profilesRes.data) setProfiles(profilesRes.data as Profile[]);
    if (contractorsRes.data) setContractors(contractorsRes.data as ContractorProfile[]);
    if (suppliersRes.data) setSuppliers(suppliersRes.data as SupplierProfile[]);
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

  const verifySupplier = async (id: string) => {
    const { error } = await supabase
      .from("supplier_profiles")
      .update({ approval_status: "approved", is_verified: true })
      .eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Supplier verified successfully!");
    queryClient.invalidateQueries({ queryKey: ["contractors-list"] }); // Suppliers might also be in some lists
    fetchData();
  };

  const rejectSupplier = async (id: string) => {
    const { error } = await supabase
      .from("supplier_profiles")
      .update({ approval_status: "rejected", is_verified: false })
      .eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Supplier application rejected.");
    fetchData();
  };

  const blockSupplier = async (id: string) => {
    const { error } = await supabase
      .from("supplier_profiles")
      .update({ approval_status: "blocked", is_verified: false })
      .eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Supplier blocked.");
    fetchData();
  };

  const getRoleForUser = (userId: string) => {
    return userRoles.find(r => r.user_id === userId)?.role || "unknown";
  };

  const pendingContractors = contractors.filter(c => (c.approval_status === "pending" || c.approval_status === "approved") && !c.is_verified);
  const pendingSuppliers = suppliers.filter(s => (s.approval_status === "pending" || s.approval_status === "approved") && !s.is_verified);
  const totalPending = pendingContractors.length + pendingSuppliers.length;
  const unresolvedFlags = suspiciousLogs.filter(l => !l.resolved);

  const filteredProfiles = profiles.filter(p =>
    p.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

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

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: "Total Users", value: profiles.length, icon: Users, color: "text-primary" },
            { label: "Pending Approval", value: totalPending, icon: ShieldAlert, color: "text-accent" },
            { label: "Spam & Flags", value: unresolvedFlags.length, icon: AlertTriangle, color: "text-destructive" },
            { label: "Live Contractors", value: contractors.filter(c => c.approval_status === "approved").length, icon: Wrench, color: "text-emerald-600" },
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
            <TabsTrigger value="suppliers">
              Suppliers {pendingSuppliers.length > 0 && <Badge className="ml-1.5 h-5 min-w-5 px-1 bg-amber-500 text-white text-[10px]">{pendingSuppliers.length}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="users">Users</TabsTrigger>
            <TabsTrigger value="flags">
              Spam & Flags {unresolvedFlags.length > 0 && <Badge className="ml-1.5 h-5 min-w-5 px-1 bg-destructive text-destructive-foreground text-[10px]">{unresolvedFlags.length}</Badge>}
            </TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-4">
            <div className="grid md:grid-cols-3 gap-6">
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
                        <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50" onClick={() => verifyContractor(c.id)} title="Verify Contractor">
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
                    <Package className="h-5 w-5 text-amber-500" /> Suppliers Pending Verification
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {pendingSuppliers.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-2 text-center border rounded-lg border-dashed">No suppliers pending verification</p>
                  ) : pendingSuppliers.slice(0, 5).map((s) => (
                    <div key={s.id} className="flex items-center justify-between p-3 rounded-lg bg-amber-500/5 border border-amber-500/10">
                      <div>
                        <p className="font-medium text-sm">{s.business_name}</p>
                        <p className="text-xs text-muted-foreground truncate max-w-[120px]">{s.location || "No location"}</p>
                      </div>
                      <div className="flex gap-1">
                        <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50" onClick={() => verifySupplier(s.id)} title="Verify Supplier">
                          <CheckCircle2 className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/5" onClick={() => rejectSupplier(s.id)} title="Reject Application">
                          <XCircle className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  {pendingSuppliers.length > 5 && (
                    <Button variant="link" className="w-full text-xs text-muted-foreground" onClick={() => setActiveTab("suppliers")}>
                      View all suppliers ({pendingSuppliers.length})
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
                      className="flex items-center justify-between p-4 rounded-xl border border-border bg-card hover:border-primary/20 transition-colors"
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
                        <div className="flex gap-2 text-xs text-muted-foreground">
                          <span className="capitalize px-1.5 py-0.5 bg-muted rounded">{c.category.replace("_", " ")}</span>
                          <span>•</span>
                          <span>{c.years_experience || 0} yrs exp</span>
                          <span>•</span>
                          <span>{c.city || c.areas_served?.join(", ") || "N/A"}</span>
                        </div>
                        {(c.address || c.aadhar_number || c.reference_details) && (
                          <div className="mt-3 p-3 bg-muted/30 rounded-lg border border-border/50 space-y-2 text-xs">
                            {c.address && (
                              <div className="flex gap-2">
                                <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                <span className="text-muted-foreground"><strong className="text-foreground">Address:</strong> {c.address}</span>
                              </div>
                            )}
                            {c.aadhar_number && (
                              <div className="flex gap-2">
                                <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                <span className="text-muted-foreground"><strong className="text-foreground">Aadhar:</strong> {c.aadhar_number}</span>
                              </div>
                            )}
                            {c.reference_details && (
                              <div className="flex gap-2">
                                <Users className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                <span className="text-muted-foreground"><strong className="text-foreground">References:</strong> {c.reference_details}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={
                          c.approval_status === "approved" ? "default" :
                          c.approval_status === "rejected" ? "destructive" :
                          c.approval_status === "blocked" ? "destructive" : "secondary"
                        } className={c.approval_status === 'approved' ? 'bg-emerald-600' : ''}>
                          {c.approval_status}
                        </Badge>
                        {c.approval_status === "approved" && (
                          <Badge variant="outline" className={c.is_verified ? "bg-green-50 text-green-700 border-green-200" : "bg-amber-50 text-amber-700 border-amber-200"}>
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
                          <Button size="sm" variant="outline" className="h-8 text-emerald-600 border-emerald-500 px-2 ml-2" onClick={() => verifyContractor(c.id)}>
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

          {/* Suppliers Tab */}
          <TabsContent value="suppliers" className="space-y-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Supplier Management</CardTitle>
                <div className="relative max-w-xs">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input 
                    placeholder="Search suppliers..." 
                    className="pl-9 h-9" 
                    value={searchTerm} 
                    onChange={(e) => setSearchTerm(e.target.value)} 
                  />
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {suppliers.filter(s => 
                    s.business_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    s.location?.toLowerCase().includes(searchTerm.toLowerCase())
                  ).map((s) => (
                    <motion.div
                      key={s.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl border border-border bg-card hover:border-amber-500/20 transition-colors gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold">{s.business_name}</p>
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-6 w-6 text-amber-600"
                            onClick={() => navigate(`/supplier/${s.id}`)}
                            title="View Public Profile"
                          >
                            <ExternalLink className="h-3 w-3" />
                          </Button>
                        </div>
                        <div className="flex gap-2 text-xs text-muted-foreground">
                          {s.location && <span className="px-1.5 py-0.5 bg-muted rounded">{s.location}</span>}
                          {s.phone && <><span>•</span><span>{s.phone}</span></>}
                          {s.verification_docs_url && (
                            <><span>•</span><a href={s.verification_docs_url} target="_blank" rel="noreferrer" className="text-primary hover:underline flex items-center gap-1"><Eye className="h-3 w-3" /> Docs</a></>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={
                          s.approval_status === "approved" ? "default" :
                          s.approval_status === "rejected" ? "destructive" :
                          s.approval_status === "blocked" ? "destructive" : "secondary"
                        } className={s.approval_status === "approved" ? "bg-emerald-600" : ""}>
                          {s.approval_status}
                        </Badge>
                        {s.approval_status === "approved" && (
                          <Badge variant="outline" className={s.is_verified ? "bg-green-50 text-green-700 border-green-200" : "bg-amber-50 text-amber-700 border-amber-200"}>
                            {s.is_verified ? "Verified" : "Unverified"}
                          </Badge>
                        )}
                        {(s.approval_status === "pending" || (s.approval_status === "approved" && !s.is_verified)) && (
                          <div className="flex gap-1 ml-2">
                            <Button size="sm" onClick={() => verifySupplier(s.id)} className="bg-emerald-600 hover:bg-emerald-700 text-white h-8">
                              <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Verify
                            </Button>
                            {s.approval_status === "pending" && (
                              <Button size="sm" variant="destructive" onClick={() => rejectSupplier(s.id)} className="h-8">
                                <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                              </Button>
                            )}
                          </div>
                        )}
                        {s.approval_status === "approved" && (
                          <Button size="sm" variant="outline" className="h-8 text-destructive border-destructive px-2 ml-2" onClick={() => blockSupplier(s.id)}>
                            <Ban className="h-3.5 w-3.5 mr-1" /> Block
                          </Button>
                        )}
                        {s.approval_status === "blocked" && (
                          <Button size="sm" variant="outline" className="h-8 text-emerald-600 border-emerald-500 px-2 ml-2" onClick={() => verifySupplier(s.id)}>
                            <Unlock className="h-3.5 w-3.5 mr-1" /> Unblock
                          </Button>
                        )}
                      </div>
                    </motion.div>
                  ))}
                  {suppliers.length === 0 && (
                    <p className="text-center text-muted-foreground py-8">No supplier applications yet</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Users Tab */}
          <TabsContent value="users" className="space-y-4">
            <div className="relative max-w-sm">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search users..." className="pl-10" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
            </div>
            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left">
                        <th className="p-4 font-medium text-muted-foreground">Name</th>
                        <th className="p-4 font-medium text-muted-foreground">Email</th>
                        <th className="p-4 font-medium text-muted-foreground">Role</th>
                        <th className="p-4 font-medium text-muted-foreground">Status</th>
                        <th className="p-4 font-medium text-muted-foreground">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredProfiles.map((p) => (
                        <tr key={p.id} className="border-b hover:bg-muted/30 transition-colors">
                          <td className="p-4 font-medium">{p.full_name || "—"}</td>
                          <td className="p-4 text-muted-foreground">{p.email || "—"}</td>
                          <td className="p-4">
                            <Badge variant="outline" className="capitalize">{getRoleForUser(p.id)}</Badge>
                          </td>
                          <td className="p-4">
                            {p.is_blocked ? (
                              <Badge variant="destructive">Blocked</Badge>
                            ) : p.is_suspicious ? (
                              <Badge variant="secondary" className="text-amber-600 border-amber-300">Suspicious</Badge>
                            ) : (
                              <Badge variant="outline" className="text-emerald-600 border-emerald-300">Active</Badge>
                            )}
                          </td>
                          <td className="p-4">
                            <Button
                              size="sm"
                              variant={p.is_blocked ? "outline" : "destructive"}
                              className="h-8"
                              onClick={() => toggleBlockUser(p.id, p.is_blocked)}
                            >
                              {p.is_blocked ? (
                                <><Unlock className="h-3.5 w-3.5 mr-1" /> Unblock</>
                              ) : (
                                <><Ban className="h-3.5 w-3.5 mr-1" /> Block</>
                              )}
                            </Button>
                          </td>
                        </tr>
                      ))}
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
                    {log.resolved && <Badge variant="outline" className="text-emerald-600">Resolved</Badge>}
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </Layout>
  );
};

export default AdminDashboard;
