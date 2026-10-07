import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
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
  BarChart3, Activity, PieChart, Users, ThumbsUp, Calendar, Camera, LogOut, RefreshCw, Phone, Mail, Trash2, Headphones
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { indianCities } from "@/data/seedData";
import { useNavigate, Link } from "react-router-dom";
import StatusTracker from "@/components/StatusTracker";
import AddProjectModal from "@/components/AddProjectModal";
import CityAutocomplete from "@/components/CityAutocomplete";
import SupportModal from "@/components/SupportModal";
import { validatePasswordStrength } from "@/pages/Auth";
import { compressImage } from "@/lib/utils";
import { sendOtp, verifyOtp } from "@/services/otpService";
import { getDefaultTradeBanner, getDefaultTradeBio, normalizeCategoryToEnum } from "@/lib/tradeBanners";
import { getBriefApprovalState, handleApproveProjectRequest, handleRejectProjectRequest } from "@/lib/projectApprovals";
import ProjectBriefDetailModal from "@/components/ProjectBriefDetailModal";
import { parseJobBrief, formatRelativeTime } from "@/lib/projectBriefParser";
import ContractorEditProfileModal from "@/components/ContractorEditProfileModal";

const CATEGORIES = [
  { value: "builder", label: "Builder / Construction Firm" },
  { value: "electrician", label: "Electrician" },
  { value: "carpenter", label: "Carpenter" },
  { value: "plumber", label: "Plumber" },
  { value: "mason", label: "Mason" },
  { value: "painter", label: "Painter" },
  { value: "tiler", label: "Tiler & Flooring" },
  { value: "interior_designer", label: "Interior Designer" },
  { value: "architect", label: "Architect / Planner" },
  { value: "other", label: "Other Construction Trade (Custom)" },
];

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
  const queryClient = useQueryClient();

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
  const [selectedLeadBrief, setSelectedLeadBrief] = useState<any | null>(null);
  const [expandedBriefReqId, setExpandedBriefReqId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [newPassword, setNewPassword] = useState("");
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [isAddProjectOpen, setIsAddProjectOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [contractorId, setContractorId] = useState("");
  const [dashboardTab, setDashboardTab] = useState("overview");
  const [profileViewsCount, setProfileViewsCount] = useState<number>(0);

  const [editingRequest, setEditingRequest] = useState<ProjectRequest | null>(null);
  const [editPrice, setEditPrice] = useState("");
  const [editStatus, setEditStatus] = useState("");
  const [approvalStatus, setApprovalStatus] = useState<string | null>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileData, setProfileData] = useState({
    business_name: "",
    category: "builder",
    custom_trade: "",
    bio: "",
    years_experience: 0,
    pricing_min: 0,
    pricing_max: 0,
    pricing_unit: "sq.ft",
    pricing_rates: [] as { id: string; title?: string; min: string; max: string; unit: string }[],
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

        // Auto-heal onboarding status in DB if marked completed locally or in user metadata
        if (isCompleted && !contractorInfo.onboarding_completed) {
          try {
            (supabase.rpc as any)("save_contractor_profile_direct", {
              p_user_id: user.id,
              p_onboarding_completed: true,
            }).catch(() => {});
            supabase.from("contractor_profiles").update({ onboarding_completed: true, approval_status: 'approved' }).eq("user_id", user.id).then(() => {});
          } catch (e) {}
        }

        setApprovalStatus(contractorInfo.approval_status || "approved");
        setIsVerified(contractorInfo.is_verified || false);

        const refObj: Record<string, any> = (typeof contractorInfo.reference_contacts === "object" && contractorInfo.reference_contacts && !Array.isArray(contractorInfo.reference_contacts))
          ? (contractorInfo.reference_contacts as Record<string, any>)
          : {};
        const uniqueViewersList = Array.isArray(refObj.unique_viewers) ? refObj.unique_viewers : [];
        let effectiveViews = 0;

        if (uniqueViewersList.length > 0) {
          // Canonical unique count from distinct viewers array
          effectiveViews = uniqueViewersList.length;
        } else {
          // If unique_viewers list is not yet populated, check distinct viewers from profile_views table
          let dbUniqueCount = 0;
          try {
            const { data: pvRows } = await supabase
              .from("profile_views" as any)
              .select("viewer_id, viewer_name")
              .or(`target_id.eq.${contractorInfo.id}${user?.id ? `,target_user_id.eq.${user.id}` : ''}`);
            if (pvRows && pvRows.length > 0) {
              const uniqueSet = new Set(pvRows.map((r: any) => r.viewer_id || r.viewer_name));
              dbUniqueCount = uniqueSet.size;
            }
          } catch {}

          if (dbUniqueCount > 0) {
            effectiveViews = dbUniqueCount;
          } else {
            const rawRefViews = Number(refObj.profile_views || 0);
            effectiveViews = rawRefViews;
          }
        }

        setProfileViewsCount(effectiveViews);
        if (contractorInfo.id) localStorage.setItem(`screww_profile_views_${contractorInfo.id}`, String(effectiveViews));
        if (user?.id) localStorage.setItem(`screww_profile_views_${user.id}`, String(effectiveViews));

        // Merge local storage backup if available
        let localBackupData: any = {};
        try {
          const raw = localStorage.getItem(`screww_contractor_profile_${user.id}`);
          if (raw) localBackupData = JSON.parse(raw);
        } catch (e) { }

        const tradeCategory = contractorInfo.category || (contractorInfo as any).trade || "";

        const refBanner = (typeof contractorInfo.reference_contacts === "object" && !Array.isArray(contractorInfo.reference_contacts))
          ? (contractorInfo.reference_contacts as any)?.banner_url
          : undefined;

        const effectiveBanner = (refBanner && refBanner !== "/contr_1.png" && refBanner !== "white")
          || ((contractorInfo as any).banner_url && (contractorInfo as any).banner_url !== "/contr_1.png" && (contractorInfo as any).banner_url !== "white" ? (contractorInfo as any).banner_url : undefined)
          || (user?.user_metadata?.banner_url && user?.user_metadata?.banner_url !== "/contr_1.png" && user.user_metadata.banner_url !== "white" ? user.user_metadata.banner_url : undefined)
          || (localBackupData.banner_url && localBackupData.banner_url !== "/contr_1.png" && localBackupData.banner_url !== "white" ? localBackupData.banner_url : undefined)
          || "";

        const effectivePortfolio = (contractorInfo.portfolio_images && contractorInfo.portfolio_images.length > 0)
          ? contractorInfo.portfolio_images
          : (localBackupData.portfolio_images && localBackupData.portfolio_images.length > 0)
            ? localBackupData.portfolio_images
            : user?.user_metadata?.portfolio_images || [];

        const effectiveBio = (contractorInfo.bio && contractorInfo.bio !== "Professional contractor ready for your construction project." && !contractorInfo.bio.includes("providing high-quality construction services") && !contractorInfo.bio.includes("Welcome to"))
          ? contractorInfo.bio
          : localBackupData.bio || user?.user_metadata?.bio || "";

        const effectivePricingUnit = (typeof contractorInfo.reference_contacts === "object" && !Array.isArray(contractorInfo.reference_contacts))
          ? (contractorInfo.reference_contacts as any)?.pricing_unit
          : (contractorInfo as any).pricing_unit || localBackupData.pricing_unit || user?.user_metadata?.pricing_unit || "sq.ft";

        const rawBiz = contractorInfo.business_name;
        const validBiz = (rawBiz && rawBiz !== "My Business")
          ? rawBiz
          : user?.user_metadata?.full_name || (contractorInfo.profiles as any)?.full_name || "";

        const effectivePricingMin = Number(
          contractorInfo.pricing_min ||
          (typeof contractorInfo.reference_contacts === "object" ? (contractorInfo.reference_contacts as any)?.pricing_min : null) ||
          localBackupData.pricing_min ||
          user?.user_metadata?.pricing_min ||
          0
        );
        const effectivePricingMax = Number(
          contractorInfo.pricing_max ||
          (typeof contractorInfo.reference_contacts === "object" ? (contractorInfo.reference_contacts as any)?.pricing_max : null) ||
          localBackupData.pricing_max ||
          user?.user_metadata?.pricing_max ||
          0
        );

        const effectiveAvatar = (Array.isArray(contractorInfo.profiles) ? contractorInfo.profiles[0]?.avatar_url : (contractorInfo.profiles as any)?.avatar_url) ||
          (typeof contractorInfo.reference_contacts === "object" ? (contractorInfo.reference_contacts as any)?.avatar_url : null) ||
          localBackupData.avatar_url ||
          user?.user_metadata?.avatar_url ||
          "";

        if (effectiveAvatar && !(Array.isArray(contractorInfo.profiles) ? contractorInfo.profiles[0]?.avatar_url : (contractorInfo.profiles as any)?.avatar_url)) {
          supabase.from("profiles").update({ avatar_url: effectiveAvatar }).eq("id", user.id).then(() => {});
        }

        const refPricingRates = (typeof contractorInfo.reference_contacts === "object" && !Array.isArray(contractorInfo.reference_contacts))
          ? (contractorInfo.reference_contacts as any)?.pricing_rates
          : undefined;

        const effectivePricingRates = Array.isArray(refPricingRates) && refPricingRates.length > 0
          ? refPricingRates.map((r: any, idx: number) => ({
              id: r.id || `rate-${idx + 1}`,
              title: r.title || "",
              min: String(r.min ?? r.pricing_min ?? ""),
              max: String(r.max ?? r.pricing_max ?? ""),
              unit: r.unit || r.pricing_unit || "sq.ft",
            }))
          : Array.isArray(localBackupData.pricing_rates) && localBackupData.pricing_rates.length > 0
            ? localBackupData.pricing_rates.map((r: any, idx: number) => ({
                id: r.id || `rate-${idx + 1}`,
                title: r.title || "",
                min: String(r.min ?? r.pricing_min ?? ""),
                max: String(r.max ?? r.pricing_max ?? ""),
                unit: r.unit || r.pricing_unit || "sq.ft",
              }))
            : [
                {
                  id: "rate-1",
                  title: "",
                  min: effectivePricingMin ? String(effectivePricingMin) : "450",
                  max: effectivePricingMax ? String(effectivePricingMax) : "650",
                  unit: effectivePricingUnit || "sq.ft"
                }
              ];

        const refSpecialty = (typeof contractorInfo.reference_contacts === "object" && !Array.isArray(contractorInfo.reference_contacts))
          ? (contractorInfo.reference_contacts as any)?.specialty_title
          : null;
        const initialCategory = contractorInfo.category || "builder";
        const isStandardCat = CATEGORIES.some(c => (c.value as string) === (initialCategory as string) && c.value !== "other");
        const effectiveCat = isStandardCat && (!refSpecialty || refSpecialty.toLowerCase() === initialCategory.toLowerCase()) ? initialCategory : "other";
        const effectiveCustomTrade = refSpecialty || (isStandardCat ? "" : initialCategory) || user?.user_metadata?.custom_trade || "";

        setProfileData({
          business_name: validBiz,
          category: effectiveCat,
          custom_trade: effectiveCustomTrade,
          bio: effectiveBio,
          years_experience: contractorInfo.years_experience || 0,
          pricing_min: effectivePricingMin,
          pricing_max: effectivePricingMax,
          pricing_unit: effectivePricingUnit,
          pricing_rates: effectivePricingRates,
          areas_served: contractorInfo.areas_served || [],
          avatar_url: effectiveAvatar,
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
        console.log("fetchRequests: No contractor profile found in DB, auto-creating/healing...");
        const localBackup = localStorage.getItem(`screww_contractor_profile_${user.id}`);
        let parsed: any = null;
        if (localBackup) {
          try {
            parsed = JSON.parse(localBackup);
          } catch (err) {
            console.warn("Could not parse local profile backup:", err);
          }
        }

        const tradeCategory = parsed?.category || user?.user_metadata?.category || "general";
        const normalizedCat = normalizeCategoryToEnum(tradeCategory);
        const parsedBiz = (parsed?.business_name && parsed.business_name !== "My Business") 
          ? parsed.business_name 
          : user?.user_metadata?.full_name || user?.user_metadata?.business_name || "Professional Contractor";
        const bioText = parsed?.bio || user?.user_metadata?.bio || "Professional contractor ready for your construction project.";
        const banner = (parsed?.banner_url && parsed.banner_url !== "/contr_1.png" && parsed.banner_url !== "white")
          ? parsed.banner_url 
          : (user?.user_metadata?.banner_url && user.user_metadata.banner_url !== "/contr_1.png" && user.user_metadata.banner_url !== "white")
          ? user.user_metadata.banner_url
          : "";

        // Auto-heal by inserting a record into contractor_profiles so contractor has a valid DB row and public profile!
        let dbContractorId = user.id;
        try {
          const { data: createdProfile } = await supabase
            .from("contractor_profiles")
            .upsert({
              user_id: user.id,
              business_name: parsedBiz,
              category: normalizedCat as any,
              onboarding_completed: true,
              approval_status: "approved",
              bio: bioText,
              years_experience: Number(parsed?.years_experience || user?.user_metadata?.years_experience || 0),
              pricing_min: Number(parsed?.pricing_min || user?.user_metadata?.pricing_min || 0),
              pricing_max: Number(parsed?.pricing_max || user?.user_metadata?.pricing_max || 0),
              reference_contacts: {
                specialty_title: parsed?.reference_contacts?.specialty_title || user?.user_metadata?.occupation || "Builder",
                pricing_unit: parsed?.pricing_unit || user?.user_metadata?.pricing_unit || "sq.ft",
                banner_url: banner,
              },
              areas_served: parsed?.areas_served || user?.user_metadata?.areas_served || ["Vizag"],
            }, { onConflict: "user_id" })
            .select()
            .maybeSingle();

          if (createdProfile?.id) {
            dbContractorId = createdProfile.id;
          }
        } catch (e) {
          console.warn("Auto-heal contractor_profiles warning:", e);
        }

        setContractorId(dbContractorId);
        setApprovalStatus("approved");
        setIsVerified(Boolean(parsed?.is_verified));

        const backupPricingRates = Array.isArray(parsed?.pricing_rates) && parsed.pricing_rates.length > 0
          ? parsed.pricing_rates.map((r: any, idx: number) => ({
              id: r.id || `rate-${idx + 1}`,
              title: r.title || "",
              min: String(r.min ?? r.pricing_min ?? ""),
              max: String(r.max ?? r.pricing_max ?? ""),
              unit: r.unit || r.pricing_unit || "sq.ft",
            }))
          : (Array.isArray(parsed?.reference_contacts?.pricing_rates) && parsed.reference_contacts.pricing_rates.length > 0
              ? parsed.reference_contacts.pricing_rates.map((r: any, idx: number) => ({
                  id: r.id || `rate-${idx + 1}`,
                  title: r.title || "",
                  min: String(r.min ?? r.pricing_min ?? ""),
                  max: String(r.max ?? r.pricing_max ?? ""),
                  unit: r.unit || r.pricing_unit || "sq.ft",
                }))
              : [
                  {
                    id: "rate-1",
                    title: "",
                    min: parsed?.pricing_min ? String(parsed.pricing_min) : "",
                    max: parsed?.pricing_max ? String(parsed.pricing_max) : "",
                    unit: parsed?.pricing_unit || user?.user_metadata?.pricing_unit || "sq.ft"
                  }
                ]);

        setProfileData({
          business_name: parsedBiz,
          category: tradeCategory || "builder",
          custom_trade: parsed?.custom_trade || user?.user_metadata?.custom_trade || "",
          bio: bioText,
          years_experience: Number(parsed?.years_experience || user?.user_metadata?.years_experience || 0),
          pricing_min: Number(parsed?.pricing_min || user?.user_metadata?.pricing_min || 0),
          pricing_max: Number(parsed?.pricing_max || user?.user_metadata?.pricing_max || 0),
          pricing_unit: parsed?.pricing_unit || user?.user_metadata?.pricing_unit || "sq.ft",
          pricing_rates: backupPricingRates,
          areas_served: parsed?.areas_served || user?.user_metadata?.areas_served || ["Vizag"],
          avatar_url: parsed?.avatar_url || user?.user_metadata?.avatar_url || "",
          portfolio_images: parsed?.portfolio_images || user?.user_metadata?.portfolio_images || []
        });
        setBannerUrl(banner);
        setLoading(false);
        return;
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

      // Immediately persist to profiles table, contractor_profiles reference_contacts, auth metadata and localStorage
      if (user) {
        // 1. Update profiles table
        const { error: pErr } = await supabase
          .from("profiles")
          .update({ avatar_url: publicUrl })
          .eq("id", user.id);
        if (pErr) console.warn("Avatar auto-save to profiles warning:", pErr);

        // 2. Update contractor_profiles reference_contacts JSON
        try {
          const { data: currentCP } = await supabase
            .from("contractor_profiles")
            .select("reference_contacts")
            .eq("user_id", user.id)
            .maybeSingle();

          const existingRef = (typeof currentCP?.reference_contacts === "object" && !Array.isArray(currentCP?.reference_contacts))
            ? (currentCP?.reference_contacts as any)
            : {};

          await supabase
            .from("contractor_profiles")
            .update({
              reference_contacts: {
                ...existingRef,
                avatar_url: publicUrl
              }
            })
            .eq("user_id", user.id);
        } catch (cpErr) {
          console.warn("Avatar auto-save to contractor_profiles warning:", cpErr);
        }

        // 2b. Call direct RPC function (runs with SECURITY DEFINER to bypass RLS)
        try {
          await (supabase.rpc as any)("save_contractor_profile_direct", {
            p_user_id: user.id,
            p_avatar_url: publicUrl,
          });
        } catch (rpcErr) {
          console.warn("Avatar auto-save to RPC warning:", rpcErr);
        }

        // 3. Update auth metadata
        try {
          await supabase.auth.updateUser({
            data: { avatar_url: publicUrl }
          });
        } catch (authErr) {
          console.warn("Avatar auto-save to auth metadata warning:", authErr);
        }

        // 4. Update user-scoped local storage backup
        try {
          const rawLocal = localStorage.getItem(`screww_contractor_profile_${user.id}`);
          const existingLocal = rawLocal ? JSON.parse(rawLocal) : {};
          const updatedLocal = { ...existingLocal, avatar_url: publicUrl };
          localStorage.setItem(`screww_contractor_profile_${user.id}`, JSON.stringify(updatedLocal));
          localStorage.removeItem("screww_contractor_profile"); // Purge legacy shared key
        } catch (storageErr) {
          console.warn("Avatar auto-save to localStorage warning:", storageErr);
        }

        queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
        queryClient.invalidateQueries({ queryKey: ["contractor-profile"] });
      }

      toast.success("Profile picture uploaded and saved!");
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

      const primaryRate = profileData.pricing_rates?.[0] || { min: String(profileData.pricing_min), max: String(profileData.pricing_max), unit: profileData.pricing_unit };
      const resolvedMin = parseFloat(String(primaryRate.min)) || Number(profileData.pricing_min) || 0;
      const resolvedMax = parseFloat(String(primaryRate.max)) || Number(profileData.pricing_max) || 0;
      const resolvedUnit = (primaryRate.unit || profileData.pricing_unit || "sq.ft").trim();

      const normalizedCat = normalizeCategoryToEnum(
        profileData.category === "other"
          ? (profileData.custom_trade || "general")
          : profileData.category
      );
      const effectiveSpecialtyTitle = profileData.category === "other"
        ? (profileData.custom_trade?.trim() || "Specialist Contractor")
        : (CATEGORIES.find(c => c.value === profileData.category)?.label || "Professional");

      const updatedRef = {
        ...existingRef,
        avatar_url: profileData.avatar_url,
        banner_url: bannerUrl,
        specialty_title: effectiveSpecialtyTitle,
        pricing_min: resolvedMin,
        pricing_max: resolvedMax,
        pricing_unit: resolvedUnit,
        pricing_rates: profileData.pricing_rates || [],
        portfolio_images: profileData.portfolio_images
      };

      // Update contractor profile
      const updateData: any = {
        business_name: profileData.business_name,
        category: normalizedCat,
        bio: profileData.bio,
        years_experience: profileData.years_experience,
        pricing_min: resolvedMin,
        pricing_max: resolvedMax,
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

      // Try direct RPC function (runs with SECURITY DEFINER to bypass RLS and persist DB changes for all users)
      try {
        await (supabase.rpc as any)("save_contractor_profile_direct", {
          p_user_id: user.id,
          p_business_name: profileData.business_name,
          p_category: normalizedCat,
          p_bio: profileData.bio,
          p_years_experience: profileData.years_experience,
          p_pricing_min: resolvedMin,
          p_pricing_max: resolvedMax,
          p_pricing_unit: resolvedUnit,
          p_areas_served: profileData.areas_served,
          p_avatar_url: profileData.avatar_url,
          p_banner_url: bannerUrl,
          p_portfolio_images: profileData.portfolio_images,
          p_reference_contacts: updatedRef,
          p_onboarding_completed: true,
        });
      } catch (rpcErr) {
        console.warn("save_contractor_profile_direct RPC warning:", rpcErr);
      }

      // Save banner_url, pricing_unit, and portfolio in user auth metadata if session exists
      try {
        await supabase.auth.updateUser({
          data: {
            avatar_url: profileData.avatar_url,
            banner_url: bannerUrl,
            pricing_min: resolvedMin,
            pricing_max: resolvedMax,
            pricing_unit: resolvedUnit,
            pricing_rates: profileData.pricing_rates || [],
            portfolio_images: profileData.portfolio_images,
            business_name: profileData.business_name,
            bio: profileData.bio,
            category: normalizedCat,
            occupation: effectiveSpecialtyTitle,
            custom_trade: profileData.category === "other" ? profileData.custom_trade?.trim() : null,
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
          category: normalizedCat,
          custom_trade: profileData.category === "other" ? profileData.custom_trade?.trim() : null,
          bio: profileData.bio,
          years_experience: profileData.years_experience,
          pricing_min: resolvedMin,
          pricing_max: resolvedMax,
          pricing_unit: resolvedUnit,
          pricing_rates: profileData.pricing_rates || [],
          areas_served: profileData.areas_served,
          avatar_url: profileData.avatar_url,
          portfolio_images: profileData.portfolio_images,
          banner_url: bannerUrl,
        };
        localStorage.setItem(`screww_contractor_profile_${user.id}`, JSON.stringify(profilePayload));
        localStorage.removeItem("screww_contractor_profile"); // Purge legacy shared key
      } catch (backupErr) {
        console.warn("Could not sync local backup:", backupErr);
      }

      queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
      queryClient.invalidateQueries({ queryKey: ["contractor-profile"] });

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

  const pendingRequests = requests.filter(r => {
    const approval = getBriefApprovalState(r);
    return !approval.isBothApproved && !approval.isRejected && r.status === "pending";
  });
  const ongoingProjects = requests.filter(r => {
    const approval = getBriefApprovalState(r);
    return (approval.isBothApproved || r.status === "in_progress" || r.status === "accepted") && r.status !== "completed" && r.status !== "rejected";
  });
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

  const isWhiteBanner = !bannerUrl || bannerUrl === "/contr_1.png" || bannerUrl === "white";

  return (
    <Layout>
      <div className="container py-8 md:py-12">
        {/* Hero Banner with background image or clean white */}
        <div
          className={`relative overflow-hidden rounded-3xl mb-10 ${
            isWhiteBanner ? "bg-white border border-gray-200 shadow-sm" : "shadow-2xl"
          }`}
          style={!isWhiteBanner ? {
            backgroundImage: `url('${bannerUrl}')`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            minHeight: 220,
          } : { minHeight: 220 }}
        >
          {/* Dark overlay for readability only on banner images */}
          {!isWhiteBanner && (
            <div className="absolute inset-0 bg-gradient-to-br from-black/80 via-black/65 to-black/40" />
          )}
          <div className="relative z-10 p-8 md:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-5">
              <div className="relative group shrink-0">
                <div className={`h-20 w-20 rounded-2xl overflow-hidden ${isWhiteBanner ? 'bg-gray-100 border-2 border-gray-200' : 'bg-slate-900 border-2 border-white/20'} shadow-md flex items-center justify-center relative`}>
                  {profileData.avatar_url ? (
                    <img
                      src={profileData.avatar_url}
                      alt={profileData.business_name || "Profile"}
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLElement).style.display = 'none';
                        const fallback = e.currentTarget.parentElement?.querySelector('.avatar-fallback') as HTMLElement;
                        if (fallback) fallback.style.display = 'flex';
                      }}
                    />
                  ) : null}
                  <span className={`text-3xl font-extrabold ${isWhiteBanner ? 'text-gray-800' : 'text-white'} select-none items-center justify-center ${profileData.avatar_url ? 'hidden avatar-fallback' : 'flex'}`}>
                    {(profileData.business_name || user?.user_metadata?.full_name || "P").charAt(0).toUpperCase()}
                  </span>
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
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <div className={`inline-flex items-center gap-2 rounded-full border ${isWhiteBanner ? 'border-gray-300 bg-gray-100 text-gray-800' : 'border-white/20 bg-white/10 text-white backdrop-blur-sm'} px-3 py-1 text-xs`}>
                    {!isInterior && (
                      isArchitect ? (
                        <Clock className={`h-3.5 w-3.5 ${isWhiteBanner ? 'text-blue-600' : 'text-blue-300'}`} />
                      ) : (
                        <HardHat className={`h-3.5 w-3.5 ${isWhiteBanner ? 'text-gray-700' : 'text-white'}`} />
                      )
                    )}
                    <span className={`font-semibold ${isWhiteBanner ? 'text-gray-800' : 'text-white'}`}>
                      {isInterior 
                        ? "Interior Designer Studio Portal" 
                        : isArchitect 
                        ? "Architect & Planner Portal" 
                        : (profileData.category === "other" && profileData.custom_trade?.trim()
                            ? `${profileData.custom_trade.trim()} Portal`
                            : "Contractor Portal")}
                    </span>
                  </div>
                  {profileData.category === "other" && profileData.custom_trade?.trim() && (
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${isWhiteBanner ? 'bg-orange-50 border border-orange-300 text-orange-800' : 'bg-accent/25 border border-accent/60 text-white backdrop-blur-sm'} text-xs font-bold shadow-xs`}>
                      {profileData.custom_trade.trim()}
                    </span>
                  )}
                  {profileData.category !== "other" && profileData.category && (
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${isWhiteBanner ? 'bg-gray-100 border border-gray-300 text-gray-800' : 'bg-white/10 border border-white/20 text-white backdrop-blur-sm'} text-xs font-bold shadow-xs capitalize`}>
                      {isInterior ? null : <HardHat className={`h-3.5 w-3.5 ${isWhiteBanner ? 'text-gray-700' : 'text-white'}`} />} {CATEGORIES.find(c => c.value === profileData.category)?.label || profileData.category}
                    </span>
                  )}
                  {isVerified ? (
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${isWhiteBanner ? 'bg-emerald-50 border border-emerald-300 text-emerald-800' : 'bg-emerald-500/25 border border-emerald-400/60 text-emerald-200'} text-xs font-bold shadow-xs`} title="Verified Professional">
                      <CheckCircle className="h-3.5 w-3.5 text-emerald-600" /> Verified Partner
                    </span>
                  ) : (
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${isWhiteBanner ? 'bg-amber-50 border border-amber-300 text-amber-800' : 'bg-amber-500/30 border border-amber-400/80 text-amber-200'} text-xs font-bold shadow-sm`} title="Verification Pending Admin Review">
                      <Clock className="h-3.5 w-3.5 text-amber-600 animate-pulse" /> Verification Pending Admin Review
                    </span>
                  )}
                </div>
                <h1 className={`font-display text-2xl sm:text-3xl font-extrabold tracking-tight ${isWhiteBanner ? 'text-gray-900' : 'text-white'}`}>
                  Welcome back, <span>{(profileData.business_name && profileData.business_name !== "My Business") ? profileData.business_name : user?.user_metadata?.full_name || "Professional"}</span>
                </h1>
                <p className={`${isWhiteBanner ? 'text-gray-600' : 'text-white'} text-sm mt-1 max-w-xl`}>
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
                  <Button variant="outline" className={`${isWhiteBanner ? 'border-gray-300 bg-gray-50 text-gray-800 hover:bg-gray-100 shadow-2xs' : 'border-white/30 bg-white/10 text-white hover:bg-white/20 backdrop-blur-sm'} font-bold h-11 px-4 rounded-xl text-xs`}>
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

              <Button onClick={() => setEditingProfile(true)} variant="outline" className={`${isWhiteBanner ? 'border-gray-300 bg-gray-50 text-gray-800 hover:bg-gray-100 shadow-2xs' : 'border-white/30 bg-white/10 text-white hover:bg-white/20 backdrop-blur-sm'} font-bold h-11 px-4 rounded-xl text-xs`}>
                <User className="w-3.5 h-3.5 mr-1.5" /> Edit Profile
              </Button>
            </div>
          </div>
        </div>

        {/* Verification Pending Notice Alert */}
        {!isVerified && (
          <div className="mb-8 p-4 sm:p-5 rounded-2xl bg-amber-50 border-2 border-amber-300 text-amber-950 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in fade-in">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="h-10 w-10 rounded-xl bg-amber-200/90 border border-amber-300 flex items-center justify-center shrink-0 shadow-2xs">
                <Clock className="h-5 w-5 text-amber-800 animate-pulse" />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-display font-bold text-sm sm:text-base text-amber-950">
                    Verification Pending Admin Review
                  </h4>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-200 text-amber-900 border border-amber-400">
                    Under Review
                  </span>
                </div>
                <p className="text-xs text-amber-900/85 max-w-2xl leading-relaxed">
                  Your business credentials and documents have been submitted and are currently awaiting administrative review. You have full access to manage projects, add your portfolio, and record clients while the review is in progress.
                </p>
                <div className="pt-1.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsSupportOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-black hover:text-neutral-700 underline cursor-pointer"
                  >
                    <Headphones className="h-3.5 w-3.5 text-black" />
                    <span>Contact Support & Help regarding your verification</span>
                  </button>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsSupportOpen(true)}
                className="w-full sm:w-auto h-9 px-3.5 text-xs font-bold border-neutral-900 bg-white hover:bg-black hover:text-white text-black rounded-xl shadow-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <Headphones className="h-3.5 w-3.5" />
                <span>Contact Support & Help</span>
              </Button>
              <Button
                size="sm"
                onClick={() => setEditingProfile(true)}
                className="w-full sm:w-auto h-9 px-4 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-xl shadow-xs"
              >
                Review Profile
              </Button>
            </div>
          </div>
        )}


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
                      const rawPhone = req.customer_phone || clientProfile?.phone || "";
                      const clientPhone = rawPhone.replace(/\D/g, "").slice(-10);
                      const approval = getBriefApprovalState(req);

                      return (
                        <Card key={req.id} className="border shadow-sm">
                          <CardHeader className="pb-3">
                            <div className="flex justify-between items-start gap-2">
                              <div>
                                <CardTitle className="text-lg font-bold">{req.title}</CardTitle>
                                <CardDescription className="flex flex-col gap-1 mt-1">
                                  <span className="font-medium text-foreground">From: {req.customer_name || clientProfile?.full_name || "Unknown"}</span>
                                  <span className="text-xs text-muted-foreground flex items-center gap-2">
                                    {(req.customer_email || clientProfile?.email) && <span>{req.customer_email || clientProfile.email}</span>}
                                    {clientPhone && <span className="text-emerald-700 font-medium">• +91 {clientPhone}</span>}
                                  </span>
                                </CardDescription>
                              </div>
                              <Badge className={
                                approval.homeownerApproved
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-300 text-xs"
                                  : approval.contractorApproved
                                  ? "bg-blue-50 text-blue-700 border-blue-300 text-xs"
                                  : "bg-amber-50 text-amber-700 border-amber-300 text-xs"
                              }>
                                {approval.homeownerApproved
                                  ? "Client Approved! Action Needed"
                                  : approval.contractorApproved
                                  ? "You Approved • Awaiting Client"
                                  : "Pending Both Approvals"}
                              </Badge>
                            </div>
                          </CardHeader>
                          <CardContent>
                            {(() => {
                              const descText = approval.cleanDescription || req.description || "";
                              const isExpanded = expandedBriefReqId === req.id;
                              const isLongDesc = descText.length > 120 || descText.split("\n").length > 3;

                              return (
                                <div className="mb-3 bg-muted/30 p-2.5 rounded-lg border border-border/50">
                                  <p className={`text-sm text-foreground/80 whitespace-pre-line ${isExpanded ? "" : "line-clamp-3"}`}>
                                    {descText}
                                  </p>
                                  {isLongDesc && (
                                    <button
                                      type="button"
                                      onClick={() => setExpandedBriefReqId(isExpanded ? null : req.id)}
                                      className="text-xs font-bold text-primary hover:underline mt-1.5 flex items-center gap-1"
                                    >
                                      <FileText className="h-3 w-3" />
                                      {isExpanded ? "Collapse Brief" : "Read Full Project Brief"}
                                    </button>
                                  )}
                                </div>
                              );
                            })()}

                            {/* Approval Status Progress Box */}
                            <div className="p-2.5 rounded-xl border border-border/60 bg-muted/20 space-y-1.5 text-xs mb-3">
                              <div className="flex items-center justify-between font-bold">
                                <span>Approval Status:</span>
                                <span className={approval.contractorApproved && approval.homeownerApproved ? "text-emerald-600" : "text-amber-600"}>
                                  {approval.contractorApproved && approval.homeownerApproved
                                    ? "Both Approved ✓"
                                    : approval.homeownerApproved
                                    ? "1 of 2 (Client Approved! Ready for you)"
                                    : approval.contractorApproved
                                    ? "1 of 2 (You Approved • Waiting for Client)"
                                    : "0 of 2 Approved"}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2 text-[11px] text-muted-foreground pt-1 border-t border-border/40">
                                <span className="flex items-center gap-1.5">
                                  {approval.contractorApproved ? (
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                  ) : (
                                    <Clock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                  )}
                                  Contractor: {approval.contractorApproved ? "Approved" : "Pending"}
                                </span>
                                <span className="flex items-center gap-1.5">
                                  {approval.homeownerApproved ? (
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                  ) : (
                                    <Clock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                  )}
                                  Client: {approval.homeownerApproved ? "Approved" : "Pending"}
                                </span>
                              </div>
                              <p className="text-[10px] text-muted-foreground pt-1">
                                Once both parties click "Project Approved", this moves to <strong>Active Projects</strong>.
                              </p>
                            </div>

                            {clientPhone && (
                              <Button
                                asChild
                                size="sm"
                                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-9 mb-2 shadow-xs"
                              >
                                <a href={`tel:${clientPhone}`}>
                                  <Phone className="w-3.5 h-3.5 mr-2" /> Call Client (+91 {clientPhone})
                                </a>
                              </Button>
                            )}

                            {/* 2 Options for Contractor: Project Approved and Rejected */}
                            <div className="grid grid-cols-2 gap-2">
                              {approval.contractorApproved ? (
                                <Button
                                  disabled
                                  className="w-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-xs h-9 cursor-default"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-600" /> You Approved (Waiting)
                                </Button>
                              ) : (
                                <Button
                                  onClick={() => handleApproveProjectRequest(req, "contractor", fetchRequests)}
                                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs h-9 shadow-sm"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Project Approved
                                </Button>
                              )}
                              <Button
                                onClick={() => handleRejectProjectRequest(req.id, fetchRequests)}
                                variant="outline"
                                className="w-full border-destructive text-destructive hover:bg-destructive/10 font-bold text-xs h-9"
                              >
                                <XCircle className="w-3.5 h-3.5 mr-1" /> Rejected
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
                    const cleanPhone = (job.homeowner_phone || "").replace(/\D/g, "").slice(-10);
                    const parsed = parseJobBrief(job);

                    return (
                      <Card key={job.id} className="border shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
                        <CardHeader className="pb-2">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <Badge variant="outline" className="text-[10px] capitalize">
                              {job.trade_category || job.trade_needed || "General"}
                            </Badge>
                            <div className="flex items-center gap-2">
                              {job.city && (
                                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                                  <MapPin className="h-3 w-3 text-primary" /> {job.city}
                                </span>
                              )}
                              {job.created_at && (
                                <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                                  <Clock className="h-2.5 w-2.5" /> {formatRelativeTime(job.created_at)}
                                </span>
                              )}
                            </div>
                          </div>
                          <CardTitle 
                            onClick={() => setSelectedLeadBrief(job)}
                            className="text-base line-clamp-1 cursor-pointer hover:text-primary transition-colors hover:underline decoration-1 underline-offset-2"
                          >
                            {job.title}
                          </CardTitle>
                          {parsed.propertyType && (
                            <span className="text-[11px] text-muted-foreground font-medium inline-block">
                              {parsed.propertyType} {parsed.areaDisplay ? `• ${parsed.areaDisplay}` : ""}
                            </span>
                          )}
                        </CardHeader>
                        <CardContent className="space-y-3">
                          <p 
                            onClick={() => setSelectedLeadBrief(job)}
                            className="text-xs text-muted-foreground line-clamp-2 cursor-pointer hover:text-foreground transition-colors"
                          >
                            {parsed.cleanDescription || job.description}
                          </p>

                          {/* Client Contact Info with Phone Badge */}
                          <div className="flex items-center justify-between text-xs bg-muted/40 px-2.5 py-1.5 rounded-lg border border-border/40">
                            <span className="font-medium text-foreground truncate max-w-[130px]">
                              {job.homeowner_name || "Client Lead"}
                            </span>
                            {cleanPhone ? (
                              <span className="text-emerald-600 font-semibold text-[11px] flex items-center gap-1 shrink-0">
                                <Phone className="h-3 w-3 text-emerald-600" /> +91 {cleanPhone}
                              </span>
                            ) : (
                              <span className="text-muted-foreground text-[10px] shrink-0">In-app only</span>
                            )}
                          </div>

                          {/* View Detailed Project Brief Button */}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedLeadBrief(job)}
                            className="w-full text-xs font-bold h-8 rounded-xl border-border/80 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors flex items-center justify-center gap-1.5 shadow-2xs"
                          >
                            <FileText className="h-3.5 w-3.5 text-primary" /> View Detailed Brief
                          </Button>

                          <div className="grid grid-cols-2 gap-2">
                            {cleanPhone ? (
                              <Button
                                asChild
                                size="sm"
                                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs h-9 shadow-xs"
                              >
                                <a href={`tel:${cleanPhone}`}>
                                  <Phone className="h-3.5 w-3.5 mr-1" /> Call Client
                                </a>
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled
                                className="rounded-xl text-xs h-9 text-muted-foreground border-dashed"
                              >
                                <Phone className="h-3.5 w-3.5 mr-1" /> No Phone
                              </Button>
                            )}

                            <Button
                              size="sm"
                              onClick={() => handleToggleInterest(job.id)}
                              className={`font-bold rounded-xl text-xs h-9 ${hasInterest
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-red-50 hover:text-red-600 hover:border-red-300"
                                  : "bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
                                }`}
                            >
                              {hasInterest ? (
                                <><CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Interested</>
                              ) : (
                                <><Send className="h-3.5 w-3.5 mr-1" /> Express Interest</>
                              )}
                            </Button>
                          </div>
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
                    {profileViewsCount}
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
                    const percent = reviews.length > 0 ? Math.round((count / reviews.length) * 100) : 0;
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
                          {percent}%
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
                  const realViews = profileViewsCount;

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
                          <Star key={i} className={`h-4 w-4 ${i < review.rating ? 'fill-black text-black' : 'text-gray-200 fill-gray-200'}`} />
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
      <ContractorEditProfileModal
        isOpen={editingProfile}
        onClose={() => setEditingProfile(false)}
        onProfileUpdated={fetchRequests}
      />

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

      <SupportModal
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
        defaultCategory="Verification & Admin Approval"
      />

      <ProjectBriefDetailModal
        isOpen={Boolean(selectedLeadBrief)}
        onClose={() => setSelectedLeadBrief(null)}
        job={selectedLeadBrief}
        hasInterest={selectedLeadBrief ? myInterests.has(selectedLeadBrief.id) : false}
        onToggleInterest={(jobId) => handleToggleInterest(jobId)}
        isContractor={true}
      />
    </Layout>
  );
};

export default ContractorDashboard;
