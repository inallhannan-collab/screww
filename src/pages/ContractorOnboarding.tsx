import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import CityAutocomplete from "@/components/CityAutocomplete";
import { compressImage } from "@/lib/utils";
import { getDefaultTradeBanner, getDefaultTradeBio, normalizeCategoryToEnum } from "@/lib/tradeBanners";
import { isGenericContractorName, sanitizeContractorName } from "@/lib/contractorUtils";
import { createNotification } from "@/services/notificationService";
import { sendOtp, verifyOtp } from "@/services/otpService";
import {
  Wrench, Briefcase, Camera, ArrowRight, ArrowLeft,
  Upload, Plus, X, CheckCircle2, Building2, MapPin, IndianRupee,
  Star, Image as ImageIcon, Eye, Clock, CheckCircle, AlertTriangle, AlertCircle, ShieldAlert, Lock, Trash2, Mail, FileText, Globe, Bookmark, Crop, User, LogOut, Pencil
} from "lucide-react";
import ImageCropModal from "@/components/ImageCropModal";
import ProjectExperienceModal from "@/components/ProjectExperienceModal";
import {
  ProjectExperience,
  formatProjectDateRange,
  saveContractorProject,
} from "@/services/contractorExperienceService";

import { POPULAR_LANGUAGES } from "@/data/seedData";
export { POPULAR_LANGUAGES };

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

const PRESET_BANNERS = [
  { id: "banner1", url: "/screww/12.webp", label: "Builder / Contractor" },
  { id: "banner2", url: "/screww/11.webp", label: "Electrician" },
  { id: "banner3", url: "/screww/8.webp", label: "Carpenter" },
  { id: "banner4", url: "/screww/9.webp", label: "Plumber" },
  { id: "banner5", url: "/screww/10.webp", label: "Mason" },
  { id: "banner6", url: "/screww/14.webp", label: "Painter" },
  { id: "banner7", url: "/screww/13.webp", label: "Tiler" },
  { id: "banner8", url: "/screww/15.webp", label: "Interior Modern" },
  { id: "banner9", url: "/screww/16.webp", label: "Architectural Plans" },
];

export interface PricingRate {
  id: string;
  title?: string;
  min: string;
  max: string;
  unit: string;
}

const STEPS = [
  { icon: Briefcase, label: "Basic Info", desc: "Name, trade, languages & banner" },
  { icon: Wrench, label: "Experience", desc: "Location & pricing" },
  { icon: Building2, label: "Past Projects", desc: "Previous work timeline (optional)" },
  { icon: Camera, label: "Work & Posts", desc: "Photos & description (optional)" },
];

const ContractorOnboarding = () => {
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  // Past Projects & Experience Timeline state (preserved in localStorage between steps)
  const [pastProjects, setPastProjects] = useState<ProjectExperience[]>(() => {
    if (typeof window !== "undefined" && user?.id) {
      try {
        const saved = localStorage.getItem(`screww_onboarding_projects_${user.id}`);
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return [];
  });
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectExperience | null>(null);

  useEffect(() => {
    if (user?.id) {
      try {
        localStorage.setItem(`screww_onboarding_projects_${user.id}`, JSON.stringify(pastProjects));
      } catch {}
    }
  }, [pastProjects, user?.id]);

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep((s) => s - 1);
    }
  };

  // Redirect if not authenticated or already completed onboarding
  useEffect(() => {
    const checkCompletion = async () => {
      if (authLoading) return;
      if (!user) {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          if (!sessionData?.session && !localStorage.getItem("screww_custom_user")) {
            navigate("/auth");
          }
        } catch {
          navigate("/auth");
        }
        return;
      }

      // Check authoritative completion status in database
      const { data } = await supabase
        .from("contractor_profiles")
        .select("onboarding_completed")
        .eq("user_id", user.id)
        .maybeSingle();

      if (data?.onboarding_completed === true) {
        localStorage.setItem(`screww_onboarding_completed_${user.id}`, "true");
        navigate("/dashboard", { replace: true });
      } else {
        localStorage.setItem(`screww_onboarding_completed_${user.id}`, "false");
        localStorage.removeItem(`screww_contractor_profile_${user.id}`);
        localStorage.removeItem("screww_contractor_profile");
      }
    };

    checkCompletion();
  }, [user, authLoading, navigate]);

  const getInitialCategory = (u = user) => {
    const occ = (u?.user_metadata?.occupation || u?.user_metadata?.category || "").trim();
    if (!occ || occ.toLowerCase() === "general") return "";
    const found = CATEGORIES.find(c => c.value.toLowerCase() === occ.toLowerCase() || c.label.toLowerCase() === occ.toLowerCase());
    if (found) return found.value;
    const cat = normalizeCategoryToEnum(occ);
    if (cat && cat !== "general") return cat;
    return "";
  };

  // Step 1: Basic Info & Banner
  const [businessName, setBusinessName] = useState<string>(() => {
    const meta = user?.user_metadata?.business_name || user?.user_metadata?.full_name;
    return (meta && !isGenericContractorName(meta)) ? meta.trim() : "";
  });

  // Ensure contractor's genuine registered name is automatically pre-filled
  useEffect(() => {
    if (!user) return;
    const metaName = user.user_metadata?.business_name || user.user_metadata?.full_name;
    if (metaName && !isGenericContractorName(metaName)) {
      setBusinessName((prev) => (prev && prev.trim() ? prev : metaName.trim()));
      return;
    }
    const loadProfileName = async () => {
      try {
        const { data: prof } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
        if (prof?.full_name && !isGenericContractorName(prof.full_name)) {
          setBusinessName((prev) => (prev && prev.trim() ? prev : prof.full_name.trim()));
          return;
        }
        const { data: cp } = await supabase.from("contractor_profiles").select("business_name").eq("user_id", user.id).maybeSingle();
        if (cp?.business_name && !isGenericContractorName(cp.business_name)) {
          setBusinessName((prev) => (prev && prev.trim() ? prev : cp.business_name.trim()));
        }
      } catch (err) {
        console.warn("Could not load contractor name for onboarding:", err);
      }
    };
    loadProfileName();
  }, [user]);

  const [category, setCategory] = useState("");
  const [customTrade, setCustomTrade] = useState("");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const clearError = (key: string) => {
    if (formErrors[key]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  // Check whether current logged-in contractor signed up with email or phone
  const isPhoneSignup = Boolean(
    (user?.email && user.email.toLowerCase().endsWith("@screww.in")) ||
    user?.user_metadata?.phone ||
    (user as any)?.phone ||
    (user?.id && localStorage.getItem(`screww_verified_phone_${user.id}`))
  );

  const isEmailSignup = !isPhoneSignup && Boolean(user?.email && !user.email.toLowerCase().endsWith("@screww.in"));

  // Extract verified mobile number strictly for phone signups (scoped strictly to current user)
  const getSignupVerifiedPhone = () => {
    try {
      if (isEmailSignup) return "";
      const uPhone = (
        user?.user_metadata?.phone ||
        (user as any)?.phone ||
        (user?.email && user.email.toLowerCase().endsWith("@screww.in") ? user.email.split("@")[0] : "") ||
        (user?.id ? localStorage.getItem(`screww_verified_phone_${user.id}`) : "") ||
        ""
      ).replace(/\D/g, "").slice(-10);
      return uPhone.length === 10 ? uPhone : "";
    } catch {
      return "";
    }
  };

  const [verifiedPhone, setVerifiedPhone] = useState<string>(getSignupVerifiedPhone);
  const [phone, setPhone] = useState<string>(getSignupVerifiedPhone);
  
  // Phone remains permanently unchanged if verified during phone signup or linked to account
  const isPhoneLocked = Boolean(
    (verifiedPhone && verifiedPhone.length === 10) ||
    (phone && phone.replace(/\D/g, "").slice(-10).length === 10 && (
      Boolean(user?.user_metadata?.phone) ||
      Boolean((user as any)?.phone) ||
      Boolean(user?.email && user.email.toLowerCase().endsWith("@screww.in")) ||
      Boolean(user?.id && localStorage.getItem(`screww_verified_phone_${user.id}`))
    ))
  );

  const [isSendingPhoneOtp, setIsSendingPhoneOtp] = useState<boolean>(false);
  const [isPhoneOtpSent, setIsPhoneOtpSent] = useState<boolean>(false);
  const [phoneOtpInput, setPhoneOtpInput] = useState<string>("");
  const [isVerifyingPhoneOtp, setIsVerifyingPhoneOtp] = useState<boolean>(false);
  const [isPhoneVerifiedLocally, setIsPhoneVerifiedLocally] = useState<boolean>(false);

  const isPhoneVerified = Boolean(
    isPhoneLocked ||
    isPhoneVerifiedLocally ||
    (verifiedPhone && verifiedPhone.length === 10 && verifiedPhone === phone.replace(/\D/g, "").slice(-10))
  );

  const handleSendPhoneOtp = async () => {
    const clean = phone.replace(/\D/g, "").slice(-10);
    if (clean.length !== 10) {
      toast.error("Please enter a valid 10-digit phone number first.");
      return;
    }
    setIsSendingPhoneOtp(true);
    try {
      const res = await sendOtp(clean);
      if (res.success) {
        setIsPhoneOtpSent(true);
        toast.success(res.message || `OTP sent to +91 ${clean}`);
      } else {
        toast.error(res.message || "Failed to send OTP.");
      }
    } catch {
      toast.error("Error sending OTP. Please try again.");
    } finally {
      setIsSendingPhoneOtp(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    const clean = phone.replace(/\D/g, "").slice(-10);
    const code = phoneOtpInput.replace(/\D/g, "").slice(0, 6);
    if (code.length !== 6) {
      toast.error("Please enter the 6-digit OTP code.");
      return;
    }
    setIsVerifyingPhoneOtp(true);
    try {
      const res = await verifyOtp(clean, code);
      if (res.success) {
        setIsPhoneVerifiedLocally(true);
        setVerifiedPhone(clean);
        if (user?.id) {
          localStorage.setItem(`screww_verified_phone_${user.id}`, clean);
        }
        setIsPhoneOtpSent(false);
        setPhoneOtpInput("");
        toast.success("Phone number verified successfully!");
      } else {
        toast.error(res.message || "Invalid OTP code. Please check and try again.");
      }
    } catch {
      toast.error("Failed to verify OTP.");
    } finally {
      setIsVerifyingPhoneOtp(false);
    }
  };

  const [unverifiedPhoneWarningOpen, setUnverifiedPhoneWarningOpen] = useState<boolean>(false);

  const handleProceedWithoutPhone = () => {
    // Treat unverified number as not given
    setPhone("");
    setIsPhoneOtpSent(false);
    setPhoneOtpInput("");
    setIsPhoneVerifiedLocally(false);
    setUnverifiedPhoneWarningOpen(false);
    // Smoothly advance to step 2
    setCurrentStep(1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const [bio, setBio] = useState("");
  const [languages, setLanguages] = useState<string[]>([]);
  const [customLanguage, setCustomLanguage] = useState("");
  const [selectedBannerUrl, setSelectedBannerUrl] = useState("/screww-default-banner.svg");
  const [customBannerFile, setCustomBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string>("/screww-default-banner.svg");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string>("");
  const [cropModalOpen, setCropModalOpen] = useState<boolean>(false);
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);

  // Step 2: Experience & Pricing
  const [yearsExperience, setYearsExperience] = useState("");
  const [areasServed, setAreasServed] = useState("");
  const [pricingRates, setPricingRates] = useState<PricingRate[]>([
    { id: "rate-1", title: "", min: "", max: "", unit: "" }
  ]);
  const [pricingMin, setPricingMin] = useState("");
  const [pricingMax, setPricingMax] = useState("");
  const [pricingUnit, setPricingUnit] = useState("");

  const handleAddPricingRate = () => {
    setPricingRates((prev) => [
      ...prev,
      {
        id: `rate-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        title: "",
        min: "",
        max: "",
        unit: "",
      },
    ]);
  };

  const handleRemovePricingRate = (index: number) => {
    if (pricingRates.length <= 1) return;
    setPricingRates((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (next[0]) {
        setPricingMin(next[0].min);
        setPricingMax(next[0].max);
        setPricingUnit(next[0].unit);
      }
      return next;
    });
  };

  const handleRateChange = (index: number, field: keyof PricingRate, value: string) => {
    setPricingRates((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      if (index === 0) {
        if (field === "min") setPricingMin(value);
        if (field === "max") setPricingMax(value);
        if (field === "unit") setPricingUnit(value);
      }
      return next;
    });
    clearError(`pricingMin_${index}`);
    clearError(`pricingMax_${index}`);
    clearError(`pricingUnit_${index}`);
    clearError("pricingRates");
  };

  // Pre-fill from database or user metadata as soon as auth resolves
  useEffect(() => {
    if (user) {
      const initialCat = getInitialCategory(user);
      if (initialCat) {
        setCategory(initialCat);
        if (initialCat === "other") {
          const customName = user?.user_metadata?.custom_trade || user?.user_metadata?.occupation || "";
          if (customName && customName !== "Professional") {
            setCustomTrade(customName);
          }
        }
      }
      
      if (!isEmailSignup) {
        const cleanPhone = (
          user?.user_metadata?.phone ||
          (user as any)?.phone ||
          (user?.email && user.email.toLowerCase().endsWith("@screww.in") ? user.email.split("@")[0] : "") ||
          (user.id ? localStorage.getItem(`screww_verified_phone_${user.id}`) : "") ||
          ""
        ).replace(/\D/g, "").slice(-10);

        if (cleanPhone && cleanPhone.length === 10) {
          setPhone(cleanPhone);
          setVerifiedPhone(cleanPhone);
        }
      }
      // Do not auto-assign personal user full_name as the business/contractor name.
      // Contractor explicitly enters their business name or can choose to use personal name.

      // Concurrently query database profile to load whatever details the contractor gave
      const loadProfile = async () => {
        try {
          let localBackupData: any = {};
          try {
            const raw = localStorage.getItem(`screww_contractor_profile_${user.id}`);
            if (raw) localBackupData = JSON.parse(raw);
          } catch (e) {}

          const { data: cData } = await supabase
            .from("contractor_profiles")
            .select("*, profiles(full_name, phone, avatar_url)")
            .eq("user_id", user.id)
            .maybeSingle();

          const refContacts = (typeof cData?.reference_contacts === "object" && !Array.isArray(cData?.reference_contacts)) 
            ? (cData?.reference_contacts as any) 
            : {};
          const refSpecialty = refContacts?.specialty_title || localBackupData?.custom_trade || user?.user_metadata?.custom_trade;

          const pAvatar = (Array.isArray(cData?.profiles) ? cData.profiles[0]?.avatar_url : (cData?.profiles as any)?.avatar_url) || 
            refContacts?.avatar_url || 
            user?.user_metadata?.avatar_url ||
            localBackupData.avatar_url;
          if (
            pAvatar &&
            !pAvatar.includes("placeholder") &&
            !pAvatar.includes("contr_1") &&
            !pAvatar.includes("hero-clean-bg") &&
            !pAvatar.includes("/posts/") &&
            !pAvatar.includes("/portfolio/")
          ) {
            setAvatarPreview(pAvatar);
          }

          const isStandardCat = CATEGORIES.some(c => (c.value as string) === (cData?.category as string) && c.value !== "other");
          let resolvedCat = "";
          if (refSpecialty && refSpecialty !== "Professional" && (!isStandardCat || cData?.category === "general")) {
            resolvedCat = "other";
            setCustomTrade(refSpecialty);
          } else if (cData?.category && cData.category !== "general") {
            resolvedCat = cData.category;
          } else {
            resolvedCat = getInitialCategory(user);
            if (resolvedCat === "other") {
              const cust = user?.user_metadata?.custom_trade || user?.user_metadata?.occupation || "";
              if (cust && cust !== "Professional") setCustomTrade(cust);
            }
          }

          if (resolvedCat) {
            setCategory(resolvedCat);
          }

          const customBanner = refContacts?.banner_url || localBackupData.banner_url || (cData as any)?.banner_url;
          if (customBanner && customBanner !== "white") {
            setSelectedBannerUrl(customBanner);
            setBannerPreview(customBanner);
          } else {
            setSelectedBannerUrl("/screww-default-banner.svg");
            setBannerPreview("/screww-default-banner.svg");
          }

          const existingLanguages = Array.isArray(refContacts?.languages)
            ? refContacts.languages
            : (Array.isArray(localBackupData.languages) ? localBackupData.languages : Array.isArray(user?.user_metadata?.languages) ? user.user_metadata.languages : null);
          if (existingLanguages && existingLanguages.length > 0) {
            setLanguages(existingLanguages);
          }

          if (cData) {
            const rawBiz = cData.business_name;
            const personalName = user?.user_metadata?.full_name || (cData.profiles as any)?.full_name || "";
            // Only auto-fill if contractor previously completed onboarding with this name, or has explicitly entered a distinct company name
            if (cData.onboarding_completed) {
              const validBiz = (rawBiz && rawBiz !== "My Business") ? rawBiz : personalName;
              if (validBiz) setBusinessName(validBiz);
            } else if (rawBiz && rawBiz !== "My Business" && rawBiz !== personalName) {
              setBusinessName(rawBiz);
            }

            if (!isEmailSignup) {
              const rawPPhone = (Array.isArray(cData.profiles) ? cData.profiles[0]?.phone : (cData.profiles as any)?.phone) || user?.user_metadata?.phone || (user as any)?.phone;
              const pPhone = (rawPPhone || "").replace(/\D/g, "").slice(-10);
              if (pPhone && pPhone.length === 10) {
                setPhone(pPhone);
                setVerifiedPhone(pPhone);
              }
            }

            // Only load saved draft rates and experience if contractor had actually filled them
            if (cData.onboarding_completed) {
              if (cData.years_experience && cData.years_experience > 0) setYearsExperience(String(cData.years_experience));

              const loadedRates = refContacts?.pricing_rates;
              if (Array.isArray(loadedRates) && loadedRates.length > 0 && (loadedRates[0].min || loadedRates[0].max)) {
                const formattedRates: PricingRate[] = loadedRates.map((r: any, idx: number) => ({
                  id: r.id || `rate-${idx + 1}`,
                  title: r.title || "",
                  min: String(r.min ?? r.pricing_min ?? ""),
                  max: String(r.max ?? r.pricing_max ?? ""),
                  unit: r.unit || r.pricing_unit || "sq.ft",
                }));
                setPricingRates(formattedRates);
                if (formattedRates[0]) {
                  setPricingMin(formattedRates[0].min);
                  setPricingMax(formattedRates[0].max);
                  setPricingUnit(formattedRates[0].unit);
                }
              } else if (cData.pricing_min && cData.pricing_min > 0) {
                setPricingMin(String(cData.pricing_min));
                if (cData.pricing_max) setPricingMax(String(cData.pricing_max));
                const u = refContacts?.pricing_unit || "sq.ft";
                setPricingUnit(u);
                setPricingRates([
                  {
                    id: "rate-1",
                    title: "",
                    min: String(cData.pricing_min),
                    max: String(cData.pricing_max || ""),
                    unit: u,
                  }
                ]);
              }

              if (cData.bio && !cData.bio.includes("providing high-quality construction services") && !cData.bio.includes("Welcome to")) {
                setBio(cData.bio);
              }
              if (cData.areas_served && cData.areas_served.length > 0) {
                setAreasServed(cData.areas_served.join(", "));
              }
            }
          }
        } catch (err) {
          console.warn("Could not load initial contractor profile in onboarding:", err);
        }
      };

      loadProfile();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleCategoryChange = (val: string) => {
    setCategory(val);
  };

  const progress = ((currentStep + 1) / STEPS.length) * 100;

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCustomBannerFile(file);
      const compressed = await compressImage(file, 1400, 600, 0.78);
      setBannerPreview(compressed);
      setSelectedBannerUrl(compressed);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setCropImageSrc(reader.result as string);
        setCropModalOpen(true);
      };
      reader.readAsDataURL(file);
      e.target.value = "";
    }
  };

  const handleCropSave = async (croppedFile: File, croppedPreviewUrl: string) => {
    setAvatarFile(croppedFile);
    setAvatarPreview(croppedPreviewUrl);
    try {
      const compressed = await compressImage(croppedFile, 400, 400, 0.82);
      if (compressed) {
        setAvatarPreview(compressed);
      }
    } catch (err) {
      console.warn("Avatar compression error:", err);
    }
  };

  // Step 3: Work Showcase & Posts (Optional)
  const [workPosts, setWorkPosts] = useState<{
    id: string;
    file?: File;
    previewUrl: string;
    description: string;
  }[]>([]);

  const handleWorkPostAdd = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      const compressed = await compressImage(file, 1000, 800, 0.75);
      const newId = `wp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      setWorkPosts((prev) => [
        ...prev,
        {
          id: newId,
          file,
          previewUrl: compressed,
          description: "",
        },
      ]);
    }
  };

  const updateWorkPostDescription = (id: string, description: string) => {
    setWorkPosts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, description } : item))
    );
  };

  const removeWorkPost = (id: string) => {
    setWorkPosts((prev) => prev.filter((item) => item.id !== id));
  };

  const uploadFile = async (file: File, folder: string): Promise<string> => {
    try {
      const ext = file.name.split(".").pop();
      const path = `${user!.id}/${folder}/${Date.now()}.${ext}`;
      const { data, error } = await supabase.storage.from("contractor-uploads").upload(path, file, { upsert: true });
      if (error) {
        console.warn("Storage upload rejected, falling back to compressed data URL:", error.message);
        return await compressImage(file, folder === "avatars" ? 400 : 1000, folder === "avatars" ? 400 : 700, 0.8);
      }
      const { data: urlData } = supabase.storage.from("contractor-uploads").getPublicUrl(data.path);
      return urlData.publicUrl;
    } catch (e) {
      console.warn("Storage upload exception, falling back to compressed data URL:", e);
      return await compressImage(file, folder === "avatars" ? 400 : 1000, folder === "avatars" ? 400 : 700, 0.8);
    }
  };

  const handleComplete = async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const govtIdUrl = "";
      const businessRegUrl = "";

      // Upload custom banner if provided
      let finalBannerUrl = selectedBannerUrl || "/screww-default-banner.svg";
      if (customBannerFile) {
        finalBannerUrl = await uploadFile(customBannerFile, "banners");
      }

      // Upload avatar if provided
      let finalAvatarUrl = (
        avatarPreview &&
        !avatarPreview.includes("placeholder") &&
        !avatarPreview.includes("contr_1") &&
        !avatarPreview.includes("hero-clean-bg") &&
        !avatarPreview.includes("/posts/") &&
        !avatarPreview.includes("/portfolio/")
      ) ? avatarPreview : "";
      if (avatarFile) {
        finalAvatarUrl = await uploadFile(avatarFile, "avatars");
        try {
          await supabase.from("profiles").update({ avatar_url: finalAvatarUrl }).eq("id", user.id);
        } catch (e) {
          console.warn("Could not update profile avatar:", e);
        }
      }

      const finalContractorName = sanitizeContractorName([
        businessName,
        user?.user_metadata?.business_name,
        user?.user_metadata?.full_name,
        user?.email ? user.email.split("@")[0] : null,
      ], "Contractor");

      // Ensure profiles table has genuine full_name & avatar_url persisted
      try {
        await supabase.from("profiles").upsert({
          id: user.id,
          full_name: finalContractorName,
          avatar_url: finalAvatarUrl || null,
        });
      } catch (e) {
        console.warn("Could not upsert profile:", e);
      }

      // Upload work showcase / posts images if any
      const uploadedPortfolioUrls: string[] = [];
      const socialPostsList: any[] = [];

      for (let i = 0; i < workPosts.length; i++) {
        const item = workPosts[i];
        let mediaUrl = item.previewUrl;
        if (item.file) {
          try {
            const uploaded = await uploadFile(item.file, "posts");
            if (uploaded) mediaUrl = uploaded;
          } catch (e) {
            console.warn("Work post media upload fallback:", e);
          }
        }
        if (mediaUrl) {
          uploadedPortfolioUrls.push(mediaUrl);
        }

        socialPostsList.push({
          id: `post_${Date.now()}_${i}`,
          contractorId: user.id,
          contractorName: finalContractorName,
          contractorAvatar: finalAvatarUrl,
          trade: selectedCategoryLabel,
          content: item.description?.trim() || "Showcase work update.",
          media: mediaUrl ? [{ type: "image", url: mediaUrl }] : [],
          createdAt: new Date().toISOString(),
          likesCount: 0,
          comments: [],
          sharesCount: 0,
        });
      }

      const primaryRate = pricingRates[0] || { min: pricingMin, max: pricingMax, unit: pricingUnit };
      const resolvedMin = parseFloat(primaryRate.min) || parseFloat(pricingMin) || 0;
      const resolvedMax = parseFloat(primaryRate.max) || parseFloat(pricingMax) || 0;
      const resolvedUnit = (primaryRate.unit || pricingUnit || "sq.ft").trim();

      const cleanVerifiedPhone = isPhoneVerified ? phone.replace(/\D/g, "").slice(-10) : "";

      const referenceData = {
        contacts: cleanVerifiedPhone ? [{ type: "phone", value: cleanVerifiedPhone }] : [],
        phone: cleanVerifiedPhone || null,
        banner_url: finalBannerUrl,
        languages: languages,
        pricing_min: resolvedMin,
        pricing_max: resolvedMax,
        pricing_unit: resolvedUnit,
        pricing_rates: pricingRates,
        portfolio_images: uploadedPortfolioUrls,
        avatar_url: finalAvatarUrl,
        specialty_title: selectedCategoryLabel || (category === "other" ? customTrade.trim() : "Professional"),
        social_posts: socialPostsList,
      };

      const normalizedCategory = normalizeCategoryToEnum(category === "other" ? (customTrade.trim() || "general") : category);

      const profilePayload: any = {
        user_id: user.id,
        business_name: finalContractorName,
        category: normalizedCategory as any,
        years_experience: parseInt(yearsExperience) || 0,
        areas_served: areasServed.split(",").map((s) => s.trim()).filter(Boolean),
        pricing_min: resolvedMin,
        pricing_max: resolvedMax,
        bio: bio.trim(),
        govt_id_url: govtIdUrl,
        business_registration_url: businessRegUrl,
        reference_contacts: referenceData as any,
        verification_level: govtIdUrl ? 2 : 1,
        is_verified: false,
        onboarding_completed: true,
        approval_status: 'approved',
      };

      let contractorProfileId = user.id;

      // Check if profile row already exists (e.g. created on signup by DB trigger)
      const { data: existingProfile } = await supabase
        .from("contractor_profiles")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (existingProfile?.id) {
        contractorProfileId = existingProfile.id;
        const { error: updateError } = await supabase
          .from("contractor_profiles")
          .update(profilePayload)
          .eq("id", existingProfile.id);
        if (updateError) {
          console.warn("Update error on contractor_profiles:", updateError);
        }
      } else {
        const { data: newProfile, error: insertError } = await supabase
          .from("contractor_profiles")
          .insert(profilePayload)
          .select()
          .single();
        if (newProfile?.id) {
          contractorProfileId = newProfile.id;
        } else if (insertError) {
          console.warn("Insert error on contractor_profiles, attempting upsert fallback:", insertError);
          const { data: upserted } = await supabase
            .from("contractor_profiles")
            .upsert(profilePayload, { onConflict: 'user_id' })
            .select()
            .single();
          if (upserted?.id) contractorProfileId = upserted.id;
        }
      }

      // Also insert into contractor_portfolio table
      for (let i = 0; i < workPosts.length; i++) {
        const item = workPosts[i];
        const url = uploadedPortfolioUrls[i] || item.previewUrl;
        if (url) {
          try {
            await supabase.from("contractor_portfolio").insert({
              contractor_id: contractorProfileId,
              title: item.description?.trim() || `Work Project ${i + 1}`,
              image_url: url,
            });
          } catch (e) {
            console.warn("contractor_portfolio insert warning:", e);
          }
        }
      }

      // Save entered past projects to contractor_project_experiences
      if (pastProjects && pastProjects.length > 0) {
        for (const proj of pastProjects) {
          try {
            await saveContractorProject(proj, contractorProfileId, user.id);
          } catch (projErr) {
            console.warn("Could not save project during onboarding:", projErr);
          }
        }
        try {
          localStorage.removeItem(`screww_onboarding_projects_${user.id}`);
        } catch {}
      }

      // Save social posts locally for instant feed rendering
      if (socialPostsList.length > 0) {
        const postsJson = JSON.stringify(socialPostsList);
        localStorage.setItem(`screww_contractor_posts_${contractorProfileId}`, postsJson);
        localStorage.setItem(`screww_contractor_posts_${user.id}`, postsJson);
      }

      // Save user metadata if session exists
      try {
        await supabase.auth.updateUser({
          data: {
            onboarding_completed: true,
            banner_url: finalBannerUrl,
            pricing_min: resolvedMin,
            pricing_max: resolvedMax,
            pricing_unit: resolvedUnit,
            pricing_rates: pricingRates,
            portfolio_images: uploadedPortfolioUrls,
            business_name: businessName || user?.user_metadata?.full_name,
            avatar_url: finalAvatarUrl,
            bio: bio,
            category: normalizedCategory,
            occupation: selectedCategoryLabel,
            custom_trade: category === "other" ? customTrade.trim() : null,
          }
        });
      } catch (metaErr) {
        console.warn("Auth metadata update warning:", metaErr);
      }

      // Try direct RPC function (runs with SECURITY DEFINER to bypass RLS and persist DB changes for all users)
      try {
        await (supabase.rpc as any)("save_contractor_profile_direct", {
          p_user_id: user.id,
          p_business_name: finalContractorName,
          p_category: normalizedCategory,
          p_bio: bio,
          p_years_experience: parseInt(yearsExperience) || 0,
          p_pricing_min: resolvedMin,
          p_pricing_max: resolvedMax,
          p_pricing_unit: resolvedUnit,
          p_areas_served: areasServed.split(",").map((s) => s.trim()).filter(Boolean),
          p_avatar_url: finalAvatarUrl,
          p_banner_url: finalBannerUrl,
          p_portfolio_images: uploadedPortfolioUrls,
          p_reference_contacts: referenceData,
          p_onboarding_completed: true,
        });
      } catch (rpcErr) {
        console.warn("save_contractor_profile_direct RPC warning:", rpcErr);
      }

      // Save user-scoped local backup so dashboard loads immediately without RLS or sync delay
      localStorage.setItem(`screww_onboarding_completed_${user.id}`, "true");
      localStorage.removeItem("screww_onboarding_completed");
      localStorage.removeItem("screww_contractor_profile"); // Purge legacy shared key to prevent DP contamination
      localStorage.setItem(`screww_contractor_profile_${user.id}`, JSON.stringify({
        ...profilePayload,
        id: contractorProfileId,
        avatar_url: finalAvatarUrl,
        banner_url: finalBannerUrl,
        pricing_min: resolvedMin,
        pricing_max: resolvedMax,
        pricing_unit: resolvedUnit,
        pricing_rates: pricingRates,
        portfolio_images: uploadedPortfolioUrls,
        custom_trade: category === "other" ? customTrade.trim() : null,
      }));

      // Update phone, avatar, and business name in profile
      const profileUpdates: any = {};
      if (!isEmailSignup && phone && phone.replace(/\D/g, "").length === 10) {
        profileUpdates.phone = phone;
      }
      if (isEmailSignup && user?.email && !user.email.endsWith("@screww.in")) {
        profileUpdates.email = user.email;
      }
      if (finalAvatarUrl) profileUpdates.avatar_url = finalAvatarUrl;
      if (finalContractorName && !isGenericContractorName(finalContractorName)) {
        profileUpdates.full_name = finalContractorName;
      }
      if (Object.keys(profileUpdates).length > 0) {
        try {
          await supabase.from("profiles").update(profileUpdates).eq("id", user.id);
        } catch (e) {
          console.warn("Could not update profile fields in profiles:", e);
        }
      }

      // Create in-app notification thanking the user for setting up their account
      try {
        await createNotification({
          userId: user.id,
          type: "general",
          title: "Welcome to SCREWW!",
          message: "Thank you for setting up your account! Your profile is now live and ready to connect with clients.",
          link: "/dashboard",
          data: {
            contractor_id: contractorProfileId,
            type: "account_setup_complete",
          },
        });
      } catch (notifErr) {
        console.warn("Could not create welcome notification:", notifErr);
      }

      toast.success("Thank you for setting up your account! Welcome to SCREWW.");
      
      navigate("/dashboard");
    } catch (error: any) {
      console.error("handleComplete error:", error);
      toast.error(error.message || "Something went wrong creating profile");
    } finally {
      setIsLoading(false);
    }
  };

  const canProceed = () => {
    if (currentStep === 0) {
      const cleanP = phone.replace(/\D/g, "");
      const contactValid = isPhoneSignup
        ? cleanP.length === 10
        : (Boolean(user?.email && user.email.includes("@")) && (cleanP.length === 0 || cleanP.length === 10));

      return (
        businessName.trim().length > 0 &&
        contactValid &&
        category.trim().length > 0 &&
        (category !== "other" || customTrade.trim().length > 0) &&
        bio.trim().length > 0
      );
    }
    if (currentStep === 1) {
      if (!yearsExperience || parseInt(yearsExperience) < 0) return false;
      if (!areasServed.trim()) return false;
      if (!pricingRates || pricingRates.length === 0) return false;
      for (const r of pricingRates) {
        const minVal = parseFloat(r.min);
        const maxVal = parseFloat(r.max);
        if (isNaN(minVal) || minVal <= 0) return false;
        if (!isNaN(maxVal) && maxVal > 0 && maxVal <= minVal) return false;
        if (!r.unit || !r.unit.trim()) return false;
      }
      return true;
    }
    if (currentStep === 2) {
      return true; // Past Projects are optional
    }
    if (currentStep === 3) {
      return true; // Portfolio photos and posts are optional
    }
    return true;
  };

  const handleContinue = () => {
    const errors: Record<string, string> = {};

    if (currentStep === 0) {
      if (!businessName.trim()) {
        errors.businessName = "Please enter your Business or Contractor Name *";
      }
      if (isPhoneSignup) {
        if (phone.replace(/\D/g, "").length !== 10) {
          errors.phone = "Please enter a valid 10-digit Mobile Number *";
        }
      } else {
        if (!user?.email || !user.email.includes("@")) {
          errors.email = "Please sign in with a valid verified email address *";
        }
        if (phone && phone.replace(/\D/g, "").length !== 10) {
          errors.phone = "Phone number must be exactly 10 digits";
        }
      }
      if (!category) {
        errors.category = "Please select your Occupation / Trade *";
      }
      if (category === "other" && !customTrade.trim()) {
        errors.customTrade = "Please specify your Custom Construction Trade *";
      }
      if (!bio.trim()) {
        errors.bio = "Please enter or review your Professional Bio *";
      }

      if (Object.keys(errors).length > 0) {
        setFormErrors(errors);
        const firstKey = Object.keys(errors)[0];
        toast.error(errors[firstKey]);
        const idMap: Record<string, string> = {
          businessName: "bizName",
          phone: "phone",
          email: "email",
          category: "category",
          customTrade: "customTrade",
          bio: "bio",
        };
        const el = document.getElementById(idMap[firstKey] || firstKey);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        el?.focus();
        return;
      }

      // If email signup user typed a 10-digit phone number but hasn't verified OTP, show warning
      if (!isPhoneSignup && phone.replace(/\D/g, "").length > 0 && !isPhoneVerified) {
        setUnverifiedPhoneWarningOpen(true);
        return;
      }
    } else if (currentStep === 1) {
      if (!yearsExperience || parseInt(yearsExperience) < 0) {
        errors.yearsExperience = "Please enter your Years of Professional Experience *";
      }
      if (!areasServed.trim()) {
        errors.areasServed = "Please specify your Primary Service City *";
      }
      if (!pricingRates || pricingRates.length === 0) {
        errors.pricingRates = "Please add at least one pricing metric *";
      }
      for (let i = 0; i < pricingRates.length; i++) {
        const r = pricingRates[i];
        const minVal = parseFloat(r.min);
        const maxVal = parseFloat(r.max);
        if (isNaN(minVal) || minVal <= 0) {
          errors[`pricingMin_${i}`] = `Rate #${i + 1}: Please enter a valid starting min price (₹) *`;
        }
        if (!isNaN(maxVal) && maxVal > 0 && maxVal <= minVal) {
          errors[`pricingMax_${i}`] = `Rate #${i + 1}: Maximum price must be greater than minimum price *`;
        }
        if (!r.unit || !r.unit.trim()) {
          errors[`pricingUnit_${i}`] = `Rate #${i + 1}: Metric after "per" is mandatory (e.g. sq ft, metre, day, point) *`;
        }
      }

      if (Object.keys(errors).length > 0) {
        setFormErrors(errors);
        const firstKey = Object.keys(errors)[0];
        toast.error(errors[firstKey]);
        const idMap: Record<string, string> = {
          yearsExperience: "yearsExp",
          areasServed: "areasServedWrapper",
          pricingRates: "pricingRatesHeader",
        };
        let targetId = idMap[firstKey] || firstKey;
        if (firstKey.startsWith("pricingMin_")) {
          const idx = firstKey.replace("pricingMin_", "");
          targetId = `rate-min-${idx}`;
        } else if (firstKey.startsWith("pricingUnit_")) {
          const idx = firstKey.replace("pricingUnit_", "");
          targetId = `rate-unit-${idx}`;
        } else if (firstKey.startsWith("pricingMax_")) {
          const idx = firstKey.replace("pricingMax_", "");
          targetId = `rate-max-${idx}`;
        }
        const el = document.getElementById(targetId);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        el?.focus();
        return;
      }
    } else if (currentStep === 2) {
      // Past Projects section is optional — contractor can proceed with or without previous projects
    } else if (currentStep === 3) {
      // Portfolio gallery & posts are optional
    }

    setFormErrors({});
    setCurrentStep((s) => s + 1);
  };

  const fadeVariants = {
    initial: { opacity: 0, x: 20 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -20 },
  };

  const selectedCategoryLabel = !category
    ? ""
    : category === "other"
    ? (customTrade.trim() || "Specialist Contractor")
    : (CATEGORIES.find(c => c.value === category)?.label || "");

  // Show spinner while auth session is resolving (e.g. right after signup)
  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground font-medium">Setting up your account...</p>
        </div>
      </div>
    );
  }

  const isInterior = category === "interior_designer" || category.includes("interior");
  const isArchitect = category === "architect" || category.includes("planner");

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="border-b border-border/60 bg-white sticky -top-px z-40 pt-[env(safe-area-inset-top,0px)] shadow-[0_-100px_0_0_#ffffff,0_1px_2px_0_rgb(0_0_0_/_0.05)] before:content-[''] before:absolute before:inset-x-0 before:-top-32 before:h-32 before:bg-white before:pointer-events-none">
        <div className="container flex h-16 items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/screww-logo-original.png" alt="SCREWW Logo" className="h-11 w-auto object-contain" />
            <span className="font-display font-black text-xl tracking-wider text-black">SCREWW</span>
            <span className={`hidden sm:inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full ${
              isInterior 
                ? "bg-purple-100 text-purple-800 border border-purple-200" 
                : isArchitect 
                ? "bg-blue-100 text-blue-800 border border-blue-200" 
                : "bg-primary/10 text-primary border border-primary/20"
            }`}>
              {isInterior ? "Interior Designer Studio Setup" : isArchitect ? "Architect & Planner Setup" : "Contractor Setup"}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-muted-foreground font-medium hidden md:inline-flex items-center gap-1">
              <span className="text-red-500 font-bold">*</span> Compulsory fields
            </span>
            <span className="text-xs font-bold text-muted-foreground">
              Step <span className="text-primary font-black">{currentStep + 1}</span> of {STEPS.length}
            </span>
          </div>
        </div>
      </header>

      {/* Main Container with 2-Column Wizard + Live Side Screen Preview */}
      <div className="container py-8 max-w-7xl flex-1 flex flex-col justify-center">
        
        {/* Step Progress Pills */}
        <div className="max-w-4xl mx-auto w-full mb-8">
          <Progress value={progress} className="h-2 mb-4 bg-gray-200" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {STEPS.map((s, i) => (
              <button
                key={s.label}
                onClick={() => i < currentStep && setCurrentStep(i)}
                disabled={i > currentStep}
                className={`flex items-center gap-2 p-2 rounded-xl text-left transition-all ${
                  i === currentStep
                    ? "bg-white shadow-sm border border-primary/20 text-primary"
                    : i < currentStep
                    ? "text-neutral-900 hover:bg-white/60 cursor-pointer"
                    : "text-muted-foreground opacity-50 cursor-not-allowed"
                }`}
              >
                <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                  i < currentStep 
                    ? "bg-neutral-900 text-white" 
                    : i === currentStep 
                    ? "bg-primary text-white shadow-xs" 
                    : "bg-muted text-muted-foreground"
                }`}>
                  {i < currentStep ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
                </div>
                <div className="hidden sm:block truncate">
                  <p className="text-xs font-bold leading-none">{s.label}</p>
                  <p className="text-[10px] text-muted-foreground truncate mt-0.5">{s.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Left Column: Active Step Form */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-gray-200 shadow-sm p-6 sm:p-8">
            <AnimatePresence mode="wait">
              {/* STEP 1: BASIC INFO & BANNER */}
              {currentStep === 0 && (
                <motion.div key="step0" {...fadeVariants} transition={{ duration: 0.2 }} className="space-y-6">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-primary">Step 1 of 3</span>
                    <h2 className="font-display text-2xl font-bold text-gray-900 mt-1">
                      {isInterior 
                        ? "Tell us about your Interior Design Studio" 
                        : isArchitect 
                        ? "Tell us about your Architectural & Planning Practice" 
                        : "Tell us about your business"}
                    </h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      {isInterior 
                        ? "This information builds your public studio profile, bio and design banner." 
                        : isArchitect 
                        ? "This information builds your public architectural firm profile, bio and banner." 
                        : "This information builds your public profile banner and header."}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-gray-100 border border-gray-200 text-gray-700 text-xs flex items-start gap-2.5 shadow-xs">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-gray-500 mt-0.5" />
                    <div className="leading-relaxed">
                      <span className="font-bold text-gray-900">Note: </span>
                      <span>Only contractors with their own dedicated work teams are allowed to sign up. Individual workers are not eligible for onboarding at this stage.</span>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {/* DP / Avatar Upload */}
                    <div className="space-y-2">
                      <Label className="flex items-center gap-1.5 font-bold">
                        <Camera className="h-4 w-4 text-primary" /> Profile Photo (DP)
                      </Label>
                      <div className="flex items-center gap-4">
                        <div className="relative h-20 w-20 rounded-2xl border-2 border-dashed border-primary/30 bg-muted/40 overflow-hidden flex items-center justify-center shrink-0">
                          {avatarPreview ? (
                            <img src={avatarPreview} alt="Profile" className="h-full w-full object-cover" />
                          ) : (
                            <span className="text-3xl font-black text-primary/40">
                              {(businessName || user?.user_metadata?.full_name || (isInterior ? "I" : isArchitect ? "A" : "C")).charAt(0).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-2 cursor-pointer bg-primary/10 hover:bg-primary/20 text-primary font-bold text-xs px-4 py-2 rounded-xl border border-primary/20 transition-colors">
                              <Upload className="h-3.5 w-3.5" /> {avatarPreview ? "Change Photo" : "Upload Profile Photo"}
                              <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
                            </label>
                            {avatarPreview && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCropImageSrc(avatarPreview);
                                  setCropModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1.5 cursor-pointer bg-secondary hover:bg-secondary/80 text-secondary-foreground font-semibold text-xs px-3 py-2 rounded-xl border border-border transition-colors"
                              >
                                <Crop className="h-3.5 w-3.5" /> Crop / Adjust
                              </button>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-1.5">Interactive crop & zoom enabled · JPG, PNG, WEBP · Max 5MB</p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="bizName" className={formErrors.businessName ? "text-red-600 font-semibold" : ""}>
                          {isInterior ? "Studio / Interior Designer Name" : isArchitect ? "Architectural Practice / Planner Name" : "Business or Contractor Name"} <span className="text-red-500 font-bold">*</span>
                        </Label>
                        {user?.user_metadata?.full_name && !businessName && (
                          <button
                            type="button"
                            onClick={() => {
                              setBusinessName(user.user_metadata.full_name);
                              if (formErrors.businessName) clearError("businessName");
                            }}
                            className="text-[11px] text-primary hover:underline font-semibold cursor-pointer"
                          >
                            Use personal name "{user.user_metadata.full_name}"
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Building2 className={`absolute left-3 top-3 h-4 w-4 ${formErrors.businessName ? "text-red-400" : "text-muted-foreground"}`} />
                        <Input
                          id="bizName"
                          placeholder={isInterior ? "e.g. Aura Living Interior Design Studio" : isArchitect ? "e.g. DesignTech Architectural Associates" : "e.g. Sri Rama Construction & Builders"}
                          className={`pl-10 h-11 transition-colors ${
                            formErrors.businessName 
                              ? "border-red-500 focus-visible:ring-red-500 bg-red-50/20" 
                              : ""
                          }`}
                          value={businessName}
                          onChange={(e) => {
                            setBusinessName(e.target.value);
                            if (formErrors.businessName) clearError("businessName");
                          }}
                          required
                        />
                      </div>
                      {formErrors.businessName && (
                        <p className="text-xs text-red-500 font-semibold flex items-center gap-1.5 mt-1 animate-in fade-in">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>{formErrors.businessName}</span>
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="category" className={`flex items-center gap-1.5 font-bold ${formErrors.category ? "text-red-600" : ""}`}>
                        <Wrench className={`h-4 w-4 ${formErrors.category ? "text-red-500" : "text-primary"}`} /> Occupation / Trade <span className="text-red-500 font-bold">*</span>
                      </Label>
                      <Select 
                        value={category} 
                        onValueChange={(val) => {
                          setCategory(val);
                          if (formErrors.category) clearError("category");
                        }}
                      >
                        <SelectTrigger id="category" className={`h-11 transition-colors ${formErrors.category ? "border-red-500 focus-visible:ring-red-500 bg-red-50/20" : ""}`}>
                          <SelectValue placeholder="Select your trade / occupation..." />
                        </SelectTrigger>
                        <SelectContent>
                          {CATEGORIES.map((cat) => (
                            <SelectItem key={cat.value} value={cat.value}>
                              {cat.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {formErrors.category ? (
                        <p className="text-xs text-red-500 font-semibold flex items-center gap-1.5 mt-1 animate-in fade-in">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>{formErrors.category}</span>
                        </p>
                      ) : (
                        <p className="text-[11px] text-muted-foreground">Select your primary construction trade, architectural or design specialty.</p>
                      )}
                    </div>

                    {category === "other" && (
                      <div className={`space-y-2 p-3.5 rounded-xl border animate-in fade-in slide-in-from-top-2 transition-all ${
                        formErrors.customTrade 
                          ? "bg-red-50/40 border-red-300" 
                          : "bg-orange-50/70 border-orange-200"
                      }`}>
                        <div className="flex items-center justify-between">
                          <Label htmlFor="customTrade" className={`text-xs font-bold ${formErrors.customTrade ? "text-red-600" : "text-gray-900"}`}>
                            Specify Your Trade / Construction Specialty <span className="text-red-500 font-bold">*</span>
                          </Label>
                          <span className="text-[10px] text-orange-800 font-bold bg-orange-100 px-2 py-0.5 rounded-full border border-orange-200">
                            Custom Trade
                          </span>
                        </div>
                        <Input
                          id="customTrade"
                          type="text"
                          placeholder="e.g. Waterproofing Specialist, Welder & Fabricator, False Ceiling & POP, Demolition, Borewell..."
                          value={customTrade}
                          onChange={(e) => {
                            setCustomTrade(e.target.value);
                            if (formErrors.customTrade) clearError("customTrade");
                          }}
                          className={`h-11 bg-white text-sm font-medium transition-colors ${
                            formErrors.customTrade 
                              ? "border-red-500 focus-visible:ring-red-500 bg-red-50/20" 
                              : "border-orange-300 focus-visible:ring-orange-500"
                          }`}
                          autoFocus
                        />
                        {formErrors.customTrade ? (
                          <p className="text-xs text-red-500 font-semibold flex items-center gap-1.5 mt-1 animate-in fade-in">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>{formErrors.customTrade}</span>
                          </p>
                        ) : (
                          <p className="text-[11px] text-gray-600">
                            Work in another construction field? Enter your exact trade name so clients looking for specialized services can discover and hire you.
                          </p>
                        )}
                      </div>
                    )}

                    {/* Contact Information */}
                    {isPhoneSignup ? (
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <Label htmlFor="phone" className={`flex items-center gap-1.5 text-xs font-semibold ${formErrors.phone ? "text-red-600 font-bold" : "text-gray-700"}`}>
                              Phone / WhatsApp Number (10 digits) <span className="text-red-500">*</span>
                              {isPhoneLocked && <Lock className="h-3.5 w-3.5 text-gray-400" />}
                            </Label>
                            {isPhoneLocked && (
                              <span className="text-[10px] text-neutral-900 font-bold flex items-center gap-1 bg-neutral-100 px-2.5 py-0.5 rounded-full border border-neutral-300 shadow-2xs">
                                <CheckCircle2 className="h-3 w-3 text-neutral-900" /> Phone Verified
                              </span>
                            )}
                          </div>
                          <div className="flex gap-2">
                            <span className={`h-11 px-3 bg-gray-100 border rounded-lg flex items-center text-xs font-semibold select-none ${
                              formErrors.phone ? "border-red-300 text-red-600" : "border-gray-200 text-gray-500"
                            }`}>
                              +91
                            </span>
                            <div className="relative flex-1">
                              <Input
                                id="phone"
                                type="tel"
                                placeholder="9876543210"
                                className={`h-11 font-mono tracking-wider transition-colors ${
                                  isPhoneLocked 
                                    ? "bg-gray-100 text-gray-800 border-gray-200 cursor-not-allowed select-none font-semibold focus-visible:ring-0 pr-10" 
                                    : formErrors.phone 
                                    ? "border-red-500 focus-visible:ring-red-500 bg-red-50/20" 
                                    : ""
                                }`}
                                value={phone}
                                readOnly={isPhoneLocked}
                                tabIndex={isPhoneLocked ? -1 : 0}
                                onChange={(e) => {
                                  if (!isPhoneLocked) {
                                    const val = e.target.value.replace(/\D/g, "").slice(0, 10);
                                    setPhone(val);
                                    if (formErrors.phone) clearError("phone");
                                  }
                                }}
                                title={isPhoneLocked ? "Mobile number is locked to your verified account from signup and cannot be changed." : undefined}
                                required
                              />
                              {isPhoneLocked && (
                                <Lock className="absolute right-3.5 top-3.5 h-4 w-4 text-gray-400 pointer-events-none" />
                              )}
                            </div>
                          </div>
                          {formErrors.phone && (
                            <p className="text-xs text-red-500 font-semibold flex items-center gap-1.5 mt-1 animate-in fade-in">
                              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                              <span>{formErrors.phone}</span>
                            </p>
                          )}
                          {isPhoneLocked ? (
                            <p className="text-[11px] text-gray-500 flex items-center gap-1.5 mt-1 font-medium">
                              <Lock className="h-3 w-3 text-neutral-700 shrink-0" />
                              <span>Locked to your verified mobile number from signup and cannot be changed.</span>
                            </p>
                          ) : !formErrors.phone && (
                            <p className="text-[11px] text-muted-foreground mt-1">
                              Enter your 10-digit mobile number for customer contact.
                            </p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <Label htmlFor="email" className={`flex items-center gap-1.5 text-xs font-semibold ${formErrors.email ? "text-red-600 font-bold" : "text-gray-700"}`}>
                              <Mail className="h-3.5 w-3.5 text-primary" /> Email Address <span className="text-red-500">*</span>
                              <Lock className="h-3.5 w-3.5 text-gray-400" />
                            </Label>
                            <span className="text-[10px] text-neutral-900 font-bold flex items-center gap-1 bg-neutral-100 px-2.5 py-0.5 rounded-full border border-neutral-300 shadow-2xs">
                              <CheckCircle2 className="h-3 w-3 text-neutral-900" /> Email Verified
                            </span>
                          </div>
                          <div className="relative">
                            <Input
                              id="email"
                              type="email"
                              className="h-11 bg-gray-100 text-gray-800 border-gray-200 cursor-not-allowed select-none font-semibold focus-visible:ring-0 pr-10"
                              value={user?.email || ""}
                              readOnly
                              tabIndex={-1}
                              title="Email address is locked to your verified account from signup and cannot be changed."
                            />
                            <Lock className="absolute right-3.5 top-3.5 h-4 w-4 text-gray-400 pointer-events-none" />
                          </div>
                          {formErrors.email && (
                            <p className="text-xs text-red-500 font-semibold flex items-center gap-1.5 mt-1 animate-in fade-in">
                              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                              <span>{formErrors.email}</span>
                            </p>
                          )}
                          <p className="text-[11px] text-gray-500 flex items-center gap-1.5 mt-1 font-medium">
                            <Lock className="h-3 w-3 text-neutral-700 shrink-0" />
                            <span>Locked to your verified email address from signup and cannot be changed.</span>
                          </p>
                        </div>

                        {/* Phone / WhatsApp for Email Signups (Optional with OTP verification) */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <Label htmlFor="phone" className={`flex items-center gap-1.5 text-xs font-semibold ${formErrors.phone ? "text-red-600 font-bold" : "text-gray-700"}`}>
                              Phone / WhatsApp Number (10 digits)
                              <span className="text-xs text-muted-foreground font-normal">(Optional)</span>
                            </Label>
                            {isPhoneVerified ? (
                              <span className="text-[10px] text-neutral-900 font-bold flex items-center gap-1 bg-neutral-100 px-2.5 py-0.5 rounded-full border border-neutral-300 shadow-2xs">
                                <CheckCircle2 className="h-3 w-3 text-neutral-900" /> Phone Verified
                              </span>
                            ) : phone.replace(/\D/g, "").length === 10 ? (
                              <button
                                type="button"
                                onClick={handleSendPhoneOtp}
                                disabled={isSendingPhoneOtp}
                                className="text-xs text-neutral-900 hover:text-black font-bold underline cursor-pointer flex items-center gap-1"
                              >
                                {isSendingPhoneOtp ? "Sending OTP..." : isPhoneOtpSent ? "Resend OTP" : "Verify with OTP"}
                              </button>
                            ) : null}
                          </div>
                          <div className="flex gap-2">
                            <span className={`h-11 px-3 bg-gray-100 border rounded-lg flex items-center text-xs font-semibold select-none ${
                              formErrors.phone ? "border-red-300 text-red-600" : "border-gray-200 text-gray-500"
                            }`}>
                              +91
                            </span>
                            <div className="relative flex-1">
                              <Input
                                id="phone"
                                type="tel"
                                placeholder="9876543210"
                                className={`h-11 font-mono tracking-wider transition-colors ${
                                  formErrors.phone 
                                    ? "border-red-500 focus-visible:ring-red-500 bg-red-50/20" 
                                    : ""
                                }`}
                                value={phone}
                                onChange={(e) => {
                                  const val = e.target.value.replace(/\D/g, "").slice(0, 10);
                                  setPhone(val);
                                  if (val !== verifiedPhone) {
                                    setIsPhoneVerifiedLocally(false);
                                  }
                                  if (formErrors.phone) clearError("phone");
                                }}
                              />
                              {isPhoneVerified && (
                                <CheckCircle2 className="absolute right-3.5 top-3.5 h-4 w-4 text-emerald-600 pointer-events-none" />
                              )}
                            </div>
                          </div>

                          {/* Inline OTP Verification Box */}
                          {isPhoneOtpSent && !isPhoneVerified && (
                            <div className="p-3 bg-neutral-100/70 rounded-xl border border-neutral-200 space-y-2 animate-in fade-in">
                              <p className="text-xs text-neutral-700 font-medium">
                                Enter the 6-digit verification code sent to +91 {phone}:
                              </p>
                              <div className="flex items-center gap-2">
                                <Input
                                  type="text"
                                  inputMode="numeric"
                                  maxLength={6}
                                  placeholder="6-digit OTP"
                                  value={phoneOtpInput}
                                  onChange={(e) => setPhoneOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                                  className="w-36 h-10 font-mono tracking-widest text-center text-sm font-bold bg-white"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={handleVerifyPhoneOtp}
                                  disabled={isVerifyingPhoneOtp || phoneOtpInput.replace(/\D/g, "").length !== 6}
                                  className="bg-black hover:bg-neutral-800 text-white font-bold h-10 px-4 rounded-lg cursor-pointer"
                                >
                                  {isVerifyingPhoneOtp ? "Verifying..." : "Confirm OTP"}
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={handleSendPhoneOtp}
                                  disabled={isSendingPhoneOtp}
                                  className="text-xs text-neutral-600 hover:text-black h-10 cursor-pointer"
                                >
                                  Resend
                                </Button>
                              </div>
                            </div>
                          )}

                          {formErrors.phone && (
                            <p className="text-xs text-red-500 font-semibold flex items-center gap-1.5 mt-1 animate-in fade-in">
                              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                              <span>{formErrors.phone}</span>
                            </p>
                          )}
                          <p className="text-[11px] text-muted-foreground mt-1">
                            Optional. Homeowners and clients will use this number to contact you on phone and WhatsApp.
                          </p>

                          {/* Disclaimer */}
                          <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-[11px] text-amber-900 leading-relaxed mt-2.5">
                            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                            <div>
                              <span className="font-bold">Disclaimer: </span>
                              If you do not provide a verified phone number, it will <strong>not be displayed</strong> on your public profile card or search listing. Homeowners and clients will only be able to contact you via your verified email.
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Languages Spoken */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <Label className="flex items-center gap-1.5 font-bold">
                          <Globe className="h-4 w-4 text-primary" /> Languages Known / Spoken
                        </Label>
                        <span className="text-[11px] text-muted-foreground font-medium">
                          {languages.length} selected
                        </span>
                      </div>

                      {/* Popular Quick Select Pills */}
                      <div className="flex flex-wrap gap-1.5">
                        {POPULAR_LANGUAGES.map((lang) => {
                          const isSelected = languages.includes(lang);
                          return (
                            <button
                              key={lang}
                              type="button"
                              onClick={() => {
                                setLanguages((prev) =>
                                  isSelected ? prev.filter((l) => l !== lang) : [...prev, lang]
                                );
                              }}
                              className={`text-xs px-2.5 py-1 rounded-full font-semibold transition-all border ${
                                isSelected
                                  ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                                  : "bg-muted/50 text-gray-700 border-gray-200 hover:bg-gray-100 hover:border-gray-300"
                              }`}
                            >
                              {isSelected ? "✓ " : "+ "}
                              {lang}
                            </button>
                          );
                        })}
                      </div>

                      {/* Add Custom Language */}
                      <div className="flex gap-2 pt-1">
                        <Input
                          placeholder="Add another language (e.g. Marathi, Urdu)..."
                          value={customLanguage}
                          onChange={(e) => setCustomLanguage(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              const trimmed = customLanguage.trim();
                              if (trimmed && !languages.includes(trimmed)) {
                                setLanguages((prev) => [...prev, trimmed]);
                                setCustomLanguage("");
                              }
                            }
                          }}
                          className="h-9 text-xs"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const trimmed = customLanguage.trim();
                            if (trimmed && !languages.includes(trimmed)) {
                              setLanguages((prev) => [...prev, trimmed]);
                              setCustomLanguage("");
                            }
                          }}
                          disabled={!customLanguage.trim()}
                          className="h-9 px-3 text-xs font-bold shrink-0"
                        >
                          <Plus className="h-3.5 w-3.5 mr-1" /> Add
                        </Button>
                      </div>

                      {/* Selected Languages Chips */}
                      {languages.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {languages.map((lang) => (
                            <span
                              key={lang}
                              className="inline-flex items-center gap-1 text-[11px] font-bold bg-primary/10 text-primary px-2.5 py-0.5 rounded-lg border border-primary/20"
                            >
                              {lang}
                              <button
                                type="button"
                                onClick={() => setLanguages((prev) => prev.filter((l) => l !== lang))}
                                className="hover:text-red-600 ml-0.5 cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      <p className="text-[11px] text-muted-foreground">
                        Clients appreciate knowing which regional languages your team speaks for seamless on-site coordination.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="bio" className={formErrors.bio ? "text-red-600 font-semibold" : ""}>
                        Professional Bio & Specialties <span className="text-red-500">*</span>
                      </Label>
                      <Textarea
                        id="bio"
                        placeholder="Enter your professional bio, specialties, services offered, and project standards..."
                        value={bio}
                        onChange={(e) => {
                          setBio(e.target.value);
                          if (formErrors.bio) clearError("bio");
                        }}
                        rows={3}
                        className={`transition-colors ${
                          formErrors.bio 
                            ? "border-red-500 focus-visible:ring-red-500 bg-red-50/20" 
                            : ""
                        }`}
                        required
                      />
                      {formErrors.bio && (
                        <p className="text-xs text-red-500 font-semibold flex items-center gap-1.5 mt-1.5 animate-in fade-in">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>{formErrors.bio}</span>
                        </p>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* STEP 2: EXPERIENCE & PRICING */}
              {currentStep === 1 && (
                <motion.div key="step1" {...fadeVariants} transition={{ duration: 0.2 }} className="space-y-6">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-primary">Step 2 of 3</span>
                    <h2 className="font-display text-2xl font-bold text-gray-900 mt-1">
                      {isInterior 
                        ? "Experience, City & Design Rates" 
                        : isArchitect 
                        ? "Experience, City & Drawing / Planning Rates" 
                        : "Experience, City & Pricing"}
                    </h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      {isInterior 
                        ? "Help homeowners discover your design studio and compare interior styling pricing." 
                        : isArchitect 
                        ? "Help clients discover your architectural practice and compare planning fees." 
                        : "Help clients discover your services and compare prices."}
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="yearsExp" className={formErrors.yearsExperience ? "text-red-600 font-semibold" : ""}>
                        Years of Professional Experience <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        id="yearsExp"
                        type="number"
                        placeholder="e.g. 8"
                        className={`h-11 transition-colors ${
                          formErrors.yearsExperience ? "border-red-500 focus-visible:ring-red-500 bg-red-50/20" : ""
                        }`}
                        value={yearsExperience}
                        onChange={(e) => {
                          setYearsExperience(e.target.value);
                          if (formErrors.yearsExperience) clearError("yearsExperience");
                        }}
                        required
                      />
                      {formErrors.yearsExperience && (
                        <p className="text-xs text-red-500 font-semibold flex items-center gap-1.5 mt-1 animate-in fade-in">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>{formErrors.yearsExperience}</span>
                        </p>
                      )}
                    </div>

                    <div className="space-y-2" id="areasServedWrapper">
                      <Label className={formErrors.areasServed ? "text-red-600 font-semibold" : ""}>
                        Primary Service City (Type to search) <span className="text-red-500">*</span>
                      </Label>
                      <CityAutocomplete
                        value={areasServed}
                        onChange={(val) => {
                          setAreasServed(val);
                          if (formErrors.areasServed) clearError("areasServed");
                        }}
                        placeholder="Search city"
                        inputClassName={`h-11 transition-colors ${
                          formErrors.areasServed ? "border-red-500 focus-visible:ring-red-500 bg-red-50/20" : ""
                        }`}
                      />
                      {formErrors.areasServed ? (
                        <p className="text-xs text-red-500 font-semibold flex items-center gap-1.5 mt-1 animate-in fade-in">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>{formErrors.areasServed}</span>
                        </p>
                      ) : (
                        <p className="text-[11px] text-muted-foreground">
                          Type any city letters (e.g. "vi") for instant dropdown suggestions.
                        </p>
                      )}
                    </div>

                    <div className="space-y-4 pt-3 border-t" id="pricingRatesHeader">
                      <div className="flex items-center justify-between">
                        <div>
                          <Label className={`text-sm font-bold flex items-center gap-1.5 ${formErrors.pricingRates ? "text-red-600" : "text-gray-900"}`}>
                            <IndianRupee className={`h-4 w-4 ${formErrors.pricingRates ? "text-red-500" : "text-primary"}`} /> Pricing & Metric Rates <span className="text-red-500">*</span>
                          </Label>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            Add multiple pricing estimates for different units or services (e.g. per sq.ft, per point, per day, per project).
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleAddPricingRate}
                          className="text-xs font-bold gap-1.5 border-dashed border-primary/50 text-primary hover:bg-primary/5 hover:border-primary shrink-0 shadow-2xs"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Metric Rate
                        </Button>
                      </div>
                      {formErrors.pricingRates && (
                        <p className="text-xs text-red-500 font-semibold flex items-center gap-1.5 animate-in fade-in">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>{formErrors.pricingRates}</span>
                        </p>
                      )}

                      {/* Multiple Rate Cards */}
                      <div className="space-y-3">
                        {pricingRates.map((rate, index) => (
                          <div
                            key={rate.id || index}
                            className="p-4 rounded-xl border border-gray-200 bg-gray-50/60 space-y-3 relative transition-all hover:border-primary/40 hover:bg-gray-50"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-gray-800 bg-white px-2.5 py-0.5 rounded-md border border-gray-200 shadow-2xs">
                                  Rate #{index + 1}
                                </span>
                                {index === 0 && (
                                  <span className="text-[10px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                                    Primary Rate
                                  </span>
                                )}
                              </div>
                              {pricingRates.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemovePricingRate(index)}
                                  className="text-gray-400 hover:text-red-600 transition-colors p-1.5 rounded-lg hover:bg-red-50"
                                  title="Remove this rate"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>

                            {/* Service / Work Label (Optional) */}
                            <div className="space-y-1">
                              <Label className="text-[11px] font-semibold text-gray-700">
                                Service or Work Description <span className="text-muted-foreground font-normal">(optional)</span>
                              </Label>
                              <Input
                                placeholder={
                                  index === 0
                                    ? "e.g. Standard Construction / Base Work"
                                    : index === 1
                                    ? "e.g. Electrical / Plumbing Points"
                                    : "e.g. 3D Elevation / Turnkey Project"
                                }
                                value={rate.title || ""}
                                onChange={(e) => handleRateChange(index, "title", e.target.value)}
                                className="h-9 text-xs bg-white"
                              />
                            </div>

                            {/* Min, Max, and Metric Unit */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                              <div className="sm:col-span-4 space-y-1">
                                <Label className={`text-[11px] font-semibold ${formErrors[`pricingMin_${index}`] ? "text-red-600" : "text-gray-700"}`}>
                                  Min Price (₹) <span className="text-red-500">*</span>
                                </Label>
                                <div className="relative">
                                  <IndianRupee className={`absolute left-2.5 top-2.5 h-3.5 w-3.5 ${formErrors[`pricingMin_${index}`] ? "text-red-400" : "text-muted-foreground"}`} />
                                  <Input
                                    id={`rate-min-${index}`}
                                    type="number"
                                    placeholder={isInterior ? "e.g. 1200" : isArchitect ? "e.g. 1500" : "e.g. 450"}
                                    className={`pl-8 h-9 text-xs bg-white transition-colors ${
                                      formErrors[`pricingMin_${index}`] ? "border-red-500 focus-visible:ring-red-500 bg-red-50/20" : ""
                                    }`}
                                    value={rate.min}
                                    onChange={(e) => handleRateChange(index, "min", e.target.value)}
                                    required
                                  />
                                </div>
                                {formErrors[`pricingMin_${index}`] && (
                                  <p className="text-[11px] text-red-500 font-medium flex items-center gap-1 mt-1 animate-in fade-in">
                                    <AlertCircle className="h-3 w-3 shrink-0" />
                                    <span>{formErrors[`pricingMin_${index}`]}</span>
                                  </p>
                                )}
                              </div>

                              <div className="sm:col-span-4 space-y-1">
                                <Label className={`text-[11px] font-semibold ${formErrors[`pricingMax_${index}`] ? "text-red-600" : "text-gray-700"}`}>
                                  Max Price (₹) <span className="text-muted-foreground font-normal">(optional)</span>
                                </Label>
                                <div className="relative">
                                  <IndianRupee className={`absolute left-2.5 top-2.5 h-3.5 w-3.5 ${formErrors[`pricingMax_${index}`] ? "text-red-400" : "text-muted-foreground"}`} />
                                  <Input
                                    id={`rate-max-${index}`}
                                    type="number"
                                    placeholder={isInterior ? "e.g. 2500" : isArchitect ? "e.g. 3500" : "e.g. 650"}
                                    className={`pl-8 h-9 text-xs bg-white transition-colors ${
                                      formErrors[`pricingMax_${index}`] ? "border-red-500 focus-visible:ring-red-500 bg-red-50/20" : ""
                                    }`}
                                    value={rate.max}
                                    onChange={(e) => handleRateChange(index, "max", e.target.value)}
                                  />
                                </div>
                                {formErrors[`pricingMax_${index}`] && (
                                  <p className="text-[11px] text-red-500 font-medium flex items-center gap-1 mt-1 animate-in fade-in">
                                    <AlertCircle className="h-3 w-3 shrink-0" />
                                    <span>{formErrors[`pricingMax_${index}`]}</span>
                                  </p>
                                )}
                              </div>

                              <div className="sm:col-span-4 space-y-1">
                                <Label className={`text-[11px] font-semibold ${formErrors[`pricingUnit_${index}`] ? "text-red-600" : "text-gray-700"}`}>
                                  Cost Per (Metric) <span className="text-red-500 font-bold">*</span> <span className="text-gray-400 font-normal">(Mandatory)</span>
                                </Label>
                                <div className="relative flex items-center">
                                  <span className="absolute left-2.5 text-xs font-semibold text-gray-500 pointer-events-none select-none">
                                    per
                                  </span>
                                  <Input
                                    id={`rate-unit-${index}`}
                                    type="text"
                                    placeholder="sq ft, metre, day, point"
                                    className={`pl-10 h-9 text-xs bg-white transition-colors ${
                                      formErrors[`pricingUnit_${index}`] ? "border-red-500 focus-visible:ring-red-500 bg-red-50/20" : ""
                                    }`}
                                    value={rate.unit}
                                    onChange={(e) => handleRateChange(index, "unit", e.target.value)}
                                    required
                                  />
                                </div>
                                {formErrors[`pricingUnit_${index}`] && (
                                  <p className="text-[11px] text-red-500 font-medium flex items-center gap-1 mt-1 animate-in fade-in">
                                    <AlertCircle className="h-3 w-3 shrink-0" />
                                    <span>{formErrors[`pricingUnit_${index}`]}</span>
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Quick Unit Presets */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              <span className="text-[10px] text-gray-400 font-medium">Quick Metric:</span>
                              {["sq ft", "metre", "sq.m", "running ft", "point", "day", "room", "project", "hour", "visit", "drawing"].map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => handleRateChange(index, "unit", preset)}
                                  className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
                                    rate.unit?.toLowerCase() === preset
                                      ? "bg-primary text-white border-primary font-bold shadow-2xs"
                                      : "bg-white text-gray-600 border-gray-200 hover:bg-gray-100"
                                  }`}
                                >
                                  per {preset}
                                </button>
                              ))}
                            </div>

                            {rate.min && rate.max && parseFloat(rate.max) <= parseFloat(rate.min) && (
                              <p className="text-destructive text-[11px] font-semibold">
                                Max price must be greater than min price.
                              </p>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Prominent Plus Symbol Button to Add More Rates */}
                      <button
                        type="button"
                        onClick={handleAddPricingRate}
                        className="w-full py-3 px-4 rounded-xl border-2 border-dashed border-gray-300 hover:border-primary hover:bg-primary/5 text-gray-700 hover:text-primary transition-all flex items-center justify-center gap-2 text-xs font-bold group shadow-2xs"
                      >
                        <div className="h-6 w-6 rounded-full bg-primary/10 group-hover:bg-primary text-primary group-hover:text-white flex items-center justify-center transition-colors">
                          <Plus className="h-4 w-4" />
                        </div>
                        <span>Add Another Metric & Price (+)</span>
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* STEP 3: PAST PROJECTS & EXPERIENCE */}
              {currentStep === 2 && (
                <motion.div key="step2-projects" {...fadeVariants} transition={{ duration: 0.2 }} className="space-y-6">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-primary">Step 3 of 4</span>
                    <h2 className="font-display text-2xl font-bold text-gray-900 mt-1 flex items-center gap-2">
                      <span>Past Projects & Experience</span>
                      <span className="text-muted-foreground text-sm font-normal">(Optional)</span>
                    </h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      Showcase your previous projects and experience to help homeowners understand your work.
                    </p>
                  </div>

                  <div className="space-y-4">
                    {/* Top Action Banner */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-xl bg-neutral-900 text-white shadow-xs">
                      <div className="flex items-start gap-3">
                        <div className="h-9 w-9 rounded-lg bg-white/10 text-white flex items-center justify-center shrink-0 mt-0.5">
                          <Building2 className="h-5 w-5" />
                        </div>
                        <div>
                          <h4 className="text-xs font-bold">Add Previous Construction & Renovation Projects</h4>
                          <p className="text-[11px] text-neutral-300 mt-0.5">
                            Each project appears in your chronological work experience timeline.
                          </p>
                        </div>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setEditingProject(null);
                          setIsProjectModalOpen(true);
                        }}
                        className="bg-white text-neutral-900 hover:bg-neutral-100 font-bold text-xs gap-1.5 shrink-0 shadow-xs"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Project
                      </Button>
                    </div>

                    {/* Added Projects List */}
                    {pastProjects.length > 0 ? (
                      <div className="space-y-3">
                        {pastProjects.map((proj, index) => (
                          <div
                            key={proj.id || index}
                            className="p-4 rounded-xl border border-gray-200 bg-white hover:border-gray-300 transition-all space-y-2.5 shadow-2xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-bold text-gray-900">{proj.project_title}</span>
                                  {proj.is_ongoing ? (
                                    <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                                      Ongoing
                                    </span>
                                  ) : null}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                  <span className="font-semibold text-gray-700">{proj.project_type}</span>
                                  <span>&bull;</span>
                                  <span>
                                    {formatProjectDateRange(
                                      proj.start_month,
                                      proj.start_year,
                                      proj.end_month,
                                      proj.end_year,
                                      proj.is_ongoing
                                    )}
                                  </span>
                                  {proj.project_location && (
                                    <>
                                      <span>&bull;</span>
                                      <span>{proj.project_location}</span>
                                    </>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingProject(proj);
                                    setIsProjectModalOpen(true);
                                  }}
                                  className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                                  title="Edit project"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPastProjects((prev) => prev.filter((_, i) => i !== index));
                                    toast.success("Project entry removed");
                                  }}
                                  className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                  title="Remove project"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {proj.description && (
                              <p className="text-xs text-gray-600 line-clamp-2">{proj.description}</p>
                            )}

                            {proj.project_images && proj.project_images.length > 0 && (
                              <div className="flex items-center gap-2 pt-1">
                                <span className="text-[10px] text-gray-400 font-medium">
                                  📷 {proj.project_images.length} {proj.project_images.length === 1 ? "photo" : "photos"}
                                </span>
                              </div>
                            )}
                          </div>
                        ))}

                        <div className="flex items-center justify-between pt-2">
                          <p className="text-xs text-muted-foreground">
                            {pastProjects.length} {pastProjects.length === 1 ? "project" : "projects"} added &bull; Stored automatically
                          </p>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditingProject(null);
                              setIsProjectModalOpen(true);
                            }}
                            className="text-xs font-bold gap-1 text-primary border-primary/40 hover:bg-primary/5"
                          >
                            <Plus className="h-3.5 w-3.5" /> Add Another Project
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border-2 border-dashed border-gray-200 p-8 text-center bg-gray-50/50 space-y-3">
                        <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                          <Building2 className="h-6 w-6" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-gray-800">No past projects added yet</h4>
                          <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1">
                            This section is optional. You can showcase previous client work now to impress homeowners, or skip and add your projects anytime later from your profile.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              setEditingProject(null);
                              setIsProjectModalOpen(true);
                            }}
                            className="bg-primary text-primary-foreground font-bold text-xs gap-1.5"
                          >
                            <Plus className="h-3.5 w-3.5" /> Add Project Experience
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={handleContinue}
                            className="text-xs text-muted-foreground hover:text-gray-900"
                          >
                            Skip & Complete Later &rarr;
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}

              {/* STEP 4: WORK SHOWCASE & POSTS */}
              {currentStep === 3 && (
                <motion.div key="step3" {...fadeVariants} transition={{ duration: 0.2 }} className="space-y-6">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-primary">Step 4 of 4</span>
                    <h2 className="font-display text-2xl font-bold text-gray-900 mt-1 flex items-center gap-2">
                      <span>
                        {isInterior 
                          ? "Interior Work Showcase & Posts" 
                          : isArchitect 
                          ? "Architectural Drawings, Renders & Posts" 
                          : "Work Showcase & Posts"}
                      </span>
                      <span className="text-muted-foreground text-sm font-normal">(Optional)</span>
                    </h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      {isInterior 
                        ? "Add photos of your interior design work with descriptions, or share project posts (Optional — not mandatory; you can add or post anytime from your dashboard)." 
                        : isArchitect 
                        ? "Add photos of drawings, 3D renders or plans with descriptions, or share updates (Optional — not mandatory; you can add or post anytime from your dashboard)." 
                        : "Add photos of your work with descriptions, or share posts of your recent projects (Optional — not mandatory; you can add or post anytime from your dashboard)."}
                    </p>
                  </div>

                  <div className="space-y-4">
                    {/* Upload Banner / Action Bar */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-xl bg-primary/5 border border-primary/20">
                      <div className="flex items-start gap-3">
                        <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                          <Camera className="h-5 w-5" />
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-gray-900">Add Work Photos & Describe Them</h4>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            Photos with descriptions become showcase posts on your profile feed and gallery.
                          </p>
                        </div>
                      </div>

                      <label className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-xl text-xs font-bold hover:bg-primary/90 cursor-pointer transition-colors shadow-xs shrink-0">
                        <Plus className="h-4 w-4" /> Add Work Photo
                        <input type="file" accept="image/*" multiple className="hidden" onChange={handleWorkPostAdd} />
                      </label>
                    </div>

                    {/* List of added work posts */}
                    {workPosts.length > 0 ? (
                      <div className="space-y-3">
                        {workPosts.map((item, index) => (
                          <div
                            key={item.id}
                            className="p-4 rounded-xl border border-gray-200 bg-slate-50/60 hover:bg-white transition-all space-y-3 shadow-2xs"
                          >
                            <div className="flex flex-col sm:flex-row items-start gap-4">
                              <div className="relative aspect-video sm:w-44 sm:h-28 w-full rounded-lg overflow-hidden border border-border bg-black/5 shrink-0">
                                <img src={item.previewUrl} alt="Work" className="w-full h-full object-cover" />
                                <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[9px] px-1.5 py-0.5 rounded font-medium">
                                  Photo #{index + 1}
                                </span>
                              </div>
                              <div className="flex-1 w-full space-y-2">
                                <div className="flex items-center justify-between">
                                  <Label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                                    <FileText className="h-3.5 w-3.5 text-primary" /> Describe this work / project
                                    <span className="text-muted-foreground font-normal text-[10px]">(Optional)</span>
                                  </Label>
                                  <button
                                    type="button"
                                    onClick={() => removeWorkPost(item.id)}
                                    className="text-red-500 hover:text-red-700 p-1 rounded-md hover:bg-red-50 transition-colors flex items-center gap-1 text-xs"
                                    title="Remove this work post"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    <span className="text-[11px] font-medium hidden sm:inline">Remove</span>
                                  </button>
                                </div>
                                <Textarea
                                  placeholder={
                                    isInterior
                                      ? "e.g. Modern kitchen interior design in Lawson's Bay. High-gloss acrylic cabinets with quartz countertop..."
                                      : isArchitect
                                      ? "e.g. 3BHK contemporary villa planning and elevation drawings in MVP Colony..."
                                      : "e.g. Completed foundation & brickwork for 2-floor residential home in Vizag..."
                                  }
                                  rows={2}
                                  value={item.description}
                                  onChange={(e) => updateWorkPostDescription(item.id, e.target.value)}
                                  className="text-xs bg-white resize-none"
                                />
                              </div>
                            </div>
                          </div>
                        ))}

                        <div className="flex justify-end pt-1">
                          <label className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:text-primary/80 cursor-pointer">
                            <Plus className="h-3.5 w-3.5" /> Add Another Work Photo
                            <input type="file" accept="image/*" multiple className="hidden" onChange={handleWorkPostAdd} />
                          </label>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border-2 border-dashed border-gray-200 p-8 text-center bg-gray-50/50 space-y-3">
                        <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                          <Camera className="h-6 w-6" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-gray-800">No work posts added yet</h4>
                          <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1">
                            Showcase your craftsmanship! Upload photos and describe your work. This is completely optional — you can finish setup now and post anytime later.
                          </p>
                        </div>
                        <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl text-xs font-bold hover:bg-primary/90 cursor-pointer transition-colors shadow-xs">
                          <Plus className="h-4 w-4" /> Upload Work Photo
                          <input type="file" accept="image/*" multiple className="hidden" onChange={handleWorkPostAdd} />
                        </label>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Navigation buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-8 pt-6 border-t">
              {currentStep > 0 ? (
                <Button
                  variant="ghost"
                  onClick={handleBack}
                  disabled={isLoading}
                  className="w-full sm:w-auto text-xs font-semibold"
                >
                  <ArrowLeft className="mr-2 h-4 w-4" /> Previous Step
                </Button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-3 w-full sm:w-auto">
                {currentStep < STEPS.length - 1 ? (
                  <Button
                    onClick={handleContinue}
                    className="w-full sm:w-auto bg-primary text-primary-foreground hover:bg-primary/90 font-bold px-6 h-11 rounded-xl shadow-sm"
                  >
                    Continue <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    onClick={handleComplete}
                    disabled={isLoading}
                    className="w-full sm:w-auto bg-accent text-accent-foreground hover:bg-accent/90 font-black px-6 h-11 rounded-xl shadow-md"
                  >
                    {isLoading ? "Finalizing Profile..." : "Complete & Submit"} <CheckCircle2 className="ml-2 h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: LIVE INTERACTIVE SIDE SCREEN PREVIEW */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-700">Contractors Page Card</span>
              <span className="text-[10px] text-muted-foreground font-medium hidden sm:inline">Reflects in real-time</span>
            </div>

            {/* Authentic Search Listing Card (Matches /contractors 100%) */}
            <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-5 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col gap-4">
              {/* Upper part: Thumbnail + Details */}
              <div className="flex flex-col sm:flex-row gap-4 sm:gap-5 items-start sm:items-center flex-1 min-w-0 w-full">
                {/* Title Card DP Thumbnail */}
                <div className="relative block w-full sm:w-44 h-40 sm:h-44 rounded-xl overflow-hidden bg-slate-900 shrink-0 border border-gray-100 flex items-center justify-center shadow-xs select-none">
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt={businessName || "Contractor"}
                      className="w-full h-full object-cover pointer-events-none"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-black flex flex-col items-center justify-center text-white select-none p-4 text-center pointer-events-none">
                      <span className="font-display font-black text-5xl text-white/95 drop-shadow-md">
                        {(businessName || user?.user_metadata?.full_name || "C").charAt(0).toUpperCase()}
                      </span>
                      <span className="text-[10px] uppercase font-bold text-gray-400 mt-2 tracking-widest px-2.5 py-0.5 rounded bg-white/10 max-w-[90%] truncate">
                        {selectedCategoryLabel ? selectedCategoryLabel.toUpperCase() : "TRADE"}
                      </span>
                    </div>
                  )}
                </div>

                {/* Details strictly: Name first, then Role (Trade), Experience, Location, Reviews, Pricing */}
                <div className="space-y-2 flex-1 min-w-0 w-full">
                  {/* Business Name Row: Name on left, Save symbol on extreme right */}
                  <div className="flex items-center justify-between gap-3 w-full">
                    <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
                      <h3 className="font-display text-base sm:text-lg font-bold text-gray-900 select-none">
                        {businessName ? (
                          businessName
                        ) : (
                          <span className="text-gray-400 font-normal">Business or Contractor Name</span>
                        )}
                      </h3>
                    </div>

                    {/* Save Option (Bookmark symbol) on extreme right on line of the name of contractor */}
                    <button
                      type="button"
                      className="p-1.5 -mr-1 rounded-lg hover:bg-neutral-100 text-neutral-400 hover:text-black transition-all cursor-pointer flex items-center justify-center shrink-0 ml-auto"
                      title="Save contractor"
                      aria-label="Save contractor"
                    >
                      <Bookmark className="h-5 w-5 text-neutral-400" />
                    </button>
                  </div>

                  {/* Role / Trade */}
                  <div className="text-xs font-bold uppercase tracking-wider text-gray-900">
                    {selectedCategoryLabel ? (
                      selectedCategoryLabel.toUpperCase()
                    ) : (
                      <span className="text-amber-600 font-medium normal-case">Select trade in form</span>
                    )}
                  </div>

                  {/* Experience */}
                  <div className="flex items-center gap-1.5 text-xs text-gray-600 font-medium">
                    <Clock className="h-3.5 w-3.5 text-gray-400" />
                    <span>{yearsExperience ? `${yearsExperience} Years` : "0 Years Experience"}</span>
                  </div>

                  {/* Location */}
                  <div className="flex items-center gap-1.5 text-xs text-gray-500">
                    <MapPin className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                    <span className="truncate">{areasServed || "Location"}</span>
                  </div>

                  {/* Languages Known */}
                  {languages && languages.length > 0 && (
                    <div className="flex items-center gap-1.5 text-xs text-gray-500">
                      <Globe className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                      <span className="truncate">{languages.join(", ")}</span>
                    </div>
                  )}

                  {/* Reviews / Rating */}
                  <div className="flex items-center gap-1.5 text-xs font-bold text-gray-900 pt-0.5">
                    <Star className="h-4 w-4 fill-black text-black" />
                    <span>New</span>
                    <span className="text-gray-400 font-normal">(0 reviews)</span>
                  </div>

                  {/* Pricing Estimate */}
                  {pricingRates && pricingRates.length > 0 && (pricingRates[0].min || pricingRates[0].max) ? (
                    <div className="flex items-center flex-wrap gap-1.5 text-xs font-semibold text-emerald-700 pt-0.5">
                      <IndianRupee className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      <span>
                        Pricing Estimate: ₹{Number(pricingRates[0].min || "0").toLocaleString()}
                        {pricingRates[0].max && Number(pricingRates[0].max) > Number(pricingRates[0].min) ? ` - ₹${Number(pricingRates[0].max).toLocaleString()}` : ""}
                        <span className="text-gray-500 font-normal ml-0.5">/ {pricingRates[0].unit || "sq.ft"}</span>
                      </span>
                      {pricingRates.length > 1 && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200/60 ml-1">
                          +{pricingRates.length - 1} more rate{pricingRates.length - 1 > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 pt-0.5">
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-medium text-[11px]">
                        Contact for Custom Quote
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Action Buttons: View Profile + Contact */}
              <div className="w-full shrink-0 flex flex-col sm:flex-row gap-2 justify-center border-t border-gray-100 pt-3">
                <Button
                  size="sm"
                  className="flex-1 bg-[#2b2b2b] hover:bg-[#1a1a1a] text-white text-xs font-bold h-9 rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  View Profile
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold h-9 rounded-lg cursor-pointer"
                >
                  Contact
                </Button>
              </div>
            </div>

            {/* Helper Hint */}
            <div className="p-4 rounded-xl bg-primary/5 border border-primary/10 text-xs text-muted-foreground">
              <span>
                This live card is <strong>automatically indexed on the Contractors search tab</strong> exactly as shown above once you complete setup.
              </span>
            </div>
          </div>

        </div>
      </div>

      {/* Unverified Phone Warning Modal */}
      <Dialog open={unverifiedPhoneWarningOpen} onOpenChange={setUnverifiedPhoneWarningOpen}>
        <DialogContent className="sm:max-w-md bg-white p-6 rounded-2xl border shadow-xl">
          <DialogHeader>
            <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mb-2">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <DialogTitle className="text-base font-bold text-gray-900">
              Phone Number Not Verified
            </DialogTitle>
            <DialogDescription className="text-xs text-gray-600 mt-2 leading-relaxed">
              The phone number <strong>+91 {phone}</strong> has not been verified with OTP. If you continue without verifying, this number will <strong>not be saved or displayed</strong> on your public contractor card or profile page. Clients will only be able to contact you via your verified email.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-5 flex flex-col sm:flex-row items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setUnverifiedPhoneWarningOpen(false);
                if (!isPhoneOtpSent) {
                  handleSendPhoneOtp();
                }
              }}
              className="w-full sm:w-auto text-xs font-semibold h-9 rounded-xl cursor-pointer"
            >
              Verify OTP Now
            </Button>
            <Button
              type="button"
              onClick={handleProceedWithoutPhone}
              className="w-full sm:w-auto bg-black hover:bg-neutral-800 text-white font-bold text-xs h-9 rounded-xl cursor-pointer"
            >
              Continue Without Phone
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Image Crop Modal for Contractor DP */}
      <ImageCropModal
        isOpen={cropModalOpen}
        imageSrc={cropImageSrc}
        onClose={() => setCropModalOpen(false)}
        onCropSave={handleCropSave}
        title="Edit Profile Photo"
        description="Crop and adjust your contractor profile photo"
      />

      {/* Past Project Experience Modal */}
      <ProjectExperienceModal
        isOpen={isProjectModalOpen}
        onClose={() => {
          setIsProjectModalOpen(false);
          setEditingProject(null);
        }}
        contractorId={user?.id || "draft"}
        userId={user?.id}
        initialData={editingProject}
        onSaveSuccess={(savedProject) => {
          setPastProjects((prev) => {
            const existingIdx = prev.findIndex((p) => p.id === savedProject.id);
            if (existingIdx >= 0) {
              const updated = [...prev];
              updated[existingIdx] = savedProject;
              return updated;
            }
            return [savedProject, ...prev];
          });
        }}
      />
    </div>
  );
};

export default ContractorOnboarding;
