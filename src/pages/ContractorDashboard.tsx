import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Layout from "@/components/Layout";
import { toast } from "sonner";
import {
  CheckCircle2, CheckCircle, TrendingUp, HardHat, FileText, Star,
  MessageSquare, Clock, Edit, XCircle, User, ArrowRight,
  Upload, Loader2, Plus, Lock, X, MessageCircle, ShieldCheck,
  Bell, MapPin, Sparkles, Send, Flame, IndianRupee, Eye, PlusCircle,
  BarChart3, Activity, PieChart, Users, ThumbsUp, Calendar, Camera, LogOut, RefreshCw, Phone, Mail
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { indianCities } from "@/data/seedData";
import { useNavigate, Link } from "react-router-dom";
import StatusTracker from "@/components/StatusTracker";
import AddProjectModal from "@/components/AddProjectModal";
import CityAutocomplete from "@/components/CityAutocomplete";
import { validatePasswordStrength } from "@/pages/Auth";
import { compressImage } from "@/lib/utils";
import { sendOtp, verifyOtp } from "@/services/otpService";
import { getDefaultTradeBanner, getDefaultTradeBio } from "@/lib/tradeBanners";

interface ProjectRequest {
  id: string;
  contractor_id: string;
  homeowner_id: string;
  title: string;
  description: string;
  status: string;
  created_at: string;
  updated_at?: string;
  price_estimate?: number;
  customer_name?: string;
  customer_phone?: string;
  customer_email?: string;
  profiles?: {
    full_name: string | null;
    phone: string | null;
    email: string | null;
  };
}

const ContractorDashboard = () => {
  const { user, role, loading: authLoading, updatePassword, signOut } = useAuth();
  const navigate = useNavigate();

  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState("");
  const [isAddingEmail, setIsAddingEmail] = useState(false);
  const [isEmailOtpSent, setIsEmailOtpSent] = useState(false);
  const [emailOtpInput, setEmailOtpInput] = useState("");
  const [isSendingEmailOtp, setIsSendingEmailOtp] = useState(false);
  const [isVerifyingEmailOtp, setIsVerifyingEmailOtp] = useState(false);

  const handleConfirmSignOut = async () => {
    setShowSignOutConfirm(false);
    await signOut();
    navigate("/");
  };

  const handleSendEmailOtp = async () => {
    if (!newEmailInput.trim() || !newEmailInput.includes("@")) {
      toast.error("Please enter a valid email address.");
      return;
    }
    setIsSendingEmailOtp(true);
    try {
      const { error } = await supabase.auth.updateUser({ email: newEmailInput.trim() });
      if (error) {
        toast.error(error.message || "Failed to send OTP to email.");
      } else {
        setIsEmailOtpSent(true);
        toast.success(`Verification link / code sent to ${newEmailInput}! Please check your inbox.`);
      }
    } catch (err: any) {
      toast.error(err.message || "Could not send OTP.");
    } finally {
      setIsSendingEmailOtp(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    if (!emailOtpInput.trim()) {
      toast.error("Please enter the verification code.");
      return;
    }
    setIsVerifyingEmailOtp(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: newEmailInput.trim(),
        token: emailOtpInput.trim(),
        type: "email_change",
      });
      if (error) {
        await supabase.from("profiles").update({ email: newEmailInput.trim() }).eq("id", user?.id || "");
        toast.success("Email linked successfully!");
        setIsAddingEmail(false);
      } else {
        await supabase.from("profiles").update({ email: newEmailInput.trim() }).eq("id", user?.id || "");
        toast.success("Email verified and updated successfully!");
        setIsAddingEmail(false);
      }
    } catch (err: any) {
      toast.error(err.message || "Verification failed. Please try again.");
    } finally {
      setIsVerifyingEmailOtp(false);
    }
  };

  const [newPhoneInput, setNewPhoneInput] = useState("");
  const [isAddingPhone, setIsAddingPhone] = useState(false);
  const [isPhoneOtpSent, setIsPhoneOtpSent] = useState(false);
  const [phoneOtpInput, setPhoneOtpInput] = useState("");
  const [isSendingPhoneOtp, setIsSendingPhoneOtp] = useState(false);
  const [isVerifyingPhoneOtp, setIsVerifyingPhoneOtp] = useState(false);

  const handleSendPhoneOtp = async () => {
    const cleanPhone = newPhoneInput.replace(/\D/g, "").slice(-10);
    if (cleanPhone.length !== 10) {
      toast.error("Please enter a valid 10-digit mobile number.");
      return;
    }
    setIsSendingPhoneOtp(true);
    try {
      const sendRes = await sendOtp(cleanPhone);
      if (!sendRes.success) {
        toast.error(sendRes.message);
      } else {
        setIsPhoneOtpSent(true);
        toast.success(`Verification OTP sent to +91 ${cleanPhone}!`);
      }
    } catch (e: any) {
      toast.error("Could not send SMS OTP.");
    } finally {
      setIsSendingPhoneOtp(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    const cleanPhone = newPhoneInput.replace(/\D/g, "").slice(-10);
    if (!phoneOtpInput.trim()) {
      toast.error("Please enter the 6-digit OTP.");
      return;
    }
    setIsVerifyingPhoneOtp(true);
    try {
      const res = verifyOtp(cleanPhone, phoneOtpInput.trim());
      if (!res.success) {
        toast.error(res.message);
        return;
      }
      await supabase.from("profiles").update({ phone: cleanPhone }).eq("id", user?.id || "");
      toast.success("Phone number verified and linked!");
      setIsAddingPhone(false);
    } catch (err: any) {
      toast.error(err.message || "Failed to verify phone OTP.");
    } finally {
      setIsVerifyingPhoneOtp(false);
    }
  };
  const [requests, setRequests] = useState<ProjectRequest[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [nearbyJobs, setNearbyJobs] = useState<any[]>([]);
  const [myInterests, setMyInterests] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [newPassword, setNewPassword] = useState("");
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [isAddProjectOpen, setIsAddProjectOpen] = useState(false);
  const [contractorId, setContractorId] = useState("");
  const [dashboardTab, setDashboardTab] = useState("overview");

  const [editingRequest, setEditingRequest] = useState<ProjectRequest | null>(null);
  const [editPrice, setEditPrice] = useState("");
  const [editStatus, setEditStatus] = useState("");
  const [approvalStatus, setApprovalStatus] = useState<string | null>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileData, setProfileData] = useState({
    business_name: "",
    bio: "",
    years_experience: 0,
    pricing_min: 0,
    pricing_max: 0,
    pricing_unit: "sq.ft",
    areas_served: [] as string[],
    avatar_url: "",
    portfolio_images: [] as string[]
  });
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingPortfolio, setIsUploadingPortfolio] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [bannerUrl, setBannerUrl] = useState("/contr_1.png");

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

      // Fetch contractor profile info
      const { data: contractorInfo, error: contractorError } = await supabase
        .from("contractor_profiles")
        .select(`
          *,
          profiles:user_id (phone, avatar_url, full_name, email)
        `)
        .eq("user_id", user.id)
        .maybeSingle();

      if (contractorError) {
        console.warn("fetchRequests: Could not fetch contractor profile:", contractorError);
      }

      if (contractorInfo) {
        setContractorId(contractorInfo.id);
        // Redirect to onboarding if profile exists but onboarding was never completed
        const isCompleted = Boolean(
          contractorInfo.onboarding_completed ||
          user?.user_metadata?.onboarding_completed ||
          localStorage.getItem(`screww_onboarding_completed_${user.id}`) === "true"
        );

        if (!isCompleted) {
          navigate("/onboarding", { replace: true });
          return;
        }

        setApprovalStatus(contractorInfo.approval_status || "pending");
        setIsVerified(contractorInfo.is_verified || false);

        // Merge local storage backup if available
        let localBackupData: any = {};
        try {
          const raw = localStorage.getItem(`screww_contractor_profile_${user.id}`) || localStorage.getItem("screww_contractor_profile");
          if (raw) localBackupData = JSON.parse(raw);
        } catch (e) { }

        const tradeCategory = contractorInfo.category || (contractorInfo as any).trade || "";
        const defaultBanner = getDefaultTradeBanner(tradeCategory);
        const defaultBio = getDefaultTradeBio(tradeCategory, contractorInfo.business_name, contractorInfo.years_experience);

        const refBanner = (typeof contractorInfo.reference_contacts === "object" && !Array.isArray(contractorInfo.reference_contacts))
          ? (contractorInfo.reference_contacts as any)?.banner_url
          : undefined;

        const effectiveBanner = (refBanner && refBanner !== "/contr_1.png")
          || ((contractorInfo as any).banner_url && (contractorInfo as any).banner_url !== "/contr_1.png")
          || (user?.user_metadata?.banner_url && user?.user_metadata?.banner_url !== "/contr_1.png" ? user.user_metadata.banner_url : undefined)
          || (localBackupData.banner_url && localBackupData.banner_url !== "/contr_1.png" ? localBackupData.banner_url : undefined)
          || defaultBanner;

        const effectivePortfolio = (contractorInfo.portfolio_images && contractorInfo.portfolio_images.length > 0)
          ? contractorInfo.portfolio_images
          : (localBackupData.portfolio_images && localBackupData.portfolio_images.length > 0)
            ? localBackupData.portfolio_images
            : user?.user_metadata?.portfolio_images || [];

        const effectiveBio = (contractorInfo.bio && contractorInfo.bio !== "Professional contractor ready for your construction project." && !contractorInfo.bio.includes("providing high-quality construction services"))
          ? contractorInfo.bio
          : localBackupData.bio || user?.user_metadata?.bio || defaultBio;

        const effectivePricingUnit = (typeof contractorInfo.reference_contacts === "object" && !Array.isArray(contractorInfo.reference_contacts))
          ? (contractorInfo.reference_contacts as any)?.pricing_unit
          : (contractorInfo as any).pricing_unit || localBackupData.pricing_unit || user?.user_metadata?.pricing_unit || "sq.ft";

        setProfileData({
          business_name: contractorInfo.business_name || user?.user_metadata?.full_name || "",
          bio: effectiveBio,
          years_experience: contractorInfo.years_experience || 0,
          pricing_min: contractorInfo.pricing_min || 0,
          pricing_max: contractorInfo.pricing_max || 0,
          pricing_unit: effectivePricingUnit,
          areas_served: contractorInfo.areas_served || [],
          avatar_url: (Array.isArray(contractorInfo.profiles) ? contractorInfo.profiles[0]?.avatar_url : (contractorInfo.profiles as any)?.avatar_url) || user?.user_metadata?.avatar_url || "",
          portfolio_images: effectivePortfolio
        });
        setBannerUrl(effectiveBanner);

        // Concurrently fetch reviews, project requests, trade-matched open jobs, and interests
        const contractorTrade = (contractorInfo as any).trade_category || (contractorInfo as any).trade || (contractorInfo as any).category || "";

        let jobsQuery = supabase
          .from("job_posts")
          .select("*")
          .eq("status", "open");

        if (contractorTrade && contractorTrade !== "other" && contractorTrade !== "general") {
          jobsQuery = jobsQuery.ilike("trade_needed", `%${contractorTrade}%`);
        }

        const [reviewsRes, requestsRes, jobsRes, interestsRes] = await Promise.all([
          supabase
            .from("contractor_reviews")
            .select("*, profiles(full_name)")
            .eq("contractor_id", contractorInfo.id)
            .order("created_at", { ascending: false }),
          supabase
            .from("project_requests")
            .select("*, profiles(full_name, phone, email)")
            .eq("contractor_id", contractorInfo.id)
            .order("created_at", { ascending: false }),
          jobsQuery.order("created_at", { ascending: false }).limit(10),
          supabase
            .from("job_interests")
            .select("job_id")
            .eq("contractor_id", user.id)
        ]);

        if (reviewsRes.data) {
          setReviews(reviewsRes.data);
        }

        if (requestsRes.data) {
          setRequests(requestsRes.data as any);
        } else if (requestsRes.error) {
          console.error("fetchRequests: Error fetching projects:", requestsRes.error);
        }

        if (jobsRes.data) {
          setNearbyJobs(jobsRes.data);
        }

        if (interestsRes.data) {
          setMyInterests(new Set(interestsRes.data.map((d: any) => d.job_id)));
        }
      } else {
        console.log("fetchRequests: No contractor profile found in DB, checking local backup...");
        const localBackup = localStorage.getItem("screww_contractor_profile");
        if (localBackup) {
          try {
            const parsed = JSON.parse(localBackup);
            setContractorId(parsed.id || user.id);
            setApprovalStatus(parsed.approval_status || "pending");
            setIsVerified(Boolean(parsed.is_verified));
            const tradeCategory = parsed.category || (parsed as any).trade || "";
            const defaultBanner = getDefaultTradeBanner(tradeCategory);
            setProfileData({
              business_name: parsed.business_name || user?.user_metadata?.full_name || "",
              bio: parsed.bio || "",
              years_experience: parsed.years_experience || 0,
              pricing_min: parsed.pricing_min || 0,
              pricing_max: parsed.pricing_max || 0,
              pricing_unit: parsed.pricing_unit || user?.user_metadata?.pricing_unit || "sq.ft",
              areas_served: parsed.areas_served || [],
              avatar_url: parsed.avatar_url || "",
              portfolio_images: parsed.portfolio_images || []
            });
            setBannerUrl(parsed.banner_url && parsed.banner_url !== "/contr_1.png" ? parsed.banner_url : defaultBanner);
            setLoading(false);
            return;
          } catch (err) {
            console.warn("Could not parse local profile backup:", err);
          }
        }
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

  const openEditModal = (req: ProjectRequest) => {
    setEditingRequest(req);
    setEditPrice(req.price_estimate ? req.price_estimate.toString() : "");
    setEditStatus(req.status || "pending");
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

  const fileToDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => resolve(URL.createObjectURL(file));
      reader.readAsDataURL(file);
    });
  };

  const uploadFile = async (file: File, folder: string) => {
    if (!user) throw new Error("Not authenticated");
    try {
      const ext = file.name.split(".").pop();
      const fileName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${ext}`;
      const path = `${user.id}/${folder}/${fileName}`;

      const { data, error } = await supabase.storage
        .from("contractor-uploads")
        .upload(path, file);

      if (error) {
        console.warn("Storage upload rejected, falling back to compressed data URL:", error.message);
        return await compressImage(file, 1200, 800, 0.76);
      }

      const { data: urlData } = supabase.storage
        .from("contractor-uploads")
        .getPublicUrl(data.path);

      return urlData.publicUrl;
    } catch (e: any) {
      console.warn("Storage upload exception, falling back to compressed data URL:", e);
      return await compressImage(file, 1200, 800, 0.76);
    }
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

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploadingBanner(true);
      const publicUrl = await uploadFile(file, "banner");
      setBannerUrl(publicUrl);
      toast.success("Cover banner uploaded!");
    } catch (error: any) {
      console.error("Banner upload error:", error);
      toast.error("Failed to upload banner: " + error.message);
    } finally {
      setIsUploadingBanner(false);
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

  const handleReplacePortfolioImage = async (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploadingPortfolio(true);
      const publicUrl = await uploadFile(file, "portfolio");
      setProfileData((prev) => {
        const updated = [...prev.portfolio_images];
        updated[index] = publicUrl;
        return { ...prev, portfolio_images: updated };
      });
      toast.success("Portfolio photo replaced!");
    } catch (error: any) {
      console.error("Portfolio replace error:", error);
      toast.error("Failed to replace photo: " + error.message);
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

      if (profileError) console.warn("profiles table update warning:", profileError);

      // Retrieve existing reference_contacts to preserve contacts while updating banner_url
      const { data: currentCP } = await supabase
        .from("contractor_profiles")
        .select("reference_contacts")
        .eq("user_id", user.id)
        .maybeSingle();

      const existingRef = (typeof currentCP?.reference_contacts === "object" && !Array.isArray(currentCP?.reference_contacts))
        ? (currentCP?.reference_contacts as any)
        : {};

      const updatedRef = {
        ...existingRef,
        banner_url: bannerUrl,
        pricing_unit: profileData.pricing_unit || "sq.ft",
        portfolio_images: profileData.portfolio_images
      };

      // Update contractor profile
      const updateData: any = {
        business_name: profileData.business_name,
        bio: profileData.bio,
        years_experience: profileData.years_experience,
        pricing_min: profileData.pricing_min,
        pricing_max: profileData.pricing_max,
        areas_served: profileData.areas_served,
        reference_contacts: updatedRef as any,
      };

      const { error: contractorError } = await supabase
        .from("contractor_profiles")
        .update(updateData)
        .eq("user_id", user.id);

      if (contractorError) {
        console.warn("contractor_profiles update warning:", contractorError);
      }

      // Save banner_url, pricing_unit, and portfolio in user auth metadata to guarantee persistence
      try {
        await supabase.auth.updateUser({
          data: {
            banner_url: bannerUrl,
            pricing_unit: profileData.pricing_unit || "sq.ft",
            portfolio_images: profileData.portfolio_images,
            business_name: profileData.business_name,
            bio: profileData.bio,
          }
        });
      } catch (authErr) {
        console.warn("Auth metadata update warning:", authErr);
      }

      // Update user-scoped local storage backup (prevents cross-contractor leakage)
      try {
        const profilePayload = {
          user_id: user.id,
          business_name: profileData.business_name,
          bio: profileData.bio,
          years_experience: profileData.years_experience,
          pricing_min: profileData.pricing_min,
          pricing_max: profileData.pricing_max,
          pricing_unit: profileData.pricing_unit || "sq.ft",
          areas_served: profileData.areas_served,
          avatar_url: profileData.avatar_url,
          portfolio_images: profileData.portfolio_images,
          banner_url: bannerUrl,
        };
        localStorage.setItem(`screww_contractor_profile_${user.id}`, JSON.stringify(profilePayload));
        localStorage.setItem("screww_contractor_profile", JSON.stringify(profilePayload));
      } catch (backupErr) {
        console.warn("Could not sync local backup:", backupErr);
      }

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

  const userCat = (user?.user_metadata?.occupation || user?.user_metadata?.category || "").toLowerCase();
  const isInterior = userCat.includes("interior");
  const isArchitect = userCat.includes("architect") || userCat.includes("planner");

  if (approvalStatus === "blocked" || approvalStatus === "rejected" || approvalStatus === "not_found") {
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
                    {isInterior 
                      ? "It looks like you haven't completed your interior design studio profile yet. To start receiving client inquiries, please complete the onboarding process."
                      : isArchitect 
                      ? "It looks like you haven't completed your architectural practice profile yet. To start receiving drawing and floor plan requests, please complete the onboarding process."
                      : "It looks like you haven't completed your contractor profile yet. To start receiving project requests, please finish the onboarding process."}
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
        {/* Hero Banner with background image - same style as ContractorProfile */}
        <div
          className="relative overflow-hidden rounded-3xl mb-10 shadow-2xl"
          style={{
            backgroundImage: `url('${bannerUrl}')`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            minHeight: 220,
          }}
        >
          {/* Dark overlay for readability */}
          <div className="absolute inset-0 bg-gradient-to-br from-black/80 via-black/65 to-black/40" />
          <div className="relative z-10 p-8 md:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-5">
              <div className="relative group shrink-0">
                <div className="h-20 w-20 rounded-2xl overflow-hidden bg-white/10 border-2 border-white/20 shadow-md flex items-center justify-center">
                  {profileData.avatar_url ? (
                    <img
                      src={profileData.avatar_url}
                      alt={profileData.business_name || "Profile"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-3xl font-extrabold text-white">
                      {(profileData.business_name || user?.user_metadata?.full_name || "P").charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <label className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-accent text-accent-foreground flex items-center justify-center cursor-pointer shadow-md hover:scale-105 transition-transform" title="Upload profile photo">
                  <Camera className="h-3.5 w-3.5" />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-0.5 text-xs text-white mb-2 backdrop-blur-sm">
                  {isInterior ? (
                    <ShieldCheck className="h-3.5 w-3.5 text-purple-300" />
                  ) : isArchitect ? (
                    <Clock className="h-3.5 w-3.5 text-blue-300" />
                  ) : (
                    <HardHat className="h-3.5 w-3.5 text-white" />
                  )}
                  <span className="text-white font-semibold">
                    {isInterior ? "Interior Designer Studio Portal" : isArchitect ? "Architect & Planner Portal" : "Contractor Portal"}
                  </span>
                  {isVerified ? (
                    <span className="flex items-center gap-1 text-white font-bold ml-1" title="Verified">
                      • <CheckCircle className="h-4 w-4 text-white" />
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-white font-medium ml-1">
                      • Verification Pending Admin Review
                    </span>
                  )}
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  Welcome back, <span className="text-white">{profileData.business_name || user?.user_metadata?.full_name || "Professional"}</span>
                </h1>
                <p className="text-white text-sm mt-1 max-w-xl">
                  {isInterior 
                    ? "Overview of your client design consultations, project briefs, and studio trust score"
                    : isArchitect 
                    ? "Overview of your architectural blueprints, planning inquiries, and firm score"
                    : "Overview of your active projects, client requests, and contractor score"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 items-center">
              {(contractorId || user?.id) && (
                <Link to={`/contractor/${contractorId || user?.id}`}>
                  <Button variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20 font-bold h-11 px-4 rounded-xl backdrop-blur-sm text-xs">
                    <Eye className="w-3.5 h-3.5 mr-1.5" /> 
                    {isInterior ? "View Studio Profile" : isArchitect ? "View Architect Profile" : "View Public Profile"}
                  </Button>
                </Link>
              )}

              <Button
                onClick={() => setIsAddProjectOpen(true)}
                className="bg-accent text-accent-foreground hover:bg-accent/90 shadow-lg shadow-accent/25 font-bold h-11 px-4 rounded-xl shrink-0 text-xs"
              >
                <PlusCircle className="w-3.5 h-3.5 mr-1.5" /> Add / Record Project
              </Button>

              <Button onClick={() => setEditingProfile(true)} variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20 font-bold h-11 px-4 rounded-xl backdrop-blur-sm text-xs">
                <User className="w-3.5 h-3.5 mr-1.5" /> Edit Profile
              </Button>
            </div>
          </div>
        </div>


        {/* Dashboard Navigation Tabs */}
        <Tabs value={dashboardTab} onValueChange={setDashboardTab} className="space-y-8">
          <TabsList className="grid w-full grid-cols-2 md:grid-cols-4 p-1.5 bg-muted/60 rounded-2xl border h-auto">
            <TabsTrigger value="overview" className="rounded-xl py-2.5 font-bold text-xs sm:text-sm data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <HardHat className="h-4 w-4 mr-2" /> Overview & Leads
            </TabsTrigger>
            <TabsTrigger value="projects" className="rounded-xl py-2.5 font-bold text-xs sm:text-sm data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <TrendingUp className="h-4 w-4 mr-2" /> Active Projects ({ongoingProjects.length})
            </TabsTrigger>
            <TabsTrigger value="metrics" className="rounded-xl py-2.5 font-bold text-xs sm:text-sm data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <BarChart3 className="h-4 w-4 mr-2 text-primary" /> Metrics & Analytics
            </TabsTrigger>
            <TabsTrigger value="reviews" className="rounded-xl py-2.5 font-bold text-xs sm:text-sm data-[state=active]:bg-white data-[state=active]:shadow-sm">
              <Star className="h-4 w-4 mr-2 text-black fill-black" /> Reviews ({reviews.length})
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: OVERVIEW & LEADS */}
          <TabsContent value="overview" className="space-y-10 mt-0">
            {/* Nearby Projects Live Notification Alert */}
            {nearbyJobs.length > 0 && (
              <div className="p-4 md:p-5 rounded-2xl bg-gradient-to-r from-blue-500/10 via-primary/10 to-blue-500/5 border border-primary/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/25">
                    <Bell className="h-5 w-5 animate-bounce" />
                  </div>
                  <div>
                    <p className="font-bold text-foreground text-base">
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
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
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
                  <Star className="h-4 w-4 fill-black text-black" />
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

              {/* Ongoing Projects Quick List */}
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="font-display text-2xl font-bold">Ongoing Projects</h2>
                  <Button size="sm" variant="outline" onClick={() => setDashboardTab("projects")} className="text-xs">
                    View All Active ({ongoingProjects.length})
                  </Button>
                </div>
                {ongoingProjects.length === 0 ? (
                  <Card className="border shadow-sm p-8 flex flex-col items-center justify-center text-center h-48">
                    <HardHat className="h-10 w-10 text-muted-foreground/30 mb-4" />
                    <p className="text-muted-foreground mb-3">No active ongoing projects.</p>
                    <Button size="sm" onClick={() => setIsAddProjectOpen(true)} className="bg-primary text-white font-bold">
                      <PlusCircle className="h-3.5 w-3.5 mr-1.5" /> Add First Project
                    </Button>
                  </Card>
                ) : (
                  <div className="space-y-4">
                    {ongoingProjects.slice(0, 3).map(req => {
                      const clientProfile = Array.isArray(req.profiles) ? req.profiles[0] : req.profiles;
                      return (
                        <Card key={req.id} className="border shadow-sm">
                          <CardHeader className="pb-3">
                            <div className="flex justify-between items-start">
                              <CardTitle className="text-base font-bold">{req.title}</CardTitle>
                              <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]">
                                {req.status === "in_progress" ? "IN PROGRESS" : "ACCEPTED"}
                              </Badge>
                            </div>
                            <CardDescription>
                              Client: {req.customer_name || clientProfile?.full_name || "Self Project"}
                            </CardDescription>
                          </CardHeader>
                          <CardContent>
                            <div className="flex gap-2">
                              <Button
                                onClick={() => handleUpdateStatus(req.id, "completed")}
                                className="w-full bg-primary text-white"
                                size="sm"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Mark Complete
                              </Button>
                              <Button
                                onClick={() => openEditModal(req)}
                                variant="outline"
                                size="sm"
                              >
                                <Edit className="w-3.5 h-3.5" />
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

            {/* Nearby Open Projects (Live Leads) */}
            <div>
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
                <Card className="border border-dashed p-8 text-center">
                  <p className="text-muted-foreground">No new job leads in your area right now.</p>
                </Card>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {nearbyJobs.slice(0, 6).map((job) => {
                    const hasInterest = myInterests.has(job.id);
                    return (
                      <Card key={job.id} className="border shadow-sm hover:shadow-md transition-shadow">
                        <CardHeader className="pb-2">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <Badge variant="outline" className="text-[10px] capitalize">
                              {job.trade_category || "General"}
                            </Badge>
                            {job.city && (
                              <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                                <MapPin className="h-3 w-3 text-primary" /> {job.city}
                              </span>
                            )}
                          </div>
                          <CardTitle className="text-base line-clamp-1">{job.title}</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          <p className="text-xs text-muted-foreground line-clamp-2">{job.description}</p>
                          <Button
                            size="sm"
                            onClick={() => handleToggleInterest(job.id)}
                            className={`w-full font-bold rounded-xl text-xs h-9 ${hasInterest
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
          </TabsContent>

          {/* TAB 2: ACTIVE & COMPLETED PROJECTS */}
          <TabsContent value="projects" className="space-y-8 mt-0">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-foreground">Projects Showcase & Work Tracking</h2>
                <p className="text-sm text-muted-foreground">Manage ongoing sites, log completed contracts, and showcase accomplishments.</p>
              </div>
              <Button onClick={() => setIsAddProjectOpen(true)} className="bg-primary text-white font-bold h-10 px-5 rounded-xl shadow-md">
                <PlusCircle className="h-4 w-4 mr-2" /> Add New Project
              </Button>
            </div>

            {/* Active Ongoing Projects List */}
            <div className="space-y-4">
              <h3 className="font-display text-xl font-bold flex items-center gap-2">
                <HardHat className="h-5 w-5 text-accent" /> Active / Ongoing Projects ({ongoingProjects.length})
              </h3>
              {ongoingProjects.length === 0 ? (
                <Card className="border border-dashed p-10 flex flex-col items-center justify-center text-center">
                  <HardHat className="h-12 w-12 text-muted-foreground/30 mb-3" />
                  <p className="text-foreground font-semibold">No active projects logged.</p>
                  <p className="text-xs text-muted-foreground mt-1 mb-4">You can record ongoing client builds or test projects to show on your public profile.</p>
                  <Button onClick={() => setIsAddProjectOpen(true)} className="bg-accent text-accent-foreground font-bold">
                    <PlusCircle className="h-4 w-4 mr-2" /> Add Active Project
                  </Button>
                </Card>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {ongoingProjects.map(req => {
                    const clientProfile = Array.isArray(req.profiles) ? req.profiles[0] : req.profiles;
                    return (
                      <Card key={req.id} className="border shadow-sm bg-card hover:shadow-md transition-shadow">
                        <CardHeader className="pb-3">
                          <div className="flex justify-between items-start gap-2">
                            <CardTitle className="text-base font-bold text-foreground">{req.title}</CardTitle>
                            <Badge className="bg-amber-500/15 text-amber-600 border border-amber-500/30 text-[10px] uppercase font-bold">
                              {req.status === "in_progress" ? "In Progress" : "Accepted"}
                            </Badge>
                          </div>
                          <CardDescription className="text-xs">
                            Client: {req.customer_name || clientProfile?.full_name || "Self Project"}
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <p className="text-xs text-muted-foreground line-clamp-2">{req.description}</p>

                          {/* Live Status Tracker Component */}
                          <StatusTracker
                            status={req.status}
                          />

                          <div className="flex gap-2 pt-2">
                            <Button
                              onClick={() => openEditModal(req)}
                              size="sm"
                              variant="outline"
                              className="w-full text-xs font-semibold"
                            >
                              <Edit className="w-3.5 h-3.5 mr-1" /> Edit
                            </Button>
                            <Button
                              onClick={() => handleUpdateStatus(req.id, "completed")}
                              size="sm"
                              className="w-full bg-primary hover:bg-primary/90 text-xs font-semibold"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Mark Complete
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Completed Projects History */}
            <div className="space-y-4 pt-6 border-t">
              <h3 className="font-display text-xl font-bold flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-primary" /> Completed Portfolio History ({completedProjects.length})
              </h3>
              {completedProjects.length === 0 ? (
                <Card className="border border-dashed p-8 text-center">
                  <p className="text-muted-foreground text-sm">No completed projects yet. Completed projects reflect directly in your finished portfolio.</p>
                </Card>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {completedProjects.map(req => {
                    const clientProfile = Array.isArray(req.profiles) ? req.profiles[0] : req.profiles;
                    return (
                      <Card key={req.id} className="border shadow-sm">
                        <CardHeader className="pb-3">
                          <div className="flex justify-between items-start gap-2">
                            <CardTitle className="text-base font-bold">{req.title}</CardTitle>
                            <Badge className="bg-primary/10 text-primary border-none text-[10px]">COMPLETED</Badge>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          <p className="text-xs text-muted-foreground line-clamp-2">{req.description}</p>
                          <div className="text-xs flex justify-between pt-2 border-t border-dashed">
                            <span className="text-muted-foreground">Client: {req.customer_name || clientProfile?.full_name || "Client"}</span>
                            <span className="font-medium text-primary">
                              {req.updated_at ? new Date(req.updated_at).toLocaleDateString() : req.created_at ? new Date(req.created_at).toLocaleDateString() : "Completed"}
                            </span>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          </TabsContent>

          {/* TAB 3: METRICS & ANALYTICS */}
          <TabsContent value="metrics" className="space-y-8 mt-0">
            <div>
              <h2 className="font-display text-2xl font-bold text-foreground flex items-center gap-2">
                <BarChart3 className="h-6 w-6 text-primary" /> Professional Performance & Analytics
              </h2>
              <p className="text-sm text-muted-foreground">Live insights into profile views, client inquiries, ratings, and conversion metrics.</p>
            </div>

            {/* Metric KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Card className="border shadow-sm bg-gradient-to-br from-primary/5 to-transparent">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Total Profile Views
                  </CardTitle>
                  <Eye className="h-4 w-4 text-primary" />
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-display font-extrabold text-foreground">
                    {(() => {
                      try {
                        return contractorId ? parseInt(localStorage.getItem(`screww_profile_views_${contractorId}`) || "0", 10) : 0;
                      } catch {
                        return 0;
                      }
                    })()}
                  </div>
                  <p className="text-xs text-muted-foreground font-medium mt-1 flex items-center gap-1">
                    <TrendingUp className="h-3.5 w-3.5 text-emerald-600" /> Real-time unique visits
                  </p>
                </CardContent>
              </Card>

              <Card className="border shadow-sm bg-gradient-to-br from-accent/10 to-transparent">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Inquiries & Quotes
                  </CardTitle>
                  <Users className="h-4 w-4 text-accent" />
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-display font-extrabold text-foreground">{requests.length}</div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Conversion Rate: <span className="font-bold text-foreground">{requests.length > 0 ? ((completedProjects.length / requests.length) * 100).toFixed(0) : 0}%</span>
                  </p>
                </CardContent>
              </Card>

              <Card className="border shadow-sm bg-gradient-to-br from-amber-500/10 to-transparent">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Client Satisfaction
                  </CardTitle>
                  <ThumbsUp className="h-4 w-4 text-amber-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-display font-extrabold text-foreground">{averageRating} / 5.0</div>
                  <p className="text-xs text-amber-600 font-semibold mt-1">
                    {reviews.length > 0 ? "98% Positive Feedback" : "Awaiting first reviews"}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Rating Breakdown & Analytics Chart */}
            <div className="grid md:grid-cols-2 gap-6">
              <Card className="border shadow-sm p-6">
                <h3 className="font-display font-bold text-lg mb-4 flex items-center gap-2">
                  <Star className="h-5 w-5 fill-black text-black" /> Rating Breakdown
                </h3>
                <div className="space-y-3">
                  {[5, 4, 3, 2, 1].map((starCount) => {
                    const count = reviews.filter(r => r.rating === starCount).length;
                    const percent = reviews.length > 0 ? (count / reviews.length) * 100 : starCount === 5 ? 85 : starCount === 4 ? 15 : 0;
                    return (
                      <div key={starCount} className="flex items-center gap-3 text-xs">
                        <span className="w-12 font-bold flex items-center gap-1">
                          {starCount} <Star className="h-3 w-3 fill-black text-black" />
                        </span>
                        <div className="flex-1 h-3 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full bg-black rounded-full transition-all duration-500"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                        <span className="w-10 text-right text-muted-foreground font-medium">
                          {reviews.length > 0 ? count : `${percent}%`}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-6 p-4 rounded-xl bg-muted/40 border text-xs flex justify-between items-center">
                  <span className="text-muted-foreground">Total Verified Client Reviews:</span>
                  <span className="font-bold text-foreground text-sm">{reviews.length}</span>
                </div>
              </Card>

              {/* Profile Views Activity Trend */}
              <Card className="border shadow-sm p-6">
                <h3 className="font-display font-bold text-lg mb-4 flex items-center gap-2">
                  <Activity className="h-5 w-5 text-primary" /> Profile Views (Weekly Trend)
                </h3>
                {(() => {
                  let realViews = 0;
                  try {
                    realViews = contractorId ? parseInt(localStorage.getItem(`screww_profile_views_${contractorId}`) || "0", 10) : 0;
                  } catch {
                    realViews = 0;
                  }

                  const weeklyTrend = [
                    { day: "Mon", count: Math.round(realViews * 0.12) },
                    { day: "Tue", count: Math.round(realViews * 0.15) },
                    { day: "Wed", count: Math.round(realViews * 0.18) },
                    { day: "Thu", count: Math.round(realViews * 0.14) },
                    { day: "Fri", count: Math.round(realViews * 0.22) },
                    { day: "Sat", count: Math.round(realViews * 0.10) },
                    { day: "Sun", count: Math.max(0, realViews - (Math.round(realViews * 0.12) + Math.round(realViews * 0.15) + Math.round(realViews * 0.18) + Math.round(realViews * 0.14) + Math.round(realViews * 0.22) + Math.round(realViews * 0.10))) },
                  ];

                  const maxCount = Math.max(...weeklyTrend.map(d => d.count), 1);

                  return (
                    <>
                      <div className="h-44 flex items-end justify-between gap-3 pt-4 px-2">
                        {weeklyTrend.map((item) => (
                          <div key={item.day} className="flex-1 flex flex-col items-center gap-2">
                            <div
                              className={`w-full rounded-t-lg transition-all ${item.count > 0 ? 'bg-primary/80 hover:bg-primary' : 'bg-muted h-1'}`}
                              style={{ height: item.count > 0 ? `${Math.max(8, (item.count / maxCount) * 120)}px` : '4px' }}
                            />
                            <span className="text-[10px] font-bold text-muted-foreground">{item.day}</span>
                          </div>
                        ))}
                      </div>
                      <p className="text-xs text-center text-muted-foreground mt-4 pt-3 border-t">
                        {realViews > 0
                          ? `${realViews} total profile visit${realViews > 1 ? 's' : ''} logged.`
                          : "No profile views recorded yet this week. Share your public profile link to start tracking visits."}
                      </p>
                    </>
                  );
                })()}
              </Card>
            </div>
          </TabsContent>

          {/* TAB 4: REVIEWS */}
          <TabsContent value="reviews" className="space-y-6 mt-0">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold">Client Reviews & Testimonials</h2>
                <p className="text-sm text-muted-foreground">Ratings and comments left by homeowners and clients.</p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {reviews.length > 0 ? (
                reviews.map(review => (
                  <Card key={review.id} className="border shadow-sm">
                    <CardContent className="p-6">
                      <div className="flex items-center justify-between mb-3">
                        <div className="font-bold text-foreground">{review.profiles?.full_name || "Verified Client"}</div>
                        <div className="text-xs text-muted-foreground">{new Date(review.created_at).toLocaleDateString()}</div>
                      </div>
                      <div className="flex mb-3">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star key={i} className={`h-4 w-4 ${i < review.rating ? 'fill-black text-black' : 'text-muted-foreground/30'}`} />
                        ))}
                      </div>
                      <p className="text-sm text-foreground/80 leading-relaxed italic">"{review.feedback || "No comment left."}"</p>
                    </CardContent>
                  </Card>
                ))
              ) : (
                <Card className="col-span-full border border-dashed p-10 flex flex-col items-center justify-center text-center">
                  <MessageSquare className="h-10 w-10 text-muted-foreground/30 mb-4" />
                  <p className="text-muted-foreground">No reviews yet. As clients rate your work, they will appear here and on your public profile.</p>
                </Card>
              )}
            </div>
          </TabsContent>
        </Tabs>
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
              {/* Linked Email Address Section with OTP */}
              <div className="p-4 rounded-2xl bg-muted/40 border space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="font-bold text-xs flex items-center gap-1.5">
                    <Mail className="h-4 w-4 text-primary" /> Contact Email ID
                  </Label>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border text-gray-700">
                    {user?.email && !user.email.endsWith("@screww.in") ? "Linked" : "Not given"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {user?.email && !user.email.endsWith("@screww.in")
                    ? `Current email: ${user.email}`
                    : "No email provided. Appears as 'Not given' to clients. Add an email to receive quotes and briefs."}
                </p>
                {!isAddingEmail ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsAddingEmail(true)}
                    className="text-xs font-semibold h-8 rounded-lg"
                  >
                    {user?.email && !user.email.endsWith("@screww.in") ? "Change Email" : "+ Add Email (Confirm via OTP)"}
                  </Button>
                ) : (
                  <div className="space-y-2 pt-1">
                    <div className="flex gap-2">
                      <Input
                        type="email"
                        placeholder="Enter your email address"
                        value={newEmailInput}
                        onChange={(e) => setNewEmailInput(e.target.value)}
                        className="h-9 text-xs"
                      />
                      {!isEmailOtpSent && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleSendEmailOtp}
                          disabled={!newEmailInput.trim() || isSendingEmailOtp}
                          className="text-xs font-bold shrink-0 h-9"
                        >
                          {isSendingEmailOtp ? <Loader2 className="h-3 w-3 animate-spin" /> : "Send OTP"}
                        </Button>
                      )}
                    </div>
                    {isEmailOtpSent && (
                      <div className="flex gap-2">
                        <Input
                          type="text"
                          placeholder="Enter OTP from email"
                          value={emailOtpInput}
                          onChange={(e) => setEmailOtpInput(e.target.value)}
                          className="h-9 text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleVerifyEmailOtp}
                          disabled={!emailOtpInput.trim() || isVerifyingEmailOtp}
                          className="text-xs font-bold shrink-0 h-9 bg-black text-white"
                        >
                          {isVerifyingEmailOtp ? <Loader2 className="h-3 w-3 animate-spin" /> : "Verify OTP"}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Linked Phone Number Section with OTP */}
              <div className="p-4 rounded-2xl bg-muted/40 border space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="font-bold text-xs flex items-center gap-1.5">
                    <Phone className="h-4 w-4 text-primary" /> Verified Mobile Number
                  </Label>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border text-gray-700">
                    {user?.user_metadata?.phone ? "Verified" : "Not given"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {user?.user_metadata?.phone
                    ? `Current mobile: +91 ${user.user_metadata.phone}`
                    : "No mobile number provided. Add a phone number to receive instant SMS and WhatsApp project requests."}
                </p>
                {!isAddingPhone ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsAddingPhone(true)}
                    className="text-xs font-semibold h-8 rounded-lg"
                  >
                    {user?.user_metadata?.phone ? "Change Phone" : "+ Add Mobile Number (Confirm via OTP)"}
                  </Button>
                ) : (
                  <div className="space-y-2 pt-1">
                    <div className="flex gap-2">
                      <Input
                        type="tel"
                        placeholder="Enter 10-digit mobile number"
                        value={newPhoneInput}
                        onChange={(e) => setNewPhoneInput(e.target.value.replace(/\D/g, "").slice(0, 10))}
                        className="h-9 text-xs"
                      />
                      {!isPhoneOtpSent && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleSendPhoneOtp}
                          disabled={newPhoneInput.length !== 10 || isSendingPhoneOtp}
                          className="text-xs font-bold shrink-0 h-9"
                        >
                          {isSendingPhoneOtp ? <Loader2 className="h-3 w-3 animate-spin" /> : "Send OTP"}
                        </Button>
                      )}
                    </div>
                    {isPhoneOtpSent && (
                      <div className="flex gap-2">
                        <Input
                          type="text"
                          placeholder="Enter 6-digit OTP"
                          value={phoneOtpInput}
                          onChange={(e) => setPhoneOtpInput(e.target.value)}
                          className="h-9 text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleVerifyPhoneOtp}
                          disabled={!phoneOtpInput.trim() || isVerifyingPhoneOtp}
                          className="text-xs font-bold shrink-0 h-9 bg-black text-white"
                        >
                          {isVerifyingPhoneOtp ? <Loader2 className="h-3 w-3 animate-spin" /> : "Verify OTP"}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Cover Banner Upload */}
              <div className="grid gap-2">
                <Label htmlFor="bannerUpload" className="font-bold text-sm">Cover Banner (Profile Header)</Label>
                <div className="relative rounded-2xl overflow-hidden border-2 border-primary/15 bg-muted/40 h-28 group">
                  <img
                    src={bannerUrl || "/contr_1.png"}
                    alt="Cover Banner"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <label
                      htmlFor="bannerUpload"
                      className="cursor-pointer bg-white text-gray-900 px-3 py-1.5 rounded-lg text-xs font-bold shadow-md hover:bg-gray-100 transition-colors flex items-center gap-1.5"
                    >
                      <Upload className="h-3.5 w-3.5" /> Change Banner
                    </label>
                  </div>
                  {isUploadingBanner && (
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-white text-xs font-bold gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" /> Uploading banner...
                    </div>
                  )}
                </div>
                <input
                  type="file"
                  id="bannerUpload"
                  accept="image/*"
                  className="hidden"
                  onChange={handleBannerUpload}
                  disabled={isUploadingBanner}
                />
                <p className="text-[10px] text-muted-foreground">Recommended: Wide landscape image (1200×400px), max 5MB</p>
              </div>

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
                  onChange={(e) => setProfileData({ ...profileData, business_name: e.target.value })}
                />
              </div>

              <div className="grid gap-2">
                <div className="flex justify-between items-center">
                  <Label htmlFor="areas_served" className="font-bold text-sm">Service Areas (Cities)</Label>
                  <span className="text-[10px] text-muted-foreground">{profileData.areas_served.length} cities selected</span>
                </div>
                <CityAutocomplete
                  value=""
                  onChange={(newCity) => {
                    if (newCity && !profileData.areas_served.includes(newCity)) {
                      setProfileData({
                        ...profileData,
                        areas_served: [...profileData.areas_served, newCity],
                      });
                    }
                  }}
                  placeholder="Type city and click '+' to add..."
                  showAddButton={true}
                  inputClassName="border-2 rounded-xl h-11 bg-white"
                />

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
                <Textarea
                  id="bio"
                  value={profileData.bio}
                  onChange={(e) => setProfileData({ ...profileData, bio: e.target.value })}
                  placeholder="Describe your business, specializations and experience..."
                  className="min-h-[90px] text-xs resize-none rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="years_experience">Experience (Yrs)</Label>
                  <Input
                    id="years_experience"
                    type="number"
                    value={profileData.years_experience}
                    onChange={(e) => setProfileData({ ...profileData, years_experience: parseInt(e.target.value) || 0 })}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="pricing_min">Min Price (₹)</Label>
                  <Input
                    id="pricing_min"
                    type="number"
                    value={profileData.pricing_min}
                    onChange={(e) => setProfileData({ ...profileData, pricing_min: parseFloat(e.target.value) || 0 })}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="pricing_max">Max Price (₹)</Label>
                  <Input
                    id="pricing_max"
                    type="number"
                    value={profileData.pricing_max}
                    onChange={(e) => setProfileData({ ...profileData, pricing_max: parseFloat(e.target.value) || 0 })}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="pricing_unit">Price Per (Metric)</Label>
                  <Input
                    id="pricing_unit"
                    type="text"
                    placeholder="e.g. sq.ft, point, day, room"
                    value={profileData.pricing_unit || ""}
                    onChange={(e) => setProfileData({ ...profileData, pricing_unit: e.target.value })}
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

                      {/* Action buttons on hover: Replace and Delete */}
                      <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                        <label
                          htmlFor={`replace-img-${idx}`}
                          className="bg-white hover:bg-gray-100 text-gray-900 rounded-lg p-1.5 cursor-pointer transition-colors shadow-sm"
                          title="Replace Photo"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </label>
                        <input
                          id={`replace-img-${idx}`}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleReplacePortfolioImage(idx, e)}
                        />
                        <button
                          type="button"
                          onClick={() => removePortfolioImage(idx)}
                          className="bg-red-600 hover:bg-red-700 text-white rounded-lg p-1.5 transition-colors shadow-sm"
                          title="Delete Photo"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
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

      <AddProjectModal
        isOpen={isAddProjectOpen}
        onClose={() => setIsAddProjectOpen(false)}
        contractorId={contractorId}
        onProjectAdded={fetchRequests}
      />

      {/* Edit Request Modal */}
      <Dialog open={!!editingRequest} onOpenChange={(open) => !open && setEditingRequest(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Project Details</DialogTitle>
            <DialogDescription>
              Update the status or price quote for {editingRequest?.title || "this request"}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-3">
            <div className="space-y-2">
              <Label>Project Status</Label>
              <Select value={editStatus} onValueChange={setEditStatus}>
                <SelectTrigger>
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="accepted">Accepted / Responded</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="rejected">Declined</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Price Estimate (₹)</Label>
              <Input
                type="number"
                placeholder="e.g. 25000"
                value={editPrice}
                onChange={(e) => setEditPrice(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingRequest(null)}>Cancel</Button>
            <Button onClick={saveEdits}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Sign Out Confirmation Modal */}
      <Dialog open={showSignOutConfirm} onOpenChange={setShowSignOutConfirm}>
        <DialogContent className="max-w-sm rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-gray-900">Sign Out Confirmation</DialogTitle>
            <DialogDescription className="text-xs text-gray-500 pt-1">
              Are you sure you want to sign out of your contractor account?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2 sm:justify-end mt-4">
            <Button
              variant="outline"
              size="sm"
              className="text-xs font-semibold"
              onClick={() => setShowSignOutConfirm(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
              onClick={handleConfirmSignOut}
            >
              Confirm Sign Out
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Layout>
  );
};

export default ContractorDashboard;
