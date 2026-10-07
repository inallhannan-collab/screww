import { useState, useRef, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth, isValidUUID } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { trades, indianCities } from "@/data/seedData";
import {
  MapPin, Clock, IndianRupee, HardHat, Search,
  CheckCircle, Flame, Calendar, Phone, User, Send, Briefcase,
  Star, ChevronDown, ChevronUp, CheckCircle2,
  UploadCloud, ShieldCheck, Headphones, Crosshair, Lock, FileText, X,
  ArrowLeft, ArrowRight, Loader2, KeyRound, AlertTriangle, Check, ArrowUpDown
} from "lucide-react";
import { sendOtp, verifyOtp } from "@/services/otpService";
import Loading from "@/components/Loading";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import SupportModal from "@/components/SupportModal";
import ProjectBriefDetailModal from "@/components/ProjectBriefDetailModal";
import { formatProjectBriefDescription, parseJobBrief, formatRelativeTime } from "@/lib/projectBriefParser";

const fadeUp = {
  hidden: { opacity: 0, y: 15 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.35 } },
};

const serviceChips = [
  "Mason",
  "Builder",
  "Electrician",
  "Plumber",
  "Carpenter",
  "Painter",
  "Tiler",
  "Interior Designer",
  "Planner",
  "Welder / Fabricator",
  "Waterproofing Specialist",
  "Full Construction",
  "Renovation",
  "Other Construction Trades"
];

const indianStates = [
  "Andhra Pradesh",
  "Telangana",
  "Karnataka",
  "Tamil Nadu",
  "Maharashtra",
  "Kerala",
  "Gujarat",
  "Delhi",
  "Rajasthan",
  "Uttar Pradesh"
];

const JobBoard = () => {
  const { user, role, openAuthModal } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");

  const isContractor = role === "contractor";
  const [activeTab, setActiveTab] = useState<"post" | "browse">(() => {
    if (isContractor) return "browse";
    if (tabParam === "post") return "post";
    if (tabParam === "browse" && user) return "browse";
    return "post";
  });

  // Keep state in sync with URL ?tab parameter or enforce browse for contractor
  useEffect(() => {
    if (isContractor) {
      if (tabParam !== "browse" || activeTab !== "browse") {
        setActiveTab("browse");
        setSearchParams({ tab: "browse" }, { replace: true });
      }
      return;
    }
    if (!user && (tabParam === "browse" || activeTab === "browse")) {
      setActiveTab("post");
      setSearchParams({ tab: "post" }, { replace: true });
      return;
    }
    if (tabParam === "post") {
      setActiveTab("post");
    } else if (tabParam === "browse" && user) {
      setActiveTab("browse");
    }
  }, [tabParam, isContractor, activeTab, setSearchParams, user]);

  const switchTab = (tab: "post" | "browse") => {
    if (isContractor && tab === "post") return;
    if (!user && tab === "browse") {
      openAuthModal({ roleHint: "contractor" });
      return;
    }
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  // Post form state - starts completely empty so users enter details manually
  const [projectTitle, setProjectTitle] = useState("");
  const [projectType, setProjectType] = useState("");
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [projectDescription, setProjectDescription] = useState("");
  const [fullAddress, setFullAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [pincode, setPincode] = useState("");
  const [useCurrentLoc, setUseCurrentLoc] = useState(false);

  // Specifications - starts completely empty so users enter details manually
  const [propertyType, setPropertyType] = useState("");
  const [totalArea, setTotalArea] = useState("");
  const [areaUnit, setAreaUnit] = useState("Sq Ft");
  const [floors, setFloors] = useState("");
  const [bedrooms, setBedrooms] = useState("");
  const [bathrooms, setBathrooms] = useState("");
  const [startDate, setStartDate] = useState("");
  const [completionDate, setCompletionDate] = useState("");
  const [budgetRange, setBudgetRange] = useState("");

  // Contact Info - starts with user defaults if available, but fully editable
  const [contactName, setContactName] = useState(
    user?.user_metadata?.full_name || (user as any)?.full_name || ""
  );
  const accountVerifiedPhone = (
    user?.user_metadata?.phone ||
    (user as any)?.phone ||
    ""
  ).replace(/\D/g, "").slice(-10);

  const [contactPhone, setContactPhone] = useState(accountVerifiedPhone);
  const [contactEmail, setContactEmail] = useState(
    user?.email && !user.email.endsWith("@screww.in") ? user.email : ""
  );
  const [allowPhoneCalls, setAllowPhoneCalls] = useState(true);

  // Phone verification status:
  // True if user logged in with phone number OR verified with OTP
  const [verifiedPhone, setVerifiedPhone] = useState<string>(
    accountVerifiedPhone.length === 10 ? accountVerifiedPhone : ""
  );
  const [isOtpVerified, setIsOtpVerified] = useState<boolean>(
    accountVerifiedPhone.length === 10
  );

  // Inline OTP verification states
  const [showOtpInput, setShowOtpInput] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpTimer, setOtpTimer] = useState(0);

  // Countdown timer for resend OTP
  useEffect(() => {
    if (otpTimer > 0) {
      const interval = setInterval(() => setOtpTimer((t) => t - 1), 1000);
      return () => clearInterval(interval);
    }
  }, [otpTimer]);

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 10);
    setContactPhone(digitsOnly);
    // If user typed the exact number that was already verified, maintain verified status
    if (digitsOnly.length === 10 && digitsOnly === verifiedPhone) {
      setIsOtpVerified(true);
      setShowOtpInput(false);
    } else {
      setIsOtpVerified(false);
      setShowOtpInput(false);
      setOtpCode("");
    }
  };

  const handleSendPhoneOtp = async () => {
    const clean = contactPhone.replace(/\D/g, "").slice(0, 10);
    if (clean.length !== 10) {
      toast.error("Please enter a valid 10-digit mobile number first.");
      return;
    }
    setIsSendingOtp(true);
    try {
      const res = await sendOtp(clean);
      if (res.success) {
        setShowOtpInput(true);
        setOtpTimer(60);
        toast.success(`Verification OTP sent to +91 ${clean}`);
      } else {
        toast.error(res.message || "Failed to send OTP. Please try again.");
      }
    } catch (err: any) {
      toast.error(err.message || "Error sending OTP.");
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    const clean = contactPhone.replace(/\D/g, "").slice(0, 10);
    if (otpCode.length !== 6) {
      toast.error("Please enter the 6-digit OTP.");
      return;
    }
    setIsVerifyingOtp(true);
    try {
      const res = await verifyOtp(clean, otpCode);
      if (res.success) {
        setIsOtpVerified(true);
        setVerifiedPhone(clean);
        setShowOtpInput(false);
        setOtpCode("");
        toast.success("Phone number verified successfully with OTP!");
      } else {
        toast.error(res.message || "Invalid OTP. Please check and try again.");
      }
    } catch (err: any) {
      toast.error(err.message || "Verification failed.");
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  // Populate from authenticated user profile without locking
  useEffect(() => {
    if (!user) return;

    const resolvedName = user?.user_metadata?.full_name || (user as any)?.full_name || "";
    const rawPhone = user?.user_metadata?.phone || (user as any)?.phone || "";
    const rawEmail = user?.email && !user.email.endsWith("@screww.in") ? user.email : "";

    if (resolvedName && !contactName) setContactName(resolvedName);
    const cleanPhone = rawPhone.replace(/\D/g, "").slice(-10);
    if (cleanPhone && !contactPhone) {
      setContactPhone(cleanPhone);
      setVerifiedPhone(cleanPhone);
      setIsOtpVerified(true);
    }
    if (rawEmail && !contactEmail) setContactEmail(rawEmail);

    if (user.id && isValidUUID(user.id)) {
      (async () => {
        try {
          const { data: profile } = await supabase
            .from("profiles")
            .select("full_name, phone, email")
            .eq("id", user.id)
            .maybeSingle();

          if (profile) {
            if (profile.full_name && !contactName) setContactName(profile.full_name);
            if (profile.phone && !contactPhone) {
              const pPhone = profile.phone.replace(/\D/g, "").slice(-10);
              if (pPhone) {
                setContactPhone(pPhone);
                setVerifiedPhone(pPhone);
                setIsOtpVerified(true);
              }
            }
            if (profile.email && !profile.email.endsWith("@screww.in") && !contactEmail) {
              setContactEmail(profile.email);
            }
          }
        } catch (err) {
          console.warn("Error fetching profile in JobBoard:", err);
        }
      })();
    }
  }, [user]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [postedProjectSummary, setPostedProjectSummary] = useState<any>(null);
  const [isSupportModalOpen, setIsSupportModalOpen] = useState(false);

  // Multi-step form state & top anchor
  const formTopRef = useRef<HTMLDivElement>(null);
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Dynamic progress calculation: starts at 0% when empty, smoothly advances as fields are filled
  const formProgress = useMemo(() => {
    let progress = 0;

    // Step 1: 4 required items (up to 25%)
    let step1Points = 0;
    if (projectTitle.trim()) step1Points += 1;
    if (projectType) step1Points += 1;
    if (selectedServices.length > 0) step1Points += 1;
    if (projectDescription.trim()) step1Points += 1;
    const step1Score = (step1Points / 4) * 25;

    // Step 2: 4 required items (up to 25%)
    let step2Points = 0;
    if (fullAddress.trim()) step2Points += 1;
    if (city) step2Points += 1;
    if (state) step2Points += 1;
    if ((pincode || "").replace(/\D/g, "").length === 6) step2Points += 1;
    const step2Score = (step2Points / 4) * 25;

    // Step 3: 2 required items (up to 25%)
    let step3Points = 0;
    if (propertyType) step3Points += 1;
    if (budgetRange) step3Points += 1;
    const step3Score = (step3Points / 2) * 25;

    // Step 4: 2 required items (up to 25%)
    let step4Points = 0;
    if (contactName.trim()) step4Points += 1;
    if (contactPhone.replace(/\D/g, "").length === 10) step4Points += 1;
    const step4Score = (step4Points / 2) * 25;

    if (currentStep === 1) {
      progress = step1Score;
    } else if (currentStep === 2) {
      progress = 25 + step2Score;
    } else if (currentStep === 3) {
      progress = 50 + step3Score;
    } else if (currentStep === 4) {
      progress = 75 + step4Score;
    }

    return Math.min(100, Math.max(0, Math.round(progress)));
  }, [
    currentStep,
    projectTitle,
    projectType,
    selectedServices,
    projectDescription,
    fullAddress,
    city,
    state,
    pincode,
    propertyType,
    budgetRange,
    contactName,
    contactPhone,
  ]);

  // Field validation error tracking
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [currentStepError, setCurrentStepError] = useState<string | null>(null);

  const clearFieldError = (fieldName: string) => {
    setFieldErrors((prev) => {
      if (!prev[fieldName]) return prev;
      const copy = { ...prev };
      delete copy[fieldName];
      return copy;
    });
    setCurrentStepError(null);
  };

  const scrollToFormTop = () => {
    setTimeout(() => {
      formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  const validateStep1 = () => {
    const errors: Record<string, string> = {};
    if (!projectTitle.trim()) {
      errors.projectTitle = "Please enter a Project Title *";
    }
    if (!projectType) {
      errors.projectType = "Please select a Project Type *";
    }
    if (selectedServices.length === 0) {
      errors.selectedServices = "Please select at least one contractor trade needed *";
    }
    if (!projectDescription.trim()) {
      errors.projectDescription = "Please enter a detailed Project Description *";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      const firstError = Object.values(errors)[0];
      setCurrentStepError(firstError);
      toast.error(firstError);
      return false;
    }
    setCurrentStepError(null);
    return true;
  };

  const validateStep2 = () => {
    const errors: Record<string, string> = {};
    if (!fullAddress.trim()) {
      errors.fullAddress = "Please enter the Full Address *";
    }
    if (!city) {
      errors.city = "Please select a City *";
    }
    if (!state) {
      errors.state = "Please select a State *";
    }
    const cleanPin = (pincode || "").replace(/\D/g, "");
    if (!cleanPin || cleanPin.length !== 6) {
      errors.pincode = "Please enter a valid 6-digit Pincode *";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      const firstError = Object.values(errors)[0];
      setCurrentStepError(firstError);
      toast.error(firstError);
      return false;
    }
    setCurrentStepError(null);
    return true;
  };

  const validateStep3 = () => {
    const errors: Record<string, string> = {};
    if (!propertyType) {
      errors.propertyType = "Please select a Property Type *";
    }
    if (!budgetRange) {
      errors.budgetRange = "Please select a Budget Range *";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      const firstError = Object.values(errors)[0];
      setCurrentStepError(firstError);
      toast.error(firstError);
      return false;
    }
    setCurrentStepError(null);
    return true;
  };

  const validateStep4 = () => {
    const errors: Record<string, string> = {};
    if (!contactName.trim()) {
      errors.contactName = "Please enter Your Name *";
    }
    const cleanPhone = (contactPhone || "").replace(/\D/g, "");
    if (cleanPhone.length !== 10) {
      errors.contactPhone = "Please enter a valid 10-digit Mobile Number *";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      const firstError = Object.values(errors)[0];
      setCurrentStepError(firstError);
      toast.error(firstError);
      return false;
    }
    setCurrentStepError(null);
    return true;
  };

  const handleNext = () => {
    if (currentStep === 1) {
      if (!validateStep1()) return;
      setCurrentStep(2);
      scrollToFormTop();
    } else if (currentStep === 2) {
      if (!validateStep2()) return;
      setCurrentStep(3);
      scrollToFormTop();
    } else if (currentStep === 3) {
      if (!validateStep3()) return;
      setCurrentStep(4);
      scrollToFormTop();
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep((prev) => prev - 1);
      scrollToFormTop();
    }
  };

  const handleStepClick = (targetStep: number) => {
    if (targetStep < currentStep) {
      setCurrentStep(targetStep);
      scrollToFormTop();
      return;
    }
    if (targetStep === currentStep) return;

    if (targetStep > 1 && !validateStep1()) {
      setCurrentStep(1);
      scrollToFormTop();
      return;
    }
    if (targetStep > 2 && !validateStep2()) {
      setCurrentStep(2);
      scrollToFormTop();
      return;
    }
    if (targetStep > 3 && !validateStep3()) {
      setCurrentStep(3);
      scrollToFormTop();
      return;
    }
    setCurrentStep(targetStep);
    scrollToFormTop();
  };

  const handleSaveDraft = () => {
    try {
      const draftData = {
        projectTitle,
        projectType,
        selectedServices,
        projectDescription,
        fullAddress,
        city,
        state,
        pincode,
        propertyType,
        totalArea,
        areaUnit,
        floors,
        bedrooms,
        bathrooms,
        startDate,
        completionDate,
        budgetRange,
        contactName,
        contactPhone,
        contactEmail,
        allowPhoneCalls,
        savedAt: new Date().toISOString(),
      };
      localStorage.setItem("screww_project_draft", JSON.stringify(draftData));
      toast.success("Draft saved successfully to this browser!");
    } catch (err) {
      toast.error("Could not save draft locally.");
    }
  };

  // File uploads
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadedFiles, setUploadedFiles] = useState<{ name: string; size: number; file: File }[]>([]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      setUploadedFiles((prev) => [...prev, ...files.map(f => ({ name: f.name, size: f.size, file: f }))].slice(0, 10));
      toast.success(`${files.length} file(s) selected`);
    }
  };

  const removeUploadedFile = (idx: number) => {
    setUploadedFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  // Filters for contractors browsing
  const [filterTrade, setFilterTrade] = useState("All Trades");
  const [filterCity, setFilterCity] = useState("");
  const [filterSearch, setFilterSearch] = useState("");
  const [filterDateSort, setFilterDateSort] = useState("latest");
  const [myInterests, setMyInterests] = useState<Set<string>>(new Set());
  const [selectedBriefJob, setSelectedBriefJob] = useState<any | null>(null);

  // Fetch open projects for browsing
  const { data: allProjects, isLoading: isLoadingAll } = useQuery({
    queryKey: ["all-job-posts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("job_posts")
        .select("*")
        .eq("status", "open")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const toggleServiceChip = (service: string) => {
    setSelectedServices((prev) => {
      const next = prev.includes(service)
        ? prev.filter((s) => s !== service)
        : [...prev, service];
      if (next.length > 0) {
        clearFieldError("selectedServices");
      }
      return next;
    });
  };

  const submitProjectToDatabase = async () => {
    setIsSubmitting(true);

    try {
      const authUser = (await supabase.auth.getUser())?.data?.user;
      const activeUser = authUser || user;
      let effectiveUserId: string | null = null;
      if (authUser?.id && isValidUUID(authUser.id)) {
        effectiveUserId = authUser.id;
      } else if (user?.id && isValidUUID(user.id)) {
        effectiveUserId = user.id;
      }

      if (!effectiveUserId) {
        const cleanPhone = (activeUser?.user_metadata?.phone || (activeUser as any)?.phone || String(activeUser?.id || "").replace(/\D/g, "")).slice(-10);
        if (cleanPhone.length === 10) {
          const { data } = await supabase.from("profiles").select("id").eq("phone", cleanPhone).order("created_at", { ascending: false }).limit(1);
          if (data && data[0]?.id && isValidUUID(data[0].id)) {
            effectiveUserId = data[0].id;
          }
        }
      }

      const richDescription = formatProjectBriefDescription({
        description: projectDescription.trim(),
        projectType: projectType || undefined,
        propertyType: propertyType || undefined,
        totalArea: totalArea || undefined,
        areaUnit: areaUnit || "Sq Ft",
        floors: floors || undefined,
        bedrooms: bedrooms || undefined,
        bathrooms: bathrooms || undefined,
        startDate: startDate || undefined,
        completionDate: completionDate || undefined,
        fullAddress: fullAddress || undefined,
        city: city || undefined,
        state: state || undefined,
        pincode: pincode || undefined,
        budgetRange: budgetRange || undefined,
        contactEmail: contactEmail || undefined,
        selectedServices: selectedServices.length > 0 ? selectedServices : undefined,
      });

      const newPost: any = {
        title: projectTitle.trim(),
        description: richDescription,
        trade_needed: selectedServices.length > 0 ? selectedServices.join(", ") : (projectType || "Builder"),
        city: city,
        budget_range: budgetRange,
        urgency: startDate ? `Start: ${startDate}` : "Flexible",
        post_type: "contractor",
        homeowner_name: contactName || activeUser?.user_metadata?.full_name || "Homeowner",
        homeowner_phone: allowPhoneCalls ? (contactPhone || "") : "",
        homeowner_id: effectiveUserId,
        user_id: effectiveUserId,
        status: "open",
      };

      const { data, error } = await supabase.from("job_posts").insert([newPost]).select().single();

      if (error) {
        if (error.message?.includes("violates row-level security policy")) {
          throw new Error("Permission error (RLS): Please run the updated SQL in fix_rls_security.sql in your Supabase SQL Editor to allow posting projects.");
        }
        throw error;
      }

      queryClient.invalidateQueries({ queryKey: ["all-job-posts"] });
      setPostedProjectSummary(data || newPost);
      setIsSuccess(true);
      toast.success("Project posted successfully!");
    } catch (err: any) {
      console.error("Error posting project:", err);
      toast.error(err.message || "Failed to post project.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePostProject = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (!validateStep1()) {
      setCurrentStep(1);
      scrollToFormTop();
      return;
    }

    if (!validateStep2()) {
      setCurrentStep(2);
      scrollToFormTop();
      return;
    }

    if (!validateStep3()) {
      setCurrentStep(3);
      scrollToFormTop();
      return;
    }

    if (!validateStep4()) {
      setCurrentStep(4);
      scrollToFormTop();
      return;
    }

    if (!user) {
      openAuthModal({
        title: "Sign In to Post Your Project",
        description: "Your project details are saved! Please sign in or register to publish your project.",
        initialMode: "login",
        roleHint: "homeowner",
        onSuccess: () => {
          submitProjectToDatabase();
        },
      });
      return;
    }

    await submitProjectToDatabase();
  };

  const handleInterest = async (jobId: string) => {
    if (!user) {
      openAuthModal({
        title: "Sign in as Contractor",
        description: "Sign in or register to express interest and connect with project homeowners.",
        initialMode: "login",
        roleHint: "contractor",
      });
      return;
    }

    const targetJob = allProjects?.find((j: any) => j.id === jobId);
    if (targetJob && targetJob.homeowner_id === user.id) {
      toast.error("You cannot send a quote or express interest in your own posted project.");
      return;
    }

    const already = myInterests.has(jobId);
    const newSet = new Set(myInterests);

    if (already) {
      newSet.delete(jobId);
      setMyInterests(newSet);
      toast.info("Interest withdrawn.");
    } else {
      newSet.add(jobId);
      setMyInterests(newSet);
      toast.success("Interest submitted! The client will review your profile.");
    }
  };

  const filteredJobs = useMemo(() => {
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    const oneWeekMs = 7 * oneDayMs;
    const oneMonthMs = 30 * oneDayMs;

    return (allProjects || [])
      .filter((job) => {
        const matchesTrade = filterTrade === "All Trades" || (() => {
          const target = filterTrade.toLowerCase();
          const jobTrade = (job.trade_needed || "").toLowerCase();
          const jobDesc = (job.description || "").toLowerCase();
          const jobTitle = (job.title || "").toLowerCase();

          if (target.includes("mason")) {
            return jobTrade.includes("mason") || jobDesc.includes("mason") || jobTitle.includes("mason") || jobTrade.includes("civil");
          }
          if (target.includes("electric")) {
            return jobTrade.includes("electr") || jobDesc.includes("electr") || jobTitle.includes("electr");
          }
          if (target.includes("plumb")) {
            return jobTrade.includes("plumb") || jobDesc.includes("plumb") || jobTitle.includes("plumb");
          }
          if (target.includes("carpent") || target.includes("wood")) {
            return jobTrade.includes("carpent") || jobTrade.includes("wood") || jobDesc.includes("carpent") || jobTitle.includes("carpent");
          }
          if (target.includes("paint")) {
            return jobTrade.includes("paint") || jobDesc.includes("paint") || jobTitle.includes("paint");
          }
          if (target.includes("tile") || target.includes("floor")) {
            return jobTrade.includes("tile") || jobTrade.includes("floor") || jobDesc.includes("tile") || jobTitle.includes("tile");
          }
          if (target.includes("interior")) {
            return jobTrade.includes("interior") || jobDesc.includes("interior") || jobTitle.includes("interior");
          }
          if (target.includes("weld") || target.includes("fabricat") || target.includes("steel")) {
            return jobTrade.includes("weld") || jobTrade.includes("steel") || jobTrade.includes("fabricat") || jobDesc.includes("weld");
          }
          if (target.includes("waterproof")) {
            return jobTrade.includes("waterproof") || jobDesc.includes("waterproof") || jobTitle.includes("waterproof");
          }
          if (target.includes("build") || target.includes("general") || target.includes("construct")) {
            return jobTrade.includes("build") || jobTrade.includes("construct") || jobDesc.includes("build") || jobTitle.includes("build");
          }
          if (target.includes("renovat")) {
            return jobTrade.includes("renovat") || jobDesc.includes("renovat") || jobTitle.includes("renovat");
          }

          const firstWord = target.split(" ")[0] || target;
          return jobTrade.includes(firstWord) || jobDesc.includes(firstWord) || jobTitle.includes(firstWord);
        })();

        const matchesCity = !filterCity || filterCity === "All Cities" || (job.city && job.city.toLowerCase().includes(filterCity.toLowerCase()));
        const matchesSearch = !filterSearch ||
          (job.title && job.title.toLowerCase().includes(filterSearch.toLowerCase())) ||
          (job.description && job.description.toLowerCase().includes(filterSearch.toLowerCase())) ||
          (job.trade_needed && job.trade_needed.toLowerCase().includes(filterSearch.toLowerCase()));

        if (!matchesTrade || !matchesCity || !matchesSearch) return false;

        // Date range filtering
        if (filterDateSort === "today") {
          const jobTime = job.created_at ? new Date(job.created_at).getTime() : 0;
          if (now - jobTime > oneDayMs) return false;
        } else if (filterDateSort === "1week") {
          const jobTime = job.created_at ? new Date(job.created_at).getTime() : 0;
          if (now - jobTime > oneWeekMs) return false;
        } else if (filterDateSort === "1month") {
          const jobTime = job.created_at ? new Date(job.created_at).getTime() : 0;
          if (now - jobTime > oneMonthMs) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;

        if (filterDateSort === "oldest") {
          return timeA - timeB;
        }
        // Default: latest / newest first (for "latest", "today", "1week", "1month")
        return timeB - timeA;
      });
  }, [allProjects, filterTrade, filterCity, filterSearch, filterDateSort]);

  return (
    <Layout>
      {/* ── Hero Banner (Reference: 18.png) ── */}
      <section
        className="relative overflow-hidden py-12 md:py-16 text-white"
        style={{
          backgroundImage: "url('/screww/18.png')",
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
        }}
      >
        <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" />

        <div className="container relative z-10">
          <motion.div initial="hidden" animate="visible" variants={fadeUp}>
            <h1 className="font-display text-3xl md:text-5xl font-extrabold tracking-tight text-white mb-2">
              {isContractor
                ? "Browse Open Projects"
                : isSuccess
                ? "Project Posted Successfully!"
                : activeTab === "post" || !user
                ? "Post a Project"
                : "Browse Open Projects"}
            </h1>
            <p className="text-sm md:text-base text-white/85 max-w-2xl mb-6">
              {isContractor
                ? "Explore verified construction and renovation projects looking for professionals."
                : isSuccess
                ? "Thank you for posting your project. Contractors will review your requirements and send you their quotes soon."
                : activeTab === "post" || !user
                ? "Tell us about your project and get competitive quotes from trusted contractors."
                : "Explore verified construction and renovation projects looking for professionals."}
            </p>

            {!isSuccess && !isContractor && (
              <div className="flex flex-wrap items-center gap-6 text-sm font-medium text-white/90">
                <span className="flex items-center gap-1.5">It's Free</span>
                <span className="flex items-center gap-1.5">Verified Contractors</span>
                <span className="flex items-center gap-1.5">Multiple Quotes</span>
              </div>
            )}

            {!isSuccess && !isContractor && user && (
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => switchTab("post")}
                  className={`rounded-lg font-bold text-xs transition-all shadow-xs ${
                    activeTab === "post"
                      ? "bg-amber-500 hover:bg-amber-600 text-white"
                      : "bg-white/20 hover:bg-white/30 text-white border border-white/30"
                  }`}
                >
                  <FileText className="mr-1.5 h-4 w-4" />
                  Post a Project
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => switchTab("browse")}
                  className={`rounded-lg font-bold text-xs transition-all shadow-xs ${
                    activeTab === "browse"
                      ? "bg-amber-500 hover:bg-amber-600 text-white"
                      : "bg-white/20 hover:bg-white/30 text-white border border-white/30"
                  }`}
                >
                  <Search className="mr-1.5 h-4 w-4" />
                  Browse Open Projects
                </Button>
              </div>
            )}
          </motion.div>
        </div>
      </section>

      {/* ── Main Body ── */}
      <div className="bg-[#f8f9fa] min-h-screen py-10">
        <div className="container">
          {/* Post Project Success View (Reference: 4.png) */}
          {isSuccess ? (
            <div className="max-w-3xl mx-auto space-y-8">
              <div className="bg-white rounded-2xl p-8 border border-gray-200 shadow-sm text-center">
                <div className="h-16 w-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 className="h-10 w-10" />
                </div>
                <h2 className="font-display text-2xl font-bold text-gray-900 mb-2">
                  Project Posted Successfully!
                </h2>
                <p className="text-sm text-gray-600 max-w-md mx-auto mb-8">
                  Verified contractors in {city} have been notified and will send quotes shortly.
                </p>

                {/* What Happens Next Card */}
                <div className="bg-gray-50 rounded-xl p-6 border border-gray-100 text-left mb-8">
                  <h3 className="font-bold text-sm text-gray-800 mb-4 text-center">What happens next?</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
                    <div className="space-y-1">
                      <div className="h-8 w-8 rounded-full bg-gray-100 text-black font-black text-xs flex items-center justify-center mx-auto border border-gray-300">1</div>
                      <p className="text-xs text-gray-600">We'll notify verified contractors</p>
                    </div>
                    <div className="space-y-1">
                      <div className="h-8 w-8 rounded-full bg-gray-100 text-black font-black text-xs flex items-center justify-center mx-auto border border-gray-300">2</div>
                      <p className="text-xs text-gray-600">Contractors send their quotes</p>
                    </div>
                    <div className="space-y-1">
                      <div className="h-8 w-8 rounded-full bg-gray-100 text-black font-black text-xs flex items-center justify-center mx-auto border border-gray-300">3</div>
                      <p className="text-xs text-gray-600">Compare quotes & reviews</p>
                    </div>
                    <div className="space-y-1">
                      <div className="h-8 w-8 rounded-full bg-gray-100 text-black font-black text-xs flex items-center justify-center mx-auto border border-gray-300">4</div>
                      <p className="text-xs text-gray-600">Choose contractor & build</p>
                    </div>
                  </div>
                </div>

                <div className="flex justify-center gap-3">
                  <Button
                    onClick={() => {
                      setIsSuccess(false);
                      setProjectTitle("");
                      setProjectType("");
                      setSelectedServices([]);
                      setProjectDescription("");
                      setFullAddress("");
                      setCity("");
                      setState("");
                      setPincode("");
                      setPropertyType("");
                      setTotalArea("");
                      setFloors("");
                      setBedrooms("");
                      setBathrooms("");
                      setStartDate("");
                      setCompletionDate("");
                      setBudgetRange("");
                      setUploadedFiles([]);
                      setCurrentStep(1);
                    }}
                    className="bg-black hover:bg-neutral-800 text-white font-bold px-6 shadow-xs"
                  >
                    Post Another Project
                  </Button>
                  <Link to="/contractors">
                    <Button variant="outline" className="font-bold">
                      Browse Contractors
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          ) : activeTab === "browse" && user ? (
            /* ── Browse Projects for Contractors ── */
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-xl border border-gray-200 flex flex-col md:flex-row gap-3 items-center justify-between">
                <div className="flex items-center gap-2 flex-1 w-full">
                  <Search className="h-4 w-4 text-gray-400" />
                  <Input
                    placeholder="Search projects by title, services, keywords..."
                    value={filterSearch}
                    onChange={(e) => setFilterSearch(e.target.value)}
                    className="border-0 shadow-none text-xs"
                  />
                </div>
                <div className="flex flex-wrap sm:flex-nowrap gap-2 w-full md:w-auto">
                  <Select value={filterTrade} onValueChange={setFilterTrade}>
                    <SelectTrigger className="w-full sm:w-48 text-xs font-semibold h-10 rounded-lg">
                      <SelectValue placeholder="All Trades" />
                    </SelectTrigger>
                    <SelectContent className="max-h-60">
                      <SelectItem value="All Trades" className="text-xs font-bold text-muted-foreground">
                        All Trades (Any)
                      </SelectItem>
                      {serviceChips.map((t) => (
                        <SelectItem key={t} value={t} className="text-xs font-medium">
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {/* Date Sort & Range Filter */}
                  <Select value={filterDateSort} onValueChange={setFilterDateSort}>
                    <SelectTrigger className="w-full sm:w-52 text-xs font-semibold h-10 rounded-lg">
                      <div className="flex items-center gap-1.5 truncate">
                        <ArrowUpDown className="h-3.5 w-3.5 text-gray-500 shrink-0" />
                        <SelectValue placeholder="Sort: Latest" />
                      </div>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="latest" className="text-xs font-medium">
                        Latest (Newest First)
                      </SelectItem>
                      <SelectItem value="today" className="text-xs font-medium">
                        Past 24 Hours
                      </SelectItem>
                      <SelectItem value="1week" className="text-xs font-medium">
                        Past 1 Week
                      </SelectItem>
                      <SelectItem value="1month" className="text-xs font-medium">
                        Past 1 Month
                      </SelectItem>
                      <SelectItem value="oldest" className="text-xs font-medium">
                        Oldest First
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Quick Date Filters Pills & Counter */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-gray-400 font-medium text-[11px] mr-1">Posted date:</span>
                  {[
                    { id: "latest", label: "All (Latest)" },
                    { id: "today", label: "Past 24h" },
                    { id: "1week", label: "Past 1 Week" },
                    { id: "1month", label: "Past 1 Month" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilterDateSort(tab.id)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
                        filterDateSort === tab.id
                          ? "bg-black text-white shadow-2xs"
                          : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <span className="text-gray-500 font-semibold text-[11px]">
                  {filteredJobs.length} {filteredJobs.length === 1 ? "project" : "projects"} found
                </span>
              </div>

              {isLoadingAll ? (
                <Loading message="Loading open projects..." className="py-20" />
              ) : filteredJobs.length === 0 ? (
                <div className="bg-white p-12 rounded-xl text-center border border-gray-200 text-gray-500 space-y-3">
                  <p className="font-medium">No open projects matching your search or date filter.</p>
                  {(filterDateSort !== "latest" || filterTrade !== "All Trades" || filterSearch) && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setFilterDateSort("latest");
                        setFilterTrade("All Trades");
                        setFilterSearch("");
                      }}
                      className="text-xs font-bold"
                    >
                      Reset Filters & View All
                    </Button>
                  )}
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {filteredJobs.map((job) => {
                    const hasInterest = myInterests.has(job.id);
                    const cleanPhone = (job.homeowner_phone || "").replace(/\D/g, "").slice(-10);
                    const parsed = parseJobBrief(job);

                    return (
                      <Card key={job.id} className="border border-gray-200 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between">
                        <CardHeader className="p-5 pb-2">
                          <div
                            className="flex items-start justify-between gap-2 cursor-pointer group"
                            onClick={() => setSelectedBriefJob(job)}
                          >
                            <div>
                              <CardTitle className="text-base font-bold text-gray-900 group-hover:text-black group-hover:underline decoration-1 underline-offset-2 transition-colors">
                                {job.title}
                              </CardTitle>
                              {parsed.propertyType && (
                                <span className="text-[11px] text-gray-500 font-medium mt-0.5 inline-block">
                                  {parsed.propertyType} {parsed.areaDisplay ? `• ${parsed.areaDisplay}` : ""}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1 items-center justify-end shrink-0 max-w-[200px]">
                              {(job.trade_needed || "General")
                                .split(",")
                                .map((t: string) => t.trim())
                                .filter(Boolean)
                                .slice(0, 3)
                                .map((t: string) => (
                                  <span key={t} className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-900 border border-gray-300">
                                    {t}
                                  </span>
                                ))}
                              {(job.trade_needed || "").split(",").length > 3 && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
                                  +{(job.trade_needed || "").split(",").length - 3}
                                </span>
                              )}
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent className="p-5 pt-0 space-y-3">
                          <p
                            className="text-xs text-gray-600 line-clamp-2 cursor-pointer hover:text-gray-900 transition-colors"
                            onClick={() => setSelectedBriefJob(job)}
                          >
                            {parsed.cleanDescription || job.description}
                          </p>
                          <div className="flex items-center justify-between text-xs text-gray-500 pt-2 border-t border-gray-100">
                            <span className="flex items-center gap-1 font-medium">
                              <MapPin className="h-3.5 w-3.5 text-gray-400" /> {job.city}
                            </span>
                            <div className="flex items-center gap-2.5">
                              {job.created_at && (
                                <span className="text-[11px] text-gray-400 font-medium flex items-center gap-1">
                                  <Clock className="h-3 w-3 text-gray-400" /> {formatRelativeTime(job.created_at)}
                                </span>
                              )}
                              <span className="font-bold text-gray-900">{parsed.budgetDisplay || job.budget_range}</span>
                            </div>
                          </div>

                          {/* Client Contact Info with Phone Badge */}
                          <div className="flex items-center justify-between text-xs bg-gray-50 px-3 py-2 rounded-lg border border-gray-100">
                            <span className="flex items-center gap-1.5 font-medium text-gray-700 truncate">
                              <User className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                              <span className="truncate">{job.homeowner_name || "Client"}</span>
                            </span>
                            {cleanPhone ? (
                              <span className="text-emerald-700 font-semibold flex items-center gap-1 text-[11px] bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 shrink-0">
                                <Phone className="h-3 w-3 text-emerald-600" />
                                +91 {cleanPhone}
                              </span>
                            ) : (
                              <span className="text-gray-400 text-[11px] shrink-0">In-app only</span>
                            )}
                          </div>

                          {/* View Detailed Project Brief Button */}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedBriefJob(job)}
                            className="w-full bg-neutral-50 hover:bg-neutral-900 hover:text-white border-neutral-300 font-bold text-xs h-9 transition-colors flex items-center justify-center gap-1.5 shadow-2xs"
                          >
                            <FileText className="h-3.5 w-3.5 text-neutral-600 group-hover:text-white" /> View Detailed Brief
                          </Button>

                          <div className="grid grid-cols-2 gap-2 pt-1">
                            {cleanPhone ? (
                              <Button
                                asChild
                                size="sm"
                                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs h-9 shadow-xs"
                              >
                                <a href={`tel:${cleanPhone}`}>
                                  <Phone className="h-3.5 w-3.5 mr-1.5" /> Call Client
                                </a>
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled
                                className="text-xs h-9 text-gray-400 border-dashed"
                              >
                                <Phone className="h-3.5 w-3.5 mr-1.5" /> No Phone
                              </Button>
                            )}

                            <Button
                              size="sm"
                              onClick={() => handleInterest(job.id)}
                              className={`font-bold text-xs h-9 ${hasInterest ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "bg-black hover:bg-neutral-800 text-white shadow-xs"}`}
                            >
                              {hasInterest ? "✓ Interested" : "Express Interest"}
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* ── Post a Project Layout ── */
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* ── Left Column: Multi-Step Single Form (2 Cols) ── */}
              <div className="lg:col-span-2 space-y-6">

                {/* Stepper Header & Progress Tracker */}
                <div ref={formTopRef} className="scroll-mt-6" />

                <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-200 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-800 tracking-wide flex items-center gap-2">
                      <span className="inline-block w-2 h-2 rounded-full bg-black"></span>
                      Step {currentStep} of 4: {
                        currentStep === 1 ? "Basic Project Information" :
                        currentStep === 2 ? "Location Details" :
                        currentStep === 3 ? "Project Specifications & Budget" :
                        "Photos & Contact Details"
                      }
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] text-gray-500 font-medium hidden sm:inline-flex items-center gap-1">
                        <span className="text-red-500 font-bold">*</span> Compulsory fields
                      </span>
                      <span className="text-xs font-semibold text-gray-500 bg-gray-100 px-2.5 py-0.5 rounded-full">
                        {formProgress}% Completed
                      </span>
                    </div>
                  </div>

                  {/* Progress Line */}
                  <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-black h-full transition-all duration-300 ease-out"
                      style={{ width: `${formProgress}%` }}
                    />
                  </div>

                  {/* Step Buttons */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    {[
                      { step: 1, title: "1. Basic Info", desc: "Title & Services" },
                      { step: 2, title: "2. Location", desc: "City & Address" },
                      { step: 3, title: "3. Specs & Budget", desc: "Area & Budget" },
                      { step: 4, title: "4. Contact & Photos", desc: "Media & Details" },
                    ].map((s) => {
                      const isCurrent = currentStep === s.step;
                      const isCompleted = currentStep > s.step;
                      return (
                        <button
                          key={s.step}
                          type="button"
                          onClick={() => handleStepClick(s.step)}
                          className={`text-left p-2.5 rounded-lg border transition-all ${
                            isCurrent
                              ? "bg-black text-white border-black shadow-xs"
                              : isCompleted
                              ? "bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100 cursor-pointer"
                              : "bg-gray-50 text-gray-400 border-gray-100 hover:bg-gray-100/60"
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`flex h-4 w-4 rounded-full items-center justify-center text-[9px] font-black shrink-0 ${
                                isCurrent
                                  ? "bg-white text-black"
                                  : isCompleted
                                  ? "bg-emerald-600 text-white"
                                  : "bg-gray-200 text-gray-600"
                              }`}
                            >
                              {isCompleted ? "✓" : s.step}
                            </span>
                            <span className="text-xs font-bold truncate">{s.title}</span>
                          </div>
                          <p className={`text-[10px] mt-0.5 truncate hidden sm:block ${
                            isCurrent ? "text-gray-300" : isCompleted ? "text-emerald-700" : "text-gray-400"
                          }`}>
                            {s.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (currentStep < 4) {
                      handleNext();
                    } else {
                      handlePostProject(e);
                    }
                  }}
                  className="space-y-6"
                >

                  {/* ──────────────── STEP 1: Basic Project Information ──────────────── */}
                  {currentStep === 1 && (
                    <motion.div
                      key="step-1"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25 }}
                      className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-5"
                    >
                      <h2 className="font-display text-base font-bold text-gray-900 pb-2 border-b border-gray-100 flex items-center justify-between">
                        <span>1. Basic Project Information</span>
                        <span className="text-xs font-semibold text-gray-400">Step 1 of 4</span>
                      </h2>

                      {currentStepError && (
                        <div className="p-3.5 bg-red-50 border-2 border-red-500 rounded-xl text-red-800 text-xs font-bold flex items-center gap-2.5 shadow-xs animate-in fade-in">
                          <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                          <span>{currentStepError}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold text-gray-700">Project Title <span className="text-red-500">*</span></Label>
                          <Input
                            placeholder="E.g. 3BHK House Construction"
                            value={projectTitle}
                            onChange={(e) => {
                              setProjectTitle(e.target.value);
                              clearFieldError("projectTitle");
                            }}
                            required
                            className={`h-10 text-xs rounded-lg ${fieldErrors.projectTitle ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : ""}`}
                          />
                          {fieldErrors.projectTitle && (
                            <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                              <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                              <span>{fieldErrors.projectTitle}</span>
                            </div>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold text-gray-700">Project Type <span className="text-red-500">*</span></Label>
                          <Select 
                            value={projectType} 
                            onValueChange={(val) => {
                              setProjectType(val);
                              clearFieldError("projectType");
                            }}
                          >
                            <SelectTrigger className={`h-10 text-xs rounded-lg ${fieldErrors.projectType ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : ""}`}>
                              <SelectValue placeholder="Select Project Type" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="house-construction">House Construction</SelectItem>
                              <SelectItem value="villa-construction">Villa Construction</SelectItem>
                              <SelectItem value="commercial">Commercial Building</SelectItem>
                              <SelectItem value="renovation">Renovation</SelectItem>
                              <SelectItem value="interior-design">Interior Design</SelectItem>
                            </SelectContent>
                          </Select>
                          {fieldErrors.projectType && (
                            <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                              <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                              <span>{fieldErrors.projectType}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Service Chips */}
                      <div className="space-y-2 pt-2">
                        <Label className="text-xs font-semibold text-gray-700">
                          What type of contractor / trades do you require? (Select all that apply) <span className="text-red-500">*</span>
                        </Label>
                        <p className="text-[11px] text-muted-foreground">
                          Choose one or multiple contractor types (e.g. Mason, Plumber, Electrician) so the right contractors can find and respond to your project.
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          {serviceChips.map((chip) => {
                            const isSelected = selectedServices.includes(chip);
                            return (
                              <button
                                key={chip}
                                type="button"
                                onClick={() => toggleServiceChip(chip)}
                                className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 ${
                                  isSelected
                                    ? "bg-black border-black text-white shadow-xs"
                                    : "bg-white border-gray-200 text-gray-700 hover:bg-gray-50"
                                }`}
                              >
                                {isSelected ? <Check className="h-3.5 w-3.5 text-amber-400" /> : null}
                                {chip}
                              </button>
                            );
                          })}
                        </div>
                        {fieldErrors.selectedServices && (
                          <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                            <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                            <span>{fieldErrors.selectedServices}</span>
                          </div>
                        )}
                      </div>

                      {/* Description */}
                      <div className="space-y-1.5 pt-2">
                        <Label className="text-xs font-semibold text-gray-700">Project Description <span className="text-red-500">*</span></Label>
                        <Textarea
                          placeholder="Describe your project in detail. Include your requirements, preferences, and any specific instructions for contractors."
                          value={projectDescription}
                          onChange={(e) => {
                            setProjectDescription(e.target.value);
                            clearFieldError("projectDescription");
                          }}
                          maxLength={1000}
                          className={`min-h-[120px] text-xs resize-none rounded-lg ${fieldErrors.projectDescription ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : ""}`}
                        />
                        {fieldErrors.projectDescription && (
                          <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                            <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                            <span>{fieldErrors.projectDescription}</span>
                          </div>
                        )}
                        <div className="text-right text-[10px] text-gray-400">
                          {projectDescription.length}/1000 characters
                        </div>
                      </div>

                      {/* Step 1 Actions */}
                      <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => navigate("/")}
                          className="text-xs font-semibold text-gray-500 hover:text-gray-800"
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          onClick={handleNext}
                          className="bg-black hover:bg-neutral-800 text-white text-xs font-bold h-10 px-6 rounded-lg flex items-center gap-1.5 shadow-sm"
                        >
                          <span>Next: Location Details</span>
                          <ArrowRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </motion.div>
                  )}

                  {/* ──────────────── STEP 2: Location Details ──────────────── */}
                  {currentStep === 2 && (
                    <motion.div
                      key="step-2"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25 }}
                      className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-5"
                    >
                      <h2 className="font-display text-base font-bold text-gray-900 pb-2 border-b border-gray-100 flex items-center justify-between">
                        <span>2. Location Details</span>
                        <span className="text-xs font-semibold text-gray-400">Step 2 of 4</span>
                      </h2>

                      {currentStepError && (
                        <div className="p-3.5 bg-red-50 border-2 border-red-500 rounded-xl text-red-800 text-xs font-bold flex items-center gap-2.5 shadow-xs animate-in fade-in">
                          <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                          <span>{currentStepError}</span>
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">Full Address <span className="text-red-500">*</span></Label>
                        <Input
                          placeholder="Enter your complete address"
                          value={fullAddress}
                          onChange={(e) => {
                            setFullAddress(e.target.value);
                            clearFieldError("fullAddress");
                          }}
                          className={`h-10 text-xs rounded-lg ${fieldErrors.fullAddress ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : ""}`}
                        />
                        {fieldErrors.fullAddress && (
                          <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                            <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                            <span>{fieldErrors.fullAddress}</span>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold text-gray-700">City <span className="text-red-500">*</span></Label>
                          <Select 
                            value={city} 
                            onValueChange={(val) => {
                              setCity(val);
                              clearFieldError("city");
                            }}
                          >
                            <SelectTrigger className={`h-10 text-xs rounded-lg ${fieldErrors.city ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : ""}`}>
                              <SelectValue placeholder="Select City" />
                            </SelectTrigger>
                            <SelectContent className="max-h-60">
                              {indianCities.map((cityName) => (
                                <SelectItem key={cityName} value={cityName}>{cityName}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {fieldErrors.city && (
                            <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                              <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                              <span>{fieldErrors.city}</span>
                            </div>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold text-gray-700">State <span className="text-red-500">*</span></Label>
                          <Select 
                            value={state} 
                            onValueChange={(val) => {
                              setState(val);
                              clearFieldError("state");
                            }}
                          >
                            <SelectTrigger className={`h-10 text-xs rounded-lg ${fieldErrors.state ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : ""}`}>
                              <SelectValue placeholder="Select State" />
                            </SelectTrigger>
                            <SelectContent className="max-h-60">
                              {indianStates.map((s) => (
                                <SelectItem key={s} value={s}>{s}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {fieldErrors.state && (
                            <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                              <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                              <span>{fieldErrors.state}</span>
                            </div>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold text-gray-700">Pincode <span className="text-red-500">*</span></Label>
                          <Input
                            placeholder="Enter 6-digit pincode"
                            value={pincode}
                            maxLength={6}
                            onChange={(e) => {
                              setPincode(e.target.value.replace(/\D/g, "").slice(0, 6));
                              clearFieldError("pincode");
                            }}
                            className={`h-10 text-xs rounded-lg ${fieldErrors.pincode ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : ""}`}
                          />
                          {fieldErrors.pincode && (
                            <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                              <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                              <span>{fieldErrors.pincode}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Step 2 Actions */}
                      <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleBack}
                          className="text-xs font-bold h-10 px-4 rounded-lg border-gray-300 text-gray-700 flex items-center gap-1.5"
                        >
                          <ArrowLeft className="h-4 w-4" />
                          <span>Back</span>
                        </Button>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={handleSaveDraft}
                            className="text-xs font-bold h-10 px-4 rounded-lg border-gray-300 text-gray-700"
                          >
                            Save Draft
                          </Button>
                          <Button
                            type="button"
                            onClick={handleNext}
                            className="bg-black hover:bg-neutral-800 text-white text-xs font-bold h-10 px-6 rounded-lg flex items-center gap-1.5 shadow-sm"
                          >
                            <span>Next: Specifications</span>
                            <ArrowRight className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {/* ──────────────── STEP 3: Project Specifications & Budget ──────────────── */}
                  {currentStep === 3 && (
                    <motion.div
                      key="step-3"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25 }}
                      className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-5"
                    >
                      <h2 className="font-display text-base font-bold text-gray-900 pb-2 border-b border-gray-100 flex items-center justify-between">
                        <span>3. Project Specifications & Budget</span>
                        <span className="text-xs font-semibold text-gray-400">Step 3 of 4</span>
                      </h2>

                      {currentStepError && (
                        <div className="p-3.5 bg-red-50 border-2 border-red-500 rounded-xl text-red-800 text-xs font-bold flex items-center gap-2.5 shadow-xs animate-in fade-in">
                          <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                          <span>{currentStepError}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold text-gray-700">Property Type <span className="text-red-500">*</span></Label>
                          <Select 
                            value={propertyType} 
                            onValueChange={(val) => {
                              setPropertyType(val);
                              clearFieldError("propertyType");
                            }}
                          >
                            <SelectTrigger className={`h-10 text-xs rounded-lg ${fieldErrors.propertyType ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : ""}`}>
                              <SelectValue placeholder="Select Property Type" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Independent House">Independent House</SelectItem>
                              <SelectItem value="Apartment">Apartment</SelectItem>
                              <SelectItem value="Villa">Villa</SelectItem>
                              <SelectItem value="Commercial">Commercial</SelectItem>
                              <SelectItem value="Plot">Plot / Land</SelectItem>
                            </SelectContent>
                          </Select>
                          {fieldErrors.propertyType && (
                            <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                              <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                              <span>{fieldErrors.propertyType}</span>
                            </div>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold text-gray-700">Total Area</Label>
                          <div className="flex gap-2">
                            <Input
                              placeholder="Enter area"
                              value={totalArea}
                              onChange={(e) => setTotalArea(e.target.value)}
                              className="h-10 text-xs rounded-lg flex-1"
                            />
                            <Select value={areaUnit} onValueChange={setAreaUnit}>
                              <SelectTrigger className="w-24 h-10 text-xs rounded-lg">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Sq Ft">Sq Ft</SelectItem>
                                <SelectItem value="Sq Yards">Sq Yards</SelectItem>
                                <SelectItem value="Acres">Acres</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold text-gray-700">Floors</Label>
                          <Select value={floors} onValueChange={setFloors}>
                            <SelectTrigger className="h-10 text-xs rounded-lg">
                              <SelectValue placeholder="Select Floors" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="1 Floor">1 Floor</SelectItem>
                              <SelectItem value="2 Floors">2 Floors</SelectItem>
                              <SelectItem value="3 Floors">3 Floors</SelectItem>
                              <SelectItem value="4+ Floors">4+ Floors</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold text-gray-700">Bedrooms</Label>
                          <Select value={bedrooms} onValueChange={setBedrooms}>
                            <SelectTrigger className="h-10 text-xs rounded-lg">
                              <SelectValue placeholder="Select Bedrooms" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="1 BHK">1 BHK</SelectItem>
                              <SelectItem value="2 BHK">2 BHK</SelectItem>
                              <SelectItem value="3 BHK">3 BHK</SelectItem>
                              <SelectItem value="4 BHK">4 BHK</SelectItem>
                              <SelectItem value="5+ BHK">5+ BHK</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold text-gray-700">Bathrooms</Label>
                          <Select value={bathrooms} onValueChange={setBathrooms}>
                            <SelectTrigger className="h-10 text-xs rounded-lg">
                              <SelectValue placeholder="Select Bathrooms" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="1">1</SelectItem>
                              <SelectItem value="2">2</SelectItem>
                              <SelectItem value="3">3</SelectItem>
                              <SelectItem value="4">4</SelectItem>
                              <SelectItem value="5+">5+</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold text-gray-700">Expected Start Date</Label>
                          <Input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="h-10 text-xs rounded-lg"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold text-gray-700">Expected Completion Date</Label>
                          <Input
                            type="date"
                            value={completionDate}
                            onChange={(e) => setCompletionDate(e.target.value)}
                            className="h-10 text-xs rounded-lg"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">Budget Range (Per Metric) <span className="text-red-500">*</span></Label>
                        <Select 
                          value={budgetRange} 
                          onValueChange={(val) => {
                            setBudgetRange(val);
                            clearFieldError("budgetRange");
                          }}
                        >
                          <SelectTrigger className={`h-10 text-xs rounded-lg ${fieldErrors.budgetRange ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : ""}`}>
                            <SelectValue placeholder="Select Budget Range" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="₹350 - ₹550 / sq.ft">₹350 - ₹550 / sq.ft (Labor only)</SelectItem>
                            <SelectItem value="₹1,500 - ₹1,900 / sq.ft">₹1,500 - ₹1,900 / sq.ft (Standard Civil / Structure)</SelectItem>
                            <SelectItem value="₹2,000 - ₹2,800 / sq.ft">₹2,000 - ₹2,800 / sq.ft (Turnkey — Materials + Labor)</SelectItem>
                            <SelectItem value="₹2,800 - ₹4,000+ / sq.ft">₹2,800 - ₹4,000+ / sq.ft (Premium & Custom Architecture)</SelectItem>
                            <SelectItem value="Below ₹5 Lakhs">Below ₹5 Lakhs (Small works / repairs)</SelectItem>
                            <SelectItem value="₹5L - ₹15L">₹5 Lakhs - ₹15 Lakhs</SelectItem>
                            <SelectItem value="₹15L - ₹50L">₹15 Lakhs - ₹50 Lakhs</SelectItem>
                            <SelectItem value="₹50L+">₹50 Lakhs+ (Large project)</SelectItem>
                          </SelectContent>
                        </Select>
                        {fieldErrors.budgetRange && (
                          <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                            <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                            <span>{fieldErrors.budgetRange}</span>
                          </div>
                        )}
                      </div>

                      {/* Step 3 Actions */}
                      <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleBack}
                          className="text-xs font-bold h-10 px-4 rounded-lg border-gray-300 text-gray-700 flex items-center gap-1.5"
                        >
                          <ArrowLeft className="h-4 w-4" />
                          <span>Back</span>
                        </Button>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={handleSaveDraft}
                            className="text-xs font-bold h-10 px-4 rounded-lg border-gray-300 text-gray-700"
                          >
                            Save Draft
                          </Button>
                          <Button
                            type="button"
                            onClick={handleNext}
                            className="bg-black hover:bg-neutral-800 text-white text-xs font-bold h-10 px-6 rounded-lg flex items-center gap-1.5 shadow-sm"
                          >
                            <span>Next: Photos & Contact</span>
                            <ArrowRight className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {/* ──────────────── STEP 4: Photos & Contact Information ──────────────── */}
                  {currentStep === 4 && (
                    <motion.div
                      key="step-4"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25 }}
                      className="space-y-6"
                    >
                      {/* Section 4: Add Photos & Documents */}
                      <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-4">
                        <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                          <h2 className="font-display text-base font-bold text-gray-900">
                            4. Add Photos & Documents (Optional)
                          </h2>
                          {uploadedFiles.length > 0 && (
                            <span className="text-xs font-semibold text-emerald-600">
                              {uploadedFiles.length} file{uploadedFiles.length > 1 ? "s" : ""} selected
                            </span>
                          )}
                        </div>

                        <input
                          ref={fileInputRef}
                          type="file"
                          multiple
                          accept="image/*,.pdf,.doc,.docx"
                          onChange={handleFileUpload}
                          className="hidden"
                        />

                        <div
                          onClick={() => fileInputRef.current?.click()}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            const files = Array.from(e.dataTransfer.files);
                            if (files.length > 0) {
                              setUploadedFiles((prev) => [...prev, ...files.map(f => ({ name: f.name, size: f.size, file: f }))].slice(0, 10));
                              toast.success(`${files.length} file(s) added`);
                            }
                          }}
                          className="border-2 border-dashed border-gray-300 hover:border-gray-500 rounded-xl p-8 text-center bg-gray-50/50 hover:bg-gray-100/50 transition-all cursor-pointer group"
                        >
                          <UploadCloud className="h-9 w-9 text-gray-400 group-hover:text-gray-700 mx-auto mb-2 transition-colors" />
                          <p className="text-xs font-bold text-gray-800">
                            Drag & drop files here or <span className="text-black font-semibold underline">click to upload</span>
                          </p>
                          <p className="text-[11px] text-gray-500 mt-1">
                            You can upload images, floor plans, drawings, or documents (Max 10 files, 10MB each)
                          </p>
                        </div>

                        {uploadedFiles.length > 0 && (
                          <div className="space-y-2 pt-2">
                            <p className="text-xs font-bold text-gray-700">Selected Files:</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {uploadedFiles.map((file, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-center justify-between p-2.5 rounded-lg border border-gray-200 bg-gray-50/80 text-xs"
                                >
                                  <div className="flex items-center gap-2 truncate pr-2">
                                    <FileText className="h-4 w-4 text-gray-500 shrink-0" />
                                    <div className="truncate">
                                      <p className="font-semibold text-gray-800 truncate">{file.name}</p>
                                      <p className="text-[10px] text-gray-400">{(file.size / (1024 * 1024)).toFixed(2)} MB</p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      removeUploadedFile(idx);
                                    }}
                                    className="p-1 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                                  >
                                    <X className="h-4 w-4" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Section 5: Your Contact Information */}
                      <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-4">
                        <h2 className="font-display text-base font-bold text-gray-900 pb-2 border-b border-gray-100">
                          5. Your Contact Information
                        </h2>

                        {currentStepError && (
                          <div className="p-3.5 bg-red-50 border-2 border-red-500 rounded-xl text-red-800 text-xs font-bold flex items-center gap-2.5 shadow-xs animate-in fade-in">
                            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                            <span>{currentStepError}</span>
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          {/* Name Field - default from account */}
                          <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-gray-700">Your Name <span className="text-red-500">*</span></Label>
                            <Input
                              placeholder="Enter your name"
                              value={contactName}
                              onChange={(e) => {
                                setContactName(e.target.value);
                                clearFieldError("contactName");
                              }}
                              required
                              className={`h-10 text-xs rounded-lg ${fieldErrors.contactName ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : ""}`}
                            />
                            {fieldErrors.contactName && (
                              <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                                <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                                <span>{fieldErrors.contactName}</span>
                              </div>
                            )}
                          </div>

                          {/* Mobile Number Field - Fully Editable with Optional OTP Verification */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between flex-wrap gap-1">
                              <Label className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                                Mobile Number <span className="text-red-500">*</span>
                              </Label>
                              {isOtpVerified && contactPhone.length === 10 ? (
                                <span className="text-[10px] text-emerald-700 font-bold flex items-center gap-1 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                  <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Verified with OTP
                                </span>
                              ) : contactPhone.length === 10 ? (
                                <span className="text-[10px] text-amber-700 font-medium flex items-center gap-1 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                                  Unverified (Optional OTP)
                                </span>
                              ) : null}
                            </div>
                            <div className="flex gap-1.5">
                              <span className="h-10 px-2.5 bg-gray-100 border border-gray-200 rounded-lg flex items-center text-xs font-semibold text-gray-500 select-none">
                                +91
                              </span>
                              <Input
                                type="tel"
                                placeholder="10-digit mobile number"
                                value={contactPhone}
                                onChange={(e) => {
                                  handlePhoneChange(e);
                                  clearFieldError("contactPhone");
                                }}
                                maxLength={10}
                                required
                                className={`h-10 text-xs rounded-lg flex-1 font-mono tracking-wider bg-white ${fieldErrors.contactPhone ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : ""}`}
                              />
                              {contactPhone.length === 10 && !isOtpVerified && !showOtpInput && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isSendingOtp}
                                  onClick={handleSendPhoneOtp}
                                  className="h-10 px-2.5 text-xs font-bold text-black border-gray-300 bg-gray-50 hover:bg-gray-100 shrink-0"
                                >
                                  {isSendingOtp ? (
                                    <span className="flex items-center gap-1">
                                      <Loader2 className="h-3 w-3 animate-spin" /> Sending...
                                    </span>
                                  ) : (
                                    "Verify with OTP"
                                  )}
                                </Button>
                              )}
                            </div>
                            {fieldErrors.contactPhone && (
                              <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                                <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                                <span>{fieldErrors.contactPhone}</span>
                              </div>
                            )}

                            {/* Inline OTP Verification Box */}
                            {showOtpInput && !isOtpVerified && (
                              <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-2 mt-2">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-bold text-gray-900 flex items-center gap-1.5">
                                    <KeyRound className="h-3.5 w-3.5 text-black" />
                                    Enter 6-digit OTP sent to +91 {contactPhone}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => { setShowOtpInput(false); setOtpCode(""); }}
                                    className="text-[11px] text-gray-500 hover:text-gray-700 underline"
                                  >
                                    Cancel
                                  </button>
                                </div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <Input
                                    type="text"
                                    inputMode="numeric"
                                    placeholder="6-digit OTP"
                                    value={otpCode}
                                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                                    maxLength={6}
                                    className="h-9 text-xs font-mono tracking-widest bg-white border-gray-300 w-28 text-center font-bold"
                                  />
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={otpCode.length !== 6 || isVerifyingOtp}
                                    onClick={handleVerifyPhoneOtp}
                                    className="h-9 px-3 text-xs font-bold bg-black hover:bg-neutral-800 text-white"
                                  >
                                    {isVerifyingOtp ? "Verifying..." : "Confirm OTP"}
                                  </Button>
                                  {otpTimer > 0 ? (
                                    <span className="text-[11px] text-gray-500">Resend in {otpTimer}s</span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={handleSendPhoneOtp}
                                      disabled={isSendingOtp}
                                      className="text-[11px] font-semibold text-black hover:underline"
                                    >
                                      Resend
                                    </button>
                                  )}
                                </div>
                                <p className="text-[10px] text-gray-600">
                                  OTP verification confirms this is a genuine number. (Optional — you can still post without verifying).
                                </p>
                              </div>
                            )}

                            {/* Status Helper Notes */}
                            {isOtpVerified && contactPhone.length === 10 ? (
                              <p className="text-[10px] text-emerald-600 flex items-center gap-1 font-medium">
                                <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Genuine number verified with OTP.
                              </p>
                            ) : contactPhone.length === 10 ? (
                              <p className="text-[10px] text-gray-500">
                                OTP verification is optional. Click "Verify with OTP" to get a verified badge.
                              </p>
                            ) : (
                              <p className="text-[10px] text-amber-600 font-medium">
                                Please provide a valid 10-digit mobile number.
                              </p>
                            )}
                          </div>

                          {/* Email Field - Locked & Read-only */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <Label className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                                Email (Optional)
                                {Boolean(contactEmail) && <span title="Locked to your account"><Lock className="h-3 w-3 text-gray-400" /></span>}
                              </Label>
                              {Boolean(contactEmail) && (
                                <span className="text-[10px] text-gray-500 font-medium">
                                  Linked Account
                                </span>
                              )}
                            </div>
                            <Input
                              type="email"
                              placeholder={contactEmail ? "Account email" : "No email linked"}
                              value={contactEmail}
                              readOnly={Boolean(contactEmail)}
                              onChange={(e) => {
                                if (!contactEmail) {
                                  setContactEmail(e.target.value);
                                }
                              }}
                              className={`h-10 text-xs rounded-lg ${
                                contactEmail 
                                  ? "bg-gray-100 text-gray-800 border-gray-200 cursor-not-allowed select-none focus-visible:ring-0" 
                                  : ""
                              }`}
                              title={contactEmail ? "Email is locked to your account and cannot be modified." : undefined}
                            />
                            {Boolean(contactEmail) && (
                              <p className="text-[10px] text-gray-400 flex items-center gap-1">
                                <Lock className="h-2.5 w-2.5" /> Locked to your account email.
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="p-3.5 bg-emerald-50/80 border border-emerald-200 rounded-xl flex items-start gap-3 mt-2">
                          <input
                            type="checkbox"
                            id="allowPhoneCalls"
                            checked={allowPhoneCalls}
                            onChange={(e) => setAllowPhoneCalls(e.target.checked)}
                            className="mt-0.5 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500 h-4 w-4 cursor-pointer"
                          />
                          <label htmlFor="allowPhoneCalls" className="text-xs text-emerald-950 cursor-pointer select-none">
                            <span className="font-bold flex items-center gap-1.5 text-emerald-900">
                              <Phone className="h-3.5 w-3.5 text-emerald-600" />
                              Allow verified contractors to call me directly (Recommended)
                            </span>
                            <span className="text-emerald-800 text-[11px] block mt-0.5 leading-relaxed">
                              Contractors viewing your project will have a direct phone call option to connect quickly for estimates, queries, and site visits.
                            </span>
                          </label>
                        </div>
                      </div>

                      {/* Final Step Actions */}
                      <div className="flex items-center justify-between pt-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleBack}
                          className="text-xs font-bold h-10 px-4 rounded-lg border-gray-300 text-gray-700 flex items-center gap-1.5"
                        >
                          <ArrowLeft className="h-4 w-4" />
                          <span>Back</span>
                        </Button>
                        <div className="flex items-center gap-3">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={handleSaveDraft}
                            className="text-xs font-bold h-10 px-5 rounded-lg border-gray-300 text-gray-700"
                          >
                            Save Draft
                          </Button>
                          <Button
                            type="submit"
                            disabled={isSubmitting}
                            className="bg-black hover:bg-neutral-800 text-white text-xs font-bold h-10 px-7 rounded-lg shadow-sm transition-colors flex items-center gap-2"
                          >
                            {isSubmitting ? (
                              <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                <span>Posting...</span>
                              </>
                            ) : (
                              <span>Post Project</span>
                            )}
                          </Button>
                        </div>
                      </div>

                      <div className="text-center text-xs text-gray-400 pt-2">
                        Your information is safe and secure with us.
                      </div>
                    </motion.div>
                  )}

                </form>
              </div>

              {/* ── Right Sidebar: Benefits & Tips Cards (Reference: 3.png) ── */}
              <div className="space-y-6">

                {/* Card 1: Project Posting Benefits */}
                <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-4">
                  <h3 className="font-display font-bold text-sm text-gray-900">Project Posting Benefits</h3>
                  <div className="space-y-4 text-xs">
                    <div>
                      <p className="font-bold text-gray-900">Receive Multiple Quotes</p>
                      <p className="text-gray-500 mt-0.5">Get competitive quotes from interested contractors</p>
                    </div>

                    <div>
                      <p className="font-bold text-gray-900">Verified Professionals</p>
                      <p className="text-gray-500 mt-0.5">Only verified and experienced contractors will contact you</p>
                    </div>

                    <div>
                      <p className="font-bold text-gray-900">Save Time & Effort</p>
                      <p className="text-gray-500 mt-0.5">Let contractors come to you, save time in searching</p>
                    </div>

                    <div>
                      <p className="font-bold text-gray-900">100% Free Service</p>
                      <p className="text-gray-500 mt-0.5">Posting a project is completely free with no hidden charges</p>
                    </div>
                  </div>
                </div>

                {/* Card 2: Tips for Better Responses */}
                <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-3">
                  <h3 className="font-display font-bold text-sm text-gray-900">Tips for Better Responses</h3>
                  <div className="space-y-2 text-xs text-gray-600">
                    <p>Provide clear project details</p>
                    <p>Add accurate measurements</p>
                    <p>Mention your budget range</p>
                    <p>Share reference photos</p>
                    <p>Be specific about requirements</p>
                  </div>
                </div>

                {/* Card 3: What happens next? */}
                <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-3">
                  <h3 className="font-display font-bold text-sm text-gray-900">What happens next?</h3>
                  <div className="space-y-2 text-xs text-gray-600">
                    <p>1. You post your project details</p>
                    <p>2. Interested contractors will send their quotes</p>
                    <p>3. Compare quotes, reviews & ratings</p>
                    <p>4. Choose the best contractor and start your project</p>
                  </div>
                </div>

                {/* Card 4: Need Help? */}
                <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-3">
                  <h3 className="font-display font-bold text-sm text-gray-900">Need Help?</h3>
                  <p className="text-xs text-gray-500">
                    Our support team is here to assist you with any questions.
                  </p>
                  <Button 
                    variant="outline" 
                    onClick={() => setIsSupportModalOpen(true)}
                    className="w-full text-xs font-bold gap-2 border-neutral-800 text-black hover:bg-black hover:text-white transition-colors"
                  >
                    <Headphones className="h-3.5 w-3.5" /> Contact Support & Help
                  </Button>
                </div>

              </div>
            </div>
          )}
        </div>
      </div>

      <SupportModal
        isOpen={isSupportModalOpen}
        onClose={() => setIsSupportModalOpen(false)}
        defaultCategory="Project & Quotes Help"
      />

      <ProjectBriefDetailModal
        isOpen={Boolean(selectedBriefJob)}
        onClose={() => setSelectedBriefJob(null)}
        job={selectedBriefJob}
        hasInterest={selectedBriefJob ? myInterests.has(selectedBriefJob.id) : false}
        onToggleInterest={(jobId) => handleInterest(jobId)}
      />
    </Layout>
  );
};

export default JobBoard;
