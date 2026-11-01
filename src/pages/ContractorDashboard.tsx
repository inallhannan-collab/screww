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
  BarChart3, Activity, PieChart, Users, ThumbsUp, Calendar, Camera, LogOut, RefreshCw, Phone, Mail, Trash2, Headphones,
  Home, Inbox, ChevronRight, AlertTriangle, Search, MoreVertical, Briefcase, ChevronDown, Edit3, Check
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem
} from "@/components/ui/dropdown-menu";
import ScrewwIcon from "@/components/ScrewwIcon";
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
import { isGenericContractorName, sanitizeContractorName } from "@/lib/contractorUtils";
import { sendOtp, verifyOtp } from "@/services/otpService";
import { getDefaultTradeBanner, getDefaultTradeBio, normalizeCategoryToEnum } from "@/lib/tradeBanners";
import {
  getBriefApprovalState,
  handleApproveProjectRequest,
  handleRejectProjectRequest,
  getProjectCompletionState,
  handleRequestProjectCompletion
} from "@/lib/projectApprovals";
import { createNotification } from "@/services/notificationService";
import ProjectBriefDetailModal from "@/components/ProjectBriefDetailModal";
import { parseJobBrief, formatRelativeTime, getProjectVisibility } from "@/lib/projectBriefParser";
import ContractorEditProfileModal from "@/components/ContractorEditProfileModal";
import ProjectExperienceTimeline from "@/components/ProjectExperienceTimeline";
import ProjectExperienceModal from "@/components/ProjectExperienceModal";
import {
  ProjectExperience,
  fetchContractorProjects,
  PROJECT_EXPERIENCE_UPDATED_EVENT,
  PROJECT_TYPES,
} from "@/services/contractorExperienceService";
import { deleteStorageFileByUrl } from "@/lib/storageCleanup";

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
  start_date?: string | null;
  end_date?: string | null;
  city?: string | null;
  timeline?: string | null;
  customer_name?: string;
  customer_phone?: string;
  customer_email?: string;
  profiles?: {
    full_name: string | null;
    phone: string | null;
    email: string | null;
  };
  [key: string]: any;
}


export function parseProjectRequestDetails(req: any) {
  if (!req) return null;

  const rawDesc = String(req.description || "");
  const title = String(req.title || "Project Request").replace(/<!--[\s\S]*?-->/g, "").trim();

  // 1. Extract embedded JSON metadata if present
  let meta: any = null;
  const metaMatch = rawDesc.match(/<!--\s*BRIEF_META:\s*({[\s\S]*?})\s*-->/);
  if (metaMatch) {
    try {
      meta = JSON.parse(metaMatch[1]);
    } catch (e) {
      console.warn("Failed to parse embedded brief meta", e);
    }
  }

  // 2. Strip all HTML comments, internal tags, and approval markers
  let cleanDesc = rawDesc
    .replace(/\[APPROVED_BY_CONTRACTOR\]/g, "")
    .replace(/\[APPROVED_BY_HOMEOWNER\]/g, "")
    .replace(/\[COMPLETION_REQUESTED:[^\]]*\]/g, "")
    .replace(/\[COMPLETION_CONFIRMED:[^\]]*\]/g, "")
    .replace(/\[CONCERN_RAISED:[^\]]*\]/g, "")
    .replace(/\[AUTO_CONFIRMED\]/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();

  // 3. Extract Work/Project Type
  let projectType = meta?.projectType || meta?.propertyType;
  if (!projectType) {
    const typeMatch = cleanDesc.match(/(?:- Type|Type|Project Type|Trade):\s*([^\n•]+)/i);
    if (typeMatch) projectType = typeMatch[1].trim();
  }
  if (!projectType && req.trade_needed) {
    projectType = req.trade_needed;
  }
  if (!projectType) {
    const cleanedTitle = title.replace(/\s*(?:Brief|Quote Request for)\s*/gi, "").trim();
    if (cleanedTitle && cleanedTitle !== title) projectType = cleanedTitle;
  }
  if (!projectType) projectType = "General Work";

  // 4. Extract Budget
  let budget = meta?.budgetRange || (req.price_estimate ? `₹${Number(req.price_estimate).toLocaleString('en-IN')}` : null) || req.budget_range;
  if (!budget) {
    const budgetMatch = cleanDesc.match(/(?:- Rough Budget|Rough Budget|Estimated Budget|Budget):\s*([^\n•]+)/i);
    if (budgetMatch) budget = budgetMatch[1].trim();
  }
  if (!budget) budget = "Quote Discussion";

  // 5. Extract Timeline
  let timeline = meta?.startDate || req.timeline || req.urgency;
  if (!timeline) {
    const timeMatch = cleanDesc.match(/(?:- Timeline|Timeline|Timeline:):\s*([^\n•]+)/i);
    if (timeMatch) timeline = timeMatch[1].trim();
  }
  if (!timeline) timeline = "Flexible";

  // 6. Extract Location / City / Pincode
  let location = meta?.fullAddress || (meta?.pincode ? `PIN: ${meta.pincode}` : null);
  if (!location) {
    const pinMatch = cleanDesc.match(/(?:- Location Pincode|Location Pincode|PIN|Pincode|City):\s*([^\n•]+)/i);
    if (pinMatch) location = pinMatch[1].trim();
  }
  if (!location && req.city) {
    location = req.city;
  }
  if (!location) location = "Site location on inquiry";

  // 7. Extract Property Type / Area / Layout if available
  let propertySpecs: string[] = [];
  if (meta?.propertyType && meta.propertyType !== projectType) propertySpecs.push(meta.propertyType);
  if (meta?.totalArea) propertySpecs.push(`${meta.totalArea} ${meta.areaUnit || 'Sq Ft'}`);
  if (meta?.bedrooms) propertySpecs.push(`${meta.bedrooms} BHK`);
  if (meta?.floors) propertySpecs.push(`${meta.floors} Floors`);
  const propertyDetails = propertySpecs.length > 0 ? propertySpecs.join(" • ") : null;

  // 8. Extract Notes / Detailed Scope of Work
  let notes = "";
  const notesMatch = cleanDesc.match(/(?:- Notes|Notes|Scope):\s*([\s\S]*)/i);
  if (notesMatch && notesMatch[1].trim()) {
    notes = notesMatch[1].trim();
  } else {
    const lines = cleanDesc.split("\n");
    const remainingLines = lines.filter(line => {
      const trimmed = line.trim();
      if (!trimmed) return false;
      if (/^PROJECT BRIEF/i.test(trimmed)) return false;
      if (/^Accepted Contractor Proposal/i.test(trimmed)) return false;
      if (/^Trade:[^\n]*/i.test(trimmed)) return false;
      if (/^Budget:[^\n]*/i.test(trimmed)) return false;
      if (/^City:[^\n]*/i.test(trimmed)) return false;
      if (/^Scope:/i.test(trimmed)) return false;
      if (/^(?:•|-)\s*(?:Type|Project Type|Rough Budget|Estimated Budget|Timeline|Location Pincode|Site Location|PIN|Contact Email|Visibility)/i.test(trimmed)) return false;
      if (/^General quote request for/i.test(trimmed)) return false;
      return true;
    });
    notes = remainingLines.join("\n").trim();
  }

  // Strip any lingering visibility lines from existing saved records
  if (notes) {
    notes = notes
      .replace(/^[•\-]?\s*Visibility:[^\n]*\n?/gim, "")
      .replace(/\n[•\-]?\s*Visibility:[^\n]*/gim, "")
      .trim();
  }

  if (!notes || notes.length < 3) {
    if (/quote request/i.test(title) || /quote request/i.test(rawDesc)) {
      notes = "Direct quote and consultation request submitted by the homeowner for your profile. Please review the project specifications above and connect with the homeowner directly via call or chat.";
    } else {
      notes = "Homeowner submitted this inquiry with the specifications listed above. Please contact the client directly to discuss site visit and project scope.";
    }
  }

  // Clean title for display
  const cleanTitle = title
    .replace(/\[.*?\]/g, "")
    .replace(/<!--.*?-->/g, "")
    .trim();

  // 9. Client profile details
  const clientProfile = Array.isArray(req.profiles) ? req.profiles[0] : req.profiles;
  const rawPhone = req.customer_phone || clientProfile?.phone || "";
  const clientPhone = rawPhone.replace(/\D/g, "").slice(-10);
  const rawEmail = req.customer_email || clientProfile?.email || "";
  const isSyntheticEmail = Boolean(rawEmail && rawEmail.toLowerCase().endsWith("@screww.in"));
  const clientEmail = !isSyntheticEmail ? rawEmail : "";
  const customerName = req.customer_name || clientProfile?.full_name || "Homeowner";

  return {
    cleanTitle,
    projectType,
    budget,
    timeline,
    location,
    propertyDetails,
    notes,
    customerName,
    clientPhone,
    clientEmail,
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
  const [expressedInterestsList, setExpressedInterestsList] = useState<any[]>([]);
  const [interestFilter, setInterestFilter] = useState<"all" | "review" | "contact" | "closed">("all");
  const [selectedLeadBrief, setSelectedLeadBrief] = useState<any | null>(null);
  const [selectedInquiry, setSelectedInquiry] = useState<any | null>(null);
  const [selectedActiveProject, setSelectedActiveProject] = useState<any | null>(null);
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
  const [cancellationReason, setCancellationReason] = useState("");
  const [isCancellingProject, setIsCancellingProject] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [approvalStatus, setApprovalStatus] = useState<string | null>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [projectExperiences, setProjectExperiences] = useState<ProjectExperience[]>([]);
  const [isExperienceModalOpen, setIsExperienceModalOpen] = useState(false);
  const [editingExperience, setEditingExperience] = useState<Partial<ProjectExperience> | null>(null);
  const [contractorDbId, setContractorDbId] = useState<string>("");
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
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);

  // Contractor Current Work Availability Status (Available vs Busy)
  const [availabilityStatus, setAvailabilityStatus] = useState<"available" | "busy">(() => {
    if (typeof window !== "undefined") {
      const savedUser = user?.id ? localStorage.getItem(`screww_contractor_availability_${user.id}`) : null;
      if (savedUser === "busy" || savedUser === "available") return savedUser;
      if (user?.user_metadata?.availability_status === "busy" || user?.user_metadata?.availability_status === "available") {
        return user.user_metadata.availability_status;
      }
    }
    return "available";
  });
  const [isUpdatingAvailability, setIsUpdatingAvailability] = useState(false);

  // Close avatar popup on Escape key
  useEffect(() => {
    if (!isAvatarModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsAvatarModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isAvatarModalOpen]);

  useEffect(() => {
    if (user?.id) {
      fetchRequests();
    }
  }, [user?.id]);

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
        const isCompleted = contractorInfo.onboarding_completed === true;

        if (!isCompleted) {
          localStorage.setItem(`screww_onboarding_completed_${user.id}`, "false");
          navigate("/onboarding", { replace: true });
          return;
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

        // Sync contractor current work availability status (local status takes precedence over stale fetch)
        const localStatus = user?.id ? localStorage.getItem(`screww_contractor_availability_${user.id}`) : null;
        const refStatus = typeof contractorInfo.reference_contacts === "object" && !Array.isArray(contractorInfo.reference_contacts)
          ? (contractorInfo.reference_contacts as any)?.availability_status
          : null;
        const resolvedAvailability =
          (localStatus === "available" || localStatus === "busy")
            ? localStatus
            : (refStatus === "available" || refStatus === "busy")
            ? refStatus
            : user?.user_metadata?.availability_status === "busy"
            ? "busy"
            : "available";

        setAvailabilityStatus(resolvedAvailability as "available" | "busy");
        if (user?.id) localStorage.setItem(`screww_contractor_availability_${user.id}`, resolvedAvailability);
        if (contractorInfo.id) localStorage.setItem(`screww_contractor_availability_${contractorInfo.id}`, resolvedAvailability);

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

        const effectiveBio = (contractorInfo.bio && contractorInfo.bio.trim() && contractorInfo.bio !== "Professional contractor ready for your construction project." && !contractorInfo.bio.includes("providing high-quality construction services") && !contractorInfo.bio.includes("Welcome to"))
          ? contractorInfo.bio.trim()
          : "";

        const effectivePricingUnit = (typeof contractorInfo.reference_contacts === "object" && !Array.isArray(contractorInfo.reference_contacts))
          ? (contractorInfo.reference_contacts as any)?.pricing_unit
          : (contractorInfo as any).pricing_unit || "sq.ft";

        const rawBiz = contractorInfo.business_name;
        const profileFullName = (contractorInfo.profiles as any)?.full_name?.trim() || user?.user_metadata?.full_name?.trim();
        const localBiz = localBackupData?.business_name?.trim() || localBackupData?.full_name?.trim();
        const refBiz = (typeof contractorInfo.reference_contacts === "object" && !Array.isArray(contractorInfo.reference_contacts))
          ? (contractorInfo.reference_contacts as any)?.business_name || (contractorInfo.reference_contacts as any)?.full_name
          : null;

        const validBiz = sanitizeContractorName([
          !isGenericContractorName(rawBiz) ? rawBiz : null,
          profileFullName,
          localBiz,
          refBiz,
          rawBiz,
        ], "Contractor");

        const effectivePricingMin = Number(
          contractorInfo.pricing_min ||
          (typeof contractorInfo.reference_contacts === "object" ? (contractorInfo.reference_contacts as any)?.pricing_min : null) ||
          0
        );
        const effectivePricingMax = Number(
          contractorInfo.pricing_max ||
          (typeof contractorInfo.reference_contacts === "object" ? (contractorInfo.reference_contacts as any)?.pricing_max : null) ||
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
          : effectivePricingMin > 0
            ? [
                {
                  id: "rate-1",
                  title: "",
                  min: String(effectivePricingMin),
                  max: effectivePricingMax > effectivePricingMin ? String(effectivePricingMax) : "",
                  unit: effectivePricingUnit || "sq.ft"
                }
              ]
            : [];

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
          setNearbyJobs(jobsRes.data.filter((j: any) => getProjectVisibility(j) !== "private"));
        }

        if (interestsRes.data) {
          setMyInterests(new Set(interestsRes.data.map((d: any) => d.job_id)));
        }

        setContractorDbId(contractorInfo.id);
        loadExperiences(contractorInfo.id, contractorInfo.user_id);
      } else {
        // No contractor profile found in DB -> Must complete onboarding first!
        localStorage.setItem(`screww_onboarding_completed_${user.id}`, "false");
        setLoading(false);
        navigate("/onboarding", { replace: true });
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

  const loadExperiences = async (cid?: string, altCid?: string) => {
    const target = cid || contractorDbId || user?.id;
    const secondary = altCid || user?.id;
    if (!target && !secondary) return;
    try {
      const list = await fetchContractorProjects(target || "", true, secondary || undefined);
      setProjectExperiences(list);
    } catch (err) {
      console.warn("Could not load project experiences in dashboard:", err);
    }
  };

  const findExistingExperienceForCompleted = (req: any): ProjectExperience | undefined => {
    if (!req || !projectExperiences || projectExperiences.length === 0) return undefined;
    const reqDetails = parseProjectRequestDetails(req);
    const title = (reqDetails?.cleanTitle || req.title || "").trim().toLowerCase();
    return projectExperiences.find((exp) => {
      const expTitle = (exp.project_title || "").trim().toLowerCase();
      return expTitle === title || (title.length > 5 && expTitle.includes(title));
    });
  };

  const handleAddCompletedToExperience = (req: any) => {
    const existing = findExistingExperienceForCompleted(req);
    if (existing) {
      setEditingExperience(existing);
      setIsExperienceModalOpen(true);
      toast.info(`"${existing.project_title}" is already in your experience timeline. You can edit it now.`);
      return;
    }

    const reqDetails = parseProjectRequestDetails(req);
    const title = (reqDetails?.cleanTitle || req.title || "Completed Project").trim();

    // Match trade/type
    const rawTrade = (reqDetails?.projectType || req.trade_needed || "").toLowerCase();
    let matchedType: string = "Residential Construction";
    for (const t of PROJECT_TYPES) {
      if (t.toLowerCase() === rawTrade || rawTrade.includes(t.toLowerCase()) || t.toLowerCase().includes(rawTrade)) {
        matchedType = t;
        break;
      }
    }
    if (matchedType === "Residential Construction" && rawTrade) {
      if (rawTrade.includes("renovat")) matchedType = "Home Renovation";
      else if (rawTrade.includes("interior")) matchedType = "Interior Design";
      else if (rawTrade.includes("kitchen")) matchedType = "Modular Kitchen & Wardrobe";
      else if (rawTrade.includes("paint")) matchedType = "Painting & Waterproofing";
      else if (rawTrade.includes("plumb")) matchedType = "Plumbing & Sanitation";
      else if (rawTrade.includes("electr")) matchedType = "Electrical Work";
      else if (rawTrade.includes("carpent")) matchedType = "Carpentry & Woodwork";
      else if (rawTrade.includes("commercial")) matchedType = "Commercial Construction";
    }

    const cDate = req.created_at ? new Date(req.created_at) : new Date();
    const uDate = req.updated_at ? new Date(req.updated_at) : new Date();

    let budgetNum: number | null = null;
    const rawBudget = req.price_estimate || req.price_quote || reqDetails?.budget;
    if (rawBudget) {
      const digits = String(rawBudget).replace(/[^\d.]/g, "");
      if (digits) budgetNum = parseFloat(digits);
    }

    const clientName = reqDetails?.customerName && reqDetails.customerName !== "Homeowner" ? reqDetails.customerName : "";
    const clientPhone = reqDetails?.clientPhone || "";
    const location = reqDetails?.location && !reqDetails.location.includes("Site location") ? reqDetails.location : (req.city || "");
    const description = reqDetails?.notes || req.description || "";

    const isOngoing = req.status !== "completed";

    setEditingExperience({
      contractor_id: contractorDbId || user?.id || "",
      project_title: title,
      project_type: matchedType,
      description: description,
      start_month: cDate.getMonth() + 1,
      start_year: cDate.getFullYear(),
      end_month: uDate.getMonth() + 1,
      end_year: uDate.getFullYear(),
      is_ongoing: isOngoing,
      client_name: clientName,
      client_phone: clientPhone,
      project_location: location,
      project_budget: budgetNum,
      project_images: [],
    });
    setIsExperienceModalOpen(true);
    toast.success(
      isOngoing
        ? `Imported "${title}" into Project Experience as currently active. Review and click Save.`
        : `Imported details from "${title}" into Project Experience. Review and click Save.`
    );
  };

  useEffect(() => {
    const handleExpUpdated = () => {
      loadExperiences();
    };
    window.addEventListener(PROJECT_EXPERIENCE_UPDATED_EVENT, handleExpUpdated);
    window.addEventListener("storage", handleExpUpdated);
    return () => {
      window.removeEventListener(PROJECT_EXPERIENCE_UPDATED_EVENT, handleExpUpdated);
      window.removeEventListener("storage", handleExpUpdated);
    };
  }, [contractorDbId, user?.id]);

  const handleUpdateAvailability = async (newStatus: "available" | "busy") => {
    // 1. Immediate optimistic UI state update
    setAvailabilityStatus(newStatus);

    // 2. Synchronously write to localStorage under all relevant keys
    if (user?.id) {
      localStorage.setItem(`screww_contractor_availability_${user.id}`, newStatus);
      try {
        const rawLocal = localStorage.getItem(`screww_contractor_profile_${user.id}`);
        if (rawLocal) {
          const parsed = JSON.parse(rawLocal);
          const currentRef = typeof parsed.reference_contacts === "object" && parsed.reference_contacts ? parsed.reference_contacts : {};
          currentRef.availability_status = newStatus;
          parsed.reference_contacts = currentRef;
          parsed.availability_status = newStatus;
          localStorage.setItem(`screww_contractor_profile_${user.id}`, JSON.stringify(parsed));
        }
      } catch (e) {}
    }

    let activeContractorId = contractorId;
    if (activeContractorId) {
      localStorage.setItem(`screww_contractor_availability_${activeContractorId}`, newStatus);
    }

    // 3. Dispatch instant live events across tabs & components
    window.dispatchEvent(
      new CustomEvent("screww:availability_updated", {
        detail: { contractorId: activeContractorId, userId: user?.id, status: newStatus },
      })
    );
    window.dispatchEvent(new Event("storage"));

    setIsUpdatingAvailability(true);
    try {
      // 4. Resolve contractorId from DB if not yet in state
      if (!activeContractorId && user?.id) {
        const { data: cRow } = await supabase
          .from("contractor_profiles")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle();
        if (cRow?.id) {
          activeContractorId = cRow.id;
          setContractorId(cRow.id);
          localStorage.setItem(`screww_contractor_availability_${cRow.id}`, newStatus);
        }
      }

      // 5. Update contractor_profiles database record (by id OR user_id)
      if (user?.id) {
        const query = supabase.from("contractor_profiles").select("reference_contacts");
        const { data: cur } = activeContractorId
          ? await query.eq("id", activeContractorId).maybeSingle()
          : await query.eq("user_id", user.id).maybeSingle();

        const existingRef =
          typeof cur?.reference_contacts === "object" && cur?.reference_contacts && !Array.isArray(cur?.reference_contacts)
            ? { ...cur.reference_contacts }
            : {};

        existingRef.availability_status = newStatus;

        const updatePayload: any = {
          reference_contacts: existingRef,
          updated_at: new Date().toISOString(),
        };

        if (activeContractorId) {
          await supabase.from("contractor_profiles").update(updatePayload).eq("id", activeContractorId);
        } else {
          await supabase.from("contractor_profiles").update(updatePayload).eq("user_id", user.id);
        }
      }

      // 6. Update auth user metadata
      await supabase.auth.updateUser({
        data: { availability_status: newStatus },
      });

      // 7. Refresh global contractor query cache so directory reflects the new status
      queryClient.invalidateQueries({ queryKey: ["contractors-list"] });

      toast.success(
        newStatus === "available"
          ? "Status updated: Available 🟢 (Homeowners now see you are available)"
          : "Status updated: Busy / In Project 🟡 (Homeowners now see you are busy)"
      );
    } catch (err) {
      console.warn("Could not sync availability status to database:", err);
    } finally {
      setIsUpdatingAvailability(false);
    }
  };

  const handleToggleInterest = async (jobId: string, jobObj?: any) => {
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
    setCancellationReason("");
    setIsCancellingProject(false);
  };

  const handleCancelOrDeleteProject = async () => {
    if (!editingRequest) return;
    const reason = cancellationReason.trim();
    if (!reason) {
      toast.error("Please provide a reason for cancelling / removing this project");
      return;
    }

    setIsSubmitting(true);
    try {
      const prevDesc = editingRequest.description || "";
      const cancelTag = `\n\n[CANCELLED_BY_CONTRACTOR: ${reason} (on ${new Date().toLocaleDateString("en-IN")})]`;
      const updatedDescription = `${prevDesc}${cancelTag}`.trim();

      const { error } = await supabase
        .from("project_requests")
        .update({
          status: "rejected",
          description: updatedDescription,
        })
        .eq("id", editingRequest.id);

      if (error) {
        toast.error(error.message || "Failed to cancel project");
      } else {
        // Notify homeowner of contractor cancellation with specific reason
        if (editingRequest.homeowner_id) {
          try {
            const projectTitle = editingRequest.title || "Project";
            createNotification({
              userId: editingRequest.homeowner_id,
              type: "project_status_update",
              title: `Project Cancelled by Contractor: "${projectTitle}"`,
              message: `Contractor cancelled the project "${projectTitle}". Reason: "${reason}".`,
              link: "/homeowner-dashboard",
              data: {
                requestId: editingRequest.id,
                projectTitle,
                status: "rejected",
                cancellationReason: reason,
                cancelledBy: "contractor",
              },
            }).catch(console.warn);
          } catch (notifErr) {
            console.warn("Could not dispatch cancellation notification to homeowner:", notifErr);
          }
        }

        toast.success(`Project "${editingRequest.title}" cancelled and removed from active list`);
        setEditingRequest(null);
        setCancellationReason("");
        setIsCancellingProject(false);
        fetchRequests();
      }
    } catch (err: any) {
      toast.error(err.message || "Error cancelling project");
    } finally {
      setIsSubmitting(false);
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

      // Notify homeowner when contractor updates quote / proposes price estimate
      if (editingRequest.homeowner_id) {
        try {
          const projectTitle = editingRequest.title || "Project";
          const quoteText = editPrice ? `₹${parseFloat(editPrice).toLocaleString()}` : "updated estimate";
          createNotification({
            userId: editingRequest.homeowner_id,
            type: "project_status_update",
            title: "Your Decision Needed: Contractor Updated Proposal",
            message: `Contractor submitted ${quoteText} for '${projectTitle}'. Please review and approve or decline.`,
            link: "/homeowner-dashboard?tab=approvals",
            data: { requestId: editingRequest.id, projectTitle, status: editStatus },
          }).catch(console.warn);
        } catch (notifErr) {
          console.warn("Could not dispatch edit update notification:", notifErr);
        }
      }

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

    const previousAvatarUrl = profileData.avatar_url;

    try {
      setIsUploadingAvatar(true);
      const publicUrl = await uploadFile(file, "avatar");
      setProfileData(prev => ({ ...prev, avatar_url: publicUrl }));

      // Immediately persist to profiles table, contractor_profiles reference_contacts, auth metadata and localStorage
      if (user) {
        // Automatically delete previous DP from storage
        if (previousAvatarUrl && previousAvatarUrl !== publicUrl) {
          await deleteStorageFileByUrl(previousAvatarUrl);
        }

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

        try {
          const customUser = localStorage.getItem("screww_custom_user");
          if (customUser) {
            const parsed = JSON.parse(customUser);
            if (!parsed.user_metadata) parsed.user_metadata = {};
            parsed.user_metadata.avatar_url = publicUrl;
            parsed.avatar_url = publicUrl;
            localStorage.setItem("screww_custom_user", JSON.stringify(parsed));
          }
        } catch {}

        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("screww:avatar_updated", { detail: { avatar_url: publicUrl } }));
        }

        queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
        queryClient.invalidateQueries({ queryKey: ["contractor-profile"] });
      }

      toast.success("Profile picture updated and saved!");
    } catch (error: any) {
      console.error("Avatar upload error:", error);
      toast.error("Failed to upload avatar: " + error.message);
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = "";
    }
  };

  const handleRemoveAvatar = async () => {
    const previousAvatarUrl = profileData.avatar_url;
    if (!previousAvatarUrl) return;

    try {
      setIsUploadingAvatar(true);

      // 1. Remove previous DP from Supabase storage
      await deleteStorageFileByUrl(previousAvatarUrl);

      // 2. Clear state
      setProfileData(prev => ({ ...prev, avatar_url: "" }));

      // 3. Clear database (set avatar_url to null)
      if (user) {
        await supabase
          .from("profiles")
          .update({ avatar_url: null })
          .eq("id", user.id);

        try {
          const { data: currentCP } = await supabase
            .from("contractor_profiles")
            .select("reference_contacts")
            .eq("user_id", user.id)
            .maybeSingle();

          if (currentCP?.reference_contacts && typeof currentCP.reference_contacts === "object") {
            const updatedRef = { ...(currentCP.reference_contacts as any) };
            delete updatedRef.avatar_url;
            await supabase
              .from("contractor_profiles")
              .update({ reference_contacts: updatedRef })
              .eq("user_id", user.id);
          }
        } catch (cpErr) {
          console.warn("Avatar removal in reference_contacts warning:", cpErr);
        }

        try {
          await (supabase.rpc as any)("save_contractor_profile_direct", {
            p_user_id: user.id,
            p_avatar_url: null,
          });
        } catch {}

        try {
          await supabase.auth.updateUser({
            data: { avatar_url: null }
          });
        } catch {}

        try {
          const rawLocal = localStorage.getItem(`screww_contractor_profile_${user.id}`);
          if (rawLocal) {
            const existingLocal = JSON.parse(rawLocal);
            delete existingLocal.avatar_url;
            localStorage.setItem(`screww_contractor_profile_${user.id}`, JSON.stringify(existingLocal));
          }
          const customUser = localStorage.getItem("screww_custom_user");
          if (customUser) {
            const parsed = JSON.parse(customUser);
            if (parsed.user_metadata) delete parsed.user_metadata.avatar_url;
            delete parsed.avatar_url;
            localStorage.setItem("screww_custom_user", JSON.stringify(parsed));
          }
        } catch {}

        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("screww:avatar_updated", { detail: { avatar_url: null } }));
        }

        queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
        queryClient.invalidateQueries({ queryKey: ["contractor-profile"] });
      }

      toast.success("Profile photo removed from database and storage!");
    } catch (error: any) {
      console.error("Avatar remove error:", error);
      toast.error("Failed to remove avatar: " + error.message);
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const previousBannerUrl = bannerUrl;

    try {
      setIsUploadingBanner(true);
      const publicUrl = await uploadFile(file, "banner");

      if (previousBannerUrl && previousBannerUrl !== publicUrl && !previousBannerUrl.startsWith("/")) {
        await deleteStorageFileByUrl(previousBannerUrl);
      }

      setBannerUrl(publicUrl);
      toast.success("Cover banner uploaded!");
    } catch (error: any) {
      console.error("Banner upload error:", error);
      toast.error("Failed to upload banner: " + error.message);
    } finally {
      setIsUploadingBanner(false);
      e.target.value = "";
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
      e.target.value = "";
    }
  };

  const handleReplacePortfolioImage = async (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const oldUrl = profileData.portfolio_images[index];

    try {
      setIsUploadingPortfolio(true);
      const publicUrl = await uploadFile(file, "portfolio");

      if (oldUrl && oldUrl !== publicUrl) {
        await deleteStorageFileByUrl(oldUrl);
      }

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
      e.target.value = "";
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

  const contractorName =
    profileData.business_name && profileData.business_name !== "My Business"
      ? profileData.business_name
      : user?.user_metadata?.full_name || "Contractor";

  return (
    <Layout>
      <div className="min-h-screen bg-slate-50/70 pb-8 sm:pb-12">
        <Tabs value={dashboardTab} onValueChange={setDashboardTab} className="space-y-0">

          {/* 1. Constant Sticky Profile & Navigation Tabs Header Bar (Pins below Navbar during scroll) */}
          <div className="sticky top-16 z-30 bg-white/95 backdrop-blur-md border-b border-gray-200/80 shadow-xs">
            <div className="container max-w-6xl mx-auto px-4 sm:px-6 py-3 sm:py-3.5">
              <div className="flex items-center justify-between gap-3.5 sm:gap-4 flex-wrap sm:flex-nowrap">
                
                {/* Profile Identity: Avatar, Name, Trade & Rating */}
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  {/* Circular Avatar Strictly Constrained */}
                  <div
                    className="relative shrink-0 rounded-full group"
                    style={{ width: 54, height: 54, minWidth: 54, minHeight: 54, maxWidth: 54, maxHeight: 54 }}
                  >
                    <div
                      className="w-full h-full rounded-full border-2 border-gray-200 bg-slate-900 text-white font-extrabold text-lg flex items-center justify-center overflow-hidden select-none shadow-xs cursor-pointer hover:ring-2 hover:ring-black/20 hover:scale-[1.03] transition-all"
                      style={{ width: 54, height: 54 }}
                      onClick={() => setIsAvatarModalOpen(true)}
                      title="Click to view full photo"
                    >
                      {profileData.avatar_url ? (
                        <img
                          src={profileData.avatar_url}
                          alt={contractorName}
                          className="w-full h-full object-cover rounded-full block"
                          style={{ width: 54, height: 54, minWidth: 54, minHeight: 54, maxWidth: 54, maxHeight: 54, objectFit: 'cover' }}
                          onError={(e) => {
                            (e.currentTarget as HTMLElement).style.display = 'none';
                            const fallback = e.currentTarget.parentElement?.querySelector('.avatar-fallback') as HTMLElement;
                            if (fallback) fallback.style.display = 'flex';
                          }}
                        />
                      ) : null}
                      <span className={`avatar-fallback ${profileData.avatar_url ? 'hidden' : 'flex'}`}>
                        {contractorName.charAt(0).toUpperCase()}
                      </span>
                    </div>

                    {/* Camera upload badge */}
                    <label
                      className="absolute -bottom-0.5 -right-0.5 rounded-full bg-black text-white border-2 border-white flex items-center justify-center cursor-pointer shadow-xs hover:scale-110 transition-transform z-10"
                      title="Upload profile photo"
                      style={{ width: 20, height: 20 }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Camera className="h-2.5 w-2.5" />
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {/* Name & Subtitle */}
                  <div className="min-w-0 flex-1 flex flex-col justify-center">
                    <h1 className="text-lg sm:text-2xl font-bold text-gray-950 tracking-tight truncate leading-tight">
                      {contractorName}
                    </h1>

                    <p className="text-xs sm:text-sm text-gray-500 font-medium flex items-center gap-2 mt-1 truncate">
                      <span className="text-gray-900 font-semibold">
                        {averageRating !== "New" ? `${averageRating} Rating` : "New"}
                      </span>
                      <span className="text-gray-300">•</span>
                      <span>{completedProjects.length} completed</span>
                      {profileData.areas_served?.[0] && (
                        <>
                          <span className="text-gray-300">•</span>
                          <span className="truncate max-w-[160px] text-gray-600">
                            {profileData.areas_served[0]}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {/* Live Current Work Availability Status Switcher */}
                <div className="flex items-center gap-2 shrink-0 ml-auto">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        disabled={isUpdatingAvailability}
                        className={`inline-flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all shadow-2xs hover:shadow-xs active:scale-95 cursor-pointer select-none ${
                          availabilityStatus === "busy"
                            ? "bg-amber-50 hover:bg-amber-100/80 text-amber-900 border-amber-300"
                            : "bg-emerald-50 hover:bg-emerald-100/80 text-emerald-900 border-emerald-300"
                        }`}
                        title="Click to toggle your live status shown to homeowners"
                      >
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            availabilityStatus === "busy" ? "bg-amber-500 animate-pulse" : "bg-emerald-500 animate-pulse"
                          }`}
                        />
                        <span className="hidden xs:inline text-gray-500 font-medium">Status:</span>
                        <span className="font-extrabold whitespace-nowrap">
                          {availabilityStatus === "busy" ? "Busy (In Project)" : "Available"}
                        </span>
                        <ChevronDown className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-60 p-1.5 bg-white border border-gray-200 shadow-xl rounded-xl">
                      <div className="px-2.5 py-1.5 text-[11px] font-semibold text-gray-500 uppercase tracking-wider border-b border-gray-100 mb-1">
                        Homeowner Visibility Status
                      </div>
                      <DropdownMenuItem
                        onSelect={() => handleUpdateAvailability("available")}
                        onClick={() => handleUpdateAvailability("available")}
                        className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer text-xs font-semibold ${
                          availabilityStatus === "available" ? "bg-emerald-50 text-emerald-900 font-bold" : "text-gray-700 hover:bg-gray-100"
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                        <div className="flex flex-col">
                          <span className="font-bold">Available 🟢</span>
                          <span className="text-[10px] text-gray-500 font-normal">Ready to accept new project invites</span>
                        </div>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => handleUpdateAvailability("busy")}
                        onClick={() => handleUpdateAvailability("busy")}
                        className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer text-xs font-semibold ${
                          availabilityStatus === "busy" ? "bg-amber-50 text-amber-900 font-bold" : "text-gray-700 hover:bg-gray-100"
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                        <div className="flex flex-col">
                          <span className="font-bold">Busy (In Project) 🟡</span>
                          <span className="text-[10px] text-gray-500 font-normal">Currently occupied with active sites</span>
                        </div>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <Button
                    type="button"
                    onClick={() => setEditingProfile(true)}
                    className="h-8 sm:h-9 px-3 sm:px-4 rounded-full bg-[#0a0a0a] hover:bg-black text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs hover:shadow-xs cursor-pointer active:scale-95 transition-all"
                    title="Edit profile details & past project timeline"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Profile</span>
                  </Button>
                </div>
              </div>

              {/* Constant Sticky Navigation Tabs Box (Overview, Projects, Metrics & Leads, Reviews) */}
              <TabsList className="grid w-full grid-cols-2 md:grid-cols-4 p-1.5 mt-2.5 sm:mt-3 bg-gray-100/90 rounded-xl border border-gray-200/80 h-auto gap-1 sm:gap-1.5">
                <TabsTrigger
                  value="overview"
                  className="rounded-lg py-2.5 px-3 font-semibold text-xs sm:text-sm data-[state=active]:bg-black data-[state=active]:text-white data-[state=active]:shadow-xs transition-all"
                >
                  <span>Overview</span>
                  {pendingRequests.length > 0 && (
                    <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] bg-white text-black font-extrabold shadow-2xs">
                      {pendingRequests.length}
                    </span>
                  )}
                </TabsTrigger>

                <TabsTrigger
                  value="projects"
                  className="rounded-lg py-2.5 px-3 font-semibold text-xs sm:text-sm data-[state=active]:bg-black data-[state=active]:text-white data-[state=active]:shadow-xs transition-all"
                >
                  <span>Projects ({ongoingProjects.length})</span>
                </TabsTrigger>

                <TabsTrigger
                  value="metrics"
                  className="rounded-lg py-2.5 px-3 font-semibold text-xs sm:text-sm data-[state=active]:bg-black data-[state=active]:text-white data-[state=active]:shadow-xs transition-all"
                >
                  <span>Metrics & Leads</span>
                </TabsTrigger>

                <TabsTrigger
                  value="reviews"
                  className="rounded-lg py-2.5 px-3 font-semibold text-xs sm:text-sm data-[state=active]:bg-black data-[state=active]:text-white data-[state=active]:shadow-xs transition-all"
                >
                  <span>Reviews ({reviews.length})</span>
                </TabsTrigger>
              </TabsList>

            </div>
          </div>

          {/* 2. Scrollable Dashboard Content Container */}
          <div className="container max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-6 pb-6 sm:pb-8 space-y-6 sm:space-y-8">

            {/* Platform Pricing Note Bar */}
            <div className="flex items-center gap-2.5 sm:gap-3 px-4 py-2.5 sm:py-3 rounded-xl bg-neutral-100 border border-neutral-200/90 shadow-2xs">
              <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-black text-white shrink-0">
                Note
              </span>
              <p className="text-xs sm:text-sm font-medium text-neutral-800">
                You don't have to pay anything to use SCREWW at this stage.
              </p>
            </div>

            {/* TAB 1: OVERVIEW */}
            <TabsContent value="overview" className="space-y-6 sm:space-y-8 mt-0">
              {/* Live Current Work Availability Status Card */}
              <div className="bg-white rounded-2xl border border-gray-200/90 shadow-xs p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                      Current Work Availability
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        availabilityStatus === "busy"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-emerald-100 text-emerald-900"
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${availabilityStatus === "busy" ? "bg-amber-500" : "bg-emerald-500 animate-pulse"}`} />
                      {availabilityStatus === "busy" ? "Busy (In Project)" : "Available"}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-gray-950">
                    {availabilityStatus === "busy" ? "You're currently marked as Busy" : "You're currently marked as Available"}
                  </h3>
                  <p className="text-xs sm:text-sm text-gray-500 max-w-xl leading-relaxed">
                    Homeowners see your status on the contractor search directory and your public profile. Keep this updated to let clients know if you can accept new projects immediately.
                  </p>
                </div>

                <div className="flex items-center gap-2.5 sm:shrink-0">
                  <button
                    type="button"
                    onClick={() => handleUpdateAvailability("available")}
                    disabled={isUpdatingAvailability}
                    className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition-all cursor-pointer ${
                      availabilityStatus === "available"
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-200"
                        : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-white shrink-0" />
                    <span>Available</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleUpdateAvailability("busy")}
                    disabled={isUpdatingAvailability}
                    className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition-all cursor-pointer ${
                      availabilityStatus === "busy"
                        ? "bg-amber-600 text-white border-amber-600 shadow-sm ring-2 ring-amber-200"
                        : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-white shrink-0" />
                    <span>Busy (In Project)</span>
                  </button>
                </div>
              </div>

              {/* Past Projects & Experience Timeline Management Card */}
              <div className="bg-white rounded-2xl border border-gray-200/90 shadow-xs p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-black text-white flex items-center justify-center shrink-0 shadow-2xs">
                      <Briefcase className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base sm:text-lg font-bold text-gray-950 tracking-tight">
                          Past Projects & Experience Timeline
                        </h3>
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-neutral-100 text-neutral-800 border border-neutral-200">
                          {projectExperiences.length} {projectExperiences.length === 1 ? "Project" : "Projects"}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Showcase your previous client builds and renovation milestones on your public profile.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setEditingExperience(null);
                        setIsExperienceModalOpen(true);
                      }}
                      className="bg-black hover:bg-neutral-800 text-white font-bold text-xs h-9 px-3.5 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Project</span>
                    </Button>
                  </div>
                </div>

                <ProjectExperienceTimeline
                  projects={projectExperiences}
                  contractorId={contractorDbId || user?.id || ""}
                  contractorName={contractorName}
                  isOwner={true}
                  onAddProject={() => {
                    setEditingExperience(null);
                    setIsExperienceModalOpen(true);
                  }}
                  onEditProject={(proj) => {
                    setEditingExperience(proj);
                    setIsExperienceModalOpen(true);
                  }}
                  onProjectsUpdated={loadExperiences}
                />
              </div>

              <div className="grid lg:grid-cols-12 gap-6 lg:gap-8 items-start">

                {/* Left Column (7 cols): Incoming Project Requests */}
                <div className="lg:col-span-7 space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-lg sm:text-xl font-bold text-gray-950 tracking-tight">
                      Client Invites & Quotes
                    </h2>
                    {pendingRequests.length > 0 && (
                      <span className="text-xs font-bold text-white bg-black px-3 py-1 rounded-full shadow-xs shrink-0">
                        {pendingRequests.length} Pending
                      </span>
                    )}
                  </div>

                  {pendingRequests.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-gray-200/90 shadow-xs p-8 sm:p-12 flex flex-col items-center justify-center text-center">
                      <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 mb-3.5">
                        <Inbox className="h-7 w-7" />
                      </div>
                      <h3 className="text-base font-bold text-gray-900">No New Invites Right Now</h3>
                      <p className="text-xs sm:text-sm text-gray-500 max-w-sm mt-1.5 leading-relaxed">
                        When homeowners send quote requests or invites, their titles will appear right here. Click on a title to open its full details.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {pendingRequests.map((req) => (
                        <div
                          key={req.id}
                          onClick={() => setSelectedInquiry(req)}
                          className="w-full bg-white rounded-xl border border-gray-200/90 shadow-2xs hover:border-black hover:shadow-xs p-4 sm:p-5 flex items-center justify-between gap-4 transition-all group cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-2.5 h-2.5 rounded-full bg-black shrink-0" />
                            <h3 className="text-base font-bold text-gray-950 group-hover:text-black group-hover:underline truncate">
                              {req.title}
                            </h3>
                          </div>
                          <div className="flex items-center gap-1.5 text-gray-400 group-hover:text-black shrink-0 transition-colors">
                            <span className="text-xs font-semibold text-gray-500 hidden sm:inline">View Details</span>
                            <ChevronRight className="h-4 w-4" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right Column (5 cols): Active Projects Snapshot */}
                <div className="lg:col-span-5 space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-lg sm:text-xl font-bold text-gray-950 tracking-tight">
                      Active Projects
                    </h2>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDashboardTab("projects")}
                      className="text-xs sm:text-sm font-semibold h-9 px-3 rounded-xl border-gray-200 hover:bg-gray-100 shrink-0"
                    >
                      View All ({ongoingProjects.length})
                    </Button>
                  </div>

                  {ongoingProjects.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-gray-200/90 shadow-xs p-7 sm:p-10 flex flex-col items-center justify-center text-center">
                      <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 mb-3">
                        <ScrewwIcon className="h-6 w-6" />
                      </div>
                      <h3 className="text-base font-bold text-gray-900">No Ongoing Projects</h3>
                      <p className="text-xs sm:text-sm text-gray-500 max-w-xs mt-1.5 mb-4 leading-relaxed">
                        Accepted customer inquiries and your active site work will be tracked here.
                      </p>
                      <Button
                        size="sm"
                        onClick={() => setIsAddProjectOpen(true)}
                        className="bg-black hover:bg-neutral-800 text-white font-semibold text-xs sm:text-sm h-9 sm:h-10 px-4 rounded-xl shadow-xs"
                      >
                        <PlusCircle className="h-4 w-4 mr-1.5" /> Log New Project
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {ongoingProjects.slice(0, 5).map((req) => (
                        <div
                          key={req.id}
                          onClick={() => setSelectedActiveProject(req)}
                          className="w-full bg-white rounded-xl border border-gray-200/90 shadow-2xs hover:border-black hover:shadow-xs p-4 sm:p-5 flex items-center justify-between gap-4 transition-all group cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-2.5 h-2.5 rounded-full bg-black shrink-0" />
                            <h3 className="text-base font-bold text-gray-950 group-hover:text-black group-hover:underline truncate">
                              {req.title}
                            </h3>
                          </div>
                          <div className="flex items-center gap-1.5 text-gray-400 group-hover:text-black shrink-0 transition-colors">
                            <span className="text-xs font-semibold text-gray-500 hidden sm:inline">View Details</span>
                            <ChevronRight className="h-4 w-4" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Section 2: Nearby Live Projects (Browse All Leads Option) */}
              <div className="pt-6 sm:pt-8 border-t border-gray-200/80">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Bell className="h-5 w-5 text-gray-700 shrink-0" />
                    <h2 className="text-lg sm:text-xl font-bold text-gray-950 tracking-tight truncate">
                      Nearby Live Projects
                    </h2>
                  </div>
                  <Link to="/projects" className="shrink-0">
                    <Button
                      variant="outline"
                      className="text-xs sm:text-sm font-semibold h-9 sm:h-10 px-4 rounded-xl border-gray-200 hover:bg-black hover:text-white hover:border-black transition-all text-gray-800 shadow-2xs"
                    >
                      Browse All Leads ({nearbyJobs.length}) <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  </Link>
                </div>
              </div>
            </TabsContent>

            {/* TAB 2: ACTIVE & COMPLETED PROJECTS */}
            <TabsContent value="projects" className="space-y-8 sm:space-y-10 mt-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-lg sm:text-xl font-bold text-gray-950 tracking-tight">
                  Projects Showcase & Work Tracking
                </h2>
                <Button
                  onClick={() => setIsAddProjectOpen(true)}
                  className="w-full sm:w-auto h-9 sm:h-10 px-4 rounded-xl bg-black hover:bg-neutral-800 text-white font-semibold text-xs sm:text-sm shadow-xs"
                >
                  <PlusCircle className="h-4 w-4 mr-1.5" /> Add Project
                </Button>
              </div>

              {/* Ongoing Projects Section */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-gray-500 flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-gray-700" /> Active Ongoing Projects ({ongoingProjects.length})
                  </h3>
                </div>

                {ongoingProjects.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-gray-200/90 shadow-xs p-10 text-center">
                    <p className="text-sm text-gray-500">No active projects logged right now.</p>
                    <Button
                      onClick={() => setIsAddProjectOpen(true)}
                      size="sm"
                      className="mt-4 bg-black hover:bg-neutral-800 text-white font-semibold text-xs sm:text-sm h-9 px-4 rounded-xl shadow-xs"
                    >
                      <PlusCircle className="h-4 w-4 mr-1.5" /> Add Active Project
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {ongoingProjects.map((req) => {
                      const reqDetails = parseProjectRequestDetails(req);
                      const inExp = findExistingExperienceForCompleted(req);
                      return (
                        <div
                          key={req.id}
                          onClick={() => setSelectedActiveProject(req)}
                          className="w-full bg-white rounded-xl border border-gray-200/90 shadow-2xs hover:border-black hover:shadow-xs p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 transition-all group cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-2.5 h-2.5 rounded-full bg-black shrink-0" />
                            <div className="min-w-0">
                              <h4 className="text-base font-bold text-gray-950 group-hover:text-black group-hover:underline truncate">
                                {reqDetails.cleanTitle || req.title}
                              </h4>
                              <p className="text-xs text-gray-500 font-medium flex items-center gap-2 mt-0.5 flex-wrap">
                                <span className="font-semibold text-gray-700">
                                  {reqDetails.projectType || req.trade_needed || "Active Project"}
                                </span>
                                {req.city && (
                                  <>
                                    <span className="text-gray-300">•</span>
                                    <span>{req.city}</span>
                                  </>
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            {inExp ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingExperience(inExp);
                                  setIsExperienceModalOpen(true);
                                }}
                                className="h-8 px-2.5 text-xs font-semibold bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100 flex items-center gap-1 rounded-lg"
                              >
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                <span>In Timeline (Edit)</span>
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAddCompletedToExperience(req);
                                }}
                                className="h-8 px-2.5 text-xs font-semibold border-neutral-300 hover:border-black text-neutral-800 flex items-center gap-1.5 rounded-lg"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Add to Project Experience</span>
                              </Button>
                            )}

                            <div className="flex items-center gap-1 text-gray-400 group-hover:text-black shrink-0 transition-colors pl-1">
                              <span className="text-xs font-semibold text-gray-500 hidden md:inline">View Details</span>
                              <ChevronRight className="h-4 w-4" />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Completed Projects History Section */}
              <div className="space-y-4 pt-6 border-t border-gray-200/80">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-gray-500 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-black" /> Completed Portfolio History ({completedProjects.length})
                  </h3>
                </div>

                {completedProjects.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-gray-200/90 shadow-xs p-10 text-center">
                    <p className="text-sm text-gray-500">No completed projects yet.</p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {completedProjects.map((req) => {
                      const reqDetails = parseProjectRequestDetails(req);
                      const inExp = findExistingExperienceForCompleted(req);
                      return (
                        <div
                          key={req.id}
                          onClick={() => setSelectedActiveProject(req)}
                          className="w-full bg-white rounded-xl border border-gray-200/90 shadow-2xs hover:border-black hover:shadow-xs p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 transition-all group cursor-pointer"
                        >
                          <div className="flex items-start sm:items-center gap-3 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 mt-1 sm:mt-0" />
                            <div className="min-w-0">
                              <h4 className="text-sm sm:text-base font-bold text-gray-950 group-hover:text-black group-hover:underline truncate">
                                {reqDetails.cleanTitle || req.title}
                              </h4>
                              <p className="text-xs text-gray-500 font-medium flex items-center gap-2 mt-0.5 flex-wrap">
                                <span className="font-semibold text-gray-700">
                                  {reqDetails.projectType || req.trade_needed || "General Work"}
                                </span>
                                {req.city && (
                                  <>
                                    <span className="text-gray-300">•</span>
                                    <span>{req.city}</span>
                                  </>
                                )}
                                {req.created_at && (
                                  <>
                                    <span className="text-gray-300">•</span>
                                    <span>
                                      Completed{" "}
                                      {new Date(req.updated_at || req.created_at).toLocaleDateString("en-IN", {
                                        month: "short",
                                        year: "numeric",
                                      })}
                                    </span>
                                  </>
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            {inExp ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingExperience(inExp);
                                  setIsExperienceModalOpen(true);
                                }}
                                className="h-8 px-2.5 text-xs font-semibold bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100 flex items-center gap-1 rounded-lg"
                              >
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                <span>In Timeline (Edit)</span>
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAddCompletedToExperience(req);
                                }}
                                className="h-8 px-3 text-xs font-bold bg-black hover:bg-neutral-800 text-white flex items-center gap-1.5 rounded-lg shadow-2xs"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Add to Project Experience</span>
                              </Button>
                            )}
                            <div className="flex items-center gap-1 text-gray-400 group-hover:text-black shrink-0 transition-colors pl-1">
                              <span className="text-xs font-semibold text-gray-500 hidden md:inline">View Details</span>
                              <ChevronRight className="h-4 w-4" />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Past Projects & Experience Timeline */}
              <div className="pt-6 border-t border-gray-200/80">
                <ProjectExperienceTimeline
                  projects={projectExperiences}
                  contractorId={contractorDbId || user?.id || ""}
                  contractorName={contractorName}
                  isOwner={true}
                  onAddProject={() => {
                    setEditingExperience(null);
                    setIsExperienceModalOpen(true);
                  }}
                  onEditProject={(proj) => {
                    setEditingExperience(proj);
                    setIsExperienceModalOpen(true);
                  }}
                  onProjectsUpdated={loadExperiences}
                />
              </div>
            </TabsContent>

            {/* TAB 3: METRICS & ANALYTICS */}
            <TabsContent value="metrics" className="space-y-8 sm:space-y-10 mt-0">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-gray-950 tracking-tight flex items-center gap-2.5">
                  <BarChart3 className="h-5 w-5 text-gray-800" /> Performance & Analytics
                </h2>
                <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                  Profile visits, conversion rate, customer satisfaction, and interest tracker
                </p>
              </div>

              {/* 4 KPI Metrics */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                <div className="bg-white rounded-2xl border border-gray-200/90 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-gray-500">
                    <span>Profile Views</span>
                    <Eye className="h-4 w-4 text-gray-400" />
                  </div>
                  <div className="text-3xl sm:text-4xl font-extrabold text-black tracking-tight mt-3">
                    {profileViewsCount}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-gray-200/90 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-gray-500">
                    <span>Interests Sent</span>
                    <Send className="h-4 w-4 text-gray-400" />
                  </div>
                  <div className="text-3xl sm:text-4xl font-extrabold text-black tracking-tight mt-3">
                    {expressedInterestsList.length}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-gray-200/90 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-gray-500">
                    <span>Total Inquiries</span>
                    <Users className="h-4 w-4 text-gray-400" />
                  </div>
                  <div className="text-3xl sm:text-4xl font-extrabold text-black tracking-tight mt-3">
                    {requests.length}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-gray-200/90 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-gray-500">
                    <span>Satisfaction</span>
                    <ThumbsUp className="h-4 w-4 text-gray-400" />
                  </div>
                  <div className="text-3xl sm:text-4xl font-extrabold text-black tracking-tight mt-3">
                    {averageRating} / 5.0
                  </div>
                </div>
              </div>

              {/* Rating Breakdown & Weekly Visits */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
                <div className="bg-white rounded-2xl border border-gray-200/90 shadow-xs p-6 sm:p-7 space-y-5">
                  <h3 className="text-base font-bold text-gray-950 flex items-center gap-2">
                    <Star className="h-4 w-4 fill-black text-black" /> Rating Breakdown
                  </h3>
                  <div className="space-y-3">
                    {[5, 4, 3, 2, 1].map((starCount) => {
                      const count = reviews.filter((r) => r.rating === starCount).length;
                      const percent = reviews.length > 0 ? Math.round((count / reviews.length) * 100) : 0;
                      return (
                        <div key={starCount} className="flex items-center gap-3 text-xs sm:text-sm">
                          <span className="w-12 font-bold flex items-center gap-1.5 text-gray-700">
                            {starCount} <Star className="h-3.5 w-3.5 fill-black text-black" />
                          </span>
                          <div className="flex-1 h-2.5 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-black rounded-full transition-all duration-500"
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                          <span className="w-10 text-right text-gray-500 font-semibold">{percent}%</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="pt-3 border-t border-gray-100 text-xs sm:text-sm flex justify-between items-center text-gray-600">
                    <span>Verified Reviews:</span>
                    <strong className="text-black">{reviews.length}</strong>
                  </div>
                </div>

                {/* Profile Views Trend */}
                <div className="bg-white rounded-2xl border border-gray-200/90 shadow-xs p-6 sm:p-7 space-y-5">
                  <h3 className="text-base font-bold text-gray-950 flex items-center gap-2">
                    <Activity className="h-4 w-4 text-gray-700" /> Profile Views (Weekly Trend)
                  </h3>
                  {(() => {
                    const realViews = profileViewsCount;
                    const weeklyTrend = [
                      { day: "Mon", count: Math.round(realViews * 0.12) },
                      { day: "Tue", count: Math.round(realViews * 0.15) },
                      { day: "Wed", count: Math.round(realViews * 0.18) },
                      { day: "Thu", count: Math.round(realViews * 0.14) },
                      { day: "Fri", count: Math.round(realViews * 0.22) },
                      { day: "Sat", count: Math.round(realViews * 0.1) },
                      {
                        day: "Sun",
                        count: Math.max(
                          0,
                          realViews -
                            (Math.round(realViews * 0.12) +
                              Math.round(realViews * 0.15) +
                              Math.round(realViews * 0.18) +
                              Math.round(realViews * 0.14) +
                              Math.round(realViews * 0.22) +
                              Math.round(realViews * 0.1))
                        ),
                      },
                    ];
                    const maxCount = Math.max(...weeklyTrend.map((d) => d.count), 1);

                    return (
                      <>
                        <div className="h-32 sm:h-36 flex items-end justify-between gap-2.5 pt-3 px-1">
                          {weeklyTrend.map((item) => (
                            <div key={item.day} className="flex-1 flex flex-col items-center gap-2">
                              <div
                                className={`w-full rounded-t-md transition-all ${
                                  item.count > 0 ? "bg-black" : "bg-gray-100 h-1"
                                }`}
                                style={{
                                  height: item.count > 0 ? `${Math.max(14, (item.count / maxCount) * 100)}%` : '4px',
                                }}
                              />
                              <span className="text-[11px] font-semibold text-gray-500 uppercase">
                                {item.day}
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="pt-3 border-t border-gray-100 text-xs sm:text-sm flex justify-between items-center text-gray-600">
                          <span>Total Tracked This Week:</span>
                          <strong className="text-black">{realViews} views</strong>
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* Section 2: Expressed Project Interests Tracking */}
              <div className="pt-8 sm:pt-10 border-t border-gray-200/80 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg sm:text-xl font-bold text-gray-950 tracking-tight flex items-center gap-2.5">
                      <Send className="h-4 w-4 text-gray-700" /> Expressed Project Interests
                    </h3>
                    <p className="text-xs sm:text-sm text-gray-500 mt-0.5">Live homeowner response status and direct contact permissions</p>
                  </div>
                  <Button
                    onClick={() => navigate("/projects")}
                    variant="outline"
                    className="w-full sm:w-auto h-9 sm:h-10 text-xs sm:text-sm font-semibold rounded-xl border-gray-200 hover:bg-gray-100 text-gray-800"
                  >
                    <Search className="h-4 w-4 mr-1.5 text-gray-500" /> Browse Open Projects
                  </Button>
                </div>

                {/* Filter Pills */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
                  <div
                    onClick={() => setInterestFilter("all")}
                    className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                      interestFilter === "all"
                        ? "bg-black text-white border-black shadow-xs"
                        : "bg-white text-gray-900 border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <span className="text-xs font-semibold uppercase tracking-wider opacity-80">All Expressed</span>
                    <span className="text-xl sm:text-2xl font-extrabold mt-1.5">{expressedInterestsList.length}</span>
                  </div>

                  <div
                    onClick={() => setInterestFilter("review")}
                    className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                      interestFilter === "review"
                        ? "bg-black text-white border-black shadow-xs"
                        : "bg-white text-gray-900 border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <span className="text-xs font-semibold uppercase tracking-wider opacity-80">Under Review</span>
                    <span className="text-xl sm:text-2xl font-extrabold mt-1.5">
                      {expressedInterestsList.filter(
                        (item) =>
                          (!item.job?.homeowner_phone || item.job?.status === "open") &&
                          item.job?.status !== "filled" &&
                          item.job?.status !== "closed" &&
                          item.job?.status !== "cancelled"
                      ).length}
                    </span>
                  </div>

                  <div
                    onClick={() => setInterestFilter("contact")}
                    className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                      interestFilter === "contact"
                        ? "bg-black text-white border-black shadow-xs"
                        : "bg-white text-gray-900 border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <span className="text-xs font-semibold uppercase tracking-wider opacity-80">Contact Open</span>
                    <span className="text-xl sm:text-2xl font-extrabold mt-1.5">
                      {expressedInterestsList.filter(
                        (item) =>
                          item.job?.homeowner_phone &&
                          item.job?.status !== "closed" &&
                          item.job?.status !== "cancelled"
                      ).length}
                    </span>
                  </div>

                  <div
                    onClick={() => setInterestFilter("closed")}
                    className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                      interestFilter === "closed"
                        ? "bg-black text-white border-black shadow-xs"
                        : "bg-white text-gray-900 border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <span className="text-xs font-semibold uppercase tracking-wider opacity-80">Closed</span>
                    <span className="text-xl sm:text-2xl font-extrabold mt-1.5">
                      {expressedInterestsList.filter(
                        (item) =>
                          item.job?.status === "filled" ||
                          item.job?.status === "closed" ||
                          item.job?.status === "cancelled"
                      ).length}
                    </span>
                  </div>
                </div>

                {/* Filtered Interests Cards */}
                {expressedInterestsList.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-gray-200/90 shadow-xs p-10 text-center">
                    <p className="text-sm text-gray-500">No interests expressed yet.</p>
                  </div>
                ) : (() => {
                  const filtered = expressedInterestsList.filter((item) => {
                    const isFilled = item.job?.status === "filled";
                    const isClosed = item.job?.status === "closed" || item.job?.status === "cancelled";
                    const hasPhone = Boolean(item.job?.homeowner_phone && !isFilled && !isClosed);
                    if (interestFilter === "contact") return hasPhone;
                    if (interestFilter === "review") return !hasPhone && !isFilled && !isClosed;
                    if (interestFilter === "closed") return isFilled || isClosed;
                    return true;
                  });

                  if (filtered.length === 0) {
                    return (
                      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-xs p-10 text-center">
                        <p className="text-sm text-gray-500">No project opportunities match the selected filter.</p>
                      </div>
                    );
                  }

                  return (
                    <div className="grid gap-5 sm:gap-6 sm:grid-cols-2 lg:grid-cols-3">
                      {filtered.map((interest) => {
                        const job = interest.job || {};
                        const isFilled = job.status === "filled";
                        const isClosed = job.status === "closed" || job.status === "cancelled";
                        const clientPhone = (job.homeowner_phone || "").replace(/\D/g, "").slice(-10);
                        const hasDirectPhone = Boolean(clientPhone && !isFilled && !isClosed);
                        const parsed = parseJobBrief(job);

                        return (
                          <div
                            key={interest.id}
                            className="bg-white rounded-2xl border border-gray-200/90 shadow-xs hover:border-gray-300 transition-all p-5 sm:p-6 flex flex-col justify-between space-y-4"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2.5 mb-2.5">
                                <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-800 border border-gray-200">
                                  {job.trade_category || job.trade_needed || "General"}
                                </span>
                                <span
                                  className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                                    hasDirectPhone
                                      ? "bg-black text-white border-black"
                                      : isClosed || isFilled
                                      ? "bg-gray-100 text-gray-500 border-gray-200"
                                      : "bg-gray-100 text-gray-800 border-gray-200"
                                  }`}
                                >
                                  {hasDirectPhone ? "Contact Open" : isClosed || isFilled ? "Closed" : "Under Review"}
                                </span>
                              </div>

                              <h4
                                onClick={() => setSelectedLeadBrief(job)}
                                className="text-base font-bold text-gray-950 hover:underline cursor-pointer line-clamp-1"
                              >
                                {job.title || "Project Inquiry"}
                              </h4>

                              {parsed.propertyType && (
                                <p className="text-xs text-gray-500 font-medium mt-1">
                                  {parsed.propertyType} {parsed.areaDisplay ? `• ${parsed.areaDisplay}` : ""}
                                </p>
                              )}

                              <p
                                onClick={() => setSelectedLeadBrief(job)}
                                className="text-sm text-gray-600 line-clamp-2 mt-2 leading-relaxed cursor-pointer"
                              >
                                {parsed.cleanDescription || job.description}
                              </p>
                            </div>

                            <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
                              {job.title && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setSelectedLeadBrief(job)}
                                  className="h-9 rounded-xl text-xs sm:text-sm font-semibold border-gray-200 hover:bg-gray-100 text-gray-800 flex-1"
                                >
                                  View Brief
                                </Button>
                              )}

                              {hasDirectPhone && (
                                <Button
                                  size="sm"
                                  asChild
                                  className="h-9 rounded-xl bg-black hover:bg-neutral-800 text-white font-semibold text-xs sm:text-sm shadow-xs flex-1"
                                >
                                  <a href={`tel:${clientPhone}`}>
                                    <Phone className="h-3.5 w-3.5 mr-1.5" /> Call
                                  </a>
                                </Button>
                              )}

                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleToggleInterest(interest.job_id, job)}
                                className="h-9 px-2.5 rounded-xl text-xs text-gray-500 hover:text-black hover:bg-gray-100"
                                title="Withdraw Interest"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </TabsContent>

            {/* TAB 4: REVIEWS */}
            <TabsContent value="reviews" className="space-y-8 sm:space-y-10 mt-0">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-gray-950 tracking-tight">
                  Client Reviews & Testimonials
                </h2>
                <p className="text-xs sm:text-sm text-gray-500 mt-0.5">Verified reviews and star ratings received from your clients</p>
              </div>

              <div className="grid gap-5 sm:gap-6 md:grid-cols-2">
                {reviews.length > 0 ? (
                  reviews.map((review) => (
                    <div
                      key={review.id}
                      className="bg-white rounded-2xl border border-gray-200/90 shadow-xs p-6 sm:p-7 space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-slate-900 text-white font-bold text-sm flex items-center justify-center shadow-xs">
                            {(review.profiles?.full_name || "C").charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <h4 className="text-base font-bold text-gray-950">
                              {review.profiles?.full_name || "Client"}
                            </h4>
                            <p className="text-xs text-gray-400 mt-0.5">
                              {new Date(review.created_at).toLocaleDateString()}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`h-4 w-4 ${
                                i < review.rating ? "fill-black text-black" : "text-gray-200 fill-gray-100"
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      <p className="text-sm text-gray-700 leading-relaxed italic bg-gray-50/80 p-4 rounded-xl border border-gray-100">
                        "{review.feedback || "Great workmanship and timely completion!"}"
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="col-span-full bg-white rounded-2xl border border-gray-200/90 shadow-xs p-10 text-center">
                    <MessageSquare className="h-8 w-8 text-gray-400 mx-auto mb-2.5" />
                    <p className="text-sm text-gray-500">No client reviews published yet.</p>
                  </div>
                )}
              </div>
            </TabsContent>
          </div>
        </Tabs>
      </div>

            {/* Edit Profile Dialog */}
      <ContractorEditProfileModal
        isOpen={editingProfile}
        onClose={() => setEditingProfile(false)}
        onProfileUpdated={fetchRequests}
      />

      <ProjectExperienceModal
        isOpen={isExperienceModalOpen}
        onClose={() => {
          setIsExperienceModalOpen(false);
          setEditingExperience(null);
        }}
        contractorId={contractorDbId || user?.id || ""}
        userId={user?.id}
        initialData={editingExperience}
        completedProjects={completedProjects}
        allProjects={[...ongoingProjects, ...completedProjects]}
        onSaveSuccess={() => {
          loadExperiences();
        }}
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
              Update status, price quote, or cancel/remove {editingRequest?.title || "this project"}.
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

            {/* Cancel / Remove Project Section */}
            <div className="pt-4 border-t border-neutral-200">
              {!isCancellingProject ? (
                <div className="flex items-center justify-between p-3 rounded-xl bg-red-50/60 border border-red-200/80">
                  <div className="min-w-0 pr-2">
                    <p className="text-xs font-bold text-red-900">Cancel or Delete Project?</p>
                    <p className="text-[11px] text-red-700">Remove from your active project list with a recorded reason.</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsCancellingProject(true)}
                    className="shrink-0 border-red-300 text-red-700 hover:bg-red-100 hover:text-red-900 text-xs font-semibold"
                  >
                    Cancel Project
                  </Button>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="cancel-reason" className="text-xs font-bold text-red-900">
                      Reason for Cancelling / Removal <span className="text-red-600">*</span>
                    </Label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCancellingProject(false);
                        setCancellationReason("");
                      }}
                      className="text-[11px] text-neutral-500 hover:text-neutral-800 underline"
                    >
                      Hide
                    </button>
                  </div>
                  <Textarea
                    id="cancel-reason"
                    placeholder="e.g. Client cancelled agreement / Material shortage / Duplicate entry / Site work discontinued..."
                    rows={2}
                    value={cancellationReason}
                    onChange={(e) => setCancellationReason(e.target.value)}
                    className="text-xs bg-white border-red-300 focus-visible:ring-red-400"
                  />
                  <p className="text-[11px] text-red-600">
                    This project will be removed from your active ongoing list and the reason will be saved.
                  </p>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={handleCancelOrDeleteProject}
                    disabled={isSubmitting || !cancellationReason.trim()}
                    className="w-full text-xs font-bold bg-red-600 hover:bg-red-700 text-white"
                  >
                    {isSubmitting ? "Processing..." : "Confirm Cancellation & Remove from Active"}
                  </Button>
                </div>
              )}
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

      {/* Dedicated Inquiry Detail Modal / Page View */}
      <Dialog open={Boolean(selectedInquiry)} onOpenChange={(open) => !open && setSelectedInquiry(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto p-0 gap-0 rounded-2xl border border-gray-200 shadow-2xl bg-white">
          {selectedInquiry && (() => {
            const details = parseProjectRequestDetails(selectedInquiry);
            const approval = getBriefApprovalState(selectedInquiry);
            const formattedDate = selectedInquiry.created_at ? new Date(selectedInquiry.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null;

            return (
              <div className="flex flex-col min-w-0">
                {/* Header */}
                <div className="p-6 border-b border-gray-100 flex items-start justify-between gap-4 bg-gray-50/60">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                        approval.homeownerApproved
                          ? "bg-black text-white border-black"
                          : approval.contractorApproved
                          ? "bg-gray-100 text-gray-800 border-gray-200"
                          : "bg-gray-100 text-gray-700 border-gray-200"
                      }`}>
                        {approval.homeownerApproved
                          ? "Client Approved • Ready for You"
                          : approval.contractorApproved
                          ? "You Approved • Awaiting Client"
                          : "Pending Approvals"}
                      </span>
                      {formattedDate && (
                        <span className="text-xs text-gray-500 flex items-center gap-1">
                          <Clock className="h-3 w-3" /> Received {formattedDate}
                        </span>
                      )}
                    </div>
                    <DialogTitle className="text-xl sm:text-2xl font-bold text-gray-950 tracking-tight leading-snug">
                      {details.cleanTitle}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-gray-500">
                      Direct quote and project inquiry submitted by homeowner
                    </DialogDescription>
                  </div>
                </div>

                {/* Content Body */}
                <div className="p-6 space-y-6">
                  {/* Homeowner Contact Card */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-gray-50 border border-gray-200/90 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                        Homeowner Contact Details
                      </h4>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-full bg-slate-900 text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-xs">
                          {details.customerName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="text-base font-bold text-gray-950">
                            {details.customerName}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-gray-500 flex-wrap mt-0.5">
                            {details.clientPhone ? (
                              <span className="font-semibold text-gray-900 flex items-center gap-1">
                                <Phone className="h-3 w-3 text-gray-400" /> +91 {details.clientPhone}
                              </span>
                            ) : (
                              <span className="text-gray-400">Phone enabled via chat</span>
                            )}
                            {details.clientEmail && <span>• {details.clientEmail}</span>}
                          </div>
                        </div>
                      </div>

                      {details.clientPhone && (
                        <div className="flex items-center gap-2 w-full sm:w-auto">
                          <Button
                            asChild
                            size="sm"
                            className="h-9 px-4 rounded-xl bg-black hover:bg-neutral-800 text-white font-semibold text-xs shadow-xs flex-1 sm:flex-initial"
                          >
                            <a href={`tel:${details.clientPhone}`}>
                              <Phone className="w-3.5 h-3.5 mr-1.5" /> Call Client
                            </a>
                          </Button>
                          <Button
                            asChild
                            size="sm"
                            variant="outline"
                            className="h-9 px-3.5 rounded-xl border-gray-200 hover:bg-gray-100 text-gray-800 font-semibold text-xs flex-1 sm:flex-initial"
                          >
                            <a
                              href={`https://wa.me/91${details.clientPhone}?text=${encodeURIComponent(`Hello ${details.customerName}, I am contacting you regarding your project "${details.cleanTitle}" on Screww.`)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <MessageSquare className="w-3.5 h-3.5 mr-1.5 text-gray-700" /> WhatsApp
                            </a>
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Structured Project Specifications Grid */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                      Project Specifications
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                        <div className="text-[11px] font-semibold text-gray-500 flex items-center gap-1.5">
                          <Briefcase className="h-3.5 w-3.5 text-gray-500" /> Work / Service Type
                        </div>
                        <div className="text-sm font-bold text-gray-950 mt-1 capitalize">
                          {details.projectType}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                        <div className="text-[11px] font-semibold text-gray-500 flex items-center gap-1.5">
                          <IndianRupee className="h-3.5 w-3.5 text-gray-500" /> Budget / Estimate
                        </div>
                        <div className="text-sm font-bold text-gray-950 mt-1">
                          {details.budget}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                        <div className="text-[11px] font-semibold text-gray-500 flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-gray-500" /> Timeline / Schedule
                        </div>
                        <div className="text-sm font-bold text-gray-950 mt-1">
                          {details.timeline}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                        <div className="text-[11px] font-semibold text-gray-500 flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-gray-500" /> Site Location
                        </div>
                        <div className="text-sm font-bold text-gray-950 mt-1 truncate">
                          {details.location}
                        </div>
                      </div>

                      {details.propertyDetails && (
                        <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 sm:col-span-2">
                          <div className="text-[11px] font-semibold text-gray-500 flex items-center gap-1.5">
                            <Home className="h-3.5 w-3.5 text-gray-500" /> Property Specs & Layout
                          </div>
                          <div className="text-sm font-bold text-gray-950 mt-1">
                            {details.propertyDetails}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Homeowner Scope of Work & Requirements */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-gray-700" /> Homeowner Scope & Requirements
                    </h4>
                    <div className="p-4 rounded-xl bg-white border border-gray-200 text-sm text-gray-800 leading-relaxed whitespace-pre-wrap font-normal">
                      {details.notes}
                    </div>
                  </div>

                  {/* Mutual Sign-off Status Tracker */}
                  <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                      Mutual Sign-off Status
                    </h4>
                    <div className="flex items-center gap-3 py-2 px-3 rounded-lg bg-white border border-gray-200 text-xs sm:text-sm text-gray-700 font-medium">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        {approval.contractorApproved ? (
                          <CheckCircle2 className="h-4 w-4 text-black shrink-0" />
                        ) : (
                          <Clock className="h-4 w-4 text-gray-400 shrink-0" />
                        )}
                        <span className="truncate">
                          You: <strong className="text-black">{approval.contractorApproved ? "Approved" : "Pending"}</strong>
                        </span>
                      </div>
                      <span className="text-gray-300">|</span>
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        {approval.homeownerApproved ? (
                          <CheckCircle2 className="h-4 w-4 text-black shrink-0" />
                        ) : (
                          <Clock className="h-4 w-4 text-gray-400 shrink-0" />
                        )}
                        <span className="truncate">
                          Client: <strong className="text-black">{approval.homeownerApproved ? "Approved" : "Pending"}</strong>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer Decisions */}
                <div className="p-4 sm:p-6 border-t border-gray-100 bg-gray-50/60 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setSelectedInquiry(null)}
                    className="w-full sm:w-auto h-10 px-5 rounded-xl border-gray-200 hover:bg-gray-100 text-gray-700 text-sm font-semibold"
                  >
                    Back to Inquiries
                  </Button>

                  <div className="flex items-center gap-2.5 w-full sm:w-auto">
                    <Button
                      onClick={() => {
                        handleRejectProjectRequest(selectedInquiry, "contractor", fetchRequests);
                        setSelectedInquiry(null);
                      }}
                      variant="outline"
                      className="flex-1 sm:flex-initial h-10 px-4 rounded-xl border-gray-200 text-gray-700 hover:bg-gray-100 text-sm font-semibold"
                    >
                      <XCircle className="w-4 h-4 mr-1.5" /> Decline
                    </Button>

                    {approval.contractorApproved ? (
                      <Button
                        disabled
                        className="flex-1 sm:flex-initial h-10 px-5 rounded-xl bg-gray-100 text-gray-700 border border-gray-200 text-sm font-semibold cursor-default"
                      >
                        <CheckCircle2 className="w-4 h-4 mr-1.5 text-black" /> You Approved
                      </Button>
                    ) : (
                      <Button
                        onClick={() => {
                          handleApproveProjectRequest(selectedInquiry, "contractor", fetchRequests);
                          setSelectedInquiry(null);
                        }}
                        className="flex-1 sm:flex-initial h-10 px-5 rounded-xl bg-black hover:bg-neutral-800 text-white font-semibold text-sm shadow-xs"
                      >
                        <CheckCircle2 className="w-4 h-4 mr-1.5" /> Accept Project
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Dedicated Active Project Detail Modal / Page View */}
      <Dialog open={Boolean(selectedActiveProject)} onOpenChange={(open) => !open && setSelectedActiveProject(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto p-0 gap-0 rounded-2xl border border-gray-200 shadow-2xl bg-white">
          {selectedActiveProject && (() => {
            const details = parseProjectRequestDetails(selectedActiveProject);
            const completionState = getProjectCompletionState(selectedActiveProject);
            const formattedDate = selectedActiveProject.created_at ? new Date(selectedActiveProject.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null;

            return (
              <div className="flex flex-col min-w-0">
                {/* Header */}
                <div className="p-6 border-b border-gray-100 flex items-start justify-between gap-4 bg-gray-50/60">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-800 border border-gray-200 uppercase">
                        {completionState.isMutualCompleted
                          ? "Completed"
                          : completionState.isCompletionRequested
                          ? "Completion Requested"
                          : completionState.isConcernRaised
                          ? "Concern Raised"
                          : selectedActiveProject.status === "in_progress"
                          ? "In Progress"
                          : "Accepted"}
                      </span>
                      {formattedDate && (
                        <span className="text-xs text-gray-500 flex items-center gap-1">
                          <Clock className="h-3 w-3" /> Started {formattedDate}
                        </span>
                      )}
                    </div>
                    <DialogTitle className="text-xl sm:text-2xl font-bold text-gray-950 tracking-tight leading-snug">
                      {details.cleanTitle}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-gray-500">
                      Ongoing active site work and milestone management
                    </DialogDescription>
                  </div>
                </div>

                {/* Content Body */}
                <div className="p-6 space-y-6">
                  {/* Homeowner Details Card */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-gray-50 border border-gray-200/90 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                        Client & Site Information
                      </h4>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-full bg-slate-900 text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-xs">
                          {details.customerName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="text-base font-bold text-gray-950">
                            {details.customerName}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-gray-500 flex-wrap mt-0.5">
                            {details.clientPhone ? (
                              <span className="font-semibold text-gray-900 flex items-center gap-1">
                                <Phone className="h-3 w-3 text-gray-400" /> +91 {details.clientPhone}
                              </span>
                            ) : (
                              <span className="text-gray-400">Phone enabled via chat</span>
                            )}
                            {details.clientEmail && <span>• {details.clientEmail}</span>}
                          </div>
                        </div>
                      </div>

                      {details.clientPhone && (
                        <div className="flex items-center gap-2 w-full sm:w-auto">
                          <Button
                            asChild
                            size="sm"
                            className="h-9 px-4 rounded-xl bg-black hover:bg-neutral-800 text-white font-semibold text-xs shadow-xs flex-1 sm:flex-initial"
                          >
                            <a href={`tel:${details.clientPhone}`}>
                              <Phone className="w-3.5 h-3.5 mr-1.5" /> Call Client
                            </a>
                          </Button>
                          <Button
                            asChild
                            size="sm"
                            variant="outline"
                            className="h-9 px-3.5 rounded-xl border-gray-200 hover:bg-gray-100 text-gray-800 font-semibold text-xs flex-1 sm:flex-initial"
                          >
                            <a
                              href={`https://wa.me/91${details.clientPhone}?text=${encodeURIComponent(`Hello ${details.customerName}, I am contacting you regarding active project "${details.cleanTitle}".`)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <MessageSquare className="w-3.5 h-3.5 mr-1.5 text-gray-700" /> WhatsApp
                            </a>
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Structured Project Specifications Grid */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                      Project Specifications
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                        <div className="text-[11px] font-semibold text-gray-500 flex items-center gap-1.5">
                          <Briefcase className="h-3.5 w-3.5 text-gray-500" /> Work / Service Type
                        </div>
                        <div className="text-sm font-bold text-gray-950 mt-1 capitalize">
                          {details.projectType}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                        <div className="text-[11px] font-semibold text-gray-500 flex items-center gap-1.5">
                          <IndianRupee className="h-3.5 w-3.5 text-gray-500" /> Project Budget / Agreed Price
                        </div>
                        <div className="text-sm font-bold text-gray-950 mt-1">
                          {details.budget}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                        <div className="text-[11px] font-semibold text-gray-500 flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-gray-500" /> Timeline / Schedule
                        </div>
                        <div className="text-sm font-bold text-gray-950 mt-1">
                          {details.timeline}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                        <div className="text-[11px] font-semibold text-gray-500 flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-gray-500" /> Site Location
                        </div>
                        <div className="text-sm font-bold text-gray-950 mt-1 truncate">
                          {details.location}
                        </div>
                      </div>

                      {details.propertyDetails && (
                        <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 sm:col-span-2">
                          <div className="text-[11px] font-semibold text-gray-500 flex items-center gap-1.5">
                            <Home className="h-3.5 w-3.5 text-gray-500" /> Property Specs & Layout
                          </div>
                          <div className="text-sm font-bold text-gray-950 mt-1">
                            {details.propertyDetails}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Progress & Live Status Tracker */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-gray-50 border border-gray-200 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                      Project Milestone Tracker
                    </h4>
                    <StatusTracker status={selectedActiveProject.status} />

                    {completionState.isConcernRaised && (
                      <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs sm:text-sm text-amber-900 space-y-1 mt-3">
                        <span className="font-bold flex items-center gap-1.5 text-amber-900">
                          <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                          Client Concern:
                        </span>
                        <p className="italic text-xs text-amber-800">
                          "{completionState.concernNote || "Please inspect unfinished items with client."}"
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Homeowner Scope of Work & Requirements */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-gray-700" /> Project Scope & Homeowner Requirements
                    </h4>
                    <div className="p-4 rounded-xl bg-white border border-gray-200 text-sm text-gray-800 leading-relaxed whitespace-pre-wrap font-normal">
                      {details.notes}
                    </div>
                  </div>
                </div>

                {/* Footer Decisions */}
                <div className="p-4 sm:p-6 border-t border-gray-100 bg-gray-50/60 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setSelectedActiveProject(null)}
                    className="w-full sm:w-auto h-10 px-5 rounded-xl border-gray-200 hover:bg-gray-100 text-gray-700 text-sm font-semibold"
                  >
                    Back to Dashboard
                  </Button>

                  <div className="flex items-center gap-2.5 w-full sm:w-auto">
                    <Button
                      onClick={() => {
                        const targetReq = selectedActiveProject;
                        setSelectedActiveProject(null);
                        openEditModal(targetReq);
                      }}
                      variant="outline"
                      className="h-10 px-4 rounded-xl border-gray-200 text-gray-700 hover:bg-gray-100 text-sm font-semibold"
                    >
                      <Edit className="w-4 h-4 mr-1.5" /> Edit Details
                    </Button>

                    {selectedActiveProject.status === "completed" ? (
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-gray-800 bg-gray-100 border border-gray-200 px-3.5 py-2.5 rounded-xl flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Completed
                        </span>
                        {(() => {
                          const existingExp = findExistingExperienceForCompleted(selectedActiveProject);
                          return existingExp ? (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => {
                                const targetExp = existingExp;
                                setSelectedActiveProject(null);
                                setEditingExperience(targetExp);
                                setIsExperienceModalOpen(true);
                              }}
                              className="h-10 px-3.5 rounded-xl border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1.5"
                            >
                              <Check className="w-3.5 h-3.5 text-emerald-600" /> In Project Experience (Edit)
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              onClick={() => {
                                const targetReq = selectedActiveProject;
                                setSelectedActiveProject(null);
                                handleAddCompletedToExperience(targetReq);
                              }}
                              className="h-10 px-4 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add to Project Experience
                            </Button>
                          );
                        })()}
                      </div>
                    ) : completionState.isCompletionRequested ? (
                      <Button
                        disabled
                        className="flex-1 sm:flex-initial h-10 px-5 rounded-xl bg-gray-100 text-gray-700 border border-gray-200 text-sm font-semibold cursor-default"
                      >
                        <Clock className="w-4 h-4 mr-1.5 text-gray-500 animate-pulse" /> Awaiting Client Confirm
                      </Button>
                    ) : (
                      <div className="flex items-center gap-2 flex-wrap">
                        {(() => {
                          const existingExp = findExistingExperienceForCompleted(selectedActiveProject);
                          return existingExp ? (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => {
                                const targetExp = existingExp;
                                setSelectedActiveProject(null);
                                setEditingExperience(targetExp);
                                setIsExperienceModalOpen(true);
                              }}
                              className="h-10 px-3.5 rounded-xl border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1.5"
                            >
                              <Check className="w-3.5 h-3.5 text-emerald-600" /> In Project Experience (Edit)
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => {
                                const targetReq = selectedActiveProject;
                                setSelectedActiveProject(null);
                                handleAddCompletedToExperience(targetReq);
                              }}
                              className="h-10 px-3.5 rounded-xl border-neutral-300 hover:border-black text-neutral-900 text-xs font-bold flex items-center gap-1.5"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add to Project Experience
                            </Button>
                          );
                        })()}

                        <Button
                          onClick={() => {
                            const targetReq = selectedActiveProject;
                            handleRequestProjectCompletion(targetReq, () => fetchRequests());
                            setSelectedActiveProject(null);
                          }}
                          className="flex-1 sm:flex-initial h-10 px-5 rounded-xl bg-black hover:bg-neutral-800 text-white font-semibold text-sm shadow-xs"
                        >
                          <CheckCircle2 className="w-4 h-4 mr-1.5" />
                          {completionState.isConcernRaised ? "Re-request Completion" : "Mark Complete"}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
<ProjectBriefDetailModal
        isOpen={Boolean(selectedLeadBrief)}
        onClose={() => setSelectedLeadBrief(null)}
        job={selectedLeadBrief}
        hasInterest={selectedLeadBrief ? myInterests.has(selectedLeadBrief.id) : false}
        onToggleInterest={(jobId) => handleToggleInterest(jobId)}
        isContractor={true}
      />
      {/* ── Contractor Profile Photo Lightbox Modal ── */}
      {isAvatarModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setIsAvatarModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200 cursor-pointer select-none"
        >
          <div
            className="relative flex flex-col items-center justify-center max-w-sm sm:max-w-md w-full animate-in zoom-in-95 duration-200"
            onClick={() => setIsAvatarModalOpen(false)}
          >
            {/* The Image container */}
            <div className="relative w-64 h-64 sm:w-80 sm:h-80 md:w-96 md:h-96 rounded-full overflow-hidden shadow-2xl border-4 border-white/90 bg-neutral-900 flex items-center justify-center">
              {profileData.avatar_url ? (
                <img
                  src={profileData.avatar_url}
                  alt={contractorName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-slate-900 text-white font-extrabold text-7xl sm:text-8xl">
                  {contractorName.charAt(0).toUpperCase()}
                </div>
              )}
            </div>

            {/* Contractor Name & Hint */}
            <div className="mt-5 text-center flex flex-col items-center">
              <h3 className="text-white text-xl sm:text-2xl font-bold tracking-tight drop-shadow-md">
                {contractorName}
              </h3>
              <p className="text-xs sm:text-sm text-white/70 mt-1 font-medium">
                Tap anywhere to close
              </p>

              {profileData.avatar_url && (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveAvatar();
                    setIsAvatarModalOpen(false);
                  }}
                  className="mt-4 rounded-full px-4 py-2 font-bold text-xs shadow-lg bg-red-600 hover:bg-red-700 text-white flex items-center gap-1.5"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove Profile Photo
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};

export default ContractorDashboard;
