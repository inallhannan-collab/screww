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
  Wrench, Briefcase, Camera, ShieldCheck, ArrowRight, ArrowLeft,
  Upload, Plus, X, CheckCircle2, Building2, MapPin, IndianRupee,
  Star, Image as ImageIcon, Eye, Clock, Sparkles, CheckCircle, AlertTriangle, ShieldAlert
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

const STEPS = [
  { icon: Briefcase, label: "Basic Info", desc: "Name, trade & banner" },
  { icon: Wrench, label: "Experience", desc: "Location & pricing" },
  { icon: Camera, label: "Portfolio", desc: "Showcase photos" },
  { icon: ShieldCheck, label: "Verification", desc: "Aadhar & credentials" },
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
    const occ = u?.user_metadata?.occupation?.toLowerCase() || "";
    if (occ.includes("interior")) return "interior_designer";
    if (occ.includes("planner") || occ.includes("architect")) return "architect";
    if (occ.includes("mason")) return "mason";
    if (occ.includes("carpenter")) return "carpenter";
    if (occ.includes("painter")) return "painter";
    if (occ.includes("electrician")) return "electrician";
    if (occ.includes("plumber")) return "plumber";
    if (occ.includes("tiler")) return "tiler";
    if (occ.includes("general")) return "general";
    return "builder";
  };

  // Step 1: Basic Info & Banner
  const [businessName, setBusinessName] = useState("");
  const [category, setCategory] = useState("builder");
  const [phone, setPhone] = useState("");
  const [bio, setBio] = useState("");
  const [selectedBannerUrl, setSelectedBannerUrl] = useState("/screww/12.png");
  const [customBannerFile, setCustomBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string>("/screww/12.png");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string>("");

  // Step 2: Experience & Pricing
  const [yearsExperience, setYearsExperience] = useState("5");
  const [areasServed, setAreasServed] = useState("Visakhapatnam (Vizag)");
  const [pricingMin, setPricingMin] = useState("450");
  const [pricingMax, setPricingMax] = useState("650");
  const [pricingUnit, setPricingUnit] = useState("sq.ft");

  // Pre-fill from user metadata as soon as auth resolves
  useEffect(() => {
    if (user) {
      const initialCat = getInitialCategory(user);
      setCategory(initialCat);
      const defaultBanner = getDefaultTradeBanner(initialCat);
      setSelectedBannerUrl(defaultBanner);
      setBannerPreview(defaultBanner);
      setBio(getDefaultTradeBio(initialCat, user?.user_metadata?.full_name || "Our firm", yearsExperience));
      if (user?.user_metadata?.phone && !phone) {
        setPhone(user.user_metadata.phone);
      }
      if (user?.user_metadata?.full_name && !businessName) {
        setBusinessName(user.user_metadata.full_name);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleCategoryChange = (val: string) => {
    setCategory(val);
    if (!customBannerFile) {
      const b = getDefaultTradeBanner(val);
      setSelectedBannerUrl(b);
      setBannerPreview(b);
    }
    setBio(getDefaultTradeBio(val, businessName || "Our firm", yearsExperience));
  };

  // Step 3: Portfolio
  const [portfolioFiles, setPortfolioFiles] = useState<File[]>([]);
  const [portfolioPreviews, setPortfolioPreviews] = useState<string[]>([]);

  // Step 4: Verification
  const [govtIdFile, setGovtIdFile] = useState<File | null>(null);
  const [businessRegFile, setBusinessRegFile] = useState<File | null>(null);
  const [ref1, setRef1] = useState({ name: "", phone: "" });
  const [ref2, setRef2] = useState({ name: "", phone: "" });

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
      const compressed = await compressImage(file, 400, 400, 0.8);
      setAvatarPreview(compressed);
    }
  };

  const handlePortfolioAdd = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    setPortfolioFiles((prev) => [...prev, ...files]);
    for (const file of files) {
      const compressed = await compressImage(file, 1000, 800, 0.75);
      setPortfolioPreviews((prev) => [...prev, compressed]);
    }
  };

  const removePortfolioItem = (index: number) => {
    setPortfolioFiles((prev) => prev.filter((_, i) => i !== index));
    setPortfolioPreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const uploadFile = async (file: File, folder: string): Promise<string> => {
    try {
      const ext = file.name.split(".").pop();
      const path = `${user!.id}/${folder}/${Date.now()}.${ext}`;
      const { data, error } = await supabase.storage.from("contractor-uploads").upload(path, file);
      if (error) {
        console.warn("Storage upload rejected, falling back to compressed data URL:", error.message);
        return await compressImage(file, 1200, 800, 0.76);
      }
      const { data: urlData } = supabase.storage.from("contractor-uploads").getPublicUrl(data.path);
      return urlData.publicUrl;
    } catch (e) {
      console.warn("Storage upload exception, falling back to compressed data URL:", e);
      return await compressImage(file, 1200, 800, 0.76);
    }
  };

  const handleComplete = async (isSkippingVerification = false) => {
    if (!user) return;
    setIsLoading(true);
    try {
      // Upload govt ID if provided
      let govtIdUrl = "";
      if (govtIdFile && !isSkippingVerification) {
        govtIdUrl = await uploadFile(govtIdFile, "verification");
      }
      let businessRegUrl = "";
      if (businessRegFile && !isSkippingVerification) {
        businessRegUrl = await uploadFile(businessRegFile, "verification");
      }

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

      // Upload portfolio images if any
      const uploadedPortfolioUrls: string[] = [];
      for (let i = 0; i < portfolioFiles.length; i++) {
        try {
          const imageUrl = await uploadFile(portfolioFiles[i], "portfolio");
          uploadedPortfolioUrls.push(imageUrl || portfolioPreviews[i]);
        } catch (e) {
          if (portfolioPreviews[i]) {
            uploadedPortfolioUrls.push(portfolioPreviews[i]);
          }
        }
      }

      // Fallback: if portfolioFiles was empty but previews exist
      if (uploadedPortfolioUrls.length === 0 && portfolioPreviews.length > 0) {
        uploadedPortfolioUrls.push(...portfolioPreviews);
      }

      const referenceData = {
        contacts: isSkippingVerification ? [] : [ref1, ref2].filter((r) => r.name && r.phone),
        banner_url: finalBannerUrl,
        pricing_unit: pricingUnit.trim() || "sq.ft",
        portfolio_images: uploadedPortfolioUrls,
      };

      const normalizedCategory = normalizeCategoryToEnum(category);

      const profilePayload: any = {
        user_id: user.id,
        business_name: businessName || (normalizedCategory === "interior_designer" ? "Interior Design Studio" : normalizedCategory === "architect" ? "Architectural Practice" : "Professional Contractor"),
        category: normalizedCategory as any,
        years_experience: parseInt(yearsExperience) || 0,
        areas_served: areasServed.split(",").map((s) => s.trim()).filter(Boolean),
        pricing_min: parseFloat(pricingMin) || 0,
        pricing_max: parseFloat(pricingMax) || 0,
        bio: bio || getDefaultTradeBio(category, businessName, yearsExperience),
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
      for (let i = 0; i < uploadedPortfolioUrls.length; i++) {
        try {
          await supabase.from("contractor_portfolio").insert({
            contractor_id: contractorProfileId,
            title: portfolioFiles[i]?.name?.split(".")[0] || `Portfolio Project ${i + 1}`,
            image_url: uploadedPortfolioUrls[i],
          });
        } catch (e) {
          console.warn("contractor_portfolio insert warning:", e);
        }
      }

      // Save user metadata to guarantee persistence across logins
      try {
        await supabase.auth.updateUser({
          data: {
            onboarding_completed: true,
            banner_url: finalBannerUrl,
            pricing_unit: pricingUnit.trim() || "sq.ft",
            portfolio_images: uploadedPortfolioUrls,
            business_name: businessName,
            bio: bio,
            category: normalizedCategory,
          }
        });
      } catch (metaErr) {
        console.warn("Auth metadata update warning:", metaErr);
      }

      // Save local backup so dashboard loads immediately without RLS or sync delay
      localStorage.setItem(`screww_onboarding_completed_${user.id}`, "true");
      localStorage.removeItem("screww_onboarding_completed");
      localStorage.setItem(`screww_contractor_profile_${user.id}`, JSON.stringify({
        ...profilePayload,
        id: contractorProfileId,
        avatar_url: finalAvatarUrl,
        banner_url: finalBannerUrl,
        pricing_unit: pricingUnit.trim() || "sq.ft",
        portfolio_images: uploadedPortfolioUrls,
      }));
      localStorage.setItem("screww_contractor_profile", JSON.stringify({
        ...profilePayload,
        id: contractorProfileId,
        avatar_url: finalAvatarUrl,
        banner_url: finalBannerUrl,
        pricing_unit: pricingUnit.trim() || "sq.ft",
        portfolio_images: uploadedPortfolioUrls,
      }));

      // Update phone in profile
      if (phone) {
        try {
          await supabase.from("profiles").update({ phone }).eq("id", user.id);
        } catch (e) {
          console.warn("Could not update phone in profiles:", e);
        }
      }

      if (isSkippingVerification) {
        toast.success("Profile setup complete! You can complete verification anytime from your dashboard.");
      } else {
        toast.success("Profile created! Verification documents submitted for review.");
      }
      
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
      return (
        businessName.trim().length > 0 &&
        Boolean(category) &&
        phone.replace(/\D/g, "").length === 10 &&
        bio.trim().length > 0
      );
    }
    if (currentStep === 1) {
      if (!yearsExperience || parseInt(yearsExperience) < 0) return false;
      if (!areasServed.trim()) return false;
      const min = parseFloat(pricingMin);
      const max = parseFloat(pricingMax);
      if (isNaN(min) || min <= 0) return false;
      if (isNaN(max) || max <= min) return false;
      if (!pricingUnit.trim()) return false;
      return true;
    }
    if (currentStep === 2) {
      return portfolioFiles.length > 0 || portfolioPreviews.length > 0;
    }
    return true;
  };

  const handleContinue = () => {
    if (currentStep === 0) {
      if (!businessName.trim()) {
        toast.error("Please enter your Business or Contractor Name *");
        return;
      }
      if (!category) {
        toast.error("Please select your Trade / Profession Category *");
        return;
      }
      if (phone.replace(/\D/g, "").length !== 10) {
        toast.error("Please enter a valid 10-digit Mobile Number *");
        return;
      }
      if (!bio.trim()) {
        toast.error("Please enter or review your Professional Bio *");
        return;
      }
    } else if (currentStep === 1) {
      if (!yearsExperience || parseInt(yearsExperience) < 0) {
        toast.error("Please enter your Years of Professional Experience *");
        return;
      }
      if (!areasServed.trim()) {
        toast.error("Please specify your Primary Service City *");
        return;
      }
      const min = parseFloat(pricingMin);
      const max = parseFloat(pricingMax);
      if (isNaN(min) || min <= 0) {
        toast.error("Please enter a valid Starting Min Price (₹) *");
        return;
      }
      if (isNaN(max) || max <= min) {
        toast.error("Maximum price must be greater than starting minimum price *");
        return;
      }
      if (!pricingUnit.trim()) {
        toast.error("Please specify Price Per (Metric/Unit, e.g. sq.ft, point, day, room) *");
        return;
      }
    } else if (currentStep === 2) {
      if (portfolioFiles.length === 0 && portfolioPreviews.length === 0) {
        toast.error("Please add at least one portfolio photo of your past work *");
        return;
      }
    }

    setCurrentStep((s) => s + 1);
  };

  const fadeVariants = {
    initial: { opacity: 0, x: 20 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -20 },
  };

  const selectedCategoryLabel = CATEGORIES.find(c => c.value === category)?.label || "Builder";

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
          <div className="flex items-center gap-4">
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
          <div className="grid grid-cols-4 gap-2">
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
                    <span className="text-xs font-extrabold uppercase tracking-wider text-primary">Step 1 of 4</span>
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
                              {businessName.charAt(0).toUpperCase() || (isInterior ? "I" : isArchitect ? "A" : "C")}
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
                      <Label htmlFor="category">Trade / Profession Category <span className="text-red-500">*</span></Label>
                      <Select value={category} onValueChange={handleCategoryChange}>
                        <SelectTrigger id="category" className="h-11">
                          <SelectValue placeholder="Select trade category" />
                        </SelectTrigger>
                        <SelectContent>
                          {CATEGORIES.map((cat) => (
                            <SelectItem key={cat.value} value={cat.value}>
                              {cat.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="bizName">
                        {isInterior ? "Studio / Interior Designer Name *" : isArchitect ? "Architectural Practice / Planner Name *" : "Business or Contractor Name *"}
                      </Label>
                      <div className="relative">
                        <Building2 className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="bizName"
                          placeholder={isInterior ? "e.g. Aura Living Interior Design Studio" : isArchitect ? "e.g. DesignTech Architectural Associates" : "e.g. Sri Rama Construction & Builders"}
                          className="pl-10 h-11"
                          value={businessName}
                          onChange={(e) => setBusinessName(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="phone">Phone / WhatsApp Number (10 digits) <span className="text-red-500">*</span></Label>
                      <Input
                        id="phone"
                        placeholder="9876543210"
                        className="h-11"
                        value={phone}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, "").slice(0, 10);
                          setPhone(val);
                        }}
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="bio">Professional Bio & Specialties <span className="text-red-500">*</span></Label>
                      <Textarea
                        id="bio"
                        placeholder="Describe your expertise, quality standards, and types of projects undertaken..."
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        rows={3}
                        required
                      />
                    </div>

                    {/* Banner Selection / Upload */}
                    <div className="space-y-3 pt-2 border-t">
                      <div className="flex items-center justify-between">
                        <Label className="flex items-center gap-1.5 font-bold">
                          <ImageIcon className="h-4 w-4 text-primary" /> Profile Header Banner
                        </Label>
                        <label className="text-xs text-primary font-bold hover:underline cursor-pointer flex items-center gap-1">
                          <Upload className="h-3 w-3" /> Upload Custom Banner
                          <input type="file" accept="image/*" className="hidden" onChange={handleBannerUpload} />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {PRESET_BANNERS.map((b) => (
                          <div
                            key={b.id}
                            onClick={() => {
                              setSelectedBannerUrl(b.url);
                              setBannerPreview(b.url);
                              setCustomBannerFile(null);
                            }}
                            className={`relative aspect-video rounded-xl overflow-hidden cursor-pointer border-2 transition-all group ${
                              bannerPreview === b.url ? "border-primary ring-2 ring-primary/30 scale-105" : "border-gray-200 hover:border-gray-300 opacity-75 hover:opacity-100"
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
                </motion.div>
              )}

              {/* STEP 2: EXPERIENCE & PRICING */}
              {currentStep === 1 && (
                <motion.div key="step1" {...fadeVariants} transition={{ duration: 0.2 }} className="space-y-6">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-primary">Step 2 of 4</span>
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
                      <Label htmlFor="yearsExp">Years of Professional Experience <span className="text-red-500">*</span></Label>
                      <Input
                        id="yearsExp"
                        type="number"
                        placeholder="e.g. 8"
                        className="h-11"
                        value={yearsExperience}
                        onChange={(e) => setYearsExperience(e.target.value)}
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Primary Service City (Type to search) <span className="text-red-500">*</span></Label>
                      <CityAutocomplete
                        value={areasServed}
                        onChange={setAreasServed}
                        placeholder="Search city e.g. Vizag, Vizianagaram, Vijayawada..."
                        inputClassName="h-11"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Type any city letters (e.g. "vi") for instant dropdown suggestions.
                      </p>
                    </div>

                    <div className="space-y-2 pt-2 border-t">
                      <Label>Pricing Estimate Range (₹) <span className="text-red-500">*</span></Label>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <span className="text-xs text-muted-foreground">Starting Min Price (₹) *</span>
                          <div className="relative">
                            <IndianRupee className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                            <Input
                              type="number"
                              placeholder={isInterior ? "1200" : isArchitect ? "1500" : "450"}
                              className="pl-9 h-11"
                              value={pricingMin}
                              onChange={(e) => setPricingMin(e.target.value)}
                              required
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="text-xs text-muted-foreground">Maximum / Upper Price (₹) *</span>
                          <div className="relative">
                            <IndianRupee className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                            <Input
                              type="number"
                              placeholder={isInterior ? "2500" : isArchitect ? "3500" : "650"}
                              className="pl-9 h-11"
                              value={pricingMax}
                              onChange={(e) => setPricingMax(e.target.value)}
                              required
                            />
                          </div>
                        </div>
                      </div>
                      {pricingMin && pricingMax && parseFloat(pricingMax) <= parseFloat(pricingMin) && (
                        <p className="text-destructive text-xs font-semibold animate-in fade-in slide-in-from-top-1 duration-200">
                          Max price must be greater than min price.
                        </p>
                      )}

                      <div className="space-y-1.5 pt-3">
                        <Label htmlFor="pricingUnit" className="text-xs font-semibold text-gray-700">
                          Price Per (Metric / Unit) <span className="text-red-500">*</span>
                        </Label>
                        <Input
                          id="pricingUnit"
                          type="text"
                          placeholder={isInterior ? "e.g. sq.ft, room, project" : isArchitect ? "e.g. sq.ft, drawing, layout, project" : "e.g. sq.ft, point, day, room, meter"}
                          className="h-11"
                          value={pricingUnit}
                          onChange={(e) => setPricingUnit(e.target.value)}
                          required
                        />
                        <p className="text-[11px] text-muted-foreground">
                          Specify any unit you charge by (e.g. per sq.ft, per point, per day, per room, per project) so customers can compare prices easily.
                        </p>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* STEP 3: PORTFOLIO PHOTOS */}
              {currentStep === 2 && (
                <motion.div key="step2" {...fadeVariants} transition={{ duration: 0.2 }} className="space-y-6">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-primary">Step 3 of 4</span>
                    <h2 className="font-display text-2xl font-bold text-gray-900 mt-1">
                      {isInterior 
                        ? "Interior Design Portfolio & Showcase" 
                        : isArchitect 
                        ? "Architectural Blueprints, Drawings & 3D Renders" 
                        : "Project Portfolio Gallery"}
                    </h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      {isInterior 
                        ? "Upload high-resolution photos of living rooms, modular kitchens, luxury bedrooms & interior decor." 
                        : isArchitect 
                        ? "Upload 2D floor plans, 3D exterior/interior renders, elevations, and structural blueprints." 
                        : "Upload photos of your past builds, sites, designs or works."}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {portfolioPreviews.map((src, i) => (
                      <div key={i} className="relative aspect-square rounded-xl overflow-hidden border border-border group shadow-xs">
                        <img src={src} alt="Portfolio" className="h-full w-full object-cover" />
                        <button
                          onClick={() => removePortfolioItem(i)}
                          className="absolute top-2 right-2 h-7 w-7 bg-destructive text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                    <label className="aspect-square rounded-xl border-2 border-dashed border-gray-300 hover:border-primary flex flex-col items-center justify-center cursor-pointer transition-colors bg-muted/20 hover:bg-muted/40">
                      <Plus className="h-8 w-8 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground mt-1 font-semibold">Add Photo</span>
                      <input type="file" accept="image/*" multiple className="hidden" onChange={handlePortfolioAdd} />
                    </label>
                  </div>
                </motion.div>
              )}

              {/* STEP 4: VERIFICATION WITH SKIP OPTION */}
              {currentStep === 3 && (
                <motion.div key="step3" {...fadeVariants} transition={{ duration: 0.2 }} className="space-y-6">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-primary">Step 4 of 4</span>
                    <h2 className="font-display text-2xl font-bold text-gray-900 mt-1">Identity & Credential Verification</h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      Upload credentials to receive your Verified Professional badge, or skip to finish setup now.
                    </p>
                  </div>

                  {/* Verification Guarantee Alert */}
                  <div className="p-4 bg-primary/5 border border-primary/20 rounded-2xl flex items-start gap-3">
                    <ShieldCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                    <div className="text-xs space-y-1">
                      <h4 className="font-bold text-foreground">Verified Badge Review: Within 24 Business Hours</h4>
                      <p className="text-muted-foreground">
                        If you upload official ID, our auditing team will verify your badge. If you skip, your profile will still go live as <strong>Unverified</strong>.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="rounded-xl border border-gray-200 p-4 space-y-2">
                      <Label className="flex items-center gap-2 font-bold text-sm">
                        <ShieldCheck className="h-4 w-4 text-primary" /> Government ID (Aadhar / PAN)
                      </Label>
                      <label className="flex items-center gap-3 px-4 py-3 rounded-lg bg-muted/50 cursor-pointer hover:bg-muted transition-colors border">
                        <Upload className="h-5 w-5 text-muted-foreground" />
                        <span className="text-xs font-medium text-muted-foreground truncate">
                          {govtIdFile ? govtIdFile.name : "Choose ID document (Image or PDF)..."}
                        </span>
                        <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => setGovtIdFile(e.target.files?.[0] || null)} />
                      </label>
                    </div>

                    <div className="rounded-xl border border-gray-200 p-4 space-y-2">
                      <Label className="font-bold text-sm">Business License / GST / Registration (Optional)</Label>
                      <label className="flex items-center gap-3 px-4 py-3 rounded-lg bg-muted/50 cursor-pointer hover:bg-muted transition-colors border">
                        <Upload className="h-5 w-5 text-muted-foreground" />
                        <span className="text-xs font-medium text-muted-foreground truncate">
                          {businessRegFile ? businessRegFile.name : "Choose license document..."}
                        </span>
                        <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => setBusinessRegFile(e.target.files?.[0] || null)} />
                      </label>
                    </div>

                    <div className="rounded-xl border border-gray-200 p-4 space-y-3">
                      <Label className="font-bold text-sm">Client References (Optional)</Label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input placeholder="Client 1 Name" value={ref1.name} onChange={(e) => setRef1({ ...ref1, name: e.target.value })} />
                        <Input placeholder="Client 1 Phone" value={ref1.phone} onChange={(e) => setRef1({ ...ref1, phone: e.target.value })} />
                      </div>
                    </div>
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
                {currentStep === 3 && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleComplete(true)}
                    disabled={isLoading}
                    className="w-full sm:w-auto border-gray-300 text-muted-foreground hover:text-foreground font-semibold"
                  >
                    Skip Verification for Now
                  </Button>
                )}

                {currentStep < STEPS.length - 1 ? (
                  <Button
                    onClick={handleContinue}
                    className="w-full sm:w-auto bg-primary text-primary-foreground hover:bg-primary/90 font-bold px-6 h-11 rounded-xl shadow-sm"
                  >
                    Continue <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    onClick={() => handleComplete(false)}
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
                        businessName.charAt(0).toUpperCase() || "C"
                      )}
                    </div>
                    {/* Verification Badge */}
                    <div className="absolute -bottom-1 -right-1">
                      {govtIdFile && currentStep === 3 ? (
                        <div className="bg-emerald-600 text-white rounded-full p-1 shadow-sm" title="Verified Badge Pending">
                          <CheckCircle className="h-4 w-4" />
                        </div>
                      ) : (
                        <div className="bg-amber-500 text-white rounded-full p-1 shadow-sm" title="Unverified Professional">
                          <AlertTriangle className="h-4 w-4" />
                        </div>
                      )}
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
                      {businessName || "Your Business Name"}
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
                  <div className={`mt-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs transition-all ${currentStep === 1 ? 'ring-2 ring-primary/40 bg-primary/5' : ''}`}>
                    <span className="text-muted-foreground font-semibold">Estimated Pricing:</span>
                    <span className="font-extrabold text-primary text-sm flex items-center">
                      ₹{pricingMin || "450"} - ₹{pricingMax || "650"}
                    </span>
                  </div>

                  {/* Portfolio Strip (Highlighted on Step 2) */}
                  {portfolioPreviews.length > 0 && (
                    <div className="pt-2">
                      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1.5">
                        Portfolio Preview ({portfolioPreviews.length} photos)
                      </span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {portfolioPreviews.slice(0, 4).map((img, idx) => (
                          <div key={idx} className="aspect-square rounded-lg overflow-hidden border">
                            <img src={img} alt="Work" className="h-full w-full object-cover" />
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
