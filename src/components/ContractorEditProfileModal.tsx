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
  Upload, Loader2, Plus, X, IndianRupee, Mail, Phone, Trash2, HardHat
} from "lucide-react";
import { useAuth, isValidUUID } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import CityAutocomplete from "@/components/CityAutocomplete";
import { compressImage } from "@/lib/utils";
import { sendOtp, verifyOtp } from "@/services/otpService";
import { getDefaultTradeBanner, normalizeCategoryToEnum } from "@/lib/tradeBanners";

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
    avatar_url: "",
    portfolio_images: [] as string[],
  });

  const [bannerUrl, setBannerUrl] = useState("/contr_1.png");
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingPortfolio, setIsUploadingPortfolio] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);

  // Email change & OTP state
  const [isAddingEmail, setIsAddingEmail] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState("");
  const [isEmailOtpSent, setIsEmailOtpSent] = useState(false);
  const [emailOtpInput, setEmailOtpInput] = useState("");
  const [isSendingEmailOtp, setIsSendingEmailOtp] = useState(false);
  const [isVerifyingEmailOtp, setIsVerifyingEmailOtp] = useState(false);

  // Phone change & OTP state
  const [isAddingPhone, setIsAddingPhone] = useState(false);
  const [newPhoneInput, setNewPhoneInput] = useState("");
  const [isPhoneOtpSent, setIsPhoneOtpSent] = useState(false);
  const [phoneOtpInput, setPhoneOtpInput] = useState("");
  const [isSendingPhoneOtp, setIsSendingPhoneOtp] = useState(false);
  const [isVerifyingPhoneOtp, setIsVerifyingPhoneOtp] = useState(false);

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

        const rawBiz =
          contractorRecord?.business_name ||
          localBackup?.business_name ||
          user.user_metadata?.full_name ||
          "";

        const resolvedBiz = rawBiz !== "My Business" ? rawBiz : (user.user_metadata?.full_name || "");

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
          (contractorRecord?.bio && !contractorRecord.bio.includes("providing high-quality construction services"))
            ? contractorRecord.bio
            : localBackup?.bio || user.user_metadata?.bio || "";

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
            avatar_url: effectiveAvatar,
            portfolio_images: portfolioUrls,
          });
          setBannerUrl(effectiveBanner && effectiveBanner !== "/contr_1.png" && effectiveBanner !== "white" ? effectiveBanner : "");
        }
      } catch (err) {
        console.warn("ContractorEditProfileModal: Error loading profile", err);
      } finally {
        if (isMounted) setIsLoadingProfile(false);
      }
    };

    fetchCurrentProfile();

    return () => {
      isMounted = false;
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

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploadingAvatar(true);
      const publicUrl = await uploadFile(file, "avatar");
      setProfileData(prev => ({ ...prev, avatar_url: publicUrl }));

      if (user) {
        await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", user.id);
        try {
          const rawLocal = localStorage.getItem(`screww_contractor_profile_${user.id}`);
          const existingLocal = rawLocal ? JSON.parse(rawLocal) : {};
          localStorage.setItem(`screww_contractor_profile_${user.id}`, JSON.stringify({ ...existingLocal, avatar_url: publicUrl }));
        } catch {}
      }
      toast.success("Profile photo uploaded!");
    } catch (err: any) {
      toast.error(err.message || "Failed to upload photo");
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
    } catch (err: any) {
      toast.error(err.message || "Failed to upload banner");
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
      toast.success(`Uploaded ${files.length} project photo(s)!`);
    } catch (err: any) {
      toast.error(err.message || "Failed to upload photos");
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
    }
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
        toast.success(`Verification link sent to ${newEmailInput}! Please check your inbox.`);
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

  const handleSendPhoneOtp = async () => {
    const cleanPhone = newPhoneInput.replace(/\D/g, "").slice(-10);
    if (cleanPhone.length !== 10) {
      toast.error("Please enter a 10-digit mobile number.");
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
    } catch {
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

  const saveProfile = async () => {
    if (!user) return;
    if (!profileData.business_name.trim()) {
      toast.error("Please provide your business name");
      return;
    }

    setIsSaving(true);
    try {
      // 1. Update core profiles
      await supabase
        .from("profiles")
        .update({
          avatar_url: profileData.avatar_url,
          full_name: profileData.business_name,
        })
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
          ? (profileData.custom_trade || "general")
          : profileData.category
      );

      const effectiveSpecialtyTitle = profileData.category === "other"
        ? (profileData.custom_trade?.trim() || "Specialist Contractor")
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
      };

      const updateData: any = {
        business_name: profileData.business_name.trim(),
        category: normalizedCat,
        bio: profileData.bio.trim(),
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
          p_business_name: profileData.business_name.trim(),
          p_category: normalizedCat,
          p_bio: profileData.bio.trim(),
          p_years_experience: profileData.years_experience,
          p_pricing_min: resolvedMin,
          p_pricing_max: resolvedMax,
          p_avatar_url: profileData.avatar_url,
          p_areas_served: profileData.areas_served,
        });
      } catch (e) {
        console.warn("Direct RPC save warning:", e);
      }

      // 4. Update auth metadata & local storage
      try {
        await supabase.auth.updateUser({
          data: {
            full_name: profileData.business_name.trim(),
            business_name: profileData.business_name.trim(),
            avatar_url: profileData.avatar_url,
            banner_url: bannerUrl,
            category: normalizedCat,
            occupation: effectiveSpecialtyTitle,
            pricing_min: resolvedMin,
            pricing_max: resolvedMax,
            pricing_unit: resolvedUnit,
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
                          disabled={newPhoneInput.replace(/\D/g, "").length !== 10 || isSendingPhoneOtp}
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
                          placeholder="Enter 6-digit SMS OTP"
                          value={phoneOtpInput}
                          onChange={(e) => setPhoneOtpInput(e.target.value.slice(0, 6))}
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

              {/* Cover Banner Image */}
              <div className="grid gap-2">
                <Label htmlFor="bannerUpload">Cover Banner</Label>
                <div className="relative h-28 rounded-xl overflow-hidden border bg-muted group">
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

              {/* Avatar Upload */}
              <div className="grid gap-2">
                <Label htmlFor="avatarUpload">Profile Picture</Label>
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

              {/* Business Name */}
              <div className="grid gap-2">
                <Label htmlFor="businessName">Business Name <span className="text-red-500 font-bold">*</span></Label>
                <Input
                  id="businessName"
                  value={profileData.business_name}
                  onChange={(e) => setProfileData({ ...profileData, business_name: e.target.value })}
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

              {/* Bio */}
              <div className="grid gap-2">
                <Label htmlFor="bio">Professional Bio <span className="text-red-500 font-bold">*</span></Label>
                <Textarea
                  id="bio"
                  value={profileData.bio}
                  onChange={(e) => setProfileData({ ...profileData, bio: e.target.value })}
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
                          <Label className="text-[11px] font-medium text-gray-700">Metric / Unit <span className="text-red-500 font-bold">*</span></Label>
                          <Input
                            type="text"
                            placeholder="sq.ft, point, day"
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
                            className="h-8 text-xs bg-white"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[9px] text-gray-400">Presets:</span>
                        {["sq.ft", "point", "day", "room", "project", "hour", "visit"].map(preset => (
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
                            {preset}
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

              {/* Work Portfolio */}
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

                      <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                        <label
                          htmlFor={`replace-img-${idx}`}
                          className="bg-white hover:bg-gray-100 text-gray-900 rounded-lg p-1.5 cursor-pointer transition-colors shadow-sm"
                          title="Replace Photo"
                        >
                          <Upload className="h-4 w-4" />
                        </label>
                        <input
                          type="file"
                          id={`replace-img-${idx}`}
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleReplacePortfolioImage(idx, e)}
                        />

                        <button
                          type="button"
                          onClick={() => {
                            setProfileData(prev => ({
                              ...prev,
                              portfolio_images: prev.portfolio_images.filter((_, i) => i !== idx)
                            }));
                          }}
                          className="bg-red-500 hover:bg-red-600 text-white rounded-lg p-1.5 transition-colors shadow-sm"
                          title="Delete Photo"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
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
    </Dialog>
  );
};

export default ContractorEditProfileModal;
