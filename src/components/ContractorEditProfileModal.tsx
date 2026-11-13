import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Upload, Loader2, Plus, X, IndianRupee, Mail, Phone, Trash2, ImageIcon, Globe, CheckCircle2, Crop, Briefcase, Pencil
} from "lucide-react";
import ProjectExperienceModal from "@/components/ProjectExperienceModal";
import {
  ProjectExperience,
  fetchContractorProjects,
  deleteContractorProject,
  formatProjectDateRange,
  PROJECT_EXPERIENCE_UPDATED_EVENT,
} from "@/services/contractorExperienceService";
import ImageCropModal from "@/components/ImageCropModal";
import { useAuth, isValidUUID } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import CityAutocomplete from "@/components/CityAutocomplete";
import { compressImage } from "@/lib/utils";
import { sendOtp, verifyOtp } from "@/services/otpService";
import { checkPhoneAlreadyExists } from "@/services/phoneVerificationService";
import { getDefaultTradeBanner, normalizeCategoryToEnum } from "@/lib/tradeBanners";
import { POPULAR_LANGUAGES } from "@/data/seedData";
import { toSentenceCase, toTitleCase, autoCapitalizeFirstLetter } from "@/lib/textFormatters";
import { deleteStorageFileByUrl } from "@/lib/storageCleanup";
import { isGenericContractorName, sanitizeContractorName } from "@/lib/contractorUtils";

export const CONTRACTOR_CATEGORIES = [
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

export interface ContractorEditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProfileUpdated?: () => void;
}

const ContractorEditProfileModal = ({
  isOpen,
  onClose,
  onProfileUpdated,
}: ContractorEditProfileModalProps) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [isLoadingProfile, setIsLoadingProfile] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Profile fields state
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
    languages: [] as string[],
    avatar_url: "",
    portfolio_images: [] as string[],
  });

  const [customLanguageInput, setCustomLanguageInput] = useState("");

  const [bannerUrl, setBannerUrl] = useState("/screww-default-banner.svg");
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingPortfolio, setIsUploadingPortfolio] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [isCropModalOpen, setIsCropModalOpen] = useState(false);
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);

  // Read-only account credentials display
  const isSyntheticEmail = Boolean(user?.email && user.email.toLowerCase().endsWith("@screww.in"));
  const displayEmail = !isSyntheticEmail && user?.email ? user.email : null;
  const rawPhone = user?.user_metadata?.phone || (user as any)?.phone || (isSyntheticEmail ? user?.email?.split("@")[0] : null);
  const cleanPhone = (rawPhone || "").replace(/\D/g, "").slice(-10);
  const displayPhone = cleanPhone && cleanPhone.length === 10 ? `+91 ${cleanPhone}` : (rawPhone || null);

  // Additional verified phone numbers (up to 2 alternate numbers, total 3)
  const [additionalPhones, setAdditionalPhones] = useState<string[]>([]);
  const [isAddingPhone, setIsAddingPhone] = useState(false);
  const [newPhoneInput, setNewPhoneInput] = useState("");
  const [newPhoneOtp, setNewPhoneOtp] = useState("");
  const [isPhoneOtpSent, setIsPhoneOtpSent] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [phoneTimer, setPhoneTimer] = useState(60);

  // Past Projects & Experience state
  const [contractorProfileId, setContractorProfileId] = useState<string>("");
  const [projectExperiences, setProjectExperiences] = useState<ProjectExperience[]>([]);
  const [isExperienceModalOpen, setIsExperienceModalOpen] = useState(false);
  const [editingExperience, setEditingExperience] = useState<ProjectExperience | null>(null);

  const loadExperiences = async (cid?: string) => {
    const target = cid || contractorProfileId || user?.id;
    if (!target) return;
    try {
      const list = await fetchContractorProjects(target, true);
      setProjectExperiences(list);
    } catch (err) {
      console.warn("Could not load project experiences in edit modal:", err);
    }
  };

  useEffect(() => {
    let t: NodeJS.Timeout;
    if (isPhoneOtpSent && phoneTimer > 0) {
      t = setInterval(() => setPhoneTimer((prev) => prev - 1), 1000);
    }
    return () => clearInterval(t);
  }, [isPhoneOtpSent, phoneTimer]);

  const handleStartAddPhone = () => {
    setIsAddingPhone(true);
    setNewPhoneInput("");
    setNewPhoneOtp("");
    setIsPhoneOtpSent(false);
    setPhoneTimer(60);
  };

  const handleCancelAddPhone = () => {
    setIsAddingPhone(false);
    setNewPhoneInput("");
    setNewPhoneOtp("");
    setIsPhoneOtpSent(false);
  };

  const handleSendAdditionalPhoneOtp = async () => {
    const cleanDigits = newPhoneInput.replace(/\D/g, "").slice(-10);
    if (cleanDigits.length !== 10) {
      toast.error("Please enter a valid 10-digit mobile number.");
      return;
    }

    if (cleanPhone && cleanDigits === cleanPhone) {
      toast.error("This is already your primary mobile number.");
      return;
    }

    if (additionalPhones.includes(cleanDigits)) {
      toast.error("This mobile number is already added to your profile.");
      return;
    }

    setIsSendingOtp(true);
    try {
      // 1. Strict duplicate check in database
      const checkResult = await checkPhoneAlreadyExists(cleanDigits, user?.id);
      if (checkResult.exists) {
        setIsSendingOtp(false);
        toast.error("This mobile number is already registered or linked to another account.");
        return;
      }

      // 2. Send SMS OTP via Fast2SMS
      const res = await sendOtp(cleanDigits);
      setIsSendingOtp(false);
      if (!res.success) {
        toast.error(res.message || "Failed to send OTP. Please try again.");
        return;
      }

      setIsPhoneOtpSent(true);
      setPhoneTimer(60);
      toast.success(`OTP sent to +91 ${cleanDigits}`);
    } catch (err: any) {
      setIsSendingOtp(false);
      toast.error(err.message || "Error sending verification code.");
    }
  };

  const handleVerifyAndAddPhone = async () => {
    const cleanDigits = newPhoneInput.replace(/\D/g, "").slice(-10);
    if (newPhoneOtp.trim().length !== 6) {
      toast.error("Please enter the 6-digit OTP.");
      return;
    }

    setIsVerifyingOtp(true);
    try {
      const res = await verifyOtp(cleanDigits, newPhoneOtp.trim());
      setIsVerifyingOtp(false);
      if (!res.success) {
        toast.error(res.message || "Invalid OTP code. Please try again.");
        return;
      }

      const updated = [...additionalPhones, cleanDigits];
      setAdditionalPhones(updated);
      setIsAddingPhone(false);
      setNewPhoneInput("");
      setNewPhoneOtp("");
      setIsPhoneOtpSent(false);
      toast.success(`+91 ${cleanDigits} verified and added! Click 'Save Profile' to save.`);
    } catch (err: any) {
      setIsVerifyingOtp(false);
      toast.error(err.message || "Verification failed.");
    }
  };

  const handleRemoveAdditionalPhone = (phoneToRemove: string) => {
    setAdditionalPhones((prev) => prev.filter((p) => p !== phoneToRemove));
    toast.info(`Removed +91 ${phoneToRemove}. Click 'Save Profile' to save changes.`);
  };

  // Fetch and populate profile data on open
  useEffect(() => {
    if (!isOpen || !user) return;

    let isMounted = true;

    const fetchCurrentProfile = async () => {
      setIsLoadingProfile(true);
      try {
        let contractorRecord: any = null;
        let profileRecord: any = null;

        if (user.id && isValidUUID(user.id)) {
          const { data: cp } = await supabase
            .from("contractor_profiles")
            .select("*, profiles(*), contractor_portfolio(*)")
            .eq("user_id", user.id)
            .maybeSingle();

          if (cp) {
            contractorRecord = cp;
            profileRecord = Array.isArray(cp.profiles) ? cp.profiles[0] : cp.profiles;
          }
        }

        // Local storage backup fallback
        let localBackup: any = {};
        try {
          const raw = user.id ? localStorage.getItem(`screww_contractor_profile_${user.id}`) : null;
          if (raw) localBackup = JSON.parse(raw);
        } catch {}

        const refContacts = (typeof contractorRecord?.reference_contacts === "object" && !Array.isArray(contractorRecord?.reference_contacts))
          ? contractorRecord.reference_contacts
          : {};

        const effectiveAvatar =
          contractorRecord?.avatar_url ||
          profileRecord?.avatar_url ||
          refContacts?.avatar_url ||
          localBackup?.avatar_url ||
          user.user_metadata?.avatar_url ||
          "";

        const effectiveBanner =
          contractorRecord?.banner_url ||
          refContacts?.banner_url ||
          localBackup?.banner_url ||
          user.user_metadata?.banner_url ||
          "";

        const rawContractorBiz = contractorRecord?.business_name?.trim();
        const profileFullName = profileRecord?.full_name?.trim() || user.user_metadata?.full_name?.trim();
        const localBiz = localBackup?.business_name?.trim() || localBackup?.full_name?.trim();
        const refBiz = (typeof refContacts === "object") ? (refContacts?.business_name?.trim() || refContacts?.full_name?.trim()) : null;

        const resolvedBiz = sanitizeContractorName([
          !isGenericContractorName(rawContractorBiz) ? rawContractorBiz : null,
          profileFullName,
          localBiz,
          refBiz,
          rawContractorBiz,
        ], "");

        const resolvedCategory =
          contractorRecord?.category ||
          localBackup?.category ||
          user.user_metadata?.category ||
          "builder";

        const resolvedCustomTrade =
          refContacts?.specialty_title ||
          localBackup?.custom_trade ||
          (resolvedCategory === "other" ? "" : "");

        const resolvedBio =
          (contractorRecord?.bio && !contractorRecord.bio.includes("providing high-quality construction services") && !contractorRecord.bio.includes("Professional contractor ready") && !contractorRecord.bio.includes("Welcome to"))
            ? contractorRecord.bio.trim()
            : "";

        const resolvedExperience =
          contractorRecord?.years_experience ||
          localBackup?.years_experience ||
          user.user_metadata?.years_experience ||
          0;

        const resolvedAreas =
          contractorRecord?.areas_served ||
          localBackup?.areas_served ||
          (user.user_metadata?.city ? [user.user_metadata.city] : []);

        const initialPricingRates =
          refContacts?.pricing_rates ||
          localBackup?.pricing_rates ||
          [];

        const primaryMin = contractorRecord?.pricing_min || localBackup?.pricing_min || 0;
        const primaryMax = contractorRecord?.pricing_max || localBackup?.pricing_max || 0;
        const primaryUnit = refContacts?.pricing_unit || contractorRecord?.pricing_unit || localBackup?.pricing_unit || "sq.ft";

        const finalRates = initialPricingRates.length > 0
          ? initialPricingRates
          : [{ id: "rate-1", title: "", min: primaryMin ? String(primaryMin) : "", max: primaryMax ? String(primaryMax) : "", unit: primaryUnit }];

        const portfolioUrls = Array.from(new Set([
          ...(contractorRecord?.contractor_portfolio || []).map((p: any) => p.image_url),
          ...(refContacts?.portfolio_images || []),
          ...(localBackup?.portfolio_images || []),
        ])).filter(Boolean);

        const resolvedLanguages =
          (Array.isArray(refContacts?.languages) && refContacts.languages.length > 0)
            ? refContacts.languages
            : (Array.isArray(localBackup?.languages) && localBackup.languages.length > 0)
              ? localBackup.languages
              : (Array.isArray(user.user_metadata?.languages) && user.user_metadata.languages.length > 0)
                ? user.user_metadata.languages
                : [];

        if (isMounted) {
          setProfileData({
            business_name: resolvedBiz,
            category: resolvedCategory,
            custom_trade: resolvedCustomTrade,
            bio: resolvedBio,
            years_experience: resolvedExperience,
            pricing_min: primaryMin,
            pricing_max: primaryMax,
            pricing_unit: primaryUnit,
            pricing_rates: finalRates,
            areas_served: Array.isArray(resolvedAreas) ? resolvedAreas : [],
            languages: Array.isArray(resolvedLanguages) ? resolvedLanguages : [],
            avatar_url: effectiveAvatar,
            portfolio_images: portfolioUrls,
          });
          setBannerUrl(effectiveBanner && effectiveBanner !== "/contr_1.png" && effectiveBanner !== "white" ? effectiveBanner : "/screww-default-banner.svg");

          const rawAdditional = Array.isArray(refContacts?.additional_phones)
            ? refContacts.additional_phones
            : (Array.isArray(localBackup?.reference_contacts?.additional_phones) ? localBackup.reference_contacts.additional_phones : []);

          const loadedAdditional: string[] = rawAdditional
            .map((p: any) => String(p).replace(/\D/g, "").slice(-10))
            .filter((p: string) => p.length === 10 && (!cleanPhone || p !== cleanPhone));

          setAdditionalPhones(Array.from(new Set<string>(loadedAdditional)).slice(0, 2));
          setIsAddingPhone(false);
          setNewPhoneInput("");
          setNewPhoneOtp("");
          setIsPhoneOtpSent(false);

          const resolvedContractorId = contractorRecord?.id || user.id;
          setContractorProfileId(resolvedContractorId);
          loadExperiences(resolvedContractorId);
        }
      } catch (err) {
        console.warn("ContractorEditProfileModal: Error loading profile", err);
      } finally {
        if (isMounted) setIsLoadingProfile(false);
      }
    };

    fetchCurrentProfile();

    const handleExperienceChange = () => {
      loadExperiences();
    };
    window.addEventListener(PROJECT_EXPERIENCE_UPDATED_EVENT, handleExperienceChange);

    return () => {
      isMounted = false;
      window.removeEventListener(PROJECT_EXPERIENCE_UPDATED_EVENT, handleExperienceChange);
    };
  }, [isOpen, user]);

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

  const handleAvatarFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      setCropImageSrc(reader.result as string);
      setIsCropModalOpen(true);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleCroppedAvatarSave = async (croppedFile: File) => {
    const previousAvatarUrl = profileData.avatar_url;

    try {
      setIsUploadingAvatar(true);
      const publicUrl = await uploadFile(croppedFile, "avatar");
      setProfileData(prev => ({ ...prev, avatar_url: publicUrl }));

      if (user) {
        // Automatically remove previous DP file from Supabase storage so it doesn't linger
        if (previousAvatarUrl && previousAvatarUrl !== publicUrl) {
          await deleteStorageFileByUrl(previousAvatarUrl);
        }

        // 1. Update profiles table
        await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", user.id);

        // 2. Update reference_contacts in contractor_profiles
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
                avatar_url: publicUrl,
              }
            })
            .eq("user_id", user.id);
        } catch (cpErr) {
          console.warn("Avatar reference_contacts update warning:", cpErr);
        }

        // 3. Update auth metadata & localStorage
        try {
          await supabase.auth.updateUser({
            data: { avatar_url: publicUrl }
          });
        } catch {}

        try {
          const rawLocal = localStorage.getItem(`screww_contractor_profile_${user.id}`);
          const existingLocal = rawLocal ? JSON.parse(rawLocal) : {};
          localStorage.setItem(`screww_contractor_profile_${user.id}`, JSON.stringify({ ...existingLocal, avatar_url: publicUrl }));
        } catch {}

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
      toast.success("Profile photo cropped and updated!");
    } catch (err: any) {
      console.error("Avatar upload exception:", err);
      toast.error(err.message || "Failed to upload cropped photo");
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    const previousAvatarUrl = profileData.avatar_url;
    if (!previousAvatarUrl) return;

    try {
      setIsUploadingAvatar(true);

      // 1. Delete previous DP from Supabase storage bucket
      await deleteStorageFileByUrl(previousAvatarUrl);

      // 2. Clear state
      setProfileData(prev => ({ ...prev, avatar_url: "" }));

      // 3. Remove from database (set avatar_url to null)
      if (user) {
        await supabase.from("profiles").update({ avatar_url: null }).eq("id", user.id);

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
    } catch (err: any) {
      toast.error(err.message || "Failed to remove photo");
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

      // Clean up previous banner file if it was uploaded to storage
      if (previousBannerUrl && previousBannerUrl !== publicUrl && !previousBannerUrl.startsWith("/")) {
        await deleteStorageFileByUrl(previousBannerUrl);
      }

      setBannerUrl(publicUrl);
      toast.success("Cover banner uploaded!");
    } catch (err: any) {
      toast.error(err.message || "Failed to upload banner");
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
      toast.success(`Uploaded ${files.length} project photo(s)!`);
    } catch (err: any) {
      toast.error(err.message || "Failed to upload photos");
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

      // Purge old portfolio file from storage
      if (oldUrl && oldUrl !== publicUrl) {
        await deleteStorageFileByUrl(oldUrl);
      }

      setProfileData(prev => {
        const updated = [...prev.portfolio_images];
        updated[index] = publicUrl;
        return { ...prev, portfolio_images: updated };
      });
      toast.success("Portfolio photo replaced!");
    } catch (err: any) {
      toast.error(err.message || "Failed to replace photo");
    } finally {
      setIsUploadingPortfolio(false);
      e.target.value = "";
    }
  };

  const handleRemovePortfolioImage = async (index: number) => {
    const urlToDelete = profileData.portfolio_images[index];
    if (urlToDelete) {
      await deleteStorageFileByUrl(urlToDelete);
    }
    setProfileData(prev => ({
      ...prev,
      portfolio_images: prev.portfolio_images.filter((_, i) => i !== index)
    }));
    toast.success("Portfolio photo deleted!");
  };

  const saveProfile = async () => {
    if (!user) return;
    if (!profileData.business_name.trim() || isGenericContractorName(profileData.business_name)) {
      toast.error("Please enter a valid, specific business or contractor name");
      return;
    }

    const rates = profileData.pricing_rates || [];
    if (rates.length === 0) {
      toast.error("Please configure at least one pricing rate with a metric (e.g. per sq ft, per metre) *");
      return;
    }
    for (let i = 0; i < rates.length; i++) {
      const r = rates[i];
      const minVal = parseFloat(r.min);
      const maxVal = parseFloat(r.max);
      if (isNaN(minVal) || minVal <= 0) {
        toast.error(`Rate #${i + 1}: Please enter a valid starting min price (₹) *`);
        return;
      }
      if (!isNaN(maxVal) && maxVal > 0 && maxVal <= minVal) {
        toast.error(`Rate #${i + 1}: Maximum price must be greater than minimum price *`);
        return;
      }
      if (!r.unit || !r.unit.trim()) {
        toast.error(`Rate #${i + 1}: Metric after "per" is mandatory (e.g. sq ft, metre, day, point) *`);
        return;
      }
    }

    const cleanBusinessName = toTitleCase(profileData.business_name.trim());
    const cleanBio = toSentenceCase(profileData.bio.trim());
    const cleanCustomTrade = profileData.custom_trade ? toTitleCase(profileData.custom_trade.trim()) : "";

    setIsSaving(true);
    try {
      // 1. Update core profiles
      const profileUpdates: any = {
        avatar_url: profileData.avatar_url,
        full_name: cleanBusinessName,
      };
      if (!cleanPhone) {
        profileUpdates.phone = null;
      }
      await supabase
        .from("profiles")
        .update(profileUpdates)
        .eq("id", user.id);

      // 2. Fetch existing reference_contacts to preserve custom fields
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
          ? (cleanCustomTrade || "general")
          : profileData.category
      );

      const effectiveSpecialtyTitle = profileData.category === "other"
        ? (cleanCustomTrade || "Specialist Contractor")
        : (CONTRACTOR_CATEGORIES.find(c => c.value === profileData.category)?.label || "Professional");

      const updatedRef = {
        ...existingRef,
        avatar_url: profileData.avatar_url,
        banner_url: bannerUrl,
        specialty_title: effectiveSpecialtyTitle,
        pricing_min: resolvedMin,
        pricing_max: resolvedMax,
        pricing_unit: resolvedUnit,
        pricing_rates: profileData.pricing_rates || [],
        portfolio_images: profileData.portfolio_images,
        languages: profileData.languages || [],
        phone: cleanPhone || null,
        additional_phones: additionalPhones,
      };

      const updateData: any = {
        business_name: cleanBusinessName,
        category: normalizedCat,
        bio: cleanBio,
        years_experience: profileData.years_experience,
        pricing_min: resolvedMin,
        pricing_max: resolvedMax,
        areas_served: profileData.areas_served,
        reference_contacts: updatedRef,
      };

      await supabase
        .from("contractor_profiles")
        .update(updateData)
        .eq("user_id", user.id);

      // 3. Direct RPC bypass
      try {
        await (supabase.rpc as any)("save_contractor_profile_direct", {
          p_user_id: user.id,
          p_business_name: cleanBusinessName,
          p_category: normalizedCat,
          p_bio: cleanBio,
          p_years_experience: profileData.years_experience,
          p_pricing_min: resolvedMin,
          p_pricing_max: resolvedMax,
          p_pricing_unit: resolvedUnit,
          p_avatar_url: profileData.avatar_url,
          p_banner_url: bannerUrl,
          p_portfolio_images: profileData.portfolio_images,
          p_reference_contacts: updatedRef,
          p_areas_served: profileData.areas_served,
        });
      } catch (e) {
        console.warn("Direct RPC save warning:", e);
      }

      // 4. Update auth metadata & local storage
      try {
        await supabase.auth.updateUser({
          data: {
            full_name: cleanBusinessName,
            business_name: cleanBusinessName,
            avatar_url: profileData.avatar_url,
            banner_url: bannerUrl,
            category: normalizedCat,
            occupation: effectiveSpecialtyTitle,
            pricing_min: resolvedMin,
            pricing_max: resolvedMax,
            pricing_unit: resolvedUnit,
            languages: profileData.languages || [],
          }
        });
      } catch {}

      try {
        const localBackup = {
          ...profileData,
          banner_url: bannerUrl,
          specialty_title: effectiveSpecialtyTitle,
          user_id: user.id,
        };
        localStorage.setItem(`screww_contractor_profile_${user.id}`, JSON.stringify(localBackup));
        localStorage.removeItem("screww_contractor_profile");
      } catch {}

      // Invalidate queries so that ContractorProfile, ContractorDashboard & Contractors List update immediately
      await queryClient.invalidateQueries({ queryKey: ["contractor-profile"] });
      await queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
      await queryClient.invalidateQueries({ queryKey: ["featured-contractors"] });

      try {
        window.dispatchEvent(new CustomEvent("screww_contractor_profile_updated", { detail: profileData }));
        window.dispatchEvent(new CustomEvent("screww_contractor_posts_updated"));
        if (profileData.avatar_url) {
          window.dispatchEvent(new CustomEvent("screww:avatar_updated", { detail: { avatar_url: profileData.avatar_url } }));
        }
      } catch {}

      toast.success("Profile saved successfully!");
      onClose();
      if (onProfileUpdated) onProfileUpdated();
    } catch (err: any) {
      console.error("Save profile error:", err);
      toast.error(err.message || "Failed to save profile");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Edit Your Professional Profile</DialogTitle>
        </DialogHeader>

        {isLoadingProfile ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-xs text-muted-foreground">Loading your profile details...</p>
          </div>
        ) : (
          <div className="grid gap-6 py-4 max-h-[70vh] overflow-y-auto pr-2">
            <div className="space-y-3">
              {/* Contact Phone Numbers (Primary + Up to 2 Additional Verified Numbers) */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-neutral-50/80 border border-neutral-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="font-bold text-xs flex items-center gap-1.5 text-neutral-800">
                    <Phone className="h-4 w-4 text-neutral-700" /> Contact Phone Numbers
                  </Label>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-neutral-200/70 text-neutral-800 border border-neutral-300">
                    {displayPhone ? 1 + additionalPhones.length : additionalPhones.length} of 3 Linked
                  </span>
                </div>

                {/* Primary Phone */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-neutral-600 px-0.5">
                    <span>Primary Account Number</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" /> {displayPhone ? "Verified" : "Not given"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white border border-neutral-200 text-xs font-semibold text-neutral-900 shadow-2xs">
                    <Phone className="h-4 w-4 text-neutral-400 shrink-0" />
                    <span>{displayPhone || "No primary mobile number provided"}</span>
                  </div>
                </div>

                {/* Additional Linked Numbers */}
                {additionalPhones.map((pNum, idx) => (
                  <div key={pNum} className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-neutral-600 px-0.5">
                      <span>Alternate Number #{idx + 1}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3" /> Verified
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-white border border-neutral-200 text-xs font-semibold text-neutral-900 shadow-2xs">
                      <div className="flex items-center gap-2">
                        <Phone className="h-4 w-4 text-neutral-400 shrink-0" />
                        <span>+91 {pNum.slice(0, 5)} {pNum.slice(5)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveAdditionalPhone(pNum)}
                        className="p-1 rounded-md text-neutral-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                        title="Remove this alternate number"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                {/* Inline Add / Verify Form */}
                {isAddingPhone ? (
                  <div className="p-3 rounded-xl bg-white border border-neutral-300 space-y-2.5 mt-2 animate-in fade-in">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-neutral-800">Link New Phone Number</span>
                      <button
                        type="button"
                        onClick={handleCancelAddPhone}
                        className="text-neutral-400 hover:text-neutral-700 p-0.5 rounded cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {!isPhoneOtpSent ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-neutral-500 bg-neutral-100 px-2 py-2 rounded-lg border border-neutral-200 shrink-0">
                            +91
                          </span>
                          <Input
                            type="tel"
                            maxLength={10}
                            placeholder="Enter 10-digit mobile number"
                            value={newPhoneInput}
                            onChange={(e) => setNewPhoneInput(e.target.value.replace(/\D/g, "").slice(0, 10))}
                            className="h-9 text-xs rounded-xl"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={handleCancelAddPhone}
                            className="h-8 text-xs font-semibold rounded-lg"
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={newPhoneInput.length !== 10 || isSendingOtp}
                            onClick={handleSendAdditionalPhoneOtp}
                            className="h-8 text-xs font-bold rounded-lg bg-black hover:bg-neutral-800 text-white cursor-pointer"
                          >
                            {isSendingOtp ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                                Sending OTP...
                              </>
                            ) : (
                              "Send OTP"
                            )}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-[11px] text-neutral-600">
                          Enter 6-digit verification code sent to <strong>+91 {newPhoneInput}</strong>
                        </p>
                        <Input
                          type="text"
                          maxLength={6}
                          placeholder="6-digit OTP"
                          value={newPhoneOtp}
                          onChange={(e) => setNewPhoneOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                          className="h-9 text-center font-mono tracking-widest text-sm rounded-xl font-bold"
                        />
                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            disabled={phoneTimer > 0 || isSendingOtp}
                            onClick={handleSendAdditionalPhoneOtp}
                            className="text-[11px] font-semibold text-neutral-600 hover:text-black disabled:opacity-50 cursor-pointer"
                          >
                            {phoneTimer > 0 ? `Resend in ${phoneTimer}s` : "Resend OTP"}
                          </button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={newPhoneOtp.length !== 6 || isVerifyingOtp}
                            onClick={handleVerifyAndAddPhone}
                            className="h-8 text-xs font-bold rounded-lg bg-black hover:bg-neutral-800 text-white cursor-pointer"
                          >
                            {isVerifyingOtp ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                                Verifying...
                              </>
                            ) : (
                              "Verify & Add"
                            )}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  additionalPhones.length < 2 && (
                    <button
                      type="button"
                      onClick={handleStartAddPhone}
                      className="w-full mt-2 py-2 px-3 rounded-xl border border-dashed border-neutral-300 hover:border-neutral-800 hover:bg-white text-xs font-semibold text-neutral-700 hover:text-black flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Alternate Phone Number ({additionalPhones.length}/2)
                    </button>
                  )
                )}

                <p className="text-[10px] text-neutral-400">
                  Homeowners and clients can reach your business on any of your verified phone numbers.
                </p>
              </div>

              {/* Linked Email Address (Read-Only) */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-neutral-50/80 border border-neutral-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="font-bold text-xs flex items-center gap-1.5 text-neutral-800">
                    <Mail className="h-4 w-4 text-primary" /> Contact Email ID
                  </Label>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-neutral-200/70 text-neutral-800 border border-neutral-300 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-neutral-800" />
                    {displayEmail ? "Linked" : "Not given"}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white border border-neutral-200 text-xs font-semibold text-neutral-900 shadow-2xs">
                  <Mail className="h-4 w-4 text-neutral-400 shrink-0" />
                  <span className="truncate">{displayEmail || "No email address linked"}</span>
                </div>
                <p className="text-[10px] text-neutral-400">
                  Email ID is linked to your registered profile and cannot be modified.
                </p>
              </div>
            </div>


              {/* Avatar / Profile Picture */}
              <div className="grid gap-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="avatarUpload">Profile Picture (DP)</Label>
                  {profileData.avatar_url && (
                    <button
                      type="button"
                      onClick={handleRemoveAvatar}
                      disabled={isUploadingAvatar}
                      className="text-xs text-red-500 hover:text-red-700 flex items-center gap-1 font-semibold hover:underline"
                    >
                      <Trash2 className="h-3 w-3" /> Remove Photo
                    </button>
                  )}
                </div>
                <div className="flex gap-4 items-center">
                  <div className="h-20 w-20 rounded-2xl overflow-hidden bg-slate-900 border-2 border-primary/10 shrink-0 relative group flex items-center justify-center">
                    {profileData.avatar_url ? (
                      <img
                        src={profileData.avatar_url}
                        alt="Profile"
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLElement).style.display = 'none';
                          const fallback = e.currentTarget.parentElement?.querySelector('.avatar-fallback') as HTMLElement;
                          if (fallback) fallback.style.display = 'flex';
                        }}
                      />
                    ) : null}
                    <div className={`h-full w-full bg-slate-900 text-white font-black text-2xl uppercase flex items-center justify-center select-none ${profileData.avatar_url ? 'hidden avatar-fallback' : 'flex'}`}>
                      {(profileData.business_name || user?.user_metadata?.full_name || "C").charAt(0).toUpperCase()}
                    </div>
                    {isUploadingAvatar && (
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        <Loader2 className="h-6 w-6 text-white animate-spin" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="avatarUpload"
                        className={`inline-flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-xl border-2 border-dashed border-primary/30 hover:border-primary/60 cursor-pointer transition-colors text-xs font-semibold ${isUploadingAvatar ? 'opacity-50 pointer-events-none' : ''}`}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {profileData.avatar_url ? "Change Photo" : "Upload Photo"}
                      </label>
                      <input
                        type="file"
                        id="avatarUpload"
                        accept="image/*"
                        className="hidden"
                        onChange={handleAvatarFileSelected}
                        disabled={isUploadingAvatar}
                      />
                      {profileData.avatar_url && (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setCropImageSrc(profileData.avatar_url);
                              setIsCropModalOpen(true);
                            }}
                            disabled={isUploadingAvatar}
                            className="h-8 px-2.5 text-xs text-primary hover:text-primary hover:bg-primary/10 border border-primary/20 rounded-xl"
                          >
                            <Crop className="h-3.5 w-3.5 mr-1" /> Adjust Crop
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={handleRemoveAvatar}
                            disabled={isUploadingAvatar}
                            className="h-8 px-2.5 text-xs text-red-600 hover:text-red-700 hover:bg-red-50 border border-red-200/60 rounded-xl"
                          >
                            <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete DP
                          </Button>
                        </>
                      )}
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      Crop & scale your DP to fit nicely. Previous photo is automatically cleaned up when changed.
                    </p>
                  </div>
                </div>
              </div>

              {/* Business Name */}
              <div className="grid gap-2">
                <Label htmlFor="businessName">Business Name <span className="text-red-500 font-bold">*</span></Label>
                <Input
                  id="businessName"
                  value={profileData.business_name}
                  onChange={(e) => setProfileData({ ...profileData, business_name: autoCapitalizeFirstLetter(e.target.value) })}
                  onBlur={() => setProfileData(prev => ({ ...prev, business_name: toTitleCase(prev.business_name.trim()) }))}
                />
              </div>

              {/* Trade / Category */}
              <div className="grid gap-2">
                <Label htmlFor="tradeCategory">Primary Trade / Specialty <span className="text-red-500 font-bold">*</span></Label>
                <Select
                  value={profileData.category || "builder"}
                  onValueChange={(val) => {
                    setProfileData({ ...profileData, category: val });
                  }}
                >
                  <SelectTrigger id="tradeCategory" className="h-10">
                    <SelectValue placeholder="Select trade..." />
                  </SelectTrigger>
                  <SelectContent>
                    {CONTRACTOR_CATEGORIES.map((cat) => (
                      <SelectItem key={cat.value} value={cat.value}>
                        {cat.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {profileData.category === "other" && (
                <div className="grid gap-2 p-3 rounded-xl bg-orange-50/70 border border-orange-200 animate-in fade-in">
                  <Label htmlFor="customTradeInput" className="font-bold text-xs text-orange-950">
                    Specify Construction Trade / Specialty <span className="text-red-500 font-bold">*</span>
                  </Label>
                  <Input
                    id="customTradeInput"
                    placeholder="e.g. Waterproofing Specialist, Welder & Fabricator, False Ceiling, Demolition..."
                    value={profileData.custom_trade}
                    onChange={(e) => setProfileData({ ...profileData, custom_trade: e.target.value })}
                    className="h-9 bg-white text-xs border-orange-300"
                  />
                  <p className="text-[10px] text-gray-500">
                    Your custom trade specialty is displayed across your profile, card, and dashboard.
                  </p>
                </div>
              )}

              {/* Service Areas (Cities) */}
              <div className="grid gap-2">
                <div className="flex justify-between items-center">
                  <Label htmlFor="areas_served" className="font-bold text-sm">Service Areas (Cities) <span className="text-red-500 font-bold">*</span></Label>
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

              {/* Languages Known / Spoken */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label className="flex items-center gap-1.5 font-bold text-xs">
                    <Globe className="h-4 w-4 text-primary" /> Languages Known / Spoken
                  </Label>
                  <span className="text-[11px] text-muted-foreground font-medium">
                    {profileData.languages.length} selected
                  </span>
                </div>

                {/* Popular Quick Select Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {POPULAR_LANGUAGES.map((lang) => {
                    const isSelected = profileData.languages.includes(lang);
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => {
                          setProfileData(prev => ({
                            ...prev,
                            languages: isSelected
                              ? prev.languages.filter((l) => l !== lang)
                              : [...prev.languages, lang]
                          }));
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
                    placeholder="Add language (e.g. Marathi, Urdu)..."
                    value={customLanguageInput}
                    onChange={(e) => setCustomLanguageInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        const trimmed = customLanguageInput.trim();
                        if (trimmed && !profileData.languages.includes(trimmed)) {
                          setProfileData(prev => ({ ...prev, languages: [...prev.languages, trimmed] }));
                          setCustomLanguageInput("");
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
                      const trimmed = customLanguageInput.trim();
                      if (trimmed && !profileData.languages.includes(trimmed)) {
                        setProfileData(prev => ({ ...prev, languages: [...prev.languages, trimmed] }));
                        setCustomLanguageInput("");
                      }
                    }}
                    disabled={!customLanguageInput.trim()}
                    className="h-9 px-3 text-xs font-bold shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" /> Add
                  </Button>
                </div>

                {/* Selected Languages Chips */}
                {profileData.languages.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {profileData.languages.map((lang) => (
                      <span
                        key={lang}
                        className="inline-flex items-center gap-1 bg-primary/10 text-primary font-bold text-xs px-2.5 py-1 rounded-lg border border-primary/20"
                      >
                        {lang}
                        <button
                          type="button"
                          onClick={() => {
                            setProfileData(prev => ({
                              ...prev,
                              languages: prev.languages.filter((l) => l !== lang)
                            }));
                          }}
                          className="hover:text-red-500 rounded-full p-0.5 ml-0.5"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Bio */}
              <div className="grid gap-2">
                <Label htmlFor="bio">Professional Bio <span className="text-red-500 font-bold">*</span></Label>
                <Textarea
                  id="bio"
                  value={profileData.bio}
                  onChange={(e) => setProfileData({ ...profileData, bio: autoCapitalizeFirstLetter(e.target.value) })}
                  onBlur={() => setProfileData(prev => ({ ...prev, bio: toSentenceCase(prev.bio.trim()) }))}
                  placeholder="Describe your business, specializations and experience..."
                  className="min-h-[90px] text-xs resize-none rounded-xl"
                />
              </div>

              {/* Experience */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="years_experience">Experience (Yrs) <span className="text-red-500 font-bold">*</span></Label>
                  <Input
                    id="years_experience"
                    type="number"
                    value={profileData.years_experience}
                    onChange={(e) => setProfileData({ ...profileData, years_experience: parseInt(e.target.value) || 0 })}
                  />
                </div>
              </div>

              {/* Pricing & Metric Rates Manager */}
              <div className="space-y-3 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-sm font-bold flex items-center gap-1.5 text-gray-900">
                      <IndianRupee className="h-4 w-4 text-primary" /> Pricing & Metric Rates <span className="text-red-500 font-bold">*</span>
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      Configure multiple pricing estimates for different work units (e.g. per sq.ft, per point, per day).
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setProfileData(prev => ({
                        ...prev,
                        pricing_rates: [
                          ...(prev.pricing_rates || []),
                          {
                            id: `rate-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                            title: "",
                            min: "",
                            max: "",
                            unit: prev.pricing_rates?.[0]?.unit || "sq.ft"
                          }
                        ]
                      }));
                    }}
                    className="text-xs font-bold gap-1 border-dashed border-primary/50 text-primary hover:bg-primary/5 hover:border-primary shrink-0 shadow-2xs"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Metric Rate
                  </Button>
                </div>

                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  {(profileData.pricing_rates && profileData.pricing_rates.length > 0
                    ? profileData.pricing_rates
                    : [{ id: "rate-1", title: "", min: String(profileData.pricing_min || "450"), max: String(profileData.pricing_max || "650"), unit: profileData.pricing_unit || "sq.ft" }]
                  ).map((rate, index) => (
                    <div key={rate.id || index} className="p-3.5 rounded-xl border border-gray-200 bg-gray-50/70 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-gray-800 bg-white px-2 py-0.5 rounded border border-gray-200 shadow-2xs">
                            Rate #{index + 1}
                          </span>
                          {index === 0 && (
                            <span className="text-[10px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                              Primary Rate
                            </span>
                          )}
                        </div>
                        {(profileData.pricing_rates?.length || 1) > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setProfileData(prev => ({
                                ...prev,
                                pricing_rates: prev.pricing_rates.filter((_, i) => i !== index)
                              }));
                            }}
                            className="text-gray-400 hover:text-red-600 transition-colors p-1 rounded-md hover:bg-red-50"
                            title="Remove rate"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] font-medium text-gray-700">Service / Work Title (optional)</Label>
                        <Input
                          placeholder="e.g. Standard Construction, Electrical Point, Day Labor"
                          value={rate.title || ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            setProfileData(prev => {
                              const next = [...(prev.pricing_rates || [])];
                              next[index] = { ...next[index], title: val };
                              return { ...prev, pricing_rates: next };
                            });
                          }}
                          className="h-8 text-xs bg-white"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <Label className="text-[11px] font-medium text-gray-700">Min Price (₹) <span className="text-red-500 font-bold">*</span></Label>
                          <Input
                            type="number"
                            placeholder="450"
                            value={rate.min}
                            onChange={(e) => {
                              const val = e.target.value;
                              setProfileData(prev => {
                                const next = [...(prev.pricing_rates || [])];
                                next[index] = { ...next[index], min: val };
                                if (index === 0) {
                                  return { ...prev, pricing_min: parseFloat(val) || 0, pricing_rates: next };
                                }
                                return { ...prev, pricing_rates: next };
                              });
                            }}
                            className="h-8 text-xs bg-white"
                          />
                        </div>
                        <div>
                          <Label className="text-[11px] font-medium text-gray-700">Max Price (₹)</Label>
                          <Input
                            type="number"
                            placeholder="650"
                            value={rate.max}
                            onChange={(e) => {
                              const val = e.target.value;
                              setProfileData(prev => {
                                const next = [...(prev.pricing_rates || [])];
                                next[index] = { ...next[index], max: val };
                                if (index === 0) {
                                  return { ...prev, pricing_max: parseFloat(val) || 0, pricing_rates: next };
                                }
                                return { ...prev, pricing_rates: next };
                              });
                            }}
                            className="h-8 text-xs bg-white"
                          />
                        </div>
                        <div>
                          <Label className="text-[11px] font-semibold text-gray-700">
                            Cost Per (Metric) <span className="text-red-500 font-bold">*</span> <span className="text-gray-400 font-normal">(Mandatory)</span>
                          </Label>
                          <div className="relative flex items-center">
                            <span className="absolute left-2.5 text-xs font-semibold text-gray-500 pointer-events-none select-none">
                              per
                            </span>
                            <Input
                              type="text"
                              placeholder="sq ft, metre, day, point"
                              value={rate.unit}
                              onChange={(e) => {
                                const val = e.target.value;
                                setProfileData(prev => {
                                  const next = [...(prev.pricing_rates || [])];
                                  next[index] = { ...next[index], unit: val };
                                  if (index === 0) {
                                    return { ...prev, pricing_unit: val, pricing_rates: next };
                                  }
                                  return { ...prev, pricing_rates: next };
                                });
                              }}
                              className={`pl-10 h-8 text-xs bg-white transition-colors ${
                                !rate.unit || !rate.unit.trim() ? "border-red-400 focus-visible:ring-red-400 bg-red-50/10" : ""
                              }`}
                            />
                          </div>
                          {(!rate.unit || !rate.unit.trim()) && (
                            <p className="text-[10px] text-red-500 font-medium mt-0.5">
                              * Metric after "per" is mandatory (e.g. sq ft, metre)
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[9px] text-gray-400">Presets:</span>
                        {["sq ft", "metre", "sq.m", "running ft", "point", "day", "room", "project", "hour", "visit"].map(preset => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setProfileData(prev => {
                                const next = [...(prev.pricing_rates || [])];
                                next[index] = { ...next[index], unit: preset };
                                if (index === 0) {
                                  return { ...prev, pricing_unit: preset, pricing_rates: next };
                                }
                                return { ...prev, pricing_rates: next };
                              });
                            }}
                            className={`text-[10px] px-1.5 py-0.5 rounded border transition-colors ${rate.unit === preset ? 'bg-primary text-primary-foreground font-bold' : 'bg-white hover:bg-gray-100 text-gray-700'}`}
                          >
                            per {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setProfileData(prev => ({
                      ...prev,
                      pricing_rates: [
                        ...(prev.pricing_rates || []),
                        {
                          id: `rate-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                          title: "",
                          min: "",
                          max: "",
                          unit: prev.pricing_rates?.[0]?.unit || "sq.ft"
                        }
                      ]
                    }));
                  }}
                  className="w-full py-2.5 rounded-xl border-2 border-dashed border-gray-300 hover:border-primary hover:bg-primary/5 text-gray-700 hover:text-primary transition-all flex items-center justify-center gap-2 text-xs font-bold shadow-2xs"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Another Metric & Price (+)
                </button>
              </div>

              {/* Past Projects & Experience Section */}
              <div className="space-y-3 pt-4 border-t">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-sm font-bold flex items-center gap-1.5 text-neutral-900">
                      <Briefcase className="h-4 w-4 text-primary" /> Past Projects & Experience
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      Showcase your previous projects and professional milestones in a chronological timeline.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditingExperience(null);
                      setIsExperienceModalOpen(true);
                    }}
                    className="text-xs font-bold gap-1 border-neutral-300 text-neutral-800 hover:bg-neutral-100 shrink-0 shadow-2xs"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Project
                  </Button>
                </div>

                {projectExperiences.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-neutral-200 bg-neutral-50/50 text-center space-y-1.5">
                    <p className="text-xs font-medium text-neutral-600">No project experience added yet</p>
                    <p className="text-[11px] text-neutral-400">
                      Add previous builds, renovations, or interior projects to build trust with homeowners.
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingExperience(null);
                        setIsExperienceModalOpen(true);
                      }}
                      className="text-xs font-bold text-neutral-900 hover:bg-neutral-100 gap-1 mt-1"
                    >
                      <Plus className="h-3 w-3" /> Add Project
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {projectExperiences.map((proj) => (
                      <div
                        key={proj.id}
                        className="p-3.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50/80 transition-all flex items-start justify-between gap-3 shadow-2xs"
                      >
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-neutral-900 truncate">
                              {proj.project_title}
                            </span>
                            {proj.is_ongoing && (
                              <span className="text-[9px] font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded-full">
                                Ongoing
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-500">
                            <span className="font-medium text-neutral-700">{proj.project_type}</span>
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
                                <span className="truncate">{proj.project_location}</span>
                              </>
                            )}
                          </div>
                          {proj.project_images && proj.project_images.length > 0 && (
                            <p className="text-[10px] text-neutral-400 font-medium">
                              📷 {proj.project_images.length} {proj.project_images.length === 1 ? "photo" : "photos"} attached
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingExperience(proj);
                              setIsExperienceModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-colors"
                            title="Edit project"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (window.confirm(`Delete "${proj.project_title}" from your timeline?`)) {
                                await deleteContractorProject(proj.id, contractorProfileId || user?.id || "");
                                loadExperiences();
                                toast.success("Project removed");
                              }
                            }}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="Delete project"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>Cancel</Button>
          <Button
            onClick={saveProfile}
            disabled={isSaving || (profileData.pricing_min > 0 && profileData.pricing_max > 0 && profileData.pricing_max <= profileData.pricing_min)}
            className="font-bold bg-primary text-primary-foreground"
          >
            {isSaving ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Saving...</> : "Save Profile"}
          </Button>
        </DialogFooter>
      </DialogContent>

      {/* DP Cropper Modal */}
      <ImageCropModal
        isOpen={isCropModalOpen}
        imageSrc={cropImageSrc}
        onClose={() => setIsCropModalOpen(false)}
        onCropSave={handleCroppedAvatarSave}
        title="Edit Profile Photo"
        description="Crop and adjust your contractor profile photo"
      />

      {/* Project Experience Modal */}
      <ProjectExperienceModal
        isOpen={isExperienceModalOpen}
        onClose={() => {
          setIsExperienceModalOpen(false);
          setEditingExperience(null);
        }}
        contractorId={contractorProfileId || user?.id || ""}
        userId={user?.id}
        initialData={editingExperience}
        onSaveSuccess={() => {
          loadExperiences();
        }}
      />
    </Dialog>
  );
};

export default ContractorEditProfileModal;
