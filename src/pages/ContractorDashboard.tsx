import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Layout from "@/components/Layout";
import { toast } from "sonner";
import { 
  CheckCircle2, TrendingUp, HardHat, FileText, Star, 
  MessageSquare, Clock, Edit, XCircle, User, ArrowRight,
  Upload, Loader2, Plus, Lock, X, MessageCircle, ShieldCheck, DollarSign,
  Bell, MapPin, Sparkles, Send, Flame, IndianRupee
} from "lucide-react";
import { indianCities } from "@/data/seedData";
import { useNavigate, Link } from "react-router-dom";
import StatusTracker from "@/components/StatusTracker";
import PricingModal from "@/components/PricingModal";
import { validatePasswordStrength } from "@/pages/Auth";

interface ProjectRequest {
  id: string;
  title: string;
  description: string;
  status: string;
  price_estimate: number | null;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  updated_at: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  profiles?: {
    full_name: string;
    phone: string | null;
    email: string | null;
  };
}

const ContractorDashboard = () => {
  const { user, role, loading: authLoading, updatePassword } = useAuth();
  const navigate = useNavigate();
  const [requests, setRequests] = useState<ProjectRequest[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [nearbyJobs, setNearbyJobs] = useState<any[]>([]);
  const [myInterests, setMyInterests] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [newPassword, setNewPassword] = useState("");
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [isPricingOpen, setIsPricingOpen] = useState(false);

  const [editingRequest, setEditingRequest] = useState<ProjectRequest | null>(null);
  const [editPrice, setEditPrice] = useState("");
  const [editStatus, setEditStatus] = useState("");
  const [approvalStatus, setApprovalStatus] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileData, setProfileData] = useState({
    business_name: "",
    bio: "",
    years_experience: 0,
    pricing_min: 0,
    pricing_max: 0,
    areas_served: [] as string[],
    avatar_url: "",
    portfolio_images: [] as string[]
  });
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingPortfolio, setIsUploadingPortfolio] = useState(false);

  useEffect(() => {
    if (user) {
      fetchRequests();
    }
  }, [user]);

  // Redirect unauthenticated users instead of hanging
  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/auth");
    }
  }, [user, authLoading, navigate]);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      if (!user) return;

      console.log("fetchRequests: Fetching contractor info for", user.id);
      
      // Get the contractor info and profile info
      const { data: contractorInfo, error: profileError } = await supabase
        .from("contractor_profiles")
        .select(`
          *,
          profiles (
            avatar_url,
            full_name
          )
        `)
        .eq("user_id", user.id)
        .maybeSingle();

      if (profileError) {
        console.error("fetchRequests: Error fetching contractor profile:", profileError);
        toast.error("Failed to load profile details");
        setLoading(false);
        return;
      }

      if (contractorInfo) {
        setApprovalStatus(contractorInfo.approval_status);
        setProfileData({
          business_name: contractorInfo.business_name || "",
          bio: contractorInfo.bio || "",
          years_experience: contractorInfo.years_experience || 0,
          pricing_min: contractorInfo.pricing_min || 0,
          pricing_max: contractorInfo.pricing_max || 0,
          areas_served: contractorInfo.areas_served || [],
          avatar_url: (Array.isArray(contractorInfo.profiles) ? contractorInfo.profiles[0]?.avatar_url : (contractorInfo.profiles as any)?.avatar_url) || "",
          portfolio_images: contractorInfo.portfolio_images || []
        });
        
        // Fetch reviews
        const { data: reviewsData, error: reviewsError } = await supabase
          .from("contractor_reviews")
          .select("*, profiles(full_name)")
          .eq("contractor_id", contractorInfo.id)
          .order("created_at", { ascending: false });
        
        if (reviewsData) {
          setReviews(reviewsData);
        }

        if (contractorInfo.approval_status === "approved") {
          const { data, error } = await supabase
            .from("project_requests")
            .select("*, profiles(full_name, phone, email)")
            .eq("contractor_id", contractorInfo.id)
            .order("created_at", { ascending: false });

          if (data) {
            setRequests(data as any);
          } else if (error) {
            console.error("fetchRequests: Error fetching projects:", error);
            toast.error("Failed to load requests: " + error.message);
          }
        }
        // Fetch nearby open project posts (leads)
        try {
          let jobsQuery = supabase
            .from("job_posts")
            .select("*")
            .eq("status", "open")
            .order("created_at", { ascending: false });

          const { data: jobsData } = await jobsQuery.limit(10);
          if (jobsData) {
            setNearbyJobs(jobsData);
          }

          // Fetch interests for current contractor
          const { data: interestData } = await supabase
            .from("job_interests")
            .select("job_id")
            .eq("contractor_id", user.id);
          if (interestData) {
            setMyInterests(new Set(interestData.map((d: any) => d.job_id)));
          }
        } catch (jobErr) {
          console.warn("Could not fetch nearby jobs:", jobErr);
        }
      } else {
        console.log("fetchRequests: No contractor profile found for user");
        setApprovalStatus("not_found");
      }
    } catch (e: any) {
      console.error("fetchRequests: Unexpected error:", e);
      if (e.message === "Failed to fetch") {
        toast.error("Connection error. Could not reach server.");
      } else {
        toast.error("An unexpected error occurred while loading your dashboard.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleToggleInterest = async (jobId: string) => {
    if (!user) return;
    if (myInterests.has(jobId)) {
      const { error } = await supabase
        .from("job_interests")
        .delete()
        .eq("job_id", jobId)
        .eq("contractor_id", user.id);
      if (!error) {
        setMyInterests((prev) => { const s = new Set(prev); s.delete(jobId); return s; });
        toast.info("Interest withdrawn.");
      }
    } else {
      const { error } = await supabase
        .from("job_interests")
        .insert({ job_id: jobId, contractor_id: user.id });
      if (!error) {
        setMyInterests((prev) => new Set(prev).add(jobId));
        toast.success("Interest sent! The client will see your profile.");
      } else {
        toast.error("Could not send interest.");
      }
    }
  };

  const handleUpdateStatus = async (id: string, newStatus: string) => {
    const { error } = await supabase
      .from("project_requests")
      .update({ status: newStatus })
      .eq("id", id);
    
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Project updated successfully");
      fetchRequests();
    }
  };

  const saveEdits = async () => {
    if (!editingRequest) return;
    const { error } = await supabase
      .from("project_requests")
      .update({
        status: editStatus,
        price_estimate: editPrice ? parseFloat(editPrice) : null,
      })
      .eq("id", editingRequest.id);

    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Details updated");
      setEditingRequest(null);
      fetchRequests();
    }
  };

  const uploadFile = async (file: File, folder: string) => {
    if (!user) throw new Error("Not authenticated");
    const ext = file.name.split(".").pop();
    const fileName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${ext}`;
    const path = `${user.id}/${folder}/${fileName}`;
    
    const { data, error } = await supabase.storage
      .from("contractor-uploads")
      .upload(path, file);
      
    if (error) throw error;
    
    const { data: urlData } = supabase.storage
      .from("contractor-uploads")
      .getPublicUrl(data.path);
      
    return urlData.publicUrl;
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploadingAvatar(true);
      const publicUrl = await uploadFile(file, "avatar");
      setProfileData(prev => ({ ...prev, avatar_url: publicUrl }));
      toast.success("Profile picture uploaded!");
    } catch (error: any) {
      console.error("Avatar upload error:", error);
      toast.error("Failed to upload avatar: " + error.message);
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handlePortfolioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    try {
      setIsUploadingPortfolio(true);
      const uploadPromises = files.map(file => uploadFile(file, "portfolio"));
      const newUrls = await Promise.all(uploadPromises);
      
      setProfileData(prev => ({
        ...prev,
        portfolio_images: [...prev.portfolio_images, ...newUrls]
      }));
      toast.success(`Uploaded ${files.length} photos!`);
    } catch (error: any) {
      console.error("Portfolio upload error:", error);
      toast.error("Failed to upload some photos: " + error.message);
    } finally {
      setIsUploadingPortfolio(false);
    }
  };

  const saveProfile = async () => {
    if (!user) return;
    try {
      // Update core profile (avatar)
      const { error: profileError } = await supabase
        .from("profiles")
        .update({ avatar_url: profileData.avatar_url })
        .eq("id", user.id);

      if (profileError) throw profileError;

      // Update contractor profile
      const { error: contractorError } = await supabase
        .from("contractor_profiles")
        .update({
          business_name: profileData.business_name,
          bio: profileData.bio,
          years_experience: profileData.years_experience,
          pricing_min: profileData.pricing_min,
          pricing_max: profileData.pricing_max,
          areas_served: profileData.areas_served,
          portfolio_images: profileData.portfolio_images
        })
        .eq("user_id", user.id);

      if (contractorError) throw contractorError;

      toast.success("Profile updated successfully");
      setEditingProfile(false);
      fetchRequests(); // Refresh data
    } catch (e: any) {
      toast.error("Failed to update profile: " + e.message);
    }
  };

  const handleUpdatePassword = async () => {
    const pwdCheck = validatePasswordStrength(newPassword);
    if (!pwdCheck.isValid) {
      toast.error(pwdCheck.message);
      return;
    }
    
    setIsUpdatingPassword(true);
    const { error } = await updatePassword(newPassword);
    setIsUpdatingPassword(false);
    
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Password updated successfully!");
      setNewPassword("");
    }
  };




  const removePortfolioImage = (index: number) => {
    setProfileData(prev => ({
      ...prev,
      portfolio_images: prev.portfolio_images.filter((_, i) => i !== index)
    }));
  };

  const pendingRequests = requests.filter(r => r.status === "pending");
  const ongoingProjects = requests.filter(r => r.status === "in_progress" || r.status === "accepted");
  const completedProjects = requests.filter(r => r.status === "completed");

  const averageRating = reviews.length > 0 
    ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
    : "New";

  if (authLoading || loading) {
    return (
      <Layout>
        <div className="container py-32 flex justify-center items-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      </Layout>
    );
  }

  if (approvalStatus !== "approved") {
    const isBlocked = approvalStatus === "blocked";
    const isRejected = approvalStatus === "rejected";
    const isNotFound = approvalStatus === "not_found";
    const accentColor = (isBlocked || isRejected) ? "red" : "blue" in {} && isNotFound ? "blue" : "amber";
    const cardBg = isBlocked || isRejected ? "bg-primary/10" : isNotFound ? "bg-blue-100" : "bg-primary/10";
    const iconColor = isBlocked || isRejected ? "text-primary" : isNotFound ? "text-blue-600" : "text-primary";

    return (
      <Layout>
        <div className="container py-16 md:py-24 max-w-2xl">
          <Card className="border-border shadow-xl text-center overflow-hidden">
            <div className={`${cardBg} h-2 w-full`} />
            <CardHeader className="pt-8">
              <div className={`mx-auto ${cardBg} w-16 h-16 rounded-full flex items-center justify-center mb-4`}>
                {isNotFound ? (
                  <User className={`h-8 w-8 ${iconColor}`} />
                ) : (isBlocked || isRejected) ? (
                  <XCircle className={`h-8 w-8 ${iconColor}`} />
                ) : (
                  <Clock className={`h-8 w-8 ${iconColor}`} />
                )}
              </div>
              <CardTitle className="font-display text-3xl font-bold text-foreground">
                {isNotFound
                  ? "Finish Your Profile"
                  : isBlocked
                  ? "Account Suspended"
                  : isRejected
                  ? "Application Not Approved"
                  : "Account Under Review"}
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-10 space-y-6 text-lg text-muted-foreground">
              {isNotFound ? (
                <>
                  <p>
                    It looks like you haven't completed your contractor profile yet. To start receiving project requests, please finish the onboarding process.
                  </p>
                  <Button
                    onClick={() => navigate("/onboarding")}
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold py-6 text-lg mt-4"
                  >
                    Complete Onboarding <ArrowRight className="ml-2 h-5 w-5" />
                  </Button>
                </>
              ) : isBlocked ? (
                <>
                  <p>Your contractor account has been <strong>suspended</strong> by an administrator. If you believe this is an error, please contact our support team.</p>
                  <div className="pt-4">
                    <Badge variant="outline" className="px-4 py-2 text-sm bg-red-50 text-red-700 border-red-200 uppercase tracking-widest font-semibold">
                      Status: Suspended
                    </Badge>
                  </div>
                </>
              ) : isRejected ? (
                <>
                  <p>Your contractor application was <strong>not approved</strong> at this time. Please review the requirements and contact support if you believe this is an error.</p>
                  <div className="pt-4">
                    <Badge variant="outline" className="px-4 py-2 text-sm bg-red-50 text-red-700 border-red-200 uppercase tracking-widest font-semibold">
                      Status: Not Approved
                    </Badge>
                  </div>
                </>
              ) : (
                <>
                  <p>
                    Your account is active! Our team may still be reviewing your documents for the verified badge. You can already use your dashboard.
                  </p>
                  <p>
                    This typically takes 1–2 business days. We'll notify you once verification is complete.
                  </p>
                  <div className="pt-4">
                    <Badge variant="outline" className="px-4 py-2 text-sm bg-primary/10 text-primary border-primary/20 uppercase tracking-widest font-semibold">
                      Status: {approvalStatus === "pending" || !approvalStatus ? "Under Review" : approvalStatus}
                    </Badge>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="container py-8 md:py-12">
        <div className="relative overflow-hidden rounded-3xl bg-primary p-8 md:p-10 mb-10 shadow-2xl text-primary-foreground border border-primary-foreground/10">
          <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary to-[hsl(224,58%,22%)]" />
          <div className="absolute inset-0 opacity-[0.04]" style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg width='40' height='40' viewBox='0 0 40 40' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%23ffffff' fill-opacity='1'%3E%3Cpath d='M20 20h20v20H20zM0 0h20v20H0z'/%3E%3C/g%3E%3C/svg%3E")`,
          }} />
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-4 py-1 text-sm text-primary-foreground/80 mb-3 backdrop-blur-sm">
                <HardHat className="h-4 w-4 text-accent" /> Contractor Portal
              </div>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-primary-foreground md:text-4xl">
                Contractor <span className="text-accent">Dashboard</span>
              </h1>
              <p className="text-primary-foreground/80 text-lg mt-2 max-w-xl">
                Overview of your active projects, client requests, and contractor score
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button 
                onClick={() => setIsPricingOpen(true)}
                variant="outline"
                className="border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 font-extrabold h-12 px-5 rounded-xl backdrop-blur-sm"
              >
                <DollarSign className="w-4 h-4 mr-1.5 text-accent" /> Lead Pricing & Fees
              </Button>

              <Button onClick={() => setEditingProfile(true)} className="bg-accent text-accent-foreground hover:bg-accent/90 shadow-lg shadow-accent/25 font-bold h-12 px-6 rounded-xl shrink-0">
                <User className="w-4 h-4 mr-2" /> Edit Profile
              </Button>
            </div>
          </div>
        </div>

        {/* Nearby Projects Live Notification Alert */}
        {nearbyJobs.length > 0 && (
          <div className="mb-8 p-4 md:p-5 rounded-2xl bg-gradient-to-r from-blue-500/10 via-primary/10 to-blue-500/5 border border-primary/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/25">
                <Bell className="h-5 w-5 animate-bounce" />
              </div>
              <div>
                <p className="font-bold text-foreground text-base flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  {nearbyJobs.length} New Open Project{nearbyJobs.length > 1 ? "s" : ""} in Your Area!
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Homeowners are looking for trade professionals near you. Express interest to connect immediately.
                </p>
              </div>
            </div>
            <Link to="/projects">
              <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold rounded-xl shrink-0 shadow-sm">
                View All Projects <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </Link>
          </div>
        )}

        {/* Top KPIs */}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4 mb-12">
          <Card className="border shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                New Requests
              </CardTitle>
              <Clock className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-display font-bold">{pendingRequests.length}</div>
              <p className="text-xs text-muted-foreground mt-1 flex items-center">
                Awaiting your response
              </p>
            </CardContent>
          </Card>

          <Card className="border shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Active Projects
              </CardTitle>
              <HardHat className="h-4 w-4 text-accent" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-display font-bold">{ongoingProjects.length}</div>
              <p className="text-xs text-muted-foreground mt-1 flex items-center">
                In progress or accepted
              </p>
            </CardContent>
          </Card>

          <Card className="border shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Completed Projects
              </CardTitle>
              <CheckCircle2 className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-display font-bold">{completedProjects.length}</div>
              <p className="text-xs text-muted-foreground mt-1 flex items-center">
                Total completed
              </p>
            </CardContent>
          </Card>

          <Card className="border shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Average Rating
              </CardTitle>
              <Star className="h-4 w-4 fill-accent text-accent" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-display font-bold">{averageRating}</div>
              <p className="text-xs text-muted-foreground mt-1 flex items-center">
                From {reviews.length} verified reviews
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid lg:grid-cols-2 gap-8">
          {/* Incoming Requests */}
          <div>
            <h2 className="font-display text-2xl font-bold mb-6">New Requests</h2>
            {pendingRequests.length === 0 ? (
              <Card className="border shadow-sm p-8 flex flex-col items-center justify-center text-center h-48">
                <FileText className="h-10 w-10 text-muted-foreground/30 mb-4" />
                <p className="text-muted-foreground">No new requests right now.</p>
              </Card>
            ) : (
              <div className="space-y-4">
                {pendingRequests.map(req => {
                  const clientProfile = Array.isArray(req.profiles) ? req.profiles[0] : req.profiles;
                  return (
                    <Card key={req.id} className="border shadow-sm">
                      <CardHeader className="pb-3">
                        <div className="flex justify-between items-start">
                          <div>
                            <CardTitle className="text-lg">{req.title}</CardTitle>
                          <CardDescription className="flex flex-col gap-1 mt-1">
                            <span className="font-medium text-foreground">From: {req.customer_name || clientProfile?.full_name || "Unknown"}</span>
                            <span className="text-xs text-muted-foreground flex items-center gap-2">
                              {(req.customer_email || clientProfile?.email) && <span>{req.customer_email || clientProfile.email}</span>}
                              {(req.customer_phone || clientProfile?.phone) && <span>• {req.customer_phone || clientProfile.phone}</span>}
                            </span>
                          </CardDescription>
                          </div>
                          <Badge variant="secondary" className="bg-primary/10 text-primary border-primary/20">Pending</Badge>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm text-foreground/80 mb-4">{req.description}</p>
                        <div className="flex gap-2">
                          <Button 
                            onClick={() => handleUpdateStatus(req.id, "accepted")}
                            className="w-full bg-primary hover:bg-primary/90"
                          >
                            <CheckCircle2 className="w-4 h-4 mr-2" /> Accept
                          </Button>
                          <Button 
                            onClick={() => handleUpdateStatus(req.id, "rejected")}
                            variant="outline" 
                            className="w-full border-destructive text-destructive hover:bg-destructive/10"
                          >
                            <XCircle className="w-4 h-4 mr-2" /> Reject
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Ongoing Projects */}
          <div>
            <h2 className="font-display text-2xl font-bold mb-6">Ongoing Projects</h2>
            {ongoingProjects.length === 0 ? (
              <Card className="border shadow-sm p-8 flex flex-col items-center justify-center text-center h-48">
                <HardHat className="h-10 w-10 text-muted-foreground/30 mb-4" />
                <p className="text-muted-foreground">No ongoing projects. Accept some requests!</p>
              </Card>
            ) : (
              <div className="space-y-4">
                {ongoingProjects.map(req => {
                  const clientProfile = Array.isArray(req.profiles) ? req.profiles[0] : req.profiles;
                  return (
                    <Card key={req.id} className="border shadow-sm">
                      <CardHeader className="pb-3">
                        <div className="flex justify-between items-start">
                          <div>
                            <CardTitle className="text-lg">{req.title}</CardTitle>
                          <CardDescription className="flex flex-col gap-1 mt-1">
                            <span className="font-medium text-foreground">Client: {req.customer_name || clientProfile?.full_name || "Unknown"}</span>
                            <span className="text-xs text-muted-foreground flex items-center gap-2">
                              {(req.customer_email || clientProfile?.email) && <span>{req.customer_email || clientProfile.email}</span>}
                              {(req.customer_phone || clientProfile?.phone) && <span>• {req.customer_phone || clientProfile.phone}</span>}
                            </span>
                          </CardDescription>
                          </div>
                          <Badge className={req.status === 'in_progress' ? 'bg-primary text-primary-foreground' : ''}>
                            {req.status.replace("_", " ")}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <StatusTracker status={req.status} />
                        <div className="text-sm mb-4 space-y-1 pt-1 border-t border-dashed">
                          <p><span className="text-muted-foreground">Est. Price:</span> {req.price_estimate ? `₹${req.price_estimate.toLocaleString()}` : "Not set"}</p>
                          <p><span className="text-muted-foreground">Details:</span> {req.description?.substring(0, 100)}...</p>
                        </div>
                        <div className="flex gap-2">
                          <Button 
                            onClick={() => {
                              setEditingRequest(req);
                              setEditPrice(req.price_estimate?.toString() || "");
                              setEditStatus(req.status);
                            }}
                            variant="outline"
                            className="w-full"
                          >
                            <Edit className="w-4 h-4 mr-2" /> Edit Details
                          </Button>
                          <Button 
                            onClick={() => handleUpdateStatus(req.id, "completed")}
                            className="w-full"
                          >
                            <CheckCircle2 className="w-4 h-4 mr-2" /> Mark Complete
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Project History (Completed) */}
        <div className="mt-12">
          <h2 className="font-display text-2xl font-bold mb-6">Project History (Completed)</h2>
          {completedProjects.length === 0 ? (
            <Card className="border border-dashed p-12 flex flex-col items-center justify-center text-center">
              <CheckCircle2 className="h-12 w-12 text-muted-foreground/20 mb-4" />
              <p className="text-muted-foreground font-medium text-lg">You haven't completed any projects yet.</p>
              <p className="text-sm text-muted-foreground mt-1">Accept and complete requests to see your history grow!</p>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {completedProjects.map(req => {
                const clientProfile = Array.isArray(req.profiles) ? req.profiles[0] : req.profiles;
                return (
                  <Card key={req.id} className="border shadow-sm hover:shadow-md transition-shadow">
                    <CardHeader className="pb-3">
                      <div className="flex justify-between items-start gap-2">
                        <CardTitle className="text-base font-bold">{req.title}</CardTitle>
                        <Badge className="bg-primary/10 text-primary border-none text-[10px] shrink-0">COMPLETED</Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="text-xs space-y-2 pb-3 border-b border-dashed">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Client:</span>
                          <span className="font-bold text-foreground">{req.customer_name || clientProfile?.full_name || "Unknown Client"}</span>
                        </div>
                        {(req.customer_email || clientProfile?.email) && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Email:</span>
                            <span className="font-medium">{req.customer_email || clientProfile.email}</span>
                          </div>
                        )}
                        {(req.customer_phone || clientProfile?.phone) && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Phone:</span>
                            <span className="font-medium">{req.customer_phone || clientProfile.phone}</span>
                          </div>
                        )}
                      </div>
                      
                      <div className="flex justify-between items-end">
                        <div className="text-xs text-muted-foreground">
                          <p>Finished on:</p>
                          <p className="font-medium text-foreground">{new Date(req.updated_at).toLocaleDateString()}</p>
                        </div>
                        {req.price_estimate && (
                          <div className="text-right">
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">Final Price</p>
                            <p className="text-lg font-display font-black text-primary">₹{req.price_estimate.toLocaleString()}</p>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Nearby Open Projects (Live Leads) */}
        <div className="mt-12">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-display text-2xl font-bold flex items-center gap-2">
                <Bell className="h-5 w-5 text-primary" /> Nearby Projects (Live Leads)
              </h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                New projects posted by clients. Express interest to get connected.
              </p>
            </div>
            <Link to="/projects">
              <Button className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold rounded-xl shadow-md shadow-primary/20 text-xs h-9 px-4">
                Browse All Projects <ArrowRight className="h-4 w-4 ml-1.5" />
              </Button>
            </Link>
          </div>

          {nearbyJobs.length === 0 ? (
            <Card className="border border-dashed p-10 flex flex-col items-center justify-center text-center">
              <HardHat className="h-10 w-10 text-muted-foreground/30 mb-3" />
              <p className="text-muted-foreground font-medium">No open projects posted yet in your area.</p>
              <p className="text-xs text-muted-foreground mt-1">Check back soon or browse all projects on the Projects board.</p>
            </Card>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {nearbyJobs.slice(0, 6).map((job) => {
                const hasInterest = myInterests.has(job.id);
                return (
                  <Card key={job.id} className="border shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-bold uppercase tracking-wider">
                          {job.trade_needed}
                        </Badge>
                        <span className="text-[11px] text-muted-foreground font-medium flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-primary" /> {job.city}
                        </span>
                      </div>
                      <CardTitle className="text-base font-bold mt-2 line-clamp-2">
                        {job.title}
                      </CardTitle>
                      {job.description && (
                        <p className="text-xs text-muted-foreground line-clamp-2 mt-1 leading-relaxed">
                          {job.description}
                        </p>
                      )}
                    </CardHeader>
                    <CardContent className="pt-0 space-y-3">
                      <div className="flex items-center justify-between text-xs pt-2 border-t border-border/50">
                        {job.budget_range ? (
                          <span className="font-bold text-primary flex items-center">
                            <IndianRupee className="h-3 w-3" /> {job.budget_range}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Flexible budget</span>
                        )}
                        <span className="text-[11px] text-muted-foreground font-medium">
                          {job.urgency || "Flexible"}
                        </span>
                      </div>

                      <Button
                        size="sm"
                        onClick={() => handleToggleInterest(job.id)}
                        className={`w-full font-bold rounded-xl text-xs h-9 ${
                          hasInterest
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-red-50 hover:text-red-600 hover:border-red-300"
                            : "bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
                        }`}
                      >
                        {hasInterest ? (
                          <><CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Interested (Withdraw)</>
                        ) : (
                          <><Send className="h-3.5 w-3.5 mr-1" /> Express Interest</>
                        )}
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Reviews Section */}
        <div className="mt-12">
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-display text-2xl font-bold">Recent Reviews</h2>
            <Button variant="outline" size="sm" onClick={() => toast.info("Full review history coming soon!")}>View All</Button>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {reviews.length > 0 ? (
              reviews.slice(0, 3).map(review => (
                <Card key={review.id} className="border shadow-sm">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div className="font-semibold">{review.profiles?.full_name || "Homeowner"}</div>
                      <div className="text-xs text-muted-foreground">{new Date(review.created_at).toLocaleDateString()}</div>
                    </div>
                    <div className="flex mb-3">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className={`h-4 w-4 ${i < review.rating ? 'fill-accent text-accent' : 'text-muted-foreground/30'}`} />
                      ))}
                    </div>
                    <p className="text-sm text-foreground/80 leading-relaxed">"{review.feedback || "No comment left."}"</p>
                  </CardContent>
                </Card>
              ))
            ) : (
              <Card className="col-span-full border border-dashed p-10 flex flex-col items-center justify-center text-center">
                <MessageSquare className="h-10 w-10 text-muted-foreground/30 mb-4" />
                <p className="text-muted-foreground">No reviews yet. Complete more projects to get feedback!</p>
              </Card>
            )}
          </div>
        </div>
      </div>

      {/* Edit Dialog */}
      <Dialog open={!!editingRequest} onOpenChange={(open) => !open && setEditingRequest(null)}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Edit Project Details</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="status">Status</Label>
              <Select value={editStatus} onValueChange={setEditStatus}>
                <SelectTrigger id="status">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="accepted">Accepted</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="price">Price Estimate (₹)</Label>
              <Input 
                id="price" 
                type="number" 
                value={editPrice} 
                onChange={(e) => setEditPrice(e.target.value)}
                placeholder="0.00"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingRequest(null)}>Cancel</Button>
            <Button onClick={saveEdits}>Save changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Profile Dialog */}
      <Dialog open={editingProfile} onOpenChange={setEditingProfile}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Edit Your Professional Profile</DialogTitle>
          </DialogHeader>
          <div className="grid gap-6 py-4 max-h-[70vh] overflow-y-auto pr-2">
            <div className="space-y-4">
              <div className="grid gap-2">
                <Label htmlFor="avatarUpload">Profile Picture</Label>
                <div className="flex gap-4 items-center">
                  <div className="h-20 w-20 rounded-2xl overflow-hidden bg-muted border-2 border-primary/10 shrink-0 relative group">
                    {profileData.avatar_url ? (
                      <img src={profileData.avatar_url} alt="Profile" className="h-full w-full object-cover" />
                    ) : (
                      <User className="h-full w-full p-4 text-muted-foreground" />
                    )}
                    {isUploadingAvatar && (
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        <Loader2 className="h-6 w-6 text-white animate-spin" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <label 
                      htmlFor="avatarUpload" 
                      className={`flex items-center justify-center gap-2 px-4 py-2 rounded-xl border-2 border-dashed border-primary/30 hover:border-primary/60 cursor-pointer transition-colors text-sm font-semibold ${isUploadingAvatar ? 'opacity-50 pointer-events-none' : ''}`}
                    >
                      <Upload className="h-4 w-4" /> 
                      {profileData.avatar_url ? "Change Photo" : "Upload Photo"}
                    </label>
                    <input 
                      type="file" 
                      id="avatarUpload" 
                      accept="image/*" 
                      className="hidden" 
                      onChange={handleAvatarUpload}
                      disabled={isUploadingAvatar}
                    />
                    <p className="text-[10px] text-muted-foreground mt-2">Recommended: Square image, max 2MB</p>
                  </div>
                </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="businessName">Business Name</Label>
                <Input 
                  id="businessName" 
                  value={profileData.business_name}
                  onChange={(e) => setProfileData({...profileData, business_name: e.target.value})}
                />
              </div>

              <div className="grid gap-2">
                <div className="flex justify-between items-center">
                  <Label htmlFor="areas_served" className="font-bold text-sm">Service Areas (Cities)</Label>
                  <span className="text-[10px] text-muted-foreground">{profileData.areas_served.length} cities selected</span>
                </div>
                <Select onValueChange={(city) => {
                  if (city && !profileData.areas_served.includes(city)) {
                    setProfileData({...profileData, areas_served: [...profileData.areas_served, city]});
                  }
                }}>
                  <SelectTrigger className="border-2 rounded-xl h-11 bg-white">
                    <SelectValue placeholder="Add cities you serve..." />
                  </SelectTrigger>
                  <SelectContent className="max-h-[250px]">
                    {indianCities.filter(city => !profileData.areas_served.includes(city)).map((city) => (
                      <SelectItem key={city} value={city}>{city}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                
                <div className="flex flex-wrap gap-2 mt-1 p-2.5 bg-muted/30 rounded-xl border border-dashed">
                  {profileData.areas_served.length > 0 ? (
                    profileData.areas_served.map((city) => (
                      <Badge 
                        key={city} 
                        variant="secondary" 
                        className="bg-white border text-primary font-bold pl-2.5 pr-1 py-0.5 rounded-lg animate-in fade-in zoom-in duration-300 text-[11px]"
                      >
                        {city}
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-4 w-4 ml-1 hover:bg-destructive/10 hover:text-destructive p-0 rounded-full"
                          onClick={() => setProfileData({
                            ...profileData, 
                            areas_served: profileData.areas_served.filter(c => c !== city)
                          })}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </Badge>
                    ))
                  ) : (
                    <p className="text-[10px] text-muted-foreground w-full text-center py-1.5 font-medium">Select cities to show up in local searches.</p>
                  )}
                </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="bio">Professional Bio</Label>
                <Input 
                  id="bio" 
                  value={profileData.bio}
                  onChange={(e) => setProfileData({...profileData, bio: e.target.value})}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="years_experience">Experience (Yrs)</Label>
                  <Input 
                    id="years_experience" 
                    type="number"
                    value={profileData.years_experience}
                    onChange={(e) => setProfileData({...profileData, years_experience: parseInt(e.target.value) || 0})}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="pricing_min">Min Price (₹)</Label>
                  <Input 
                    id="pricing_min" 
                    type="number"
                    value={profileData.pricing_min}
                    onChange={(e) => setProfileData({...profileData, pricing_min: parseFloat(e.target.value) || 0})}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="pricing_max">Max Price (₹)</Label>
                  <Input 
                    id="pricing_max" 
                    type="number"
                    value={profileData.pricing_max}
                    onChange={(e) => setProfileData({...profileData, pricing_max: parseFloat(e.target.value) || 0})}
                  />
                </div>
              </div>

              {profileData.pricing_min > 0 && profileData.pricing_max > 0 && profileData.pricing_max <= profileData.pricing_min && (
                <p className="text-destructive text-xs font-semibold animate-in fade-in slide-in-from-top-1 duration-200">
                  Max price must be greater than min price.
                </p>
              )}

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>Work Portfolio (Gallery)</Label>
                  <label 
                    htmlFor="portfolioUpload" 
                    className={`text-xs font-bold text-primary flex items-center gap-1 cursor-pointer hover:underline ${isUploadingPortfolio ? 'opacity-50 pointer-events-none' : ''}`}
                  >
                    <Plus className="h-3 w-3" /> Add Photos
                  </label>
                  <input 
                    type="file" 
                    id="portfolioUpload" 
                    accept="image/*" 
                    multiple 
                    className="hidden" 
                    onChange={handlePortfolioUpload}
                    disabled={isUploadingPortfolio}
                  />
                </div>
                
                {isUploadingPortfolio && (
                  <div className="flex items-center gap-2 text-xs font-medium text-primary animate-pulse py-2">
                    <Loader2 className="h-3 w-3 animate-spin" /> Uploading project photos...
                  </div>
                )}
                
                <div className="grid grid-cols-3 gap-2 mt-2">
                  {profileData.portfolio_images.map((img, idx) => (
                    <div key={idx} className="relative group aspect-square rounded-lg overflow-hidden border">
                      <img src={img} alt={`Work ${idx}`} className="h-full w-full object-cover" />
                      <button 
                        onClick={() => removePortfolioImage(idx)}
                        className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <XCircle className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  {profileData.portfolio_images.length === 0 && (
                    <div className="col-span-3 py-4 text-center text-xs text-muted-foreground border border-dashed rounded-lg">
                      No portfolio images added yet.
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-6 border-t mt-4">
                <h3 className="font-bold flex items-center gap-2 mb-4">
                  <Lock className="h-4 w-4 text-primary" /> Security & Password
                </h3>
                <div className="space-y-4 bg-muted/30 p-4 rounded-xl">
                  <div className="grid gap-2">
                    <Label htmlFor="changePassword">New Password</Label>
                    <div className="flex gap-2">
                      <Input 
                        id="changePassword" 
                        type="password" 
                        placeholder="Min 6 characters" 
                        className="h-11 border-2"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                      />
                      <Button 
                        onClick={handleUpdatePassword}
                        disabled={isUpdatingPassword || !newPassword}
                        variant="secondary"
                        className="h-11 px-4 font-bold border-2"
                      >
                        {isUpdatingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : "Update"}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingProfile(false)}>Cancel</Button>
            <Button 
              onClick={saveProfile}
              disabled={profileData.pricing_min > 0 && profileData.pricing_max > 0 && profileData.pricing_max <= profileData.pricing_min}
            >
              Save Profile
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PricingModal isOpen={isPricingOpen} onClose={() => setIsPricingOpen(false)} />
    </Layout>
  );
};

export default ContractorDashboard;
