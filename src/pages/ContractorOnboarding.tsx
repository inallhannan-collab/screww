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
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import CityAutocomplete from "@/components/CityAutocomplete";
import { compressImage } from "@/lib/utils";
import { getDefaultTradeBanner, getDefaultTradeBio, normalizeCategoryToEnum } from "@/lib/tradeBanners";
import {
  Wrench, Briefcase, Camera, ArrowRight, ArrowLeft,
  Upload, Plus, X, CheckCircle2, Building2, MapPin, IndianRupee,
  Star, Image as ImageIcon, Eye, Clock, CheckCircle, AlertTriangle, AlertCircle, ShieldAlert, Lock, Trash2, Mail, FileText
} from "lucide-react";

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
  { id: "banner1", url: "/screww/12.png", label: "Builder / Contractor" },
  { id: "banner2", url: "/screww/11.png", label: "Electrician" },
  { id: "banner3", url: "/screww/8.png", label: "Carpenter" },
  { id: "banner4", url: "/screww/9.png", label: "Plumber" },
  { id: "banner5", url: "/screww/10.png", label: "Mason" },
  { id: "banner6", url: "/screww/14.png", label: "Painter" },
  { id: "banner7", url: "/screww/13.png", label: "Tiler" },
  { id: "banner8", url: "/screww/15.png", label: "Interior Modern" },
  { id: "banner9", url: "/screww/16.png", label: "Architectural Plans" },
];

export interface PricingRate {
  id: string;
  title?: string;
  min: string;
  max: string;
  unit: string;
}

const STEPS = [
  { icon: Briefcase, label: "Basic Info", desc: "Name, trade & banner" },
  { icon: Wrench, label: "Experience", desc: "Location & pricing" },
  { icon: Camera, label: "Work & Posts", desc: "Photos & description (optional)" },
];

const ContractorOnboarding = () => {
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  // Redirect if not authenticated or already completed onboarding
  useEffect(() => {
    const checkCompletion = async () => {
      if (authLoading) return;
      if (!user) {
        const stored = localStorage.getItem("screww_custom_user");
        if (!stored) {
          navigate("/auth");
        }
        return;
      }

      // Check if user has already completed onboarding
      if (user.user_metadata?.onboarding_completed) {
        navigate("/dashboard", { replace: true });
        return;
      }
      if (localStorage.getItem(`screww_onboarding_completed_${user.id}`) === "true") {
        navigate("/dashboard", { replace: true });
        return;
      }

      const { data } = await supabase
        .from("contractor_profiles")
        .select("onboarding_completed")
        .eq("user_id", user.id)
        .maybeSingle();

      if (data?.onboarding_completed) {
        localStorage.setItem(`screww_onboarding_completed_${user.id}`, "true");
        navigate("/dashboard", { replace: true });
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
  const [businessName, setBusinessName] = useState("");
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
    (user?.user_metadata?.phone && (!user?.email || user.email.toLowerCase().endsWith("@screww.in"))) ||
    (user?.id && localStorage.getItem(`screww_verified_phone_${user.id}`))
  );

  const isEmailSignup = !isPhoneSignup && Boolean(user?.email && !user.email.toLowerCase().endsWith("@screww.in"));

  // Extract verified mobile number strictly for phone signups (scoped strictly to current user)
  const getSignupVerifiedPhone = () => {
    if (isEmailSignup) return "";
    try {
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
    !isEmailSignup && (
      (verifiedPhone && verifiedPhone.length === 10) ||
      (phone && phone.replace(/\D/g, "").slice(-10).length === 10 && (
        Boolean(user?.user_metadata?.phone) ||
        Boolean((user as any)?.phone) ||
        Boolean(user?.email && user.email.toLowerCase().endsWith("@screww.in")) ||
        Boolean(user?.id && localStorage.getItem(`screww_verified_phone_${user.id}`))
      ))
    )
  );

  const [bio, setBio] = useState("");
  const [selectedBannerUrl, setSelectedBannerUrl] = useState("");
  const [customBannerFile, setCustomBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string>("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string>("");

  // Step 2: Experience & Pricing
  const [yearsExperience, setYearsExperience] = useState("");
  const [areasServed, setAreasServed] = useState("");
  const [pricingRates, setPricingRates] = useState<PricingRate[]>([
    { id: "rate-1", title: "", min: "", max: "", unit: "sq.ft" }
  ]);
  const [pricingMin, setPricingMin] = useState("");
  const [pricingMax, setPricingMax] = useState("");
  const [pricingUnit, setPricingUnit] = useState("sq.ft");

  const handleAddPricingRate = () => {
    setPricingRates((prev) => [
      ...prev,
      {
        id: `rate-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        title: "",
        min: "",
        max: "",
        unit: prev[0]?.unit || "sq.ft",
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
      } else {
        localStorage.removeItem("screww_last_signup_phone");
        setPhone("");
        setVerifiedPhone("");
      }
      if (user?.user_metadata?.full_name && !businessName) {
        setBusinessName(user.user_metadata.full_name);
      }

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
          if (pAvatar) setAvatarPreview(pAvatar);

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
          }

          if (cData) {
            const rawBiz = cData.business_name;
            const validBiz = (rawBiz && rawBiz !== "My Business") 
              ? rawBiz 
              : user?.user_metadata?.full_name || (cData.profiles as any)?.full_name || localBackupData.business_name || "";
            if (validBiz) setBusinessName(validBiz);

            if (!isEmailSignup) {
              const rawPPhone = (Array.isArray(cData.profiles) ? cData.profiles[0]?.phone : (cData.profiles as any)?.phone) || user?.user_metadata?.phone || localBackupData.phone;
              const pPhone = (rawPPhone || "").replace(/\D/g, "").slice(-10);
              if (pPhone && pPhone.length === 10) {
                setPhone(pPhone);
                setVerifiedPhone(pPhone);
              }
            } else {
              setPhone("");
              setVerifiedPhone("");
            }

            if (cData.years_experience && cData.years_experience > 0) setYearsExperience(String(cData.years_experience));

            const loadedRates = refContacts?.pricing_rates || localBackupData.pricing_rates;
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
              const u = refContacts?.pricing_unit || localBackupData.pricing_unit || "sq.ft";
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
          } else if (localBackupData.business_name) {
            setBusinessName(localBackupData.business_name);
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
      setAvatarFile(file);
      const instantPreview = URL.createObjectURL(file);
      setAvatarPreview(instantPreview);
      try {
        const compressed = await compressImage(file, 400, 400, 0.82);
        if (compressed) {
          setAvatarPreview(compressed);
        }
      } catch (err) {
        console.warn("Avatar compression error:", err);
      }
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
      let finalBannerUrl = selectedBannerUrl;
      if (customBannerFile) {
        finalBannerUrl = await uploadFile(customBannerFile, "banners");
      }

      // Upload avatar if provided
      let finalAvatarUrl = avatarPreview;
      if (avatarFile) {
        finalAvatarUrl = await uploadFile(avatarFile, "avatars");
        try {
          await supabase.from("profiles").update({ avatar_url: finalAvatarUrl }).eq("id", user.id);
        } catch (e) {
          console.warn("Could not update profile avatar:", e);
        }
      }

      // Ensure profiles table has full_name & avatar_url persisted
      try {
        await supabase.from("profiles").upsert({
          id: user.id,
          full_name: businessName || user?.user_metadata?.full_name || "Professional",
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
          contractorName: businessName || user?.user_metadata?.full_name || "Professional",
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

      const referenceData = {
        contacts: [],
        banner_url: finalBannerUrl,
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
        business_name: businessName || (normalizedCategory === "interior_designer" ? "Interior Design Studio" : normalizedCategory === "architect" ? "Architectural Practice" : "Professional Contractor"),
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
          p_business_name: businessName || user?.user_metadata?.full_name || "Professional Contractor",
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
      if (businessName) profileUpdates.full_name = businessName;
      if (Object.keys(profileUpdates).length > 0) {
        try {
          await supabase.from("profiles").update(profileUpdates).eq("id", user.id);
        } catch (e) {
          console.warn("Could not update profile fields in profiles:", e);
        }
      }

      toast.success("Profile setup complete! Welcome to SCREWW.");
      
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
      const contactValid = isEmailSignup
        ? Boolean(user?.email && user.email.includes("@"))
        : phone.replace(/\D/g, "").length === 10;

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
      return true; // Portfolio photos are optional
    }
    return true;
  };

  const handleContinue = () => {
    const errors: Record<string, string> = {};

    if (currentStep === 0) {
      if (!businessName.trim()) {
        errors.businessName = "Please enter your Business or Contractor Name *";
      }
      if (isEmailSignup) {
        if (!user?.email || !user.email.includes("@")) {
          errors.email = "Please sign in with a valid verified email address *";
        }
      } else {
        if (phone.replace(/\D/g, "").length !== 10) {
          errors.phone = "Please enter a valid 10-digit Mobile Number *";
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
          errors[`pricingUnit_${i}`] = `Rate #${i + 1}: Please specify Price Per (Metric/Unit) *`;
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
      // Portfolio gallery is optional — contractor can proceed with or without photos
    }

    setFormErrors({});
    setCurrentStep((s) => s + 1);
  };

  const fadeVariants = {
    initial: { opacity: 0, x: 20 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -20 },
  };

  const selectedCategoryLabel = category === "other"
    ? (customTrade.trim() || "Specialist Contractor")
    : (CATEGORIES.find(c => c.value === category)?.label || "Builder");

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
      <header className="border-b border-border/60 bg-white/90 backdrop-blur-xl sticky top-0 z-40">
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
            <span className="text-[11px] text-muted-foreground font-medium hidden sm:inline-flex items-center gap-1">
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
          <div className="grid grid-cols-3 gap-2">
            {STEPS.map((s, i) => (
              <button
                key={s.label}
                onClick={() => i < currentStep && setCurrentStep(i)}
                disabled={i > currentStep}
                className={`flex items-center gap-2 p-2 rounded-xl text-left transition-all ${
                  i === currentStep
                    ? "bg-white shadow-sm border border-primary/20 text-primary"
                    : i < currentStep
                    ? "text-emerald-700 hover:bg-white/60 cursor-pointer"
                    : "text-muted-foreground opacity-50 cursor-not-allowed"
                }`}
              >
                <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                  i < currentStep 
                    ? "bg-emerald-600 text-white" 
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
                          <label className="inline-flex items-center gap-2 cursor-pointer bg-primary/10 hover:bg-primary/20 text-primary font-bold text-xs px-4 py-2 rounded-xl border border-primary/20 transition-colors">
                            <Upload className="h-3.5 w-3.5" /> {avatarPreview ? "Change Photo" : "Upload Profile Photo"}
                            <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
                          </label>
                          <p className="text-[11px] text-muted-foreground mt-1.5">JPG, PNG or WEBP · Max 5MB · Square recommended</p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="bizName" className={formErrors.businessName ? "text-red-600 font-semibold" : ""}>
                        {isInterior ? "Studio / Interior Designer Name" : isArchitect ? "Architectural Practice / Planner Name" : "Business or Contractor Name"} <span className="text-red-500 font-bold">*</span>
                      </Label>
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

                    {isEmailSignup ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="email" className={`flex items-center gap-1.5 text-xs font-semibold ${formErrors.email ? "text-red-600 font-bold" : "text-gray-700"}`}>
                            <Mail className="h-3.5 w-3.5 text-primary" /> Email Address <span className="text-red-500">*</span>
                            <Lock className="h-3.5 w-3.5 text-gray-400" />
                          </Label>
                          <span className="text-[10px] text-emerald-700 font-bold flex items-center gap-1 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 shadow-2xs">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Verified Account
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
                          <Lock className="h-3 w-3 text-emerald-600 shrink-0" />
                          <span>Locked to your verified email address from signup and cannot be changed.</span>
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="phone" className={`flex items-center gap-1.5 text-xs font-semibold ${formErrors.phone ? "text-red-600 font-bold" : "text-gray-700"}`}>
                            Phone / WhatsApp Number (10 digits) <span className="text-red-500">*</span>
                            {isPhoneLocked && <Lock className="h-3.5 w-3.5 text-gray-400" />}
                          </Label>
                          {isPhoneLocked && (
                            <span className="text-[10px] text-emerald-700 font-bold flex items-center gap-1 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 shadow-2xs">
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Verified Account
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
                            <Lock className="h-3 w-3 text-emerald-600 shrink-0" />
                            <span>Locked to your verified mobile number from signup and cannot be changed.</span>
                          </p>
                        ) : !formErrors.phone && (
                          <p className="text-[11px] text-muted-foreground mt-1">
                            Enter your 10-digit mobile number for customer contact.
                          </p>
                        )}
                      </div>
                    )}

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

                    {/* Banner Selection / Upload */}
                    <div className="space-y-3 pt-2 border-t">
                      <div className="flex items-center justify-between">
                        <div>
                          <Label className="flex items-center gap-1.5 font-bold">
                            <ImageIcon className="h-4 w-4 text-primary" /> Profile Header Banner
                          </Label>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            Keep clean white as default, or select a preset / upload your banner below.
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          {bannerPreview && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedBannerUrl("");
                                setBannerPreview("");
                                setCustomBannerFile(null);
                              }}
                              className="text-xs text-muted-foreground hover:text-red-600 font-semibold transition-colors"
                            >
                              Reset to White
                            </button>
                          )}
                          <label className="text-xs text-primary font-bold hover:underline cursor-pointer flex items-center gap-1">
                            <Upload className="h-3 w-3" /> Upload Custom Banner
                            <input type="file" accept="image/*" className="hidden" onChange={handleBannerUpload} />
                          </label>
                        </div>
                      </div>

                      {/* Current Preview Banner strip */}
                      <div className="relative aspect-[4/1] w-full rounded-2xl overflow-hidden border border-gray-200 shadow-2xs flex items-center justify-center bg-white transition-all">
                        {bannerPreview ? (
                          <img src={bannerPreview} alt="Selected Banner" className="w-full h-full object-cover" />
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-1 text-center p-3">
                            <div className="h-7 w-7 rounded-full bg-gray-100 flex items-center justify-center text-gray-400">
                              <ImageIcon className="h-4 w-4" />
                            </div>
                            <span className="text-xs font-semibold text-gray-700">Clean White Banner (Default)</span>
                            <span className="text-[10px] text-gray-400">No banner selected. Your profile header will appear clean white.</span>
                          </div>
                        )}
                        {bannerPreview && (
                          <span className="absolute bottom-2 right-2 text-[10px] font-bold bg-black/70 text-white px-2 py-0.5 rounded-md backdrop-blur-xs">
                            Active Banner
                          </span>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-[11px] text-muted-foreground font-medium">Or choose a preset banner below (optional):</p>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                          {/* Plain White Option */}
                          <div
                            onClick={() => {
                              setSelectedBannerUrl("");
                              setBannerPreview("");
                              setCustomBannerFile(null);
                            }}
                            className={`relative aspect-video rounded-xl overflow-hidden cursor-pointer border-2 transition-all flex flex-col items-center justify-center bg-white ${
                              !bannerPreview ? "border-primary ring-2 ring-primary/30 scale-102 shadow-2xs" : "border-gray-200 hover:border-gray-300 opacity-75 hover:opacity-100"
                            }`}
                          >
                            <div className="w-full h-full bg-white flex flex-col items-center justify-center">
                              <div className="h-4 w-8 rounded border border-gray-300 bg-white mb-1 shadow-2xs" />
                              <span className="text-[10px] font-bold text-gray-800">Plain White</span>
                            </div>
                            <span className="absolute inset-x-0 bottom-0 text-[9px] font-bold bg-gray-100 text-gray-700 text-center py-0.5 border-t truncate px-1">
                              Default
                            </span>
                          </div>

                          {PRESET_BANNERS.map((b) => (
                            <div
                              key={b.id}
                              onClick={() => {
                                setSelectedBannerUrl(b.url);
                                setBannerPreview(b.url);
                                setCustomBannerFile(null);
                              }}
                              className={`relative aspect-video rounded-xl overflow-hidden cursor-pointer border-2 transition-all group ${
                                bannerPreview === b.url ? "border-primary ring-2 ring-primary/30 scale-102 shadow-2xs" : "border-gray-200 hover:border-gray-300 opacity-75 hover:opacity-100"
                              }`}
                            >
                              <img src={b.url} alt={b.label} className="w-full h-full object-cover" />
                              <span className="absolute inset-x-0 bottom-0 text-[9px] font-bold bg-black/60 text-white text-center py-0.5 truncate px-1">
                                {b.label}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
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
                        placeholder="Search city e.g. Vizag, Vizianagaram, Vijayawada..."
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
                                  Price Per (Metric) <span className="text-red-500">*</span>
                                </Label>
                                <Input
                                  id={`rate-unit-${index}`}
                                  type="text"
                                  placeholder={isInterior ? "sq.ft, room, project" : "sq.ft, point, day, room"}
                                  className={`h-9 text-xs bg-white transition-colors ${
                                    formErrors[`pricingUnit_${index}`] ? "border-red-500 focus-visible:ring-red-500 bg-red-50/20" : ""
                                  }`}
                                  value={rate.unit}
                                  onChange={(e) => handleRateChange(index, "unit", e.target.value)}
                                  required
                                />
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
                              {["sq.ft", "point", "day", "room", "project", "hour", "visit", "drawing"].map((preset) => (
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

              {/* STEP 3: WORK SHOWCASE & POSTS */}
              {currentStep === 2 && (
                <motion.div key="step2" {...fadeVariants} transition={{ duration: 0.2 }} className="space-y-6">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-primary">Step 3 of 3</span>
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
              <Button
                variant="ghost"
                onClick={() => setCurrentStep((s) => s - 1)}
                disabled={currentStep === 0 || isLoading}
                className="w-full sm:w-auto"
              >
                <ArrowLeft className="mr-2 h-4 w-4" /> Previous Step
              </Button>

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
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Eye className="h-4 w-4 text-primary" /> Live Profile Card Preview
              </span>
              <span className="text-[10px] text-muted-foreground font-medium">Reflects in real-time</span>
            </div>

            {/* Interactive Mockup Profile Card */}
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-lg transition-all duration-300 hover:shadow-xl">
              {/* Banner Area (Highlighted on Step 0) */}
              <div className={`relative h-32 w-full overflow-hidden transition-all duration-300 ${currentStep === 0 ? 'ring-4 ring-primary/40' : ''}`}>
                <img
                  src={bannerPreview || "/screww/contr_1.png"}
                  alt="Profile Banner Preview"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                <span className="absolute top-2 right-2 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-black/60 text-white backdrop-blur-xs">
                  Header Banner
                </span>
              </div>

              {/* Card Body */}
              <div className="p-5 relative pt-0">
                {/* Avatar + Verified Status */}
                <div className="flex items-end justify-between -mt-10 mb-3">
                  <div className="relative">
                    <div className="h-20 w-20 rounded-2xl border-4 border-white bg-slate-800 text-white font-black text-2xl flex items-center justify-center shadow-md overflow-hidden">
                      {avatarPreview ? (
                        <img src={avatarPreview} alt="Avatar" className="h-full w-full object-cover" />
                      ) : (
                        (businessName || user?.user_metadata?.full_name || "C").charAt(0).toUpperCase()
                      )}
                    </div>
                    {/* Status Badge */}
                    <div className="absolute -bottom-1 -right-1">
                      <div className="bg-emerald-600 text-white rounded-full p-1 shadow-sm" title="Active Professional">
                        <CheckCircle className="h-4 w-4" />
                      </div>
                    </div>
                  </div>

                  <Badge className="bg-accent text-accent-foreground font-bold text-xs capitalize">
                    {selectedCategoryLabel}
                  </Badge>
                </div>

                {/* Business Name & Stats */}
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display font-black text-lg text-gray-900 leading-tight">
                      {businessName || user?.user_metadata?.full_name || "Your Business Name"}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600">
                    <span className="flex items-center gap-1 font-bold text-gray-900">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> New
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-primary" /> {yearsExperience || 0} Yrs Exp
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1 text-primary font-medium">
                      <MapPin className="h-3.5 w-3.5 text-primary" /> {areasServed || "Location"}
                    </span>
                  </div>

                  {/* Bio */}
                  <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed pt-1">
                    {bio || "Your professional bio and specialties will appear here on your public card and full profile page."}
                  </p>

                  {/* Pricing Pill (Highlighted on Step 1) */}
                  <div className={`mt-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs transition-all ${currentStep === 1 ? 'ring-2 ring-primary/40 bg-primary/5' : ''}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground font-semibold">
                        Estimated Rates ({pricingRates.length}):
                      </span>
                      {pricingRates.length > 1 && (
                        <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                          Multi-Rate Pro
                        </span>
                      )}
                    </div>
                    <div className="space-y-1 max-h-36 overflow-y-auto">
                      {pricingRates.map((r, i) => (
                        <div key={r.id || i} className="flex items-center justify-between text-xs py-0.5 border-b border-gray-100 last:border-0">
                          <span className="text-gray-600 font-medium truncate max-w-[130px]" title={r.title || `Rate #${i + 1}`}>
                            {r.title || `Rate #${i + 1}`}:
                          </span>
                          <span className="font-extrabold text-primary text-xs flex items-center gap-0.5">
                            ₹{r.min || "0"}{r.max && Number(r.max) > Number(r.min) ? ` - ₹${r.max}` : ""}
                            <span className="text-[10px] font-normal text-muted-foreground ml-0.5">/ {r.unit || "sq.ft"}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Work Posts / Showcase Preview (Highlighted on Step 2) */}
                  {workPosts.length > 0 && (
                    <div className={`pt-2 transition-all ${currentStep === 2 ? 'ring-2 ring-primary/30 p-2.5 rounded-xl bg-primary/5' : ''}`}>
                      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1.5 flex items-center justify-between">
                        <span>Work Posts Preview ({workPosts.length})</span>
                        <span className="text-[9px] text-primary font-bold">Posts Feed</span>
                      </span>
                      <div className="space-y-1.5">
                        {workPosts.slice(0, 3).map((item, idx) => (
                          <div key={item.id || idx} className="p-2 rounded-lg bg-white border border-gray-100 flex items-center gap-2.5 shadow-2xs">
                            {item.previewUrl && (
                              <img src={item.previewUrl} alt="Work" className="h-9 w-9 rounded-md object-cover border shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-semibold text-gray-900 truncate">
                                {item.description || "Work Showcase"}
                              </p>
                              <p className="text-[9px] text-muted-foreground">Recent Post</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-3">
                    <div className="w-full bg-[#17253d] text-white text-xs font-bold py-2.5 rounded-xl text-center shadow-xs">
                      View Profile & Contact Pro
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Helper Hint */}
            <div className="p-4 rounded-xl bg-primary/5 border border-primary/10 text-xs text-muted-foreground">
              <span>This live card is automatically indexed on the <strong>Contractors</strong> search tab once you complete setup.</span>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};

export default ContractorOnboarding;
