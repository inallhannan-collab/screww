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
  MapPin, Clock, IndianRupee, Search,
  CheckCircle, Flame, Calendar, Phone, User, Send, Briefcase,
  Star, ChevronDown, ChevronUp, ChevronRight, CheckCircle2,
  UploadCloud, ShieldCheck, Headphones, Crosshair, Lock, Globe, FileText, X,
  ArrowLeft, ArrowRight, Loader2, KeyRound, AlertTriangle, Check, ArrowUpDown,
  Edit3, Trash2, Plus, Image as ImageIcon, Eye, Mail, ThumbsUp, MessageSquare, ExternalLink, HelpCircle
} from "lucide-react";
import ScrewwIcon from "@/components/ScrewwIcon";
import { sendOtp, verifyOtp } from "@/services/otpService";
import Loading from "@/components/Loading";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import SupportModal from "@/components/SupportModal";
import ProjectBriefDetailModal from "@/components/ProjectBriefDetailModal";
import { formatProjectBriefDescription, parseJobBrief, formatRelativeTime, getProjectVisibility } from "@/lib/projectBriefParser";
import { createNotification } from "@/services/notificationService";
import { compressImage } from "@/lib/utils";
import { toSentenceCase, toTitleCase, autoCapitalizeFirstLetter } from "@/lib/textFormatters";
import ContractorResponsesModal from "@/components/ContractorResponsesModal";
import ListPagination from "@/components/ListPagination";
import { getNowIST } from "@/lib/timeUtils";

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

import { ALL_INDIAN_STATES, ALL_INDIAN_CITY_NAMES, ALL_INDIAN_LOCATIONS } from "@/data/indianLocations";
import { lookupPincode, lookupCity, searchIndianCities, type PincodeLookupResult } from "@/services/pincodeService";

const indianStates = ALL_INDIAN_STATES;

const JobBoard = () => {
  const { user, role, loading, openAuthModal } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      openAuthModal({
        initialMode: "signup",
        title: "Join SCREWW to View Projects",
        description: "Sign in or create an account to post construction projects, track ongoing requests, and view contractor bids.",
        roleHint: "homeowner",
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["all-job-posts"] });
          queryClient.invalidateQueries({ queryKey: ["my-posted-projects"] });
        },
      });
    }
  }, [loading, user, openAuthModal, queryClient]);

  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");

  const isContractor = Boolean(
    user && (
      role === "contractor" ||
      user?.user_metadata?.role === "contractor" ||
      Boolean(localStorage.getItem(`screww_contractor_profile_${user.id}`))
    )
  );

  const [activeTab, setActiveTab] = useState<"post" | "browse" | "my-projects" | null>(() => {
    if (isContractor) return "browse";
    if (tabParam === "browse") return "browse";
    if (tabParam === "post") return "post";
    if (tabParam === "my-projects") return "my-projects";
    // For homeowner / guest without explicit ?tab: show the 2 selection boxes
    return null;
  });

  // Keep state in sync with URL ?tab parameter
  useEffect(() => {
    if (isContractor) {
      if (activeTab !== "browse") {
        setActiveTab("browse");
      }
      if (tabParam !== "browse") {
        setSearchParams({ tab: "browse" }, { replace: true });
      }
      return;
    }
    if (tabParam === "browse") {
      if (activeTab !== "browse") setActiveTab("browse");
      return;
    }
    if (tabParam === "post") {
      if (activeTab !== "post") setActiveTab("post");
      return;
    }
    if (tabParam === "my-projects") {
      if (activeTab !== "my-projects") setActiveTab("my-projects");
      return;
    }
    if (!tabParam && activeTab !== null) {
      setActiveTab(null);
    }
  }, [tabParam, isContractor, activeTab, setSearchParams]);

  // Interactive indication on touch / hover for the two homeowner selection boxes
  const [indicatedCard, setIndicatedCard] = useState<"post" | "my-projects" | null>(null);

  // Handle direct ?viewPhoto=<url> query parameter (e.g. from masked photo links in briefs)
  const viewPhotoParam = searchParams.get("viewPhoto");

  const closeViewPhoto = () => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("viewPhoto");
    setSearchParams(nextParams, { replace: true });
  };

  useEffect(() => {
    if (!viewPhotoParam) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeViewPhoto();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [viewPhotoParam, searchParams]);

  const switchTab = (tab: "post" | "browse" | "my-projects" | null) => {
    if (!user && tab !== null) {
      openAuthModal({
        initialMode: "signup",
        title: "Join SCREWW to Continue",
        description: "Sign up to view and manage projects.",
        roleHint: "homeowner",
        onSuccess: () => {
          setActiveTab(tab);
          setSearchParams({ tab });
        },
      });
      return;
    }
    setActiveTab(tab);
    if (tab) {
      setSearchParams({ tab });
    } else {
      setSearchParams({});
    }
  };

  // Collapsible sidebar sections beside the project posting form
  const [openSidebarCards, setOpenSidebarCards] = useState<Record<string, boolean>>({});
  const toggleSidebarCard = (cardId: string) => {
    setOpenSidebarCards((prev) => ({ ...prev, [cardId]: !prev[cardId] }));
  };

  // Collapsible state for posted projects - by default only project titles are shown
  const [expandedProjectIds, setExpandedProjectIds] = useState<Record<string, boolean>>({});
  const toggleProjectExpand = (projectId: string) => {
    setExpandedProjectIds((prev) => ({
      ...prev,
      [projectId]: !prev[projectId],
    }));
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
  const [projectVisibility, setProjectVisibility] = useState<"public" | "private">("public");

  // City search & autocomplete dropdown
  const [citySearchQuery, setCitySearchQuery] = useState("");
  const [isCityDropdownOpen, setIsCityDropdownOpen] = useState(false);
  const cityDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (cityDropdownRef.current && !cityDropdownRef.current.contains(e.target as Node)) {
        setIsCityDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredIndianCities = useMemo(() => {
    const q = (citySearchQuery || city || "").trim().toLowerCase();
    const supported = ["Bengaluru", "Delhi", "Hyderabad"];
    if (!q) {
      return supported;
    }
    return supported.filter((c) => c.toLowerCase().includes(q));
  }, [citySearchQuery, city]);

  const handlePincodeChange = (val: string) => {
    const cleanPin = val.replace(/\D/g, "").slice(0, 6);
    setPincode(cleanPin);
    clearFieldError("pincode");
  };

  const handleSelectCity = (selectedCity: string) => {
    setCity(selectedCity);
    setCitySearchQuery(selectedCity);
    setIsCityDropdownOpen(false);
    clearFieldError("city");

    const match = lookupCity(selectedCity);
    if (match?.state) {
      setState(match.state);
      clearFieldError("state");
    }
  };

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
  const [minBudget, setMinBudget] = useState("");
  const [maxBudget, setMaxBudget] = useState("");
  const [isBudgetSkipped, setIsBudgetSkipped] = useState(false);

  const updateBudget = (minVal: string, maxVal: string) => {
    const cleanMin = (minVal || "").trim();
    const cleanMax = (maxVal || "").trim();

    if (!cleanMin && !cleanMax) {
      setBudgetRange("");
      setFieldErrors((prev) => {
        if (!prev.maxBudget) return prev;
        const copy = { ...prev };
        delete copy.maxBudget;
        return copy;
      });
      setCurrentStepError((prev) =>
        prev === "Maximum budget cannot be less than minimum budget" ? null : prev
      );
      return;
    }

    const numMin = parseInt(cleanMin.replace(/[^0-9]/g, ""), 10) || 0;
    const numMax = parseInt(cleanMax.replace(/[^0-9]/g, ""), 10) || 0;

    if (numMin > 0 && numMax > 0 && numMax < numMin) {
      setFieldErrors((prev) => ({
        ...prev,
        maxBudget: "Maximum budget cannot be less than minimum budget",
      }));
      setBudgetRange("");
      return;
    } else {
      setFieldErrors((prev) => {
        if (!prev.maxBudget) return prev;
        const copy = { ...prev };
        delete copy.maxBudget;
        return copy;
      });
      setCurrentStepError((prev) =>
        prev === "Maximum budget cannot be less than minimum budget" ? null : prev
      );
    }

    if (cleanMin && cleanMax) {
      const formattedMin = cleanMin.startsWith("₹") ? cleanMin : `₹${cleanMin}`;
      const formattedMax = cleanMax.startsWith("₹") ? cleanMax : `₹${cleanMax}`;
      setBudgetRange(`${formattedMin} - ${formattedMax}`);
    } else if (cleanMin) {
      const formattedMin = cleanMin.startsWith("₹") ? cleanMin : `₹${cleanMin}`;
      setBudgetRange(`${formattedMin}+`);
    } else if (cleanMax) {
      const formattedMax = cleanMax.startsWith("₹") ? cleanMax : `₹${cleanMax}`;
      setBudgetRange(`Up to ${formattedMax}`);
    }
  };

  // Sanitizes date string to enforce 4-digit years (1900 - 2200)
  const sanitizeDateInput = (val: string): string => {
    if (!val) return "";
    const parts = val.split("-");
    if (parts.length >= 1) {
      let year = parts[0];
      if (year.length > 4) {
        year = year.slice(0, 4);
        parts[0] = year;
        return parts.join("-");
      }
    }
    return val;
  };

  const handleStartDateChange = (rawVal: string) => {
    const val = sanitizeDateInput(rawVal);
    setStartDate(val);
    clearFieldError("startDate");

    if (val) {
      const year = parseInt(val.split("-")[0], 10);
      if (!isNaN(year) && (year < 1900 || year > 2200)) {
        setFieldErrors((prev) => ({
          ...prev,
          startDate: "Start year must be a 4-digit year between 1900 and 2200",
        }));
        return;
      }
    }

    if (val && completionDate) {
      const compYear = parseInt(completionDate.split("-")[0], 10);
      if (!isNaN(compYear) && compYear >= 1900 && compYear <= 2200) {
        if (new Date(val).getTime() >= new Date(completionDate).getTime()) {
          setFieldErrors((prev) => ({
            ...prev,
            completionDate: "Completion date must be greater than start date",
          }));
        } else {
          clearFieldError("completionDate");
        }
      }
    }
  };

  const handleCompletionDateChange = (rawVal: string) => {
    const val = sanitizeDateInput(rawVal);
    setCompletionDate(val);
    clearFieldError("completionDate");

    if (val) {
      const year = parseInt(val.split("-")[0], 10);
      if (!isNaN(year) && (year < 1900 || year > 2200)) {
        setFieldErrors((prev) => ({
          ...prev,
          completionDate: "Completion year must be a 4-digit year between 1900 and 2200",
        }));
        return;
      }
    }

    if (startDate && val) {
      const startYear = parseInt(startDate.split("-")[0], 10);
      if (!isNaN(startYear) && startYear >= 1900 && startYear <= 2200) {
        if (new Date(startDate).getTime() >= new Date(val).getTime()) {
          setFieldErrors((prev) => ({
            ...prev,
            completionDate: "Completion date must be greater than start date",
          }));
        } else {
          clearFieldError("completionDate");
        }
      }
    }
  };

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
        clearFieldError("contactPhone");
        setCurrentStepError(null);
        toast.success("Phone number verified successfully with OTP! You can now post your project.");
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
  const [supportInitialTab, setSupportInitialTab] = useState<"menu" | "new" | "history">("menu");

  useEffect(() => {
    if (isSuccess) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [isSuccess]);

  // Multi-step form state & top anchor
  const formTopRef = useRef<HTMLDivElement>(null);
  const isFirstMountRef = useRef(true);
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

    // Step 3: 1 required item (Property Type) (up to 25%)
    let step3Points = 0;
    if (propertyType) step3Points += 1;
    const step3Score = (step3Points / 1) * 25;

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

  const scrollToFormTop = (smooth = true) => {
    const doScroll = () => {
      if (formTopRef.current) {
        const navHeight = 85;
        const rect = formTopRef.current.getBoundingClientRect();
        const absoluteTop = rect.top + window.pageYOffset;
        const targetY = Math.max(0, absoluteTop - navHeight);

        window.scrollTo({
          top: targetY,
          behavior: smooth ? "smooth" : "auto",
        });

        try {
          formTopRef.current.scrollIntoView({
            behavior: smooth ? "smooth" : "auto",
            block: "start",
          });
        } catch {}
      } else {
        window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
      }
    };

    doScroll();
    requestAnimationFrame(doScroll);
    setTimeout(doScroll, 50);
    setTimeout(doScroll, 150);
  };

  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    scrollToFormTop(true);
  }, [currentStep]);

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

    // Validate budget range: maximum budget must not be less than minimum budget
    if (!isBudgetSkipped) {
      const numMin = parseInt((minBudget || "").replace(/[^0-9]/g, ""), 10) || 0;
      const numMax = parseInt((maxBudget || "").replace(/[^0-9]/g, ""), 10) || 0;
      if (numMin > 0 && numMax > 0 && numMax < numMin) {
        errors.maxBudget = "Maximum budget cannot be less than minimum budget";
      }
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

    // Validate 4-digit year between 1900 and 2200 for startDate
    if (startDate) {
      const startYear = parseInt(startDate.split("-")[0], 10);
      if (isNaN(startYear) || startYear < 1900 || startYear > 2200) {
        errors.startDate = "Start year must be a 4-digit year between 1900 and 2200";
      }
    }

    // Validate 4-digit year between 1900 and 2200 for completionDate
    if (completionDate) {
      const compYear = parseInt(completionDate.split("-")[0], 10);
      if (isNaN(compYear) || compYear < 1900 || compYear > 2200) {
        errors.completionDate = "Completion year must be a 4-digit year between 1900 and 2200";
      }
    }

    // Ensure start date is strictly less than completion date
    if (startDate && completionDate && !errors.startDate && !errors.completionDate) {
      if (new Date(startDate).getTime() >= new Date(completionDate).getTime()) {
        errors.completionDate = "Completion date must be greater than start date";
      }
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
    } else if (!isOtpVerified) {
      errors.contactPhone = "Please verify your mobile number with OTP before posting *";
    }

    if (contactEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      errors.contactEmail = "Please enter a valid email address";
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


  // File uploads
  interface UploadedItem {
    name: string;
    size: number;
    file: File;
    isImage?: boolean;
    previewUrl?: string;
  }
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedItem[]>([]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      const items: UploadedItem[] = files.map((f) => {
        const isImg = f.type.startsWith("image/");
        return {
          name: f.name,
          size: f.size,
          file: f,
          isImage: isImg,
          previewUrl: isImg ? URL.createObjectURL(f) : undefined,
        };
      });
      setUploadedFiles((prev) => [...prev, ...items].slice(0, 10));
      toast.success(`${files.length} file(s) selected`);
    }
  };

  const removeUploadedFile = (idx: number) => {
    setUploadedFiles((prev) => {
      const toRemove = prev[idx];
      if (toRemove?.previewUrl) {
        URL.revokeObjectURL(toRemove.previewUrl);
      }
      return prev.filter((_, i) => i !== idx);
    });
  };

  // Filters for contractors browsing
  const [filterTrade, setFilterTrade] = useState("All Trades");
  const [filterCity, setFilterCity] = useState("");
  const [filterSearch, setFilterSearch] = useState("");
  const [filterDateSort, setFilterDateSort] = useState("latest");
  const [myInterests, setMyInterests] = useState<Set<string>>(new Set());
  const [selectedBriefJob, setSelectedBriefJob] = useState<any | null>(null);

  // Pagination for Browse Projects (10 projects per page)
  const PROJECTS_PER_PAGE = 10;
  const [currentPage, setCurrentPage] = useState<number>(1);
  const browseListTopRef = useRef<HTMLDivElement>(null);

  // Reset page to 1 when filters or search change
  useEffect(() => {
    setCurrentPage(1);
  }, [filterTrade, filterCity, filterSearch, filterDateSort]);

  // Contractor's profile & service area for location-based sorting & filtering
  const { data: contractorProfile } = useQuery({
    queryKey: ["contractor-profile-jobboard", user?.id],
    enabled: Boolean(user?.id && isContractor),
    queryFn: async () => {
      try {
        const { data } = await supabase
          .from("contractor_profiles")
          .select("areas_served, city, business_name")
          .eq("user_id", user!.id)
          .maybeSingle();
        if (data) return data;
      } catch (e) {
        console.warn("Failed to fetch contractor profile in JobBoard:", e);
      }
      const local = localStorage.getItem(`screww_contractor_profile_${user!.id}`) || localStorage.getItem("screww_contractor_profile");
      if (local) {
        try {
          return JSON.parse(local);
        } catch (e) {}
      }
      return null;
    },
  });

  const contractorCity = useMemo(() => {
    return (
      contractorProfile?.city ||
      contractorProfile?.areas_served?.[0] ||
      (user?.user_metadata as any)?.city ||
      (user?.user_metadata as any)?.location ||
      ""
    );
  }, [contractorProfile, user]);

  const contractorAreas = useMemo(() => {
    if (Array.isArray(contractorProfile?.areas_served)) {
      return contractorProfile.areas_served.filter(Boolean);
    }
    return contractorCity ? [contractorCity] : [];
  }, [contractorProfile, contractorCity]);

  // Direct project briefs sent by homeowners to this contractor
  const { data: contractorBriefs = [], isLoading: isLoadingContractorBriefs } = useQuery({
    queryKey: ["contractor-briefs-jobboard", user?.id],
    enabled: Boolean(user?.id && isContractor),
    queryFn: async () => {
      if (!user?.id) return [];
      let profileId = contractorProfile?.id;
      if (!profileId) {
        try {
          const { data: prof } = await supabase
            .from("contractor_profiles")
            .select("id")
            .eq("user_id", user.id)
            .maybeSingle();
          if (prof?.id) profileId = prof.id;
        } catch (e) {}
      }

      let dbList: any[] = [];
      try {
        const query = supabase
          .from("project_requests")
          .select("*, profiles(full_name, phone, email)")
          .order("created_at", { ascending: false });

        if (profileId) {
          query.or(`contractor_id.eq.${profileId},contractor_id.eq.${user.id}`);
        } else {
          query.eq("contractor_id", user.id);
        }

        const { data, error } = await query;
        if (!error && data) {
          dbList = data;
        }
      } catch (err) {
        console.warn("Error fetching contractor project requests in JobBoard:", err);
      }

      const localKeys = [
        `screww_contractor_projects_${user.id}`,
        profileId ? `screww_contractor_projects_${profileId}` : null,
      ].filter(Boolean);

      const localBriefs: any[] = [];
      localKeys.forEach((key) => {
        try {
          const raw = localStorage.getItem(key!);
          if (raw) {
            const arr = JSON.parse(raw);
            if (Array.isArray(arr)) {
              localBriefs.push(...arr);
            }
          }
        } catch (e) {}
      });

      const map = new Map<string, any>();
      dbList.forEach((item) => map.set(item.id, item));
      localBriefs.forEach((item) => {
        if (!map.has(item.id)) map.set(item.id, item);
      });

      return Array.from(map.values()).sort(
        (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      );
    },
  });

  // Synchronize contractor's expressed interests from Supabase and local cache
  useEffect(() => {
    if (!user?.id) {
      setMyInterests(new Set());
      return;
    }

    const loadInterests = async () => {
      try {
        const localCached = localStorage.getItem(`screww_interests_set_${user.id}`);
        if (localCached) {
          try {
            const arr = JSON.parse(localCached);
            if (Array.isArray(arr)) {
              setMyInterests(new Set(arr));
            }
          } catch (e) {}
        }

        const { data, error } = await supabase
          .from("job_interests")
          .select("job_id")
          .eq("contractor_id", user.id);

        if (!error && data) {
          const ids = data.map((d: any) => d.job_id).filter(Boolean);
          setMyInterests(new Set(ids));
          localStorage.setItem(`screww_interests_set_${user.id}`, JSON.stringify(ids));
        }
      } catch (err) {
        console.warn("Could not load interests:", err);
      }
    };

    loadInterests();
  }, [user?.id]);

  // Track liked project IDs for the user and notify homeowners on like
  const [likedProjectIds, setLikedProjectIds] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem(`screww_liked_projects_${user?.id || 'anon'}`);
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch {
      return new Set();
    }
  });

  const handleToggleLikeProject = async (job: any, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!user) {
      openAuthModal({
        title: "Sign in to Like Project",
        description: "Sign in or register to like and bookmark this project.",
        initialMode: "login",
      });
      return;
    }

    const isLiked = likedProjectIds.has(job.id);
    const nextSet = new Set(likedProjectIds);

    if (isLiked) {
      nextSet.delete(job.id);
      setLikedProjectIds(nextSet);
      localStorage.setItem(`screww_liked_projects_${user.id}`, JSON.stringify(Array.from(nextSet)));
      toast.info("Project unliked.");
    } else {
      nextSet.add(job.id);
      setLikedProjectIds(nextSet);
      localStorage.setItem(`screww_liked_projects_${user.id}`, JSON.stringify(Array.from(nextSet)));
      toast.success("❤️ Liked! Homeowner has received your appreciation.");

      // Dispatch notification strictly to the homeowner who posted this project
      let resolvedHomeownerId = job.homeowner_id || (job as any).user_id;
      const likerName = user.user_metadata?.full_name || (role === "contractor" ? "A Contractor" : "Someone");
      
      if (!resolvedHomeownerId) {
        try {
          const { data: dbJob } = await supabase
            .from("job_posts")
            .select("homeowner_id")
            .eq("id", job.id)
            .maybeSingle();
          if (dbJob) {
            resolvedHomeownerId = dbJob.homeowner_id;
          }
        } catch (e) {}
      }

      if (resolvedHomeownerId) {
        createNotification({
          userId: resolvedHomeownerId,
          type: "like",
          title: "Someone liked your project post",
          message: `Someone liked your posted project '${job.title || "Project"}'.`,
          link: "/projects?tab=my-projects",
          data: { jobId: job.id, likerId: user.id }
        });
      }
    }
  };

  // Helpers for persistent local storage tracking of homeowner's posted projects
  const getStoredPostedJobIds = (): string[] => {
    try {
      return JSON.parse(localStorage.getItem("screww_my_posted_job_ids") || "[]");
    } catch {
      return [];
    }
  };

  const addStoredPostedJobId = (id: string) => {
    try {
      const ids = getStoredPostedJobIds();
      if (!ids.includes(id)) {
        ids.unshift(id);
        localStorage.setItem("screww_my_posted_job_ids", JSON.stringify(ids));
      }
    } catch (e) {
      console.warn("Could not save to localStorage:", e);
    }
  };

  const removeStoredPostedJobId = (id: string) => {
    try {
      const ids = getStoredPostedJobIds().filter((existingId) => existingId !== id);
      localStorage.setItem("screww_my_posted_job_ids", JSON.stringify(ids));
    } catch (e) {
      console.warn("Could not remove from localStorage:", e);
    }
  };

  // Fetch homeowner's posted projects
  const { data: myPostedProjects = [], isLoading: isLoadingMyProjects } = useQuery({
    queryKey: ["my-posted-projects", user?.id, verifiedPhone, contactPhone],
    enabled: Boolean(user),
    queryFn: async () => {
      const storedIds = getStoredPostedJobIds();
      const orConditions: string[] = [];

      if (user?.id && isValidUUID(user.id)) {
        orConditions.push(`homeowner_id.eq.${user.id}`);
      }
      const cleanPhone = (verifiedPhone || contactPhone || (user?.user_metadata?.phone || "")).replace(/\D/g, "").slice(-10);
      if (cleanPhone && cleanPhone.length === 10) {
        orConditions.push(`homeowner_phone.eq.${cleanPhone}`);
      }
      if (storedIds.length > 0) {
        orConditions.push(`id.in.(${storedIds.join(",")})`);
      }

      if (orConditions.length === 0) {
        return [];
      }

      const { data, error } = await supabase
        .from("job_posts")
        .select("*")
        .or(orConditions.join(","))
        .neq("status", "cancelled")
        .neq("status", "removed")
        .order("created_at", { ascending: false });

      if (error) {
        console.warn("Error fetching my posted projects:", error);
        return [];
      }

      if (data && data.length > 0) {
        data.forEach((p: any) => {
          if (p.id) addStoredPostedJobId(p.id);
        });
      }

      return data || [];
    },
  });

  // Edit Project States & Handlers
  const [editingProject, setEditingProject] = useState<any | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editProjectType, setEditProjectType] = useState("house-construction");
  const [editTrade, setEditTrade] = useState("");
  const [editSelectedServices, setEditSelectedServices] = useState<string[]>([]);
  // Address & Location
  const [editFullAddress, setEditFullAddress] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editState, setEditState] = useState("");
  const [editPincode, setEditPincode] = useState("");
  const [isResolvingEditPincode, setIsResolvingEditPincode] = useState(false);
  // Specifications
  const [editPropertyType, setEditPropertyType] = useState("");
  const [editTotalArea, setEditTotalArea] = useState("");
  const [editAreaUnit, setEditAreaUnit] = useState("Sq Ft");
  const [editFloors, setEditFloors] = useState("");
  const [editBedrooms, setEditBedrooms] = useState("");
  const [editBathrooms, setEditBathrooms] = useState("");
  const [editStartDate, setEditStartDate] = useState("");
  const [editCompletionDate, setEditCompletionDate] = useState("");
  const [editBudget, setEditBudget] = useState("");
  const [editUrgency, setEditUrgency] = useState("");
  const [editDescription, setEditDescription] = useState("");
  // Images
  const [editImages, setEditImages] = useState<string[]>([]);
  const [isUploadingEditImages, setIsUploadingEditImages] = useState(false);
  const editFileInputRef = useRef<HTMLInputElement>(null);
  // Contact & Visibility Controls
  const [editContactName, setEditContactName] = useState("");
  const [editContactPhone, setEditContactPhone] = useState("");
  const [editContactEmail, setEditContactEmail] = useState("");
  const [editAllowPhoneCalls, setEditAllowPhoneCalls] = useState(true);
  const [editShowEmail, setEditShowEmail] = useState(true);
  // Status & Visibility
  const [editStatus, setEditStatus] = useState("open");
  const [editVisibility, setEditVisibility] = useState<"public" | "private">("public");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Remove / Delete States & Handlers
  const [confirmDeleteProject, setConfirmDeleteProject] = useState<any | null>(null);
  const [isDeletingProjectId, setIsDeletingProjectId] = useState<string | null>(null);

  // Contractor Responses Modal State
  const [responsesProject, setResponsesProject] = useState<any | null>(null);

  const openEditModal = (project: any) => {
    const parsed = parseJobBrief(project);
    const meta = parsed.rawMeta || {};

    setEditingProject(project);
    setEditTitle(project.title || "");
    setEditProjectType(meta.projectType || "house-construction");

    // Services
    const initialServices = meta.selectedServices && meta.selectedServices.length > 0
      ? meta.selectedServices
      : (project.trade_needed ? project.trade_needed.split(",").map((s: string) => s.trim()).filter(Boolean) : []);
    setEditSelectedServices(initialServices);
    setEditTrade(project.trade_needed || initialServices.join(", ") || "");

    // Address & Location
    setEditFullAddress(meta.fullAddress || "");
    setEditCity(project.city || meta.city || "");
    setEditState(meta.state || "");
    setEditPincode(meta.pincode || "");

    // Specifications
    setEditPropertyType(meta.propertyType || parsed.propertyType || "");
    setEditTotalArea(meta.totalArea || "");
    setEditAreaUnit(meta.areaUnit || "Sq Ft");
    setEditFloors(meta.floors || "");
    setEditBedrooms(meta.bedrooms || "");
    setEditBathrooms(meta.bathrooms || "");
    setEditStartDate(meta.startDate || "");
    setEditCompletionDate(meta.completionDate || "");
    setEditBudget(project.budget_range || meta.budgetRange || "");
    setEditUrgency(project.urgency || (meta.startDate ? `Start: ${meta.startDate}` : ""));

    // Description (clean, without metadata comment or bullet specs)
    setEditDescription(parsed.cleanDescription || "");

    // Images
    const projectImages = parsed.images || meta.images || [];
    setEditImages([...projectImages]);

    // Contact details & visibility toggles
    setEditContactName(project.homeowner_name || meta.contactName || user?.user_metadata?.full_name || "");
    const rawPhone = project.homeowner_phone || meta.contactPhone || (user?.user_metadata?.phone || "").replace(/\D/g, "").slice(-10);
    setEditContactPhone(rawPhone || "");
    // If homeowner_phone was stored and non-empty, phone calls were enabled
    setEditAllowPhoneCalls(Boolean(project.homeowner_phone && project.homeowner_phone.trim() !== ""));

    const emailVal = meta.contactEmail || project.contact_email || user?.email || "";
    setEditContactEmail(emailVal);
    // If contactEmail was in meta or non-empty, email was shown
    setEditShowEmail(Boolean(meta.contactEmail && meta.contactEmail.trim() !== ""));

    setEditStatus(project.status || "open");
    setEditVisibility(getProjectVisibility(project));
  };

  const handleEditPincodeChange = async (val: string) => {
    const cleanPin = val.replace(/\D/g, "").slice(0, 6);
    setEditPincode(cleanPin);

    if (cleanPin.length === 6) {
      setIsResolvingEditPincode(true);
      try {
        const result = await lookupPincode(cleanPin);
        if (result.success) {
          if (result.city && !editCity) setEditCity(result.city);
          if (result.state) setEditState(result.state);
        }
      } catch (e) {
        // silent
      } finally {
        setIsResolvingEditPincode(false);
      }
    }
  };

  const handleEditFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setIsUploadingEditImages(true);
    try {
      const newUrls: string[] = [];
      for (const f of files) {
        if (!f.type.startsWith("image/")) continue;
        let resolvedUrl: string | null = null;
        try {
          const cleanName = f.name.replace(/[^a-zA-Z0-9.-]/g, "_");
          const storagePath = `briefs/${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${cleanName}`;
          const { data: uploadData, error: uploadErr } = await supabase.storage
            .from("contractor-uploads")
            .upload(storagePath, f, { upsert: true });

          if (!uploadErr && uploadData?.path) {
            const { data: urlData } = supabase.storage
              .from("contractor-uploads")
              .getPublicUrl(uploadData.path);
            if (urlData?.publicUrl) {
              resolvedUrl = urlData.publicUrl;
            }
          }
        } catch (storageErr) {
          console.warn("Storage upload error in edit:", storageErr);
        }

        // Fallback base64
        if (!resolvedUrl) {
          try {
            resolvedUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.onerror = reject;
              reader.readAsDataURL(f);
            });
          } catch (e) {
            console.warn("Base64 conversion failed:", e);
          }
        }

        if (resolvedUrl) {
          newUrls.push(resolvedUrl);
        }
      }

      if (newUrls.length > 0) {
        setEditImages((prev) => [...prev, ...newUrls].slice(0, 10));
        toast.success(`${newUrls.length} image(s) attached`);
      }
    } catch (err) {
      toast.error("Failed to upload image.");
    } finally {
      setIsUploadingEditImages(false);
      if (editFileInputRef.current) editFileInputRef.current.value = "";
    }
  };

  const removeEditImage = (indexToRemove: number) => {
    setEditImages((prev) => prev.filter((_, idx) => idx !== indexToRemove));
    toast.success("Image removed from project");
  };

  const toggleEditService = (service: string) => {
    setEditSelectedServices((prev) =>
      prev.includes(service) ? prev.filter((s) => s !== service) : [...prev, service]
    );
  };

  const handleSaveEdit = async () => {
    if (!editingProject) return;
    if (!editTitle.trim()) {
      toast.error("Project title cannot be empty.");
      return;
    }
    if (!editCity.trim()) {
      toast.error("City is required.");
      return;
    }

    if (editStartDate && editCompletionDate) {
      if (new Date(editStartDate).getTime() >= new Date(editCompletionDate).getTime()) {
        toast.error("Target completion date must be after start date.");
        return;
      }
    }

    setIsSavingEdit(true);
    try {
      const cleanPhone = editContactPhone.replace(/\D/g, "").slice(-10);

      const richDescription = formatProjectBriefDescription({
        description: editDescription.trim(),
        projectType: editProjectType || undefined,
        propertyType: editPropertyType || undefined,
        totalArea: editTotalArea || undefined,
        areaUnit: editAreaUnit || "Sq Ft",
        floors: editFloors || undefined,
        bedrooms: editBedrooms || undefined,
        bathrooms: editBathrooms || undefined,
        startDate: editStartDate || undefined,
        completionDate: editCompletionDate || undefined,
        fullAddress: editFullAddress || undefined,
        city: toTitleCase(editCity.trim()),
        state: editState || undefined,
        pincode: editPincode || undefined,
        budgetRange: editBudget.trim() || undefined,
        contactEmail: editShowEmail ? (editContactEmail.trim() || undefined) : undefined,
        selectedServices: editSelectedServices.length > 0 ? editSelectedServices : (editTrade ? [editTrade] : undefined),
        images: editImages.length > 0 ? editImages : undefined,
        visibility: editVisibility,
      });

      const updatedData: any = {
        title: toSentenceCase(editTitle.trim()),
        trade_needed: editSelectedServices.length > 0 ? editSelectedServices.join(", ") : (editTrade.trim() || editProjectType || "Builder"),
        city: toTitleCase(editCity.trim()),
        budget_range: editBudget.trim() || undefined,
        urgency: editStartDate ? `Start: ${editStartDate}` : (editUrgency.trim() || "Flexible"),
        description: richDescription,
        status: editStatus,
        visibility: editVisibility,
        homeowner_name: toTitleCase(editContactName.trim()) || editingProject.homeowner_name || "Homeowner",
        homeowner_phone: editAllowPhoneCalls ? cleanPhone : "",
        updated_at: getNowIST(),
      };

      let { error } = await supabase
        .from("job_posts")
        .update(updatedData)
        .eq("id", editingProject.id);

      if (error && error.message?.includes("visibility")) {
        const { visibility: _v, ...fallbackData } = updatedData;
        const res = await supabase.from("job_posts").update(fallbackData).eq("id", editingProject.id);
        error = res.error;
      }

      if (error) throw error;

      try {
        localStorage.setItem(`screww_project_visibility_${editingProject.id}`, editVisibility);
      } catch {}

      // Invalidate queries so that both homeowner list and contractor Browse Open Projects are refreshed immediately!
      await queryClient.invalidateQueries({ queryKey: ["all-job-posts"] });
      await queryClient.invalidateQueries({ queryKey: ["my-posted-projects"] });

      // 1. Notify the homeowner that their project was edited and updated live
      let effectiveUserId: string | null = null;
      if (user?.id && isValidUUID(user.id)) {
        effectiveUserId = user.id;
      } else if (editingProject.homeowner_id && isValidUUID(editingProject.homeowner_id)) {
        effectiveUserId = editingProject.homeowner_id;
      }

      if (effectiveUserId) {
        createNotification({
          userId: effectiveUserId,
          type: "general",
          title: "Project Edited Successfully",
          message: `Your project "${editTitle.trim()}" has been successfully updated. All latest specifications are now live on Screww.`,
          link: "/projects?tab=my-projects",
          data: {
            jobId: editingProject.id,
            projectTitle: editTitle.trim(),
            action: "project_edited",
            target_user_id: effectiveUserId,
          },
        }).catch(console.warn);
      }

      // 2. Alert interested contractors that the project specifications were updated
      try {
        const notifiedContractorIds = new Set<string>();

        // 2a. Check contractors who expressed interest in this job
        try {
          const { data: jobInterests } = await supabase
            .from("job_interests")
            .select("contractor_id")
            .eq("job_id", editingProject.id);

          if (jobInterests && jobInterests.length > 0) {
            for (const item of jobInterests) {
              const contrUserId = item.contractor_id;
              if (contrUserId && contrUserId !== effectiveUserId && !notifiedContractorIds.has(contrUserId)) {
                notifiedContractorIds.add(contrUserId);
                createNotification({
                  userId: contrUserId,
                  type: "general",
                  title: `Project Specifications Updated: "${editTitle.trim()}"`,
                  message: `The homeowner has updated requirements for "${editTitle.trim()}". Review the latest specifications.`,
                  link: "/projects?tab=browse",
                  data: {
                    jobId: editingProject.id,
                    projectTitle: editTitle.trim(),
                    action: "project_specs_updated",
                    target_user_id: contrUserId,
                  },
                }).catch(console.warn);
              }
            }
          }
        } catch (jobErr) {
          console.warn("Could not alert contractors from job_interests:", jobErr);
        }

        // 2b. Also query notifications for any contractor interactions with this project
        try {
          const { data: interestedNotifs } = await (supabase as any)
            .from("notifications")
            .select("user_id, data")
            .or(`data->>jobId.eq.${editingProject.id},data->>job_id.eq.${editingProject.id}`);

          if (interestedNotifs && Array.isArray(interestedNotifs) && interestedNotifs.length > 0) {
            for (const item of interestedNotifs) {
              const contrUserId = item?.user_id;
              if (contrUserId && contrUserId !== effectiveUserId && !notifiedContractorIds.has(contrUserId)) {
                notifiedContractorIds.add(contrUserId);
                createNotification({
                  userId: contrUserId,
                  type: "general",
                  title: `Project Specifications Updated: "${editTitle.trim()}"`,
                  message: `The homeowner has updated requirements for "${editTitle.trim()}". Review the latest specifications.`,
                  link: "/projects?tab=browse",
                  data: {
                    jobId: editingProject.id,
                    projectTitle: editTitle.trim(),
                    action: "project_specs_updated",
                    target_user_id: contrUserId,
                  },
                }).catch(console.warn);
              }
            }
          }
        } catch (notifErr) {
          console.warn("Could not query notifications for update alerts:", notifErr);
        }
      } catch (contrAlertErr) {
        console.warn("Could not alert interested contractors of project update:", contrAlertErr);
      }

      toast.success("Project edited successfully! Your updated specifications are now live on Screww.");
      setEditingProject(null);
    } catch (err: any) {
      console.error("Error updating project:", err);
      toast.error(err.message || "Failed to update project.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteProject) return;
    const jobId = confirmDeleteProject.id;
    setIsDeletingProjectId(jobId);

    try {
      // 1. Try deleting from Supabase
      const { error: delError } = await supabase.from("job_posts").delete().eq("id", jobId);
      if (delError) {
        // Fallback: update status to "cancelled" so it immediately disappears from open jobs query (.eq("status", "open"))
        const { error: updateError } = await supabase.from("job_posts").update({ status: "cancelled" }).eq("id", jobId);
        if (updateError) throw updateError;
      }

      // 2. Remove from local storage
      removeStoredPostedJobId(jobId);

      // 3. Invalidate queries
      await queryClient.invalidateQueries({ queryKey: ["all-job-posts"] });
      await queryClient.invalidateQueries({ queryKey: ["my-posted-projects"] });

      toast.success("Project removed successfully! Removed from Browse Open Projects.");
    } catch (err: any) {
      console.error("Error deleting project:", err);
      toast.error(err.message || "Failed to remove project.");
    } finally {
      setIsDeletingProjectId(null);
      setConfirmDeleteProject(null);
    }
  };

  // Quick 1-click toggle for homeowner to switch between Public and Private
  const toggleProjectVisibility = async (project: any) => {
    const currentVis = getProjectVisibility(project);
    const nextVis: "public" | "private" = currentVis === "public" ? "private" : "public";

    try {
      try {
        localStorage.setItem(`screww_project_visibility_${project.id}`, nextVis);
      } catch {}

      const parsed = parseJobBrief(project);
      const updatedDesc = formatProjectBriefDescription({
        description: parsed.cleanDescription || project.description || "",
        projectType: parsed.rawMeta?.projectType || undefined,
        propertyType: parsed.propertyType || undefined,
        totalArea: parsed.rawMeta?.totalArea || undefined,
        areaUnit: parsed.rawMeta?.areaUnit || undefined,
        floors: parsed.rawMeta?.floors || undefined,
        bedrooms: parsed.rawMeta?.bedrooms || undefined,
        bathrooms: parsed.rawMeta?.bathrooms || undefined,
        startDate: parsed.rawMeta?.startDate || undefined,
        completionDate: parsed.rawMeta?.completionDate || undefined,
        fullAddress: parsed.rawMeta?.fullAddress || undefined,
        city: project.city || parsed.rawMeta?.city || undefined,
        state: parsed.rawMeta?.state || undefined,
        pincode: parsed.rawMeta?.pincode || undefined,
        budgetRange: project.budget_range || undefined,
        contactEmail: parsed.contactEmail || undefined,
        selectedServices: parsed.services || undefined,
        images: parsed.images || undefined,
        visibility: nextVis,
      });

      const updatePayload: any = {
        description: updatedDesc,
        visibility: nextVis,
        updated_at: getNowIST(),
      };

      let { error } = await supabase.from("job_posts").update(updatePayload).eq("id", project.id);
      if (error && error.message?.includes("visibility")) {
        delete updatePayload.visibility;
        const res = await supabase.from("job_posts").update(updatePayload).eq("id", project.id);
        error = res.error;
      }
      if (error) throw error;

      await queryClient.invalidateQueries({ queryKey: ["my-posted-projects"] });
      await queryClient.invalidateQueries({ queryKey: ["all-job-posts"] });

      toast.success(
        nextVis === "public"
          ? "Project is now Public! Verified contractors can view and submit quotes on Browse Projects."
          : "Project is now Private! It is hidden from Browse Projects and only shared on direct quote requests."
      );
    } catch (err: any) {
      console.warn("Could not toggle visibility:", err);
      toast.error("Failed to update project visibility: " + (err.message || "Unknown error"));
    }
  };

  // Fetch open projects for browsing
  const { data: allProjects, isLoading: isLoadingAll } = useQuery({
    queryKey: ["all-job-posts"],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("job_posts")
        .select("*")
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(60);
      if (error) throw error;
      return data || [];
    },
  });

  // Distinct cities from open public projects for city filter & sorting (strictly Bengaluru, Delhi, Hyderabad)
  const availableCities = useMemo(() => {
    return ["Bengaluru", "Delhi", "Hyderabad"];
  }, []);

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

      // Upload any attached images to Supabase storage with client-side compression & automatic fallback
      const uploadedImageUrls: string[] = [];
      if (uploadedFiles.length > 0) {
        for (const item of uploadedFiles) {
          let resolvedUrl: string | null = null;
          if (item.file) {
            let fileToUpload: File | Blob = item.file;
            let compressedBase64 = "";

            // Client-side image compression to prevent heavy payload & database bloat
            if (item.isImage && item.file.type.startsWith("image/")) {
              try {
                compressedBase64 = await compressImage(item.file, 1200, 800, 0.76);
                if (compressedBase64) {
                  const blobRes = await fetch(compressedBase64);
                  fileToUpload = await blobRes.blob();
                }
              } catch (compErr) {
                console.warn("Client image compression fallback:", compErr);
              }
            }

            try {
              const cleanName = item.name.replace(/[^a-zA-Z0-9.-]/g, "_");
              const storagePath = `briefs/${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${cleanName}`;

              const { data: uploadData, error: uploadErr } = await supabase.storage
                .from("contractor-uploads")
                .upload(storagePath, fileToUpload, { upsert: true });

              if (!uploadErr && uploadData?.path) {
                const { data: urlData } = supabase.storage
                  .from("contractor-uploads")
                  .getPublicUrl(uploadData.path);
                if (urlData?.publicUrl) {
                  resolvedUrl = urlData.publicUrl;
                }
              }
            } catch (storageErr) {
              console.warn("Storage upload error, using inline fallback:", storageErr);
            }

            // Fallback: use compressed base64 DataURL so it is 100% guaranteed to be preserved and lightweight
            if (!resolvedUrl && item.isImage) {
              if (compressedBase64) {
                resolvedUrl = compressedBase64;
              } else {
                try {
                  resolvedUrl = await new Promise<string>((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result as string);
                    reader.onerror = reject;
                    reader.readAsDataURL(item.file);
                  });
                } catch (e) {
                  console.warn("Base64 conversion failed:", e);
                }
              }
            }
          }

          if (resolvedUrl) {
            uploadedImageUrls.push(resolvedUrl);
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
        city: toTitleCase(city.trim()) || undefined,
        state: state || undefined,
        pincode: pincode || undefined,
        budgetRange: budgetRange || undefined,
        contactEmail: contactEmail || undefined,
        selectedServices: selectedServices.length > 0 ? selectedServices : undefined,
        images: uploadedImageUrls.length > 0 ? uploadedImageUrls : undefined,
        visibility: projectVisibility,
      });

      const newPost: any = {
        title: toSentenceCase(projectTitle.trim()),
        description: richDescription,
        trade_needed: selectedServices.length > 0 ? selectedServices.join(", ") : (projectType || "Builder"),
        city: toTitleCase(city.trim()),
        budget_range: budgetRange,
        urgency: startDate ? `Start: ${startDate}` : "Flexible",
        post_type: "contractor",
        visibility: projectVisibility,
        homeowner_name: toTitleCase(contactName.trim()) || activeUser?.user_metadata?.full_name || "Homeowner",
        homeowner_phone: allowPhoneCalls ? (contactPhone || "") : "",
        homeowner_id: effectiveUserId,
        status: "open",
      };

      let insertRes = await supabase.from("job_posts").insert([newPost]).select().single();
      if (insertRes.error && insertRes.error.message?.includes("visibility")) {
        const { visibility: _v, ...fallbackPost } = newPost;
        insertRes = await supabase.from("job_posts").insert([fallbackPost]).select().single();
      }
      const { data, error } = insertRes;

      if (error) {
        if (error.message?.includes("violates row-level security policy")) {
          throw new Error("Permission error (RLS): Please run the updated SQL in fix_rls_security.sql in your Supabase SQL Editor to allow posting projects.");
        }
        throw error;
      }

      if (data?.id) {
        addStoredPostedJobId(data.id);
        try {
          localStorage.setItem(`screww_project_visibility_${data.id}`, projectVisibility);
        } catch {}
      }

      // 1. Notify the homeowner that their project is posted
      if (effectiveUserId) {
        createNotification({
          userId: effectiveUserId,
          type: "general",
          title: "Project Posted Successfully",
          message: projectVisibility === "private"
            ? `Your project "${newPost.title}" has been saved privately. You can share this project directly when requesting quotes from contractors.`
            : `Your project "${newPost.title}" is now live on Screww. Local verified contractors have been alerted to review your specifications and submit quotes.`,
          link: "/projects?tab=my-projects",
          data: {
            jobId: data?.id,
            projectTitle: newPost.title,
            visibility: projectVisibility,
            target_user_id: effectiveUserId,
          },
        }).catch(console.warn);
      }

      // 2. Notify matching trade contractors only if project is Public
      if (projectVisibility === "public") {
        try {
          const { data: matchedContractors } = await supabase
            .from("contractor_profiles")
            .select("id, user_id, category, areas_served")
            .limit(25);

          if (matchedContractors && matchedContractors.length > 0) {
            const targetTrades = (newPost.trade_needed || "").toLowerCase();
            const targetCity = (city || "").toLowerCase();

            for (const contr of matchedContractors) {
              const cUserId = contr.user_id;
              if (cUserId && cUserId !== effectiveUserId) {
                const matchesTrade = !contr.category || targetTrades.includes(contr.category.toLowerCase());
                const matchesCity = !targetCity || !contr.areas_served || (Array.isArray(contr.areas_served) && contr.areas_served.some((a: string) => a.toLowerCase().includes(targetCity)));

                if (matchesTrade || matchesCity) {
                  createNotification({
                    userId: cUserId,
                    type: "new_request",
                    title: `New Project Arrived: "${newPost.title}"`,
                    message: `A new ${newPost.trade_needed || "construction"} project has arrived in ${city || "your area"}. View details to review the requirements and express interest.`,
                    link: "/projects?tab=browse",
                    data: {
                      jobId: data?.id,
                      projectTitle: newPost.title,
                      trade: newPost.trade_needed,
                      city: newPost.city,
                      target_user_id: cUserId,
                    },
                  }).catch(console.warn);
                }
              }
            }
          }
        } catch (contrNotifErr) {
          console.warn("Could not notify matching contractors:", contrNotifErr);
        }
      }

      queryClient.invalidateQueries({ queryKey: ["all-job-posts"] });
      queryClient.invalidateQueries({ queryKey: ["my-posted-projects"] });
      setPostedProjectSummary(data || newPost);
      setIsSuccess(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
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
      const cleanPhone = (contactPhone || "").replace(/\D/g, "");
      if (cleanPhone.length === 10 && !isOtpVerified && !showOtpInput) {
        handleSendPhoneOtp();
      }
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
      try {
        localStorage.setItem(`screww_interests_set_${user.id}`, JSON.stringify(Array.from(newSet)));
        const rawStored = localStorage.getItem(`screww_contractor_interests_details_${user.id}`);
        if (rawStored) {
          const list = JSON.parse(rawStored);
          const filtered = list.filter((item: any) => item.job_id !== jobId);
          localStorage.setItem(`screww_contractor_interests_details_${user.id}`, JSON.stringify(filtered));
        }
        // Remove from local cache for instant sync
        try {
          const key = `screww_job_interests_${jobId}`;
          const existing = JSON.parse(localStorage.getItem(key) || "[]");
          const filtered = existing.filter((e: any) => e.contractor_id !== user.id);
          localStorage.setItem(key, JSON.stringify(filtered));
        } catch (e) {}

        await supabase
          .from("job_interests")
          .delete()
          .eq("job_id", jobId)
          .eq("contractor_id", user.id);
        toast.info("Interest withdrawn.");
        queryClient.invalidateQueries({ queryKey: ["contractor_interests", user.id] });
        queryClient.invalidateQueries({ queryKey: ["my-posted-projects"] });
        queryClient.invalidateQueries({ queryKey: ["all-job-posts"] });
      } catch (e) {
        console.warn("Error deleting interest:", e);
      }
    } else {
      newSet.add(jobId);
      setMyInterests(newSet);
      try {
        localStorage.setItem(`screww_interests_set_${user.id}`, JSON.stringify(Array.from(newSet)));
        if (targetJob) {
          try {
            const rawStored = localStorage.getItem(`screww_contractor_interests_details_${user.id}`);
            const list = rawStored ? JSON.parse(rawStored) : [];
            const existingIdx = list.findIndex((item: any) => item.job_id === jobId);
            const entry = {
              id: `int_${jobId}`,
              job_id: jobId,
              created_at: getNowIST(),
              job: targetJob,
            };
            if (existingIdx >= 0) {
              list[existingIdx] = entry;
            } else {
              list.unshift(entry);
            }
            localStorage.setItem(`screww_contractor_interests_details_${user.id}`, JSON.stringify(list));
          } catch (e) {}
        }

        const { error } = await supabase
          .from("job_interests")
          .insert({ job_id: jobId, contractor_id: user.id });

        // Dispatch notification strictly to the homeowner who posted this project
        let resolvedHomeownerId = targetJob?.homeowner_id;
        const contractorName = user.user_metadata?.business_name || user.user_metadata?.full_name || "A Contractor";
        
        if (!resolvedHomeownerId) {
          try {
            const { data: dbJob } = await supabase
              .from("job_posts")
              .select("homeowner_id")
              .eq("id", jobId)
              .maybeSingle();
            if (dbJob) {
              resolvedHomeownerId = dbJob.homeowner_id;
            }
          } catch (e) {}
        }

        if (resolvedHomeownerId) {
          createNotification({
            userId: resolvedHomeownerId,
            type: "job_interest",
            title: "New Contractor Interested in Your Project",
            message: `${contractorName} expressed interest in your project '${targetJob?.title || "your project"}'. Check their profile and quote!`,
            link: "/projects?tab=my-projects",
            data: { jobId: targetJob?.id || jobId, contractorId: user.id, contractorName }
          });
        }

        // Cache locally under job interests for immediate homeowner visibility
        try {
          const key = `screww_job_interests_${jobId}`;
          const existing = JSON.parse(localStorage.getItem(key) || "[]");
          const entry = {
            id: `int_${Date.now()}`,
            job_id: jobId,
            contractor_id: user.id,
            contractor_name: user.user_metadata?.business_name || user.user_metadata?.full_name || "A Contractor",
            created_at: getNowIST(),
          };
          const filtered = existing.filter((e: any) => e.contractor_id !== user.id);
          filtered.unshift(entry);
          localStorage.setItem(key, JSON.stringify(filtered));
        } catch (e) {}

        try {
          window.dispatchEvent(new CustomEvent("screww:notification_updated"));
        } catch (e) {}

        if (error) {
          console.warn("Error inserting interest in DB:", error);
        }
        toast.success("Interest submitted! Track live status anytime in your Dashboard Analytics.", {
          action: {
            label: "View Status",
            onClick: () => navigate("/contractor-dashboard?tab=metrics"),
          },
        });
        queryClient.invalidateQueries({ queryKey: ["contractor_interests", user.id] });
        queryClient.invalidateQueries({ queryKey: ["my-posted-projects"] });
        queryClient.invalidateQueries({ queryKey: ["all-job-posts"] });
      } catch (e) {
        console.warn("Error expressing interest:", e);
      }
    }
  };

  const filteredJobs = useMemo(() => {
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    const oneWeekMs = 7 * oneDayMs;
    const oneMonthMs = 30 * oneDayMs;

    return (allProjects || [])
      .filter((job) => {
        // Exclude private projects from Browse Open Projects
        if (getProjectVisibility(job) === "private") {
          return false;
        }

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
          (job.city && job.city.toLowerCase().includes(filterSearch.toLowerCase())) ||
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

        if (filterDateSort === "location-asc" || filterDateSort === "location") {
          const cityA = (a.city || "").trim();
          const cityB = (b.city || "").trim();
          if (!cityA && !cityB) return timeB - timeA;
          if (!cityA) return 1;
          if (!cityB) return -1;
          const comp = cityA.localeCompare(cityB);
          return comp !== 0 ? comp : timeB - timeA;
        }

        if (filterDateSort === "location-desc") {
          const cityA = (a.city || "").trim();
          const cityB = (b.city || "").trim();
          if (!cityA && !cityB) return timeB - timeA;
          if (!cityA) return 1;
          if (!cityB) return -1;
          const comp = cityB.localeCompare(cityA);
          return comp !== 0 ? comp : timeB - timeA;
        }

        if (filterDateSort === "my-location") {
          const isNear = (j: any) => {
            const jCity = (j.city || "").toLowerCase().trim();
            if (!jCity) return false;
            if (contractorCity && jCity.includes(contractorCity.toLowerCase())) return true;
            return contractorAreas.some((ar: string) => jCity.includes(ar.toLowerCase().trim()));
          };
          const nearA = isNear(a);
          const nearB = isNear(b);
          if (nearA && !nearB) return -1;
          if (!nearA && nearB) return 1;
          return timeB - timeA;
        }

        // Default: latest / newest first (for "latest", "today", "1week", "1month")
        return timeB - timeA;
      });
  }, [allProjects, filterTrade, filterCity, filterSearch, filterDateSort, contractorCity, contractorAreas]);

  const totalPages = Math.ceil(filteredJobs.length / PROJECTS_PER_PAGE) || 1;

  const paginatedJobs = useMemo(() => {
    const start = (currentPage - 1) * PROJECTS_PER_PAGE;
    return filteredJobs.slice(start, start + PROJECTS_PER_PAGE);
  }, [filteredJobs, currentPage]);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    if (browseListTopRef.current) {
      browseListTopRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      window.scrollTo({ top: 350, behavior: "smooth" });
    }
  };

  useEffect(() => {
    if (totalPages > 0 && currentPage > totalPages) {
      setCurrentPage(1);
    }
  }, [totalPages, currentPage]);

  if (loading) {
    return (
      <Layout>
        <div className="min-h-[60vh] flex flex-col items-center justify-center p-6">
          <Loading message="Loading projects..." />
        </div>
      </Layout>
    );
  }

  if (!user && activeTab === "my-projects") {
    return (
      <Layout>
        <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">
          <div className="max-w-md w-full bg-white border border-neutral-200 rounded-2xl p-8 text-center shadow-lg">
            <div className="w-16 h-16 bg-neutral-100 rounded-2xl flex items-center justify-center mx-auto mb-5 border border-neutral-200 shadow-xs">
              <Lock className="w-8 h-8 text-neutral-800" />
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-neutral-900 mb-2">
              Sign in to View Your Projects
            </h2>
            <p className="text-sm text-neutral-600 mb-6 leading-relaxed">
              Track your submitted projects, manage contractor proposals, and review quotes by signing into your SCREWW account.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button
                onClick={() =>
                  openAuthModal({
                    initialMode: "signup",
                    title: "Sign in to View Your Projects",
                    description: "Sign in or create an account to post construction projects, track ongoing requests, and view contractor bids.",
                    roleHint: "homeowner",
                    onSuccess: () => {
                      queryClient.invalidateQueries({ queryKey: ["all-job-posts"] });
                      queryClient.invalidateQueries({ queryKey: ["my-posted-projects"] });
                    },
                  })
                }
                className="bg-black hover:bg-neutral-800 text-white font-semibold py-2.5 px-6 rounded-xl shadow-xs cursor-pointer"
              >
                Sign In / Join SCREWW
              </Button>
              <Button
                variant="outline"
                onClick={() => setActiveTab("browse")}
                className="border-neutral-300 text-neutral-700 hover:bg-neutral-50 rounded-xl cursor-pointer"
              >
                Browse Projects
              </Button>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      {/* ── Hero Banner (Reference: 18.png) ── */}
      <section
        className="relative overflow-hidden py-6 sm:py-10 md:py-12 text-white shrink-0"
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
            <h1 className="font-display text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-white mb-2 break-words">
              {isContractor || activeTab === "browse"
                ? "Browse Open Projects"
                : isSuccess
                ? "Project Posted Successfully!"
                : activeTab === "post"
                ? "Post a Project"
                : activeTab === "my-projects"
                ? "Posted Projects"
                : "Post & Manage Projects"}
            </h1>

            {isContractor || activeTab === "browse" ? (
              <p className="hidden md:block text-sm md:text-base text-white/85 max-w-2xl mb-6">
                Explore verified construction and renovation projects looking for professionals.
              </p>
            ) : isSuccess ? (
              <p className="hidden md:block text-sm md:text-base text-white/85 max-w-2xl mb-6">
                Thank you for posting your project. Contractors will review your requirements and send you their quotes soon.
              </p>
            ) : activeTab === "post" ? (
              <p className="hidden md:block text-sm md:text-base text-white/85 max-w-2xl mb-6">
                Fill in your project details to get quotes and proposals from verified contractors.
              </p>
            ) : activeTab === "my-projects" ? (
              <p className="hidden md:block text-sm md:text-base text-white/85 max-w-2xl mb-6">
                Track and manage your submitted projects and review contractor expressions of interest.
              </p>
            ) : (
              <p className="hidden md:block text-sm md:text-base text-white/85 max-w-2xl mb-6">
                Choose an option below to get started.
              </p>
            )}
          </motion.div>
        </div>
      </section>

      {/* ── Main Body ── */}
      <div className="bg-white dark:bg-[#121212] flex-1 flex flex-col py-4 sm:py-6 w-full">
        <div className="container flex-1 flex flex-col w-full">
          {/* Top Homeowner Navigation: Two Distinct Boxes Beside Each Other (Shown only on the initial selection screen) */}
          {!isContractor && !isSuccess && activeTab === null && (
            <div
              className="max-w-2xl sm:max-w-3xl mx-auto w-full flex-1 flex flex-col justify-center py-4 sm:py-8 select-none"
              onTouchMove={(e) => {
                if (e.touches.length === 0) return;
                const touch = e.touches[0];
                const target = document.elementFromPoint(touch.clientX, touch.clientY);
                const cardElem = target?.closest("[data-card-id]");
                const cardId = cardElem?.getAttribute("data-card-id") as "post" | "my-projects" | null;
                if (cardId && cardId !== indicatedCard) {
                  setIndicatedCard(cardId);
                }
              }}
              onTouchEnd={() => {
                setTimeout(() => setIndicatedCard(null), 300);
              }}
              onTouchCancel={() => setIndicatedCard(null)}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6 items-stretch">
                {/* Box 1: Post a Project */}
                <button
                  type="button"
                  data-card-id="post"
                  onTouchStart={() => setIndicatedCard("post")}
                  onMouseEnter={() => setIndicatedCard("post")}
                  onMouseLeave={() => setIndicatedCard(null)}
                  onClick={() => {
                    if (!user) {
                      openAuthModal({
                        title: "Sign in to Post a Project",
                        initialMode: "signup",
                        roleHint: "homeowner",
                        onSuccess: () => {
                          setActiveTab("post");
                          setIsSuccess(false);
                          setSearchParams({ tab: "post" });
                        },
                      });
                      return;
                    }
                    setActiveTab("post");
                    setIsSuccess(false);
                    setSearchParams({ tab: "post" });
                  }}
                  className={`w-full h-full flex flex-col items-center justify-between text-center p-6 sm:p-8 rounded-2xl sm:rounded-3xl border transition-all duration-300 group cursor-pointer ${
                    indicatedCard === "post"
                      ? "bg-neutral-950 text-white border-neutral-900 shadow-xl scale-[1.015]"
                      : "bg-white dark:bg-[#161618] text-gray-900 dark:text-white border-gray-200/90 dark:border-[#27272a] shadow-xs hover:border-black/60 dark:hover:border-white/40 hover:shadow-lg"
                  }`}
                >
                  {/* Symbol: Document with text lines and plus badge */}
                  <div
                    className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border flex items-center justify-center transition-all duration-300 shadow-2xs mb-4 sm:mb-5 ${
                      indicatedCard === "post"
                        ? "bg-neutral-900 border-neutral-700 text-white scale-105"
                        : "bg-gray-50 dark:bg-[#1c1c1f] border-gray-200/90 dark:border-[#27272a] text-gray-900 dark:text-white group-hover:bg-neutral-900 group-hover:text-white group-hover:border-neutral-900 group-hover:scale-105"
                    }`}
                  >
                    <svg
                      className="w-8 h-8 sm:w-10 sm:h-10 transition-colors"
                      viewBox="0 0 48 48"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="9" y="6" width="22" height="34" rx="4" />
                      <path d="M15 15h10" />
                      <path d="M15 21h10" />
                      <path d="M15 27h6" />
                      <circle
                        cx="34"
                        cy="34"
                        r="7.5"
                        className={`transition-colors ${
                          indicatedCard === "post"
                            ? "fill-neutral-900 stroke-white"
                            : "fill-white group-hover:fill-neutral-900 stroke-current"
                        }`}
                      />
                      <circle cx="34" cy="34" r="7.5" />
                      <path d="M34 30.5v7" />
                      <path d="M30.5 34h7" />
                    </svg>
                  </div>

                  {/* Title & Description */}
                  <h3
                    className={`font-display font-bold text-lg sm:text-xl mb-1.5 transition-colors ${
                      indicatedCard === "post" ? "text-white" : "text-gray-900 group-hover:text-black"
                    }`}
                  >
                    Post a Project
                  </h3>
                  <p
                    className={`text-xs sm:text-sm leading-relaxed max-w-[240px] mb-6 flex-1 transition-colors ${
                      indicatedCard === "post" ? "text-neutral-300" : "text-gray-500"
                    }`}
                  >
                    Publish your requirements & get quotes from verified pros.
                  </p>

                  {/* Action Button: Inverts on indication */}
                  <div className="w-full mt-auto">
                    <div
                      className={`w-full py-2.5 sm:py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-xs ${
                        indicatedCard === "post"
                          ? "bg-white text-black shadow-md"
                          : "bg-black text-white group-hover:bg-neutral-800"
                      }`}
                    >
                      <span>Get Started</span>
                      <ArrowRight
                        className={`h-3.5 w-3.5 sm:h-4 sm:w-4 transition-transform ${
                          indicatedCard === "post" ? "translate-x-1" : "group-hover:translate-x-1"
                        }`}
                      />
                    </div>
                  </div>
                </button>

                {/* Box 2: Posted Projects */}
                <button
                  type="button"
                  data-card-id="my-projects"
                  onTouchStart={() => setIndicatedCard("my-projects")}
                  onMouseEnter={() => setIndicatedCard("my-projects")}
                  onMouseLeave={() => setIndicatedCard(null)}
                  onClick={() => {
                    if (!user) {
                      openAuthModal({
                        title: "Join SCREWW to View Posted Projects",
                        initialMode: "signup",
                        roleHint: "homeowner",
                        onSuccess: () => {
                          setActiveTab("my-projects");
                          setIsSuccess(false);
                          setSearchParams({ tab: "my-projects" });
                        },
                      });
                      return;
                    }
                    setActiveTab("my-projects");
                    setIsSuccess(false);
                    setSearchParams({ tab: "my-projects" });
                  }}
                  className={`w-full h-full flex flex-col items-center justify-between text-center p-6 sm:p-8 rounded-2xl sm:rounded-3xl border transition-all duration-300 group cursor-pointer ${
                    indicatedCard === "my-projects"
                      ? "bg-neutral-950 text-white border-neutral-900 shadow-xl scale-[1.015]"
                      : "bg-white dark:bg-[#161618] text-gray-900 dark:text-white border-gray-200/90 dark:border-[#27272a] shadow-xs hover:border-black/60 dark:hover:border-white/40 hover:shadow-lg"
                  }`}
                >
                  {/* Symbol: Contractor with safety helmet and checkmark badge */}
                  <div
                    className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border flex items-center justify-center transition-all duration-300 shadow-2xs mb-4 sm:mb-5 ${
                      indicatedCard === "my-projects"
                        ? "bg-neutral-900 border-neutral-700 text-white scale-105"
                        : "bg-gray-50 dark:bg-[#1c1c1f] border-gray-200/90 dark:border-[#27272a] text-gray-900 dark:text-white group-hover:bg-neutral-900 group-hover:text-white group-hover:border-neutral-900 group-hover:scale-105"
                    }`}
                  >
                    <svg
                      className="w-8 h-8 sm:w-10 sm:h-10 transition-colors"
                      viewBox="0 0 48 48"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M14 17a9 9 0 0 1 18 0" />
                      <path d="M11 17h24" />
                      <path d="M21 8h4" />
                      <path d="M16 17v3a7 7 0 0 0 14 0v-3" />
                      <path d="M10 38c0-5 5-8 12-8 1.4 0 2.8.14 4 .4" />
                      <circle
                        cx="34"
                        cy="34"
                        r="7.5"
                        className={`transition-colors ${
                          indicatedCard === "my-projects"
                            ? "fill-neutral-900 stroke-white"
                            : "fill-white group-hover:fill-neutral-900 stroke-current"
                        }`}
                      />
                      <circle cx="34" cy="34" r="7.5" />
                      <path d="M30.5 34l2.5 2.5 5-5" />
                    </svg>
                  </div>

                  {/* Title & Description */}
                  <h3
                    className={`font-display font-bold text-lg sm:text-xl mb-1.5 transition-colors ${
                      indicatedCard === "my-projects" ? "text-white" : "text-gray-900 group-hover:text-black"
                    }`}
                  >
                    Posted Projects
                  </h3>
                  <p
                    className={`text-xs sm:text-sm leading-relaxed max-w-[240px] mb-6 flex-1 transition-colors ${
                      indicatedCard === "my-projects" ? "text-neutral-300" : "text-gray-500"
                    }`}
                  >
                    Track and view your ongoing posted requests.
                  </p>

                  {/* Action Button: Inverts on indication */}
                  <div className="w-full mt-auto">
                    <div
                      className={`w-full py-2.5 sm:py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-xs ${
                        indicatedCard === "my-projects"
                          ? "bg-white text-black shadow-md"
                          : "bg-black text-white group-hover:bg-neutral-800"
                      }`}
                    >
                      <span>View Projects</span>
                      <ArrowRight
                        className={`h-3.5 w-3.5 sm:h-4 sm:w-4 transition-transform ${
                          indicatedCard === "my-projects" ? "translate-x-1" : "group-hover:translate-x-1"
                        }`}
                      />
                    </div>
                  </div>
                </button>
              </div>
            </div>
          )}


          {/* Post Project Success View */}
          {isSuccess ? (
            <div className="max-w-2xl mx-auto w-full flex-1 flex flex-col justify-between py-2">
              <div className="bg-white rounded-2xl p-6 sm:p-10 border border-gray-200 shadow-sm text-center flex-1 flex flex-col justify-between">
                {/* Mid-sized tick mark */}
                <div className="h-16 w-16 rounded-full bg-neutral-900 text-white border border-neutral-800 flex items-center justify-center mx-auto mb-4 shadow-xs">
                  <Check className="h-9 w-9 stroke-[3]" />
                </div>

                <h2 className="font-display text-2xl sm:text-3xl font-bold text-gray-900 mb-2">
                  Project Posted Successfully
                </h2>
                <p className="text-sm text-gray-600 max-w-md mx-auto mb-8 leading-relaxed">
                  {city
                    ? `Your project is now live on Screww. Verified contractors in ${city} have been alerted and will review your specifications to submit quotes.`
                    : "Your project is now live on Screww. Local verified contractors have been alerted and will review your specifications to submit quotes."}
                </p>

                {/* What Happens Next */}
                <div className="bg-gray-50 rounded-xl p-6 border border-gray-100 text-left mb-8">
                  <h3 className="font-bold text-xs uppercase tracking-wider text-gray-700 mb-4 text-center">What happens next?</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
                    <div className="space-y-1">
                      <div className="h-7 w-7 rounded-full bg-gray-200 text-black font-bold text-xs flex items-center justify-center mx-auto">1</div>
                      <p className="text-xs text-gray-600">Contractors get notified</p>
                    </div>
                    <div className="space-y-1">
                      <div className="h-7 w-7 rounded-full bg-gray-200 text-black font-bold text-xs flex items-center justify-center mx-auto">2</div>
                      <p className="text-xs text-gray-600">Contractors send quotes</p>
                    </div>
                    <div className="space-y-1">
                      <div className="h-7 w-7 rounded-full bg-gray-200 text-black font-bold text-xs flex items-center justify-center mx-auto">3</div>
                      <p className="text-xs text-gray-600">Compare rates & work</p>
                    </div>
                    <div className="space-y-1">
                      <div className="h-7 w-7 rounded-full bg-gray-200 text-black font-bold text-xs flex items-center justify-center mx-auto">4</div>
                      <p className="text-xs text-gray-600">Hire and start build</p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap justify-center gap-3">
                  <Button
                    onClick={() => {
                      setIsSuccess(false);
                      setActiveTab("my-projects");
                      setSearchParams({ tab: "my-projects" });
                    }}
                    className="bg-black hover:bg-neutral-800 text-white font-bold px-6 shadow-xs gap-2"
                  >
                    <Briefcase className="h-4 w-4" /> View Posted Projects
                  </Button>
                  <Button
                    onClick={() => {
                      setIsSuccess(false);
                      setActiveTab("post");
                      setSearchParams({ tab: "post" });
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
                      setProjectVisibility("public");
                      setCurrentStep(1);
                    }}
                    variant="outline"
                    className="font-bold border-gray-300"
                  >
                    Post Another Project
                  </Button>
                  <Link to="/contractors">
                    <Button variant="outline" className="font-bold border-gray-300">
                      Browse Contractors
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          ) : activeTab === "browse" ? (
            /* ── Browse Projects for Contractors ── */
            <div ref={browseListTopRef} className="space-y-4">
              <div className="sticky top-16 z-30 bg-white/95 backdrop-blur-md p-3 sm:p-4 rounded-xl border border-gray-200/90 shadow-xs flex flex-col lg:flex-row gap-2.5 sm:gap-3 items-center justify-between transition-all">
                <div className="flex items-center gap-2 flex-1 w-full bg-gray-50/80 rounded-lg px-3.5 py-1.5 border border-gray-100 focus-within:border-gray-300 focus-within:bg-white transition-all">
                  <Search className="h-4.5 w-4.5 text-gray-400 shrink-0" />
                  <Input
                    placeholder="Search projects by title, services, keywords, city..."
                    value={filterSearch}
                    onChange={(e) => setFilterSearch(e.target.value)}
                    className="border-0 shadow-none text-sm sm:text-base bg-transparent h-10 focus-visible:ring-0 focus-visible:ring-offset-0 px-1 placeholder:text-gray-400 placeholder:text-sm sm:placeholder:text-base"
                  />
                  {filterSearch && (
                    <button
                      type="button"
                      onClick={() => setFilterSearch("")}
                      className="text-gray-400 hover:text-black text-base font-bold px-1"
                    >
                      ×
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 sm:flex sm:flex-nowrap gap-2 w-full lg:w-auto">
                  {/* Trade Filter */}
                  <Select value={filterTrade} onValueChange={setFilterTrade}>
                    <SelectTrigger className="w-full sm:w-48 text-xs sm:text-base font-semibold h-11 rounded-lg bg-white border-gray-200 shadow-2xs hover:border-gray-300">
                      <SelectValue placeholder="All Trades" />
                    </SelectTrigger>
                    <SelectContent className="max-h-60">
                      <SelectItem value="All Trades" className="text-sm sm:text-base font-bold text-muted-foreground">
                        All Trades (Any)
                      </SelectItem>
                      {serviceChips.map((t) => (
                        <SelectItem key={t} value={t} className="text-sm sm:text-base font-medium">
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {/* Location Filter */}
                  <Select value={filterCity || "all"} onValueChange={(val) => setFilterCity(val === "all" ? "" : val)}>
                    <SelectTrigger className="w-full sm:w-48 text-xs sm:text-base font-semibold h-11 rounded-lg bg-white border-gray-200 shadow-2xs hover:border-gray-300">
                      <div className="flex items-center gap-1.5 truncate">
                        <MapPin className="h-4.5 w-4.5 text-gray-500 shrink-0" />
                        <SelectValue placeholder="All Locations" />
                      </div>
                    </SelectTrigger>
                    <SelectContent className="max-h-60">
                      <SelectItem value="all" className="text-sm sm:text-base font-bold text-muted-foreground">
                        All Locations
                      </SelectItem>
                      {contractorCity && !availableCities.includes(contractorCity) && (
                        <SelectItem value={contractorCity} className="text-sm sm:text-base font-semibold text-neutral-900">
                          {contractorCity} (My Location)
                        </SelectItem>
                      )}
                      {availableCities.map((cityName) => (
                        <SelectItem key={cityName} value={cityName} className="text-sm sm:text-base font-medium">
                          {cityName}{contractorCity && cityName.toLowerCase() === contractorCity.toLowerCase() ? " (My Location)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {/* Date & Location Sort Filter */}
                  <Select value={filterDateSort} onValueChange={setFilterDateSort}>
                    <SelectTrigger className="w-full sm:w-56 text-xs sm:text-base font-semibold h-11 rounded-lg bg-white border-gray-200 shadow-2xs hover:border-gray-300">
                      <div className="flex items-center gap-1.5 truncate">
                        <ArrowUpDown className="h-4.5 w-4.5 text-gray-500 shrink-0" />
                        <SelectValue placeholder="Sort projects" />
                      </div>
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      <SelectItem value="latest" className="text-sm sm:text-base font-medium">
                        Latest (Newest First)
                      </SelectItem>
                      <SelectItem value="location-asc" className="text-sm sm:text-base font-medium">
                        Sort by Location (A to Z)
                      </SelectItem>
                      <SelectItem value="location-desc" className="text-sm sm:text-base font-medium">
                        Sort by Location (Z to A)
                      </SelectItem>
                      {contractorCity && (
                        <SelectItem value="my-location" className="text-sm sm:text-base font-medium">
                          Near My Location ({contractorCity})
                        </SelectItem>
                      )}
                      <SelectItem value="today" className="text-sm sm:text-base font-medium">
                        Past 24 Hours
                      </SelectItem>
                      <SelectItem value="1week" className="text-sm sm:text-base font-medium">
                        Past 1 Week
                      </SelectItem>
                      <SelectItem value="1month" className="text-sm sm:text-base font-medium">
                        Past 1 Month
                      </SelectItem>
                      <SelectItem value="oldest" className="text-sm sm:text-base font-medium">
                        Oldest First
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>



              {isLoadingAll ? (
                <Loading message="Loading..." className="py-20" />
              ) : filteredJobs.length === 0 ? (
                <div className="bg-white p-12 rounded-xl text-center border border-gray-200 text-gray-500 space-y-3">
                  <p className="font-medium text-base">No open projects matching your search, location, or date filter.</p>
                  {(filterDateSort !== "latest" || filterTrade !== "All Trades" || filterCity || filterSearch) && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setFilterDateSort("latest");
                        setFilterTrade("All Trades");
                        setFilterCity("");
                        setFilterSearch("");
                      }}
                      className="text-sm font-bold"
                    >
                      Reset Filters & View All
                    </Button>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid gap-6 md:grid-cols-2 items-stretch">
                  {paginatedJobs.map((job) => {
                    const hasInterest = myInterests.has(job.id);
                    const cleanPhone = (job.homeowner_phone || "").replace(/\D/g, "").slice(-10);
                    const parsed = parseJobBrief(job);

                    return (
                      <Card
                        key={job.id}
                        className="border border-neutral-200/90 rounded-2xl bg-white shadow-xs hover:border-neutral-400 hover:shadow-sm transition-all flex flex-col h-full overflow-hidden"
                      >
                        {/* Card Header with unified top metadata */}
                        <CardHeader className="p-5 sm:p-6 pb-3 border-b border-neutral-100 flex flex-col gap-2.5">
                          {/* Top row: Category tag & ThumbsUp / Timestamp */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              {(job.trade_needed || "General")
                                .split(",")
                                .map((t: string) => t.trim())
                                .filter(Boolean)
                                .slice(0, 2)
                                .map((t: string) => (
                                  <span
                                    key={t}
                                    className="text-xs sm:text-sm font-semibold px-3.5 py-1 rounded-full bg-neutral-100 text-neutral-800 border border-neutral-200"
                                  >
                                    {t}
                                  </span>
                                ))}
                              {(job.trade_needed || "").split(",").filter(Boolean).length > 2 && (
                                <span className="text-xs sm:text-sm font-medium px-2.5 py-1 rounded-full bg-neutral-100 text-neutral-600 border border-neutral-200">
                                  +{(job.trade_needed || "").split(",").filter(Boolean).length - 2}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {job.created_at && (
                                <span className="text-xs sm:text-sm text-neutral-600 font-medium flex items-center gap-1.5">
                                  <Clock className="h-4 w-4 text-neutral-500" /> {formatRelativeTime(job.created_at)}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleLikeProject(job);
                                }}
                                title={likedProjectIds.has(job.id) ? "Saved project" : "Save project"}
                                className="p-1 rounded-full text-neutral-400 hover:text-neutral-900 transition-colors"
                              >
                                <ThumbsUp
                                  className={`h-5 w-5 transition-transform active:scale-125 ${
                                    likedProjectIds.has(job.id)
                                      ? "fill-neutral-900 text-neutral-900"
                                      : ""
                                  }`}
                                />
                              </button>
                            </div>
                          </div>

                          {/* Title & Property details */}
                          <div
                            className="space-y-1.5 cursor-pointer group"
                            onClick={() => setSelectedBriefJob(job)}
                          >
                            <h3 className="text-base sm:text-lg font-bold text-neutral-950 group-hover:underline line-clamp-2 leading-snug min-h-[2.75rem] flex items-center">
                              {job.title}
                            </h3>
                            <div className="flex items-center gap-2.5 text-sm sm:text-base text-neutral-600 font-medium min-h-[1.5rem]">
                              {parsed.propertyType && (
                                <span>
                                  {parsed.propertyType} {parsed.areaDisplay ? `• ${parsed.areaDisplay}` : ""}
                                </span>
                              )}
                              {parsed.images && parsed.images.length > 0 && (
                                <span className="text-xs sm:text-sm font-semibold text-neutral-700 bg-neutral-100 px-2.5 py-0.5 rounded-full border border-neutral-200 flex items-center gap-1">
                                  <ImageIcon className="h-4 w-4 text-neutral-700" />
                                  {parsed.images.length} photo{parsed.images.length > 1 ? "s" : ""}
                                </span>
                              )}
                            </div>
                          </div>
                        </CardHeader>

                        {/* Card Content with aligned structured sections */}
                        <CardContent className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
                          {/* Description clamped evenly */}
                          <p
                            className="text-base text-neutral-700 line-clamp-3 min-h-[4.5rem] leading-relaxed cursor-pointer hover:text-neutral-950 transition-colors"
                            onClick={() => setSelectedBriefJob(job)}
                          >
                            {parsed.cleanDescription || job.description || "No specific instructions provided."}
                          </p>

                          {/* Location & Budget Box */}
                          <div className="flex items-center justify-between text-sm sm:text-base py-3 px-4 rounded-xl bg-neutral-50 border border-neutral-200/80">
                            <span className="flex items-center gap-2 font-medium text-neutral-800">
                              <MapPin className="h-4.5 w-4.5 text-neutral-500 shrink-0" />
                              <span className="truncate max-w-[180px] sm:max-w-xs">{job.city || "Location not specified"}</span>
                            </span>
                            {(parsed.budgetDisplay || job.budget_range) ? (
                              <span className="font-extrabold text-neutral-950 text-base sm:text-lg">
                                {parsed.budgetDisplay || job.budget_range}
                              </span>
                            ) : null}
                          </div>

                          {/* Client Contact Info */}
                          <div className="flex items-center justify-between text-sm sm:text-base px-4 py-3 rounded-xl bg-neutral-50 border border-neutral-200/80">
                            <span className="flex items-center gap-2 font-semibold text-neutral-900 truncate">
                              <User className="h-4.5 w-4.5 text-neutral-500 shrink-0" />
                              <span className="truncate">{job.homeowner_name || "Client"}</span>
                            </span>
                            {cleanPhone ? (
                              <span className="text-neutral-950 font-bold flex items-center gap-1.5 text-sm sm:text-base bg-white px-3 py-1 rounded-md border border-neutral-200 shrink-0">
                                <Phone className="h-4 w-4 text-neutral-700" />
                                +91 {cleanPhone}
                              </span>
                            ) : (
                              <span className="text-neutral-500 text-xs sm:text-sm shrink-0 font-medium">In-app chat</span>
                            )}
                          </div>

                          {/* Actions aligned at bottom */}
                          <div className="space-y-2.5 pt-1">
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => setSelectedBriefJob(job)}
                              className="w-full bg-white hover:bg-neutral-100 text-neutral-900 border-neutral-200 font-bold text-sm sm:text-base h-11 rounded-xl flex items-center justify-center gap-2 transition-colors shadow-2xs"
                            >
                              <FileText className="h-4.5 w-4.5 text-neutral-700" /> View Detailed Brief
                            </Button>

                            <div className="grid grid-cols-2 gap-2.5">
                              {cleanPhone ? (
                                <Button
                                  asChild
                                  className="bg-neutral-900 hover:bg-neutral-800 text-white font-bold text-sm sm:text-base h-11 rounded-xl shadow-xs"
                                >
                                  <a href={`tel:${cleanPhone}`}>
                                    <Phone className="h-4.5 w-4.5 mr-1.5" /> Call Client
                                  </a>
                                </Button>
                              ) : (
                                <Button
                                  variant="outline"
                                  disabled
                                  className="text-sm sm:text-base h-11 text-neutral-400 border-neutral-200 bg-neutral-50 rounded-xl"
                                >
                                  <Phone className="h-4.5 w-4.5 mr-1.5" /> No Phone
                                </Button>
                              )}

                              <Button
                                onClick={() => handleInterest(job.id)}
                                className={`font-bold text-sm sm:text-base h-11 rounded-xl transition-colors ${
                                  hasInterest
                                    ? "bg-neutral-800 hover:bg-neutral-900 text-white border border-neutral-700"
                                    : "bg-black hover:bg-neutral-800 text-white shadow-xs"
                                }`}
                              >
                                {hasInterest ? (
                                  <span className="flex items-center gap-2">
                                    <CheckCircle2 className="h-4.5 w-4.5" /> Interested
                                  </span>
                                ) : (
                                  "Express Interest"
                                )}
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>

                {/* Numbered Pagination (1-2-3-4) */}
                <ListPagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  onPageChange={handlePageChange}
                  className="mt-6"
                />
              </>
            )}
            </div>
          ) : !isContractor && activeTab === "my-projects" ? (
            !user ? (
              <div className="max-w-md mx-auto my-auto w-full flex-1 flex flex-col items-center justify-center py-6">
                <div className="w-full bg-white rounded-2xl border border-gray-200 p-8 text-center shadow-xs">
                <div className="w-14 h-14 rounded-2xl bg-black text-white flex items-center justify-center mx-auto mb-4">
                  <Lock className="w-6 h-6 text-white" />
                </div>
                <h2 className="font-display text-xl font-bold text-gray-900 mb-2">Sign in to View Posted Projects</h2>
                <p className="text-sm text-gray-600 mb-6">
                  Please sign in to track, manage, or view interest in your posted projects.
                </p>
                <Button
                  type="button"
                  onClick={() => {
                    openAuthModal({
                      title: "Join SCREWW to View Posted Projects",
                      initialMode: "signup",
                      roleHint: "homeowner",
                      onSuccess: () => {
                        setActiveTab("my-projects");
                        setIsSuccess(false);
                        setSearchParams({ tab: "my-projects" });
                      },
                    });
                  }}
                  className="w-full bg-black hover:bg-neutral-800 text-white font-bold py-2.5 rounded-xl text-sm cursor-pointer"
                >
                  Sign In / Sign Up
                </Button>
                </div>
              </div>
            ) : (
            /* ── My Posted Projects Layout (For Homeowners) ── */
            <div className="max-w-5xl mx-auto space-y-6">
              {/* Top Summary Banner */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-gray-200 shadow-2xs">
                <div>
                  <h2 className="text-xl font-bold font-display text-gray-900 flex items-center gap-2">
                    <Briefcase className="h-5 w-5 text-black" />
                    Posted Projects
                    <span className="text-xs bg-gray-100 text-gray-800 font-semibold px-2.5 py-0.5 rounded-md border border-gray-200">
                      {myPostedProjects.length} {myPostedProjects.length === 1 ? "Project" : "Projects"}
                    </span>
                  </h2>
                  <p className="hidden md:block text-xs text-gray-500 mt-1">
                    Manage, edit, or remove your posted projects. Any changes or removals reflect live on Browse Open Projects for contractors.
                  </p>
                </div>

                <Button
                  onClick={() => {
                    setActiveTab("post");
                    setSearchParams({ tab: "post" });
                    setIsSuccess(false);
                  }}
                  className="bg-black hover:bg-neutral-800 text-white text-xs font-semibold rounded-md h-9 px-4 gap-2 shadow-2xs shrink-0"
                >
                  <Plus className="h-4 w-4" /> Post a New Project
                </Button>
              </div>

              {isLoadingMyProjects ? (
                <div className="bg-white rounded-xl p-12 border border-gray-200 text-center">
                  <Loader2 className="h-8 w-8 animate-spin text-gray-400 mx-auto mb-3" />
                  <p className="text-sm text-gray-500 font-medium">Loading...</p>
                </div>
              ) : myPostedProjects.length === 0 ? (
                <div className="bg-white rounded-xl p-10 sm:p-12 border border-gray-200 text-center space-y-4 flex-1 flex flex-col items-center justify-center">
                  <div className="h-16 w-16 bg-gray-100 rounded-xl flex items-center justify-center mx-auto text-gray-400">
                    <Briefcase className="h-8 w-8" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-bold text-base text-gray-900">No Project Posts Found</h3>
                    <p className="hidden md:block text-xs text-gray-500 max-w-md mx-auto">
                      You haven't posted any projects yet. Once you submit a project, you can view, edit, or remove it here anytime.
                    </p>
                  </div>
                  <Button
                    onClick={() => {
                      setActiveTab("post");
                      setSearchParams({ tab: "post" });
                    }}
                    className="bg-black hover:bg-neutral-800 text-white text-xs font-semibold rounded-md h-9 shadow-2xs px-6"
                  >
                    Post a Project Now
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {myPostedProjects.map((project: any) => {
                    const isPendingDelete = isDeletingProjectId === project.id;
                    const parsed = parseJobBrief(project);
                    const isExpanded = Boolean(expandedProjectIds[project.id]);
                    const meta = parsed.rawMeta || {};

                    // Extract only what the user actually entered/filled
                    const tradeText = project.trade_needed || (parsed.services.length > 0 ? parsed.services.join(", ") : "");
                    const projectTypeText = meta.projectType || "";
                    const propertyTypeText = parsed.propertyType || meta.propertyType || "";
                    const areaText = parsed.areaDisplay || (meta.totalArea ? `${meta.totalArea} ${meta.areaUnit || "Sq Ft"}` : "");
                    
                    const roomParts = [
                      meta.bedrooms ? (meta.bedrooms.toLowerCase().includes("bhk") ? meta.bedrooms : `${meta.bedrooms} BHK`) : "",
                      meta.floors ? (meta.floors.toLowerCase().includes("floor") ? meta.floors : `${meta.floors} Floors`) : "",
                      meta.bathrooms ? (meta.bathrooms.toLowerCase().includes("bath") ? meta.bathrooms : `${meta.bathrooms} Baths`) : "",
                    ].filter(Boolean);
                    const layoutText = parsed.layoutDisplay || (roomParts.length > 0 ? roomParts.join(" • ") : "");

                    const locationParts = [
                      meta.fullAddress,
                      project.city || meta.city,
                      meta.state,
                      meta.pincode ? `PIN: ${meta.pincode}` : "",
                    ].filter(Boolean);
                    const locationText = locationParts.length > 0 ? locationParts.join(", ") : (project.city || "");

                    const timelineParts = [
                      meta.startDate ? `Start: ${meta.startDate}` : "",
                      meta.completionDate ? `Completion: ${meta.completionDate}` : "",
                    ].filter(Boolean);
                    const timelineText = parsed.timelineDisplay || (timelineParts.length > 0 ? timelineParts.join(" → ") : (project.urgency || ""));

                    const budgetText = project.budget_range || parsed.budgetDisplay || meta.budgetRange || "";
                    const cleanDescriptionText = parsed.cleanDescription || project.description || "";
                    const imagesList = parsed.images && parsed.images.length > 0 ? parsed.images : [];

                    const isPrivate = getProjectVisibility(project) === "private";

                    // Collect only fields that have actual content filled by the user
                    const filledFields: { label: string; value: string }[] = [];

                    if (tradeText) filledFields.push({ label: "Required Trades", value: tradeText });
                    if (projectTypeText) filledFields.push({ label: "Project Type", value: projectTypeText.replace(/-/g, " ") });
                    if (propertyTypeText && propertyTypeText.toLowerCase() !== projectTypeText.toLowerCase()) {
                      filledFields.push({ label: "Property Type", value: propertyTypeText });
                    }
                    if (areaText) filledFields.push({ label: "Total Area", value: areaText });
                    if (layoutText) filledFields.push({ label: "Layout / Structure", value: layoutText });
                    if (locationText) filledFields.push({ label: "Location", value: locationText });
                    if (timelineText) filledFields.push({ label: "Timeline", value: timelineText });
                    if (budgetText) filledFields.push({ label: "Budget", value: budgetText });
                    if (project.created_at) {
                      filledFields.push({
                        label: "Date Posted",
                        value: new Date(project.created_at).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        }),
                      });
                    }
                    const isUpdated = Boolean(
                      project.updated_at &&
                      project.created_at &&
                      new Date(project.updated_at).getTime() - new Date(project.created_at).getTime() > 1000
                    );
                    if (isUpdated && project.updated_at) {
                      filledFields.push({
                        label: "Last Updated",
                        value: new Date(project.updated_at).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        }),
                      });
                    }

                    return (
                      <div
                        key={project.id}
                        className="bg-white rounded-xl border border-gray-200 shadow-2xs hover:border-gray-300 transition-all overflow-hidden"
                      >
                        {/* Title Header - Only element visible by default */}
                        <button
                          type="button"
                          onClick={() => toggleProjectExpand(project.id)}
                          className="w-full text-left p-4 sm:p-5 flex items-center justify-between gap-4 hover:bg-gray-50/80 transition-colors cursor-pointer group focus:outline-none"
                          aria-expanded={isExpanded}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1 flex-wrap">
                            <h3 className="font-display font-bold text-base sm:text-lg text-gray-900 group-hover:text-black transition-colors truncate">
                              {project.title}
                            </h3>
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded border shrink-0 ${
                                isPrivate
                                  ? "text-neutral-700 bg-neutral-100 border-neutral-300"
                                  : "text-emerald-700 bg-emerald-50 border-emerald-200"
                              }`}
                            >
                              {isPrivate ? <Lock className="h-2.5 w-2.5" /> : <Globe className="h-2.5 w-2.5" />}
                              {isPrivate ? "Private" : "Public"}
                            </span>
                            {isUpdated && (
                              <span className="text-[10px] uppercase font-bold tracking-wider text-neutral-700 bg-neutral-100 px-2 py-0.5 rounded border border-neutral-200 shrink-0">
                                Updated
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-xs font-semibold text-gray-500 group-hover:text-gray-900 hidden sm:inline">
                              {isExpanded ? "Hide Details" : "View Details"}
                            </span>
                            <ChevronDown
                              className={`h-5 w-5 text-gray-400 group-hover:text-gray-700 transition-transform duration-200 ${
                                isExpanded ? "rotate-180 text-black" : ""
                              }`}
                            />
                          </div>
                        </button>

                        {/* Detailed Information - Mention only whatever details user has filled, with proper spacing & typography, no unwanted boxes */}
                        {isExpanded && (
                          <div className="px-5 sm:px-7 pb-6 pt-3 border-t border-gray-100 space-y-6 animate-in fade-in duration-200">
                            {/* Filled Details Grid */}
                            {filledFields.length > 0 && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-y-4 gap-x-8">
                                {filledFields.map((field, idx) => (
                                  <div key={idx} className="space-y-1">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
                                      {field.label}
                                    </span>
                                    <span className="text-sm font-semibold text-gray-900 block leading-snug capitalize">
                                      {field.value}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Project Description with proper spacing & clear typography */}
                            {cleanDescriptionText && (
                              <div className="space-y-1.5 pt-2 border-t border-gray-100">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
                                  Project Description
                                </span>
                                <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-line font-normal">
                                  {cleanDescriptionText}
                                </p>
                              </div>
                            )}

                            {/* Attached Photos if uploaded */}
                            {imagesList.length > 0 && (
                              <div className="space-y-2 pt-2 border-t border-gray-100">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
                                  Attached Photos ({imagesList.length})
                                </span>
                                <div className="flex flex-wrap gap-3 pt-1">
                                  {imagesList.map((url: string, i: number) => (
                                    <a
                                      key={i}
                                      href={url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="h-20 w-20 rounded-lg overflow-hidden border border-gray-200 hover:border-black transition-all block shrink-0"
                                    >
                                      <img src={url} alt={`Project photo ${i + 1}`} className="h-full w-full object-cover" />
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Action Buttons Row */}
                            <div className="pt-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <Button
                                  size="sm"
                                  onClick={() => setResponsesProject(project)}
                                  className={`text-xs font-semibold gap-1.5 rounded-lg h-9 shadow-2xs ${
                                    (project.interested_count || 0) > 0
                                      ? "bg-black hover:bg-neutral-800 text-white"
                                      : "bg-white hover:bg-gray-50 text-gray-800 border border-gray-300"
                                  }`}
                                >
                                  <ScrewwIcon className={`h-3.5 w-3.5 ${(project.interested_count || 0) > 0 ? "text-white" : ""}`} />
                                  <span>Contractor Interest</span>
                                  {(project.interested_count || 0) > 0 && (
                                    <span className="bg-neutral-800 text-white text-[11px] font-bold px-1.5 py-0.5 rounded ml-0.5">
                                      {project.interested_count}
                                    </span>
                                  )}
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setSelectedBriefJob(project)}
                                  className="text-xs font-semibold gap-1.5 rounded-lg h-9 border-gray-300 hover:bg-gray-50 text-gray-800"
                                >
                                  <Eye className="h-3.5 w-3.5 text-gray-600" /> View Full Brief
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openEditModal(project)}
                                  className="text-xs font-semibold gap-1.5 rounded-lg h-9 border-gray-300 hover:bg-gray-50 text-gray-800"
                                >
                                  <Edit3 className="h-3.5 w-3.5 text-gray-600" /> Edit Project
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => toggleProjectVisibility(project)}
                                  className="text-xs font-semibold gap-1.5 rounded-lg h-9 border-gray-300 hover:bg-gray-50 text-gray-800"
                                  title={isPrivate ? "Make project public so contractors can find it on Browse Projects" : "Make project private (direct quote requests only)"}
                                >
                                  {isPrivate ? (
                                    <>
                                      <Globe className="h-3.5 w-3.5 text-emerald-600" />
                                      <span>Make Public</span>
                                    </>
                                  ) : (
                                    <>
                                      <Lock className="h-3.5 w-3.5 text-neutral-600" />
                                      <span>Make Private</span>
                                    </>
                                  )}
                                </Button>
                              </div>

                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={isPendingDelete}
                                onClick={() => setConfirmDeleteProject(project)}
                                className="text-xs font-semibold gap-1.5 text-red-600 hover:text-red-700 hover:bg-red-50 h-9 rounded-lg"
                              >
                                {isPendingDelete ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                                Remove Project
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            )
          ) : !isContractor && activeTab === "post" ? (
            !user ? (
              <div className="max-w-md mx-auto my-auto w-full flex-1 flex flex-col items-center justify-center py-6">
                <div className="w-full bg-white rounded-2xl border border-gray-200 p-8 text-center shadow-xs">
                <div className="w-14 h-14 rounded-2xl bg-black text-white flex items-center justify-center mx-auto mb-4">
                  <Lock className="w-6 h-6 text-white" />
                </div>
                <h2 className="font-display text-xl font-bold text-gray-900 mb-2">Sign in to Post a Project</h2>
                <p className="hidden md:block text-sm text-gray-600 mb-6">
                  Please sign in or create an account to fill this form and post your project.
                </p>
                <Button
                  type="button"
                  onClick={() => {
                    openAuthModal({
                      title: "Sign in to Post a Project",
                      initialMode: "signup",
                      roleHint: "homeowner",
                      onSuccess: () => {
                        setActiveTab("post");
                        setIsSuccess(false);
                        setSearchParams({ tab: "post" });
                      },
                    });
                  }}
                  className="w-full bg-black hover:bg-neutral-800 text-white font-bold py-2.5 rounded-xl text-sm cursor-pointer"
                >
                  Sign Up / Sign In
                </Button>
                </div>
              </div>
            ) : (
            /* ── Post a Project Layout ── */
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* ── Left Column: Multi-Step Single Form (2 Cols) ── */}
              <div className="lg:col-span-2 space-y-6">

                {/* Stepper Header & Progress Tracker */}
                <div ref={formTopRef} className="scroll-mt-24 sm:scroll-mt-28" />

                {/* 4-Step Segmented Bar (Completed steps fill the bar, no percentage text) */}
                <div 
                  className="flex items-center gap-2.5 mb-2" 
                  role="progressbar" 
                  aria-valuenow={currentStep - 1} 
                  aria-valuemin={0} 
                  aria-valuemax={4}
                  aria-label={`${currentStep - 1} of 4 steps completed`}
                >
                  {[1, 2, 3, 4].map((stepNum) => {
                    const isCompleted = currentStep > stepNum || (currentStep === 4 && isSubmitting);
                    const isCurrent = currentStep === stepNum;
                    return (
                      <button
                        key={stepNum}
                        type="button"
                        onClick={() => handleStepClick(stepNum)}
                        aria-label={`Step ${stepNum}${isCompleted ? " (Completed)" : isCurrent ? " (Current)" : ""}`}
                        className={`group flex-1 h-2 rounded-full overflow-hidden p-0 border-0 focus:outline-none focus:ring-2 focus:ring-black/20 transition-all cursor-pointer ${
                          isCurrent ? "bg-gray-300" : "bg-gray-200"
                        }`}
                      >
                        <div
                          className={`h-full bg-black rounded-full transition-all duration-500 ease-out ${
                            isCompleted ? "w-full" : "w-0"
                          }`}
                        />
                      </button>
                    );
                  })}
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
                      className="bg-white dark:bg-[#161618] rounded-xl p-4 sm:p-7 border border-gray-200 dark:border-[#27272a] shadow-xs space-y-6"
                    >
                      <h2 className="font-display text-lg font-bold text-gray-900 pb-3 border-b border-gray-100 flex items-center justify-between">
                        <span>1. Basic Project Information</span>
                        <span className="text-xs text-gray-500 font-medium flex items-center gap-1">
                          <span className="text-red-500 font-bold">*</span> Compulsory fields
                        </span>
                      </h2>

                      {currentStepError && (
                        <div className="p-3.5 bg-red-50 border-2 border-red-500 rounded-xl text-red-800 text-sm font-bold flex items-center gap-2.5 shadow-xs animate-in fade-in">
                          <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                          <span>{currentStepError}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-2">
                          <Label className="text-sm font-semibold text-gray-800">Project Title <span className="text-red-500">*</span></Label>
                          <Input
                            placeholder="E.g. 3BHK House Construction"
                            value={projectTitle}
                            onChange={(e) => {
                              setProjectTitle(autoCapitalizeFirstLetter(e.target.value));
                              clearFieldError("projectTitle");
                            }}
                            onBlur={() => setProjectTitle(toSentenceCase(projectTitle.trim()))}
                            required
                            className={`h-11 text-sm rounded-lg ${fieldErrors.projectTitle ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : "border-gray-300"}`}
                          />
                          {fieldErrors.projectTitle && (
                            <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                              <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                              <span>{fieldErrors.projectTitle}</span>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2">
                          <Label className="text-sm font-semibold text-gray-800">Project Type <span className="text-red-500">*</span></Label>
                          <Select 
                            value={projectType} 
                            onValueChange={(val) => {
                              setProjectType(val);
                              clearFieldError("projectType");
                            }}
                          >
                            <SelectTrigger className={`h-11 text-sm rounded-lg ${fieldErrors.projectType ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : "border-gray-300"}`}>
                              <SelectValue placeholder="Select Project Type" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="house-construction" className="text-sm">House Construction</SelectItem>
                              <SelectItem value="villa-construction" className="text-sm">Villa Construction</SelectItem>
                              <SelectItem value="commercial" className="text-sm">Commercial Building</SelectItem>
                              <SelectItem value="renovation" className="text-sm">Renovation</SelectItem>
                              <SelectItem value="interior-design" className="text-sm">Interior Design</SelectItem>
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

                      {/* ── Budget Range (Optional Min to Max Range, Skippable) ── */}
                      <div className="space-y-3 pt-1 p-4 rounded-xl border border-gray-200 dark:border-[#27272a] bg-neutral-50/70 dark:bg-[#18181b]">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <Label className="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
                              <IndianRupee className="h-4 w-4 text-black" />
                              Estimated Budget Range (Optional)
                            </Label>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Specify your minimum to maximum budget range, or skip if you do not have budget clarity yet.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const nextSkipped = !isBudgetSkipped;
                              setIsBudgetSkipped(nextSkipped);
                              if (nextSkipped) {
                                setMinBudget("");
                                setMaxBudget("");
                                setBudgetRange("");
                                setFieldErrors((prev) => {
                                  if (!prev.maxBudget) return prev;
                                  const copy = { ...prev };
                                  delete copy.maxBudget;
                                  return copy;
                                });
                                setCurrentStepError((prev) =>
                                  prev === "Maximum budget cannot be less than minimum budget" ? null : prev
                                );
                              }
                            }}
                            className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-all ${
                              isBudgetSkipped
                                ? "bg-black text-white border-black font-bold"
                                : "bg-white text-gray-700 border-gray-300 hover:bg-gray-100"
                            }`}
                          >
                            {isBudgetSkipped ? "✓ Budget Skipped (Hidden)" : "Skip Budget / Not Decided Yet"}
                          </button>
                        </div>

                        {!isBudgetSkipped ? (
                          <div className="space-y-3 pt-1">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="space-y-1.5">
                                <Label className="text-xs font-medium text-gray-600">Minimum Budget (₹)</Label>
                                <div className="relative">
                                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 font-bold text-sm">₹</span>
                                  <Input
                                    type="text"
                                    placeholder="e.g. 5,00,000"
                                    value={minBudget}
                                    onChange={(e) => {
                                      const val = e.target.value.replace(/[^0-9,]/g, "");
                                      setMinBudget(val);
                                      setIsBudgetSkipped(false);
                                      updateBudget(val, maxBudget);
                                    }}
                                    className="pl-7 h-11 text-sm bg-white border-gray-300 rounded-lg font-medium"
                                  />
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                <Label className="text-xs font-medium text-gray-600">Maximum Budget (₹)</Label>
                                <div className="relative">
                                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 font-bold text-sm">₹</span>
                                  <Input
                                    type="text"
                                    placeholder="e.g. 15,00,000"
                                    value={maxBudget}
                                    onChange={(e) => {
                                      const val = e.target.value.replace(/[^0-9,]/g, "");
                                      setMaxBudget(val);
                                      setIsBudgetSkipped(false);
                                      updateBudget(minBudget, val);
                                    }}
                                    className={`pl-7 h-11 text-sm bg-white rounded-lg font-medium ${
                                      fieldErrors.maxBudget
                                        ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400"
                                        : "border-gray-300"
                                    }`}
                                  />
                                </div>
                                {fieldErrors.maxBudget && (
                                  <p className="text-xs text-red-600 font-semibold mt-1 flex items-center gap-1 animate-in fade-in">
                                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                                    {fieldErrors.maxBudget}
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Quick Presets */}
                            <div className="space-y-1.5 pt-1">
                              <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider block">
                                Quick Range Presets:
                              </span>
                              <div className="flex flex-wrap gap-2">
                                {[
                                  { label: "₹50K - ₹2L", min: "50,000", max: "2,00,000" },
                                  { label: "₹2L - ₹5L", min: "2,00,000", max: "5,00,000" },
                                  { label: "₹5L - ₹15L", min: "5,00,000", max: "15,00,000" },
                                  { label: "₹15L - ₹50L", min: "15,00,000", max: "50,00,000" },
                                  { label: "₹50L - ₹1Cr", min: "50,00,000", max: "1,00,00,000" },
                                  { label: "₹1Cr+", min: "1,00,00,000", max: "" },
                                ].map((preset) => {
                                  const isPresetActive = minBudget === preset.min && maxBudget === preset.max;
                                  return (
                                    <button
                                      key={preset.label}
                                      type="button"
                                      onClick={() => {
                                        setMinBudget(preset.min);
                                        setMaxBudget(preset.max);
                                        setIsBudgetSkipped(false);
                                        updateBudget(preset.min, preset.max);
                                      }}
                                      className={`text-xs px-3 py-1.5 rounded-lg border font-semibold transition-all ${
                                        isPresetActive
                                          ? "bg-black text-white border-black shadow-xs"
                                          : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                                      }`}
                                    >
                                      {preset.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {budgetRange && (
                              <div className="text-xs text-neutral-800 font-semibold flex items-center gap-1.5 pt-1">
                                <span className="text-gray-500 font-normal">Active Budget Range:</span>
                                <span className="font-bold text-black bg-white px-2.5 py-0.5 rounded-md border border-gray-200">{budgetRange}</span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="p-3 bg-white rounded-lg border border-gray-200 text-xs text-gray-600 flex items-center justify-between">
                            <span>Budget will be hidden from the project brief so contractors can provide open competitive quotes.</span>
                            <button
                              type="button"
                              onClick={() => setIsBudgetSkipped(false)}
                              className="text-xs font-bold text-black underline ml-2"
                            >
                              Set Budget Range
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Service Chips */}
                      <div className="space-y-2.5 pt-1">
                        <Label className="text-sm font-semibold text-gray-800">
                          What type of contractor / trades do you require? (Select all that apply) <span className="text-red-500">*</span>
                        </Label>
                        <p className="hidden md:block text-xs text-muted-foreground">
                          Choose one or multiple contractor types (e.g. Mason, Plumber, Electrician) so the right contractors can find and respond to your project.
                        </p>
                        <div className="flex flex-wrap gap-2.5 pt-1">
                          {serviceChips.map((chip) => {
                            const isSelected = selectedServices.includes(chip);
                            return (
                              <button
                                key={chip}
                                type="button"
                                onClick={() => toggleServiceChip(chip)}
                                className={`px-4 py-2.5 rounded-lg text-sm font-semibold border transition-all flex items-center gap-1.5 ${
                                  isSelected
                                    ? "bg-black border-black text-white shadow-xs"
                                    : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
                                }`}
                              >
                                {isSelected ? <Check className="h-4 w-4 text-white" /> : null}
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
                      <div className="space-y-2 pt-1">
                        <Label className="text-sm font-semibold text-gray-800">Project Description <span className="text-red-500">*</span></Label>
                        <Textarea
                          placeholder="Describe your project in detail. Include your requirements, preferences, and any specific instructions for contractors."
                          value={projectDescription}
                          onChange={(e) => {
                            setProjectDescription(autoCapitalizeFirstLetter(e.target.value));
                            clearFieldError("projectDescription");
                          }}
                          onBlur={() => setProjectDescription(toSentenceCase(projectDescription.trim()))}
                          maxLength={1000}
                          className={`min-h-[140px] text-sm resize-none rounded-lg ${fieldErrors.projectDescription ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : "border-gray-300"}`}
                        />
                        {fieldErrors.projectDescription && (
                          <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                            <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                            <span>{fieldErrors.projectDescription}</span>
                          </div>
                        )}
                        <div className="text-right text-xs text-gray-400">
                          {projectDescription.length}/1000 characters
                        </div>
                      </div>

                      {/* Project Visibility Selector (Public vs Private) */}
                      <div className="space-y-2.5 pt-2 border-t border-gray-100">
                        <div>
                          <Label className="text-sm font-semibold text-gray-800 block">
                            Project Visibility <span className="text-red-500">*</span>
                          </Label>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Decide whether your project is open on the public job board or restricted to direct quote requests.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          {/* Option 1: Public */}
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => setProjectVisibility("public")}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setProjectVisibility("public");
                              }
                            }}
                            className={`p-4 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between ${
                              projectVisibility === "public"
                                ? "border-black dark:border-white bg-neutral-50/80 dark:bg-[#1e1e22] ring-1 ring-black dark:ring-white shadow-xs"
                                : "border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#161618] hover:border-gray-300 dark:hover:border-[#333337] hover:bg-gray-50/40 dark:hover:bg-[#1a1a1d]"
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <div className="flex items-center gap-2">
                                  <div className="h-8 w-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                                    <Globe className="h-4 w-4 text-emerald-600" />
                                  </div>
                                  <span className="font-bold text-sm text-gray-900">Public Project</span>
                                </div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                  Recommended
                                </span>
                              </div>
                              <p className="text-xs text-gray-600 leading-relaxed">
                                Visible to verified contractors on Browse Projects and local feeds. Best for fast and competitive responses.
                              </p>
                            </div>
                            <div className="pt-3 mt-2 border-t border-gray-100/80 flex items-center justify-between">
                              <span className="text-[11px] font-medium text-gray-500">
                                {projectVisibility === "public" ? "Active selection" : "Select public"}
                              </span>
                              <div
                                className={`h-4 w-4 rounded-full border flex items-center justify-center transition-colors ${
                                  projectVisibility === "public"
                                    ? "bg-black border-black text-white"
                                    : "border-gray-300 bg-white"
                                }`}
                              >
                                {projectVisibility === "public" && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                              </div>
                            </div>
                          </div>

                          {/* Option 2: Private */}
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => setProjectVisibility("private")}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setProjectVisibility("private");
                              }
                            }}
                            className={`p-4 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between ${
                              projectVisibility === "private"
                                ? "border-black dark:border-white bg-neutral-50/80 dark:bg-[#1e1e22] ring-1 ring-black dark:ring-white shadow-xs"
                                : "border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#161618] hover:border-gray-300 dark:hover:border-[#333337] hover:bg-gray-50/40 dark:hover:bg-[#1a1a1d]"
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <div className="flex items-center gap-2">
                                  <div className="h-8 w-8 rounded-lg bg-neutral-100 border border-neutral-200 flex items-center justify-center shrink-0">
                                    <Lock className="h-4 w-4 text-neutral-700" />
                                  </div>
                                  <span className="font-bold text-sm text-gray-900">Private Project</span>
                                </div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-700 bg-neutral-100 px-2 py-0.5 rounded border border-neutral-200">
                                  Direct Quotes
                                </span>
                              </div>
                              <p className="text-xs text-gray-600 leading-relaxed">
                                Hidden from Browse Projects. Only shared when you directly request quotes or chat with specific contractors.
                              </p>
                            </div>
                            <div className="pt-3 mt-2 border-t border-gray-100/80 flex items-center justify-between">
                              <span className="text-[11px] font-medium text-gray-500">
                                {projectVisibility === "private" ? "Active selection" : "Select private"}
                              </span>
                              <div
                                className={`h-4 w-4 rounded-full border flex items-center justify-center transition-colors ${
                                  projectVisibility === "private"
                                    ? "bg-black border-black text-white"
                                    : "border-gray-300 bg-white"
                                }`}
                              >
                                {projectVisibility === "private" && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Step 1 Actions */}
                      <div className="flex items-center justify-between gap-3 pt-4 border-t border-gray-100">
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => navigate("/")}
                          className="text-sm font-semibold text-gray-500 hover:text-gray-800 shrink-0 px-2 sm:px-4"
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          onClick={handleNext}
                          className="bg-black hover:bg-neutral-800 text-white text-sm font-bold h-11 px-4 sm:px-6 rounded-lg flex items-center justify-center gap-2 shadow-sm shrink-0 whitespace-nowrap"
                        >
                          <span>Next: Location Details</span>
                          <ArrowRight className="h-4 w-4 shrink-0" />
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
                      className="bg-white dark:bg-[#161618] rounded-xl p-4 sm:p-7 border border-gray-200 dark:border-[#27272a] shadow-xs space-y-6"
                    >
                      <h2 className="font-display text-lg font-bold text-gray-900 pb-3 border-b border-gray-100 flex items-center justify-between">
                        <span>2. Location Details</span>
                        <span className="text-xs text-gray-500 font-medium flex items-center gap-1">
                          <span className="text-red-500 font-bold">*</span> Compulsory fields
                        </span>
                      </h2>

                      {currentStepError && (
                        <div className="p-3.5 bg-red-50 border-2 border-red-500 rounded-xl text-red-800 text-sm font-bold flex items-center gap-2.5 shadow-xs animate-in fade-in">
                          <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                          <span>{currentStepError}</span>
                        </div>
                      )}

                      <div className="space-y-2">
                        <Label className="text-sm font-semibold text-gray-800">Full Address <span className="text-red-500">*</span></Label>
                        <Input
                          placeholder="Enter your complete address"
                          value={fullAddress}
                          onChange={(e) => {
                            setFullAddress(e.target.value);
                            clearFieldError("fullAddress");
                          }}
                          className={`h-11 text-sm rounded-lg ${fieldErrors.fullAddress ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : "border-gray-300"}`}
                        />
                        {fieldErrors.fullAddress && (
                          <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                            <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                            <span>{fieldErrors.fullAddress}</span>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        {/* City Field with Autocomplete & Search */}
                        <div className="space-y-2 relative" ref={cityDropdownRef}>
                          <Label className="text-sm font-semibold text-gray-800 flex items-center justify-between">
                            <span>City <span className="text-red-500">*</span></span>
                            <span className="text-2xs text-gray-400 font-normal">Bengaluru, Delhi, Hyderabad</span>
                          </Label>
                          <div className="relative">
                            <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
                            <Input
                              placeholder="Type or select city (Bengaluru, Delhi, Hyderabad)"
                              value={city}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCity(val);
                                setCitySearchQuery(val);
                                setIsCityDropdownOpen(true);
                                clearFieldError("city");
                                const match = lookupCity(val);
                                if (match?.state && !state) {
                                  setState(match.state);
                                  clearFieldError("state");
                                }
                              }}
                              onFocus={() => setIsCityDropdownOpen(true)}
                              className={`h-11 pl-9 pr-8 text-sm rounded-lg ${fieldErrors.city ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : "border-gray-300"}`}
                            />
                            {city && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCity("");
                                  setCitySearchQuery("");
                                  setIsCityDropdownOpen(false);
                                }}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 p-1"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>

                          {/* Filtered cities dropdown - full scrollable list of all 350+ cities */}
                          {isCityDropdownOpen && (
                            <div className="absolute z-30 left-0 right-0 mt-1 max-h-72 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-xl py-1 divide-y divide-gray-50 overscroll-contain">
                              {filteredIndianCities.length > 0 ? (
                                filteredIndianCities.map((cityName) => {
                                  const locMatch = lookupCity(cityName);
                                  const isSelected = city.toLowerCase() === cityName.toLowerCase();
                                  return (
                                    <button
                                      key={cityName}
                                      type="button"
                                      onClick={() => handleSelectCity(cityName)}
                                      className={`w-full text-left px-3.5 py-2.5 text-xs sm:text-sm hover:bg-gray-100 flex items-center justify-between transition-colors ${
                                        isSelected ? "bg-neutral-100 text-black font-bold" : "text-gray-700"
                                      }`}
                                    >
                                      <span>{cityName}</span>
                                      <div className="flex items-center gap-2">
                                        {locMatch?.state && (
                                          <span className="text-2xs text-gray-400 font-normal">
                                            {locMatch.state}
                                          </span>
                                        )}
                                        {isSelected && (
                                          <Check className="h-3.5 w-3.5 text-black shrink-0" />
                                        )}
                                      </div>
                                    </button>
                                  );
                                })
                              ) : (
                                <div className="px-3.5 py-2.5 text-xs text-gray-500">
                                  No preset match for "{city}". You can still use it as your city.
                                </div>
                              )}
                            </div>
                          )}

                          {fieldErrors.city && (
                            <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                              <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                              <span>{fieldErrors.city}</span>
                            </div>
                          )}
                        </div>

                        {/* State Field */}
                        <div className="space-y-2">
                          <Label className="text-sm font-semibold text-gray-800 flex items-center justify-between">
                            <span>State <span className="text-red-500">*</span></span>
                            <span className="text-2xs text-gray-400 font-normal">All 36 States & UTs</span>
                          </Label>
                          <Select 
                            value={state} 
                            onValueChange={(val) => {
                              setState(val);
                              clearFieldError("state");
                            }}
                          >
                            <SelectTrigger className={`h-11 text-sm rounded-lg ${fieldErrors.state ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : "border-gray-300"}`}>
                              <SelectValue placeholder="Select State" />
                            </SelectTrigger>
                            <SelectContent className="max-h-60 overflow-y-auto">
                              {indianStates.map((s) => (
                                <SelectItem key={s} value={s} className="text-sm">{s}</SelectItem>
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

                        {/* Pincode Field */}
                        <div className="space-y-2">
                          <Label className="text-sm font-semibold text-gray-800">
                            Pincode <span className="text-red-500">*</span>
                          </Label>
                          <div className="relative">
                            <Input
                              placeholder="Enter 6-digit pincode"
                              value={pincode}
                              maxLength={6}
                              onChange={(e) => handlePincodeChange(e.target.value)}
                              className={`h-11 text-sm rounded-lg ${fieldErrors.pincode ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : "border-gray-300"}`}
                            />
                          </div>

                          {fieldErrors.pincode && (
                            <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                              <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                              <span>{fieldErrors.pincode}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Step 2 Actions */}
                      <div className="flex items-center justify-between gap-3 pt-4 border-t border-gray-100">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleBack}
                          className="text-sm font-bold h-11 px-4 sm:px-5 rounded-lg border-gray-300 text-gray-700 flex items-center gap-2 shrink-0"
                        >
                          <ArrowLeft className="h-4 w-4 shrink-0" />
                          <span>Back</span>
                        </Button>
                        <Button
                          type="button"
                          onClick={handleNext}
                          className="bg-black hover:bg-neutral-800 text-white text-sm font-bold h-11 px-4 sm:px-6 rounded-lg flex items-center justify-center gap-2 shadow-sm shrink-0 whitespace-nowrap"
                        >
                          <span>Next: Specifications</span>
                          <ArrowRight className="h-4 w-4 shrink-0" />
                        </Button>
                      </div>
                    </motion.div>
                  )}

                  {/* ──────────────── STEP 3: Project Specifications ──────────────── */}
                  {currentStep === 3 && (
                    <motion.div
                      key="step-3"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25 }}
                      className="bg-white dark:bg-[#161618] rounded-xl p-4 sm:p-7 border border-gray-200 dark:border-[#27272a] shadow-xs space-y-6"
                    >
                      <h2 className="font-display text-lg font-bold text-gray-900 pb-3 border-b border-gray-100 flex items-center justify-between">
                        <span>3. Project Specifications</span>
                        <span className="text-xs text-gray-500 font-medium flex items-center gap-1">
                          <span className="text-red-500 font-bold">*</span> Compulsory fields
                        </span>
                      </h2>

                      {currentStepError && (
                        <div className="p-3.5 bg-red-50 border-2 border-red-500 rounded-xl text-red-800 text-sm font-bold flex items-center gap-2.5 shadow-xs animate-in fade-in">
                          <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                          <span>{currentStepError}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-2">
                          <Label className="text-sm font-semibold text-gray-800">Property Type <span className="text-red-500">*</span></Label>
                          <Select 
                            value={propertyType} 
                            onValueChange={(val) => {
                              setPropertyType(val);
                              clearFieldError("propertyType");
                            }}
                          >
                            <SelectTrigger className={`h-11 text-sm rounded-lg ${fieldErrors.propertyType ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : "border-gray-300"}`}>
                              <SelectValue placeholder="Select Property Type" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Independent House" className="text-sm">Independent House</SelectItem>
                              <SelectItem value="Apartment" className="text-sm">Apartment</SelectItem>
                              <SelectItem value="Villa" className="text-sm">Villa</SelectItem>
                              <SelectItem value="Commercial" className="text-sm">Commercial</SelectItem>
                            </SelectContent>
                          </Select>
                          {fieldErrors.propertyType && (
                            <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                              <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                              <span>{fieldErrors.propertyType}</span>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2">
                          <Label className="text-sm font-semibold text-gray-800">Total Area</Label>
                          <div className="flex gap-2.5">
                            <Input
                              placeholder="Enter area"
                              value={totalArea}
                              onChange={(e) => setTotalArea(e.target.value)}
                              className="h-11 text-sm rounded-lg flex-1 border-gray-300"
                            />
                            <Select value={areaUnit} onValueChange={setAreaUnit}>
                              <SelectTrigger className="w-28 h-11 text-sm rounded-lg border-gray-300">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Sq Ft" className="text-sm">Sq Ft</SelectItem>
                                <SelectItem value="Sq Yards" className="text-sm">Sq Yards</SelectItem>
                                <SelectItem value="Acres" className="text-sm">Acres</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-4">
                        <div className="space-y-2">
                          <Label className="text-sm font-semibold text-gray-800">Floors</Label>
                          <Select value={floors} onValueChange={setFloors}>
                            <SelectTrigger className="h-11 text-sm rounded-lg border-gray-300">
                              <SelectValue placeholder="Select Floors" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="1 Floor" className="text-sm">1 Floor</SelectItem>
                              <SelectItem value="2 Floors" className="text-sm">2 Floors</SelectItem>
                              <SelectItem value="3 Floors" className="text-sm">3 Floors</SelectItem>
                              <SelectItem value="4+ Floors" className="text-sm">4+ Floors</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-2">
                          <Label className="text-sm font-semibold text-gray-800">Bedrooms</Label>
                          <Select value={bedrooms} onValueChange={setBedrooms}>
                            <SelectTrigger className="h-11 text-sm rounded-lg border-gray-300">
                              <SelectValue placeholder="Select Bedrooms" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="1 BHK" className="text-sm">1 BHK</SelectItem>
                              <SelectItem value="2 BHK" className="text-sm">2 BHK</SelectItem>
                              <SelectItem value="3 BHK" className="text-sm">3 BHK</SelectItem>
                              <SelectItem value="4 BHK" className="text-sm">4 BHK</SelectItem>
                              <SelectItem value="5+ BHK" className="text-sm">5+ BHK</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-2">
                          <Label className="text-sm font-semibold text-gray-800">Bathrooms</Label>
                          <Select value={bathrooms} onValueChange={setBathrooms}>
                            <SelectTrigger className="h-11 text-sm rounded-lg border-gray-300">
                              <SelectValue placeholder="Select Bathrooms" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="1" className="text-sm">1</SelectItem>
                              <SelectItem value="2" className="text-sm">2</SelectItem>
                              <SelectItem value="3" className="text-sm">3</SelectItem>
                              <SelectItem value="4" className="text-sm">4</SelectItem>
                              <SelectItem value="5+" className="text-sm">5+</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-2">
                          <Label className="text-sm font-semibold text-gray-800 flex items-center justify-between">
                            <span>Expected Start Date</span>
                            <span className="text-2xs text-gray-400 font-normal">Year: 1900 – 2200</span>
                          </Label>
                          <Input
                            type="date"
                            min="1900-01-01"
                            max={completionDate ? completionDate : "2200-12-31"}
                            value={startDate}
                            onChange={(e) => handleStartDateChange(e.target.value)}
                            className={`h-11 text-sm rounded-lg ${fieldErrors.startDate ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : "border-gray-300"}`}
                          />
                          {fieldErrors.startDate && (
                            <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                              <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                              <span>{fieldErrors.startDate}</span>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2">
                          <Label className="text-sm font-semibold text-gray-800 flex items-center justify-between">
                            <span>Expected Completion Date</span>
                            <span className="text-2xs text-gray-400 font-normal">Must be after Start Date</span>
                          </Label>
                          <Input
                            type="date"
                            min={startDate ? startDate : "1900-01-01"}
                            max="2200-12-31"
                            value={completionDate}
                            onChange={(e) => handleCompletionDateChange(e.target.value)}
                            className={`h-11 text-sm rounded-lg ${fieldErrors.completionDate ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : "border-gray-300"}`}
                          />
                          {fieldErrors.completionDate && (
                            <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                              <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                              <span>{fieldErrors.completionDate}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Step 3 Actions */}
                      <div className="flex items-center justify-between gap-3 pt-4 border-t border-gray-100">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleBack}
                          className="text-sm font-bold h-11 px-4 sm:px-5 rounded-lg border-gray-300 text-gray-700 flex items-center gap-2 shrink-0"
                        >
                          <ArrowLeft className="h-4 w-4 shrink-0" />
                          <span>Back</span>
                        </Button>
                        <Button
                          type="button"
                          onClick={handleNext}
                          className="bg-black hover:bg-neutral-800 text-white text-sm font-bold h-11 px-4 sm:px-6 rounded-lg flex items-center justify-center gap-2 shadow-sm shrink-0 whitespace-nowrap"
                        >
                          <span>Next: Photos & Contact</span>
                          <ArrowRight className="h-4 w-4 shrink-0" />
                        </Button>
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
                      <div className="bg-white rounded-xl p-4 sm:p-7 border border-gray-200 shadow-xs space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                          <h2 className="font-display text-lg font-bold text-gray-900">
                            4. Add Photos & Documents (Optional)
                          </h2>
                          {uploadedFiles.length > 0 && (
                            <span className="text-sm font-semibold text-neutral-900">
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
                              const items: UploadedItem[] = files.map((f) => {
                                const isImg = f.type.startsWith("image/");
                                return {
                                  name: f.name,
                                  size: f.size,
                                  file: f,
                                  isImage: isImg,
                                  previewUrl: isImg ? URL.createObjectURL(f) : undefined,
                                };
                              });
                              setUploadedFiles((prev) => [...prev, ...items].slice(0, 10));
                              toast.success(`${files.length} file(s) added`);
                            }
                          }}
                          className="border-2 border-dashed border-gray-300 dark:border-[#333337] hover:border-gray-500 dark:hover:border-gray-400 rounded-xl p-8 text-center bg-gray-50/50 dark:bg-[#18181b] hover:bg-gray-100/50 dark:hover:bg-[#202023] transition-all cursor-pointer group"
                        >
                          <UploadCloud className="h-10 w-10 text-gray-400 group-hover:text-gray-700 mx-auto mb-2 transition-colors" />
                          <p className="text-sm font-bold text-gray-800">
                            <span className="hidden md:inline">Drag & drop files here or </span><span className="text-black font-semibold underline">Click to upload</span>
                          </p>
                          <p className="hidden md:block text-xs text-gray-500 mt-1">
                            You can upload photos, site drawings, or documents (Max 10 files, 10MB each)
                          </p>
                        </div>

                        {uploadedFiles.length > 0 && (
                          <div className="space-y-2 pt-2">
                            <p className="text-sm font-bold text-gray-700">Selected Files ({uploadedFiles.length}):</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {uploadedFiles.map((file, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-center justify-between p-2.5 rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#161618] shadow-2xs hover:border-gray-300 dark:hover:border-[#333337] text-sm"
                                >
                                  <div className="flex items-center gap-3 truncate pr-2">
                                    {file.isImage && file.previewUrl ? (
                                      <div className="h-11 w-11 rounded-lg overflow-hidden bg-gray-100 shrink-0 border border-gray-200">
                                        <img src={file.previewUrl} alt={file.name} className="h-full w-full object-cover" />
                                      </div>
                                    ) : (
                                      <div className="h-11 w-11 rounded-lg bg-gray-100 flex items-center justify-center shrink-0 border border-gray-200 text-gray-500">
                                        <FileText className="h-5 w-5" />
                                      </div>
                                    )}
                                    <div className="truncate">
                                      <p className="font-semibold text-gray-900 truncate text-xs sm:text-sm">{file.name}</p>
                                      <p className="text-2xs text-gray-400">
                                        {(file.size / (1024 * 1024)).toFixed(2)} MB • {file.isImage ? "Image" : "Document"}
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      removeUploadedFile(idx);
                                    }}
                                    className="p-1.5 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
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
                      <div className="bg-white dark:bg-[#161618] rounded-xl p-4 sm:p-7 border border-gray-200 dark:border-[#27272a] shadow-xs space-y-5">
                        <h2 className="font-display text-lg font-bold text-gray-900 pb-3 border-b border-gray-100">
                          5. Your Contact Information
                        </h2>

                        {currentStepError && (
                          <div className="p-3.5 bg-red-50 border-2 border-red-500 rounded-xl text-red-800 text-sm font-bold flex items-center gap-2.5 shadow-xs animate-in fade-in">
                            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                            <span>{currentStepError}</span>
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                          {/* Name Field - default from account */}
                          <div className="space-y-2">
                            <Label className="text-sm font-semibold text-gray-800">Your Name <span className="text-red-500">*</span></Label>
                            <Input
                              placeholder="Enter your name"
                              value={contactName}
                              onChange={(e) => {
                                setContactName(e.target.value);
                                clearFieldError("contactName");
                              }}
                              required
                              className={`h-11 text-sm rounded-lg ${fieldErrors.contactName ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : "border-gray-300"}`}
                            />
                            {fieldErrors.contactName && (
                              <div className="p-2.5 bg-red-50 border border-red-300 rounded-lg text-red-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs mt-1.5 animate-in fade-in">
                                <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                                <span>{fieldErrors.contactName}</span>
                              </div>
                            )}
                          </div>

                          {/* Email Field - Editable */}
                          <div className="space-y-2">
                            <Label className="text-sm font-semibold text-gray-800">
                              Email (Optional)
                            </Label>
                            <Input
                              type="email"
                              placeholder="e.g. yourname@example.com"
                              value={contactEmail}
                              onChange={(e) => {
                                setContactEmail(e.target.value);
                                clearFieldError("contactEmail");
                              }}
                              className={`h-11 text-sm rounded-lg ${
                                fieldErrors.contactEmail
                                  ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400"
                                  : "border-gray-300"
                              }`}
                            />
                            {fieldErrors.contactEmail && (
                              <p className="text-xs text-red-600 font-semibold mt-1">
                                {fieldErrors.contactEmail}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Mobile Number Field - Sufficient, compact width on desktop */}
                        <div className="space-y-2 max-w-md">
                          <div className="flex items-center justify-between flex-wrap gap-1">
                            <Label className="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
                              Mobile Number <span className="text-red-500">*</span>
                            </Label>
                            {isOtpVerified && contactPhone.length === 10 ? (
                              <span className="text-xs text-neutral-900 font-bold flex items-center gap-1 bg-neutral-100 px-2.5 py-0.5 rounded border border-neutral-300">
                                <CheckCircle2 className="h-3.5 w-3.5 text-neutral-900" /> Verified
                              </span>
                            ) : contactPhone.length === 10 ? (
                              <span className="text-xs text-amber-800 font-bold flex items-center gap-1 bg-amber-50 px-2.5 py-0.5 rounded border border-amber-300">
                                <AlertTriangle className="h-3 w-3 text-amber-600" /> OTP Verification Required
                              </span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                            <span className="h-11 px-3 bg-gray-100 border border-gray-300 rounded-lg flex items-center text-sm font-semibold text-gray-600 select-none shrink-0">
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
                              className={`h-11 text-sm rounded-lg w-full sm:w-64 max-w-[280px] font-mono tracking-wide bg-white ${fieldErrors.contactPhone ? "border-red-500 bg-red-50/20 focus-visible:ring-red-400" : "border-gray-300"}`}
                            />
                            {contactPhone.length === 10 && !isOtpVerified && !showOtpInput && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isSendingOtp}
                                onClick={handleSendPhoneOtp}
                                className="h-11 px-3.5 text-sm font-bold text-black border-gray-300 bg-gray-50 hover:bg-gray-100 shrink-0 whitespace-nowrap"
                              >
                                {isSendingOtp ? (
                                  <span className="flex items-center gap-1">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Sending...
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
                            <div className="p-3.5 bg-gray-50 border border-gray-200 rounded-xl space-y-2.5 mt-2">
                              <div className="flex items-center justify-between text-xs sm:text-sm">
                                <span className="font-bold text-gray-900 flex items-center gap-1.5">
                                  <KeyRound className="h-4 w-4 text-black" />
                                  Enter 6-digit OTP sent to +91 {contactPhone}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => { setShowOtpInput(false); setOtpCode(""); }}
                                  className="text-xs text-gray-500 hover:text-gray-700 underline"
                                >
                                  Cancel
                                </button>
                              </div>
                              <div className="flex items-center gap-2.5 flex-wrap">
                                <Input
                                  type="text"
                                  inputMode="numeric"
                                  placeholder="6-digit OTP"
                                  value={otpCode}
                                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                                  maxLength={6}
                                  className="h-10 text-sm font-mono tracking-widest bg-white border-gray-300 w-32 text-center font-bold"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={otpCode.length !== 6 || isVerifyingOtp}
                                  onClick={handleVerifyPhoneOtp}
                                  className="h-10 px-4 text-sm font-bold bg-black hover:bg-neutral-800 text-white"
                                >
                                  {isVerifyingOtp ? "Verifying..." : "Confirm OTP"}
                                </Button>
                                {otpTimer > 0 ? (
                                  <span className="text-xs text-gray-500">Resend in {otpTimer}s</span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={handleSendPhoneOtp}
                                    disabled={isSendingOtp}
                                    className="text-xs font-semibold text-black hover:underline"
                                  >
                                    Resend
                                  </button>
                                )}
                              </div>
                              <p className="text-xs text-gray-600">
                                Enter the 6-digit OTP sent to your phone number to verify and complete your project submission.
                              </p>
                            </div>
                          )}

                          {/* Status Helper Notes */}
                          {isOtpVerified && contactPhone.length === 10 ? (
                            <p className="text-xs text-neutral-800 flex items-center gap-1 font-medium">
                              <CheckCircle2 className="h-3.5 w-3.5 text-neutral-800" /> Genuine number verified with OTP.
                            </p>
                          ) : contactPhone.length === 10 ? (
                            <p className="text-xs text-amber-700 font-medium">
                              Mobile verification is required. Click "Verify with OTP" or "Post Project" to receive your OTP.
                            </p>
                          ) : (
                            <p className="text-xs text-neutral-600 font-medium">
                              Please provide a valid 10-digit mobile number.
                            </p>
                          )}
                        </div>

                        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl flex items-center gap-3 mt-2 shadow-2xs">
                          <input
                            type="checkbox"
                            id="allowPhoneCalls"
                            checked={allowPhoneCalls}
                            onChange={(e) => setAllowPhoneCalls(e.target.checked)}
                            className="rounded border-neutral-700 bg-neutral-800 text-white focus:ring-0 h-4.5 w-4.5 cursor-pointer accent-white shrink-0"
                          />
                          <label htmlFor="allowPhoneCalls" className="text-xs sm:text-sm text-white cursor-pointer select-none font-bold flex items-center gap-2">
                            <Phone className="h-4 w-4 text-white shrink-0" />
                            <span>Allow verified contractors to call me directly (Recommended)</span>
                          </label>
                        </div>
                      </div>

                      {/* Final Step Actions */}
                      <div className="flex items-center justify-between gap-3 pt-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleBack}
                          className="text-sm font-bold h-11 px-4 sm:px-5 rounded-lg border-gray-300 text-gray-700 flex items-center gap-2 shrink-0"
                        >
                          <ArrowLeft className="h-4 w-4 shrink-0" />
                          <span>Back</span>
                        </Button>
                        <Button
                          type="submit"
                          disabled={isSubmitting}
                          className="bg-black hover:bg-neutral-800 text-white text-sm font-bold h-11 px-6 sm:px-8 rounded-lg shadow-sm transition-colors flex items-center justify-center gap-2 shrink-0 whitespace-nowrap"
                        >
                          {isSubmitting ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                              <span>Posting...</span>
                            </>
                          ) : (
                            <span>Post Project</span>
                          )}
                        </Button>
                      </div>

                      <div className="text-center text-sm text-gray-400 pt-2">
                        Your information is safe and secure with us.
                      </div>
                    </motion.div>
                  )}

                </form>
              </div>

              {/* ── Right Sidebar: Benefits & Tips Cards (Collapsible Accordion) ── */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-1 pt-1 lg:pt-0">
                  <HelpCircle className="h-5 w-5 text-gray-900 shrink-0" />
                  <h3 className="font-display font-bold text-lg sm:text-xl text-gray-900 tracking-tight">
                    FAQs
                  </h3>
                </div>

                {/* Card 1: Project Posting Benefits */}
                <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden transition-all">
                  <button
                    type="button"
                    onClick={() => toggleSidebarCard("benefits")}
                    className="w-full flex items-center justify-between p-4 sm:p-5 text-left font-display font-bold text-sm sm:text-base text-gray-900 hover:bg-gray-50/80 transition-colors focus:outline-none"
                    aria-expanded={Boolean(openSidebarCards["benefits"])}
                  >
                    <span>Project Posting Benefits</span>
                    <ChevronDown
                      className={`h-4.5 w-4.5 text-gray-500 transition-transform duration-200 shrink-0 ${
                        openSidebarCards["benefits"] ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {openSidebarCards["benefits"] && (
                    <div className="px-5 pb-5 pt-2 border-t border-gray-100 space-y-4 text-sm animate-in fade-in duration-200">
                      <div>
                        <p className="font-bold text-sm text-gray-900">Receive Multiple Quotes</p>
                        <p className="hidden md:block text-xs sm:text-sm text-gray-600 mt-0.5">Get competitive quotes from interested contractors</p>
                      </div>

                      <div>
                        <p className="font-bold text-sm text-gray-900">Save Time & Effort</p>
                        <p className="hidden md:block text-xs sm:text-sm text-gray-600 mt-0.5">Let contractors come to you, save time in searching</p>
                      </div>

                      <div>
                        <p className="font-bold text-sm text-gray-900">100% Free Service</p>
                        <p className="hidden md:block text-xs sm:text-sm text-gray-600 mt-0.5">Posting a project is completely free with no hidden charges</p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Card 2: Tips for Better Responses */}
                <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden transition-all">
                  <button
                    type="button"
                    onClick={() => toggleSidebarCard("tips")}
                    className="w-full flex items-center justify-between p-4 sm:p-5 text-left font-display font-bold text-sm sm:text-base text-gray-900 hover:bg-gray-50/80 transition-colors focus:outline-none"
                    aria-expanded={Boolean(openSidebarCards["tips"])}
                  >
                    <span>Tips for Better Responses</span>
                    <ChevronDown
                      className={`h-4.5 w-4.5 text-gray-500 transition-transform duration-200 shrink-0 ${
                        openSidebarCards["tips"] ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {openSidebarCards["tips"] && (
                    <div className="px-5 pb-5 pt-2 border-t border-gray-100 space-y-2.5 text-sm text-gray-600 animate-in fade-in duration-200">
                      <p>Provide clear project details</p>
                      <p>Add accurate measurements</p>
                      <p>Specify measurements & timeline</p>
                      <p>Share reference photos</p>
                      <p>Be specific about requirements</p>
                    </div>
                  )}
                </div>

                {/* Card 3: What happens next? */}
                <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden transition-all">
                  <button
                    type="button"
                    onClick={() => toggleSidebarCard("next")}
                    className="w-full flex items-center justify-between p-4 sm:p-5 text-left font-display font-bold text-sm sm:text-base text-gray-900 hover:bg-gray-50/80 transition-colors focus:outline-none"
                    aria-expanded={Boolean(openSidebarCards["next"])}
                  >
                    <span>What happens next?</span>
                    <ChevronDown
                      className={`h-4.5 w-4.5 text-gray-500 transition-transform duration-200 shrink-0 ${
                        openSidebarCards["next"] ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {openSidebarCards["next"] && (
                    <div className="px-5 pb-5 pt-2 border-t border-gray-100 space-y-2.5 text-sm text-gray-600 animate-in fade-in duration-200">
                      <p>1. You post your project details</p>
                      <p>2. Interested contractors will send their quotes</p>
                      <p>3. Compare quotes, reviews & ratings</p>
                      <p>4. Choose the best contractor and start your project</p>
                    </div>
                  )}
                </div>

                {/* Card 4: Need Help? */}
                <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden transition-all">
                  <button
                    type="button"
                    onClick={() => toggleSidebarCard("help")}
                    className="w-full flex items-center justify-between p-4 sm:p-5 text-left font-display font-bold text-sm sm:text-base text-gray-900 hover:bg-gray-50/80 transition-colors focus:outline-none"
                    aria-expanded={Boolean(openSidebarCards["help"])}
                  >
                    <span>Need Help?</span>
                    <ChevronDown
                      className={`h-4.5 w-4.5 text-gray-500 transition-transform duration-200 shrink-0 ${
                        openSidebarCards["help"] ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {openSidebarCards["help"] && (
                    <div className="px-5 pb-5 pt-3 border-t border-gray-100 space-y-2.5 animate-in fade-in duration-200">
                      <Button 
                        variant="outline" 
                        onClick={() => {
                          setSupportInitialTab("new");
                          setIsSupportModalOpen(true);
                        }}
                        className="w-full text-xs font-bold h-9 gap-2 border-neutral-800 text-black hover:bg-black hover:text-white transition-colors justify-start px-3"
                      >
                        <Headphones className="h-3.5 w-3.5" /> Contact Support
                      </Button>
                      <Button 
                        variant="outline" 
                        onClick={() => {
                          setSupportInitialTab("history");
                          setIsSupportModalOpen(true);
                        }}
                        className="w-full text-xs font-bold h-9 gap-2 border-gray-300 text-black hover:bg-neutral-100 transition-colors justify-start px-3"
                      >
                        <Clock className="h-3.5 w-3.5" /> My Support Requests
                      </Button>
                    </div>
                  )}
                </div>

              </div>
            </div>
            )
          ) : null}
        </div>
      </div>

      <SupportModal
        isOpen={isSupportModalOpen}
        onClose={() => setIsSupportModalOpen(false)}
        defaultCategory="Project & Quotes Help"
        initialTab={supportInitialTab}
      />

      <ProjectBriefDetailModal
        isOpen={Boolean(selectedBriefJob)}
        onClose={() => setSelectedBriefJob(null)}
        job={selectedBriefJob}
        hasInterest={selectedBriefJob ? myInterests.has(selectedBriefJob.id) : false}
        onToggleInterest={(jobId) => handleInterest(jobId)}
        isLiked={selectedBriefJob ? likedProjectIds.has(selectedBriefJob.id) : false}
        onToggleLike={(job) => handleToggleLikeProject(job)}
      />

      {/* ── Edit Project Modal (Updates live in Browse Open Projects) ── */}
      {editingProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl border border-gray-200 overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-neutral-900 text-white shrink-0">
              <div>
                <h3 className="font-display font-bold text-base sm:text-lg flex items-center gap-2">
                  <Edit3 className="h-4 w-4 text-white" />
                  Edit Project Details
                </h3>
                <p className="text-xs text-neutral-300">
                  Updates will instantly reflect across Browse Open Projects for contractors.
                </p>
              </div>
              <button
                onClick={() => setEditingProject(null)}
                className="text-neutral-400 hover:text-white p-1.5 rounded-lg hover:bg-neutral-800 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="overflow-y-auto p-6 space-y-6 text-xs flex-1">
              {/* 1. Basic Info & Project Type */}
              <div className="space-y-3 p-4 bg-neutral-50/70 rounded-xl border border-neutral-200/80">
                <div className="flex items-center gap-1.5 font-bold text-gray-900 text-sm border-b pb-2">
                  <Briefcase className="h-4 w-4 text-black" />
                  <span>1. Basic Project Information</span>
                </div>

                <div>
                  <Label className="text-xs font-bold text-gray-700 mb-1 block">Project Title *</Label>
                  <Input
                    value={editTitle}
                    onChange={(e) => setEditTitle(autoCapitalizeFirstLetter(e.target.value))}
                    onBlur={() => setEditTitle(toSentenceCase(editTitle.trim()))}
                    className="text-xs border-gray-300 h-10 bg-white"
                    placeholder="e.g. 3 BHK Villa Construction"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <Label className="text-xs font-bold text-gray-700 mb-1 block">Project Type *</Label>
                    <Select value={editProjectType} onValueChange={(val) => setEditProjectType(val)}>
                      <SelectTrigger className="text-xs border-gray-300 h-10 bg-white">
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
                  </div>

                  <div>
                    <Label className="text-xs font-bold text-gray-700 mb-1 block">Project Status</Label>
                    <Select value={editStatus} onValueChange={(val) => setEditStatus(val)}>
                      <SelectTrigger className="text-xs border-gray-300 h-10 bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="open">Open</SelectItem>
                        <SelectItem value="paused">Paused / In Review</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-xs font-bold text-gray-700 mb-1 block">Visibility</Label>
                    <Select value={editVisibility} onValueChange={(val: "public" | "private") => setEditVisibility(val)}>
                      <SelectTrigger className="text-xs border-gray-300 h-10 bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="public">Public (Open Board)</SelectItem>
                        <SelectItem value="private">Private (Direct Quotes Only)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Services Chips */}
                <div className="space-y-1.5 pt-1">
                  <Label className="text-xs font-bold text-gray-700 block">
                    Contractor Trades / Services Required (Select all that apply)
                  </Label>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {serviceChips.map((chip) => {
                      const isSelected = editSelectedServices.includes(chip);
                      return (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => toggleEditService(chip)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1 ${
                            isSelected
                              ? "bg-black border-black text-white shadow-2xs"
                              : "bg-white border-gray-300 text-gray-700 hover:bg-gray-100"
                          }`}
                        >
                          {isSelected && <Check className="h-3 w-3 text-white" />}
                          {chip}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 2. Location & Site Address */}
              <div className="space-y-3 p-4 bg-neutral-50/70 rounded-xl border border-neutral-200/80">
                <div className="flex items-center gap-1.5 font-bold text-gray-900 text-sm border-b pb-2">
                  <MapPin className="h-4 w-4 text-neutral-800" />
                  <span>2. Location & Site Address</span>
                </div>

                <div>
                  <Label className="text-xs font-bold text-gray-700 mb-1 block">Full Street Address</Label>
                  <Input
                    value={editFullAddress}
                    onChange={(e) => setEditFullAddress(e.target.value)}
                    className="text-xs border-gray-300 h-10 bg-white"
                    placeholder="Plot / House No, Street, Landmark..."
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <Label className="text-xs font-bold text-gray-700 mb-1 block flex items-center justify-between">
                      <span>Pincode</span>
                      {isResolvingEditPincode && (
                        <span className="text-[10px] text-neutral-700 font-semibold flex items-center gap-1">
                          <Loader2 className="h-3 w-3 animate-spin" /> Verifying...
                        </span>
                      )}
                    </Label>
                    <Input
                      maxLength={6}
                      value={editPincode}
                      onChange={(e) => handleEditPincodeChange(e.target.value)}
                      className="text-xs border-gray-300 h-10 bg-white font-mono"
                      placeholder="6-digit PIN"
                    />
                  </div>

                  <div>
                    <Label className="text-xs font-bold text-gray-700 mb-1 block">City *</Label>
                    <Select value={editCity} onValueChange={(val) => setEditCity(val)}>
                      <SelectTrigger className="text-xs border-gray-300 h-10 bg-white">
                        <SelectValue placeholder="Select City" />
                      </SelectTrigger>
                      <SelectContent className="max-h-56">
                        {indianCities.map((c) => (
                          <SelectItem key={c} value={c} className="text-xs">
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-xs font-bold text-gray-700 mb-1 block">State</Label>
                    <Select value={editState} onValueChange={(val) => setEditState(val)}>
                      <SelectTrigger className="text-xs border-gray-300 h-10 bg-white">
                        <SelectValue placeholder="Select State" />
                      </SelectTrigger>
                      <SelectContent className="max-h-56">
                        {indianStates.map((st) => (
                          <SelectItem key={st} value={st} className="text-xs">
                            {st}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* 3. Project Specifications & Budget */}
              <div className="space-y-3 p-4 bg-neutral-50/70 rounded-xl border border-neutral-200/80">
                <div className="flex items-center gap-1.5 font-bold text-gray-900 text-sm border-b pb-2">
                  <ScrewwIcon className="h-4 w-4" />
                  <span>3. Project Specifications & Timeline</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs font-bold text-gray-700 mb-1 block">Property Type</Label>
                    <Select value={editPropertyType} onValueChange={(val) => setEditPropertyType(val)}>
                      <SelectTrigger className="text-xs border-gray-300 h-10 bg-white">
                        <SelectValue placeholder="Select Property Type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Independent House" className="text-xs">Independent House</SelectItem>
                        <SelectItem value="Apartment" className="text-xs">Apartment</SelectItem>
                        <SelectItem value="Villa" className="text-xs">Villa</SelectItem>
                        <SelectItem value="Commercial" className="text-xs">Commercial</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-xs font-bold text-gray-700 mb-1 block">Built-up Area & Unit</Label>
                    <div className="flex gap-2">
                      <Input
                        value={editTotalArea}
                        onChange={(e) => setEditTotalArea(e.target.value)}
                        placeholder="e.g. 2400"
                        className="text-xs border-gray-300 h-10 bg-white flex-1"
                      />
                      <Select value={editAreaUnit} onValueChange={(val) => setEditAreaUnit(val)}>
                        <SelectTrigger className="text-xs border-gray-300 h-10 bg-white w-28">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Sq Ft" className="text-xs">Sq Ft</SelectItem>
                          <SelectItem value="Sq Yards" className="text-xs">Sq Yards</SelectItem>
                          <SelectItem value="Acres" className="text-xs">Acres</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label className="text-xs font-bold text-gray-700 mb-1 block">Floors</Label>
                    <Select value={editFloors} onValueChange={(val) => setEditFloors(val)}>
                      <SelectTrigger className="text-xs border-gray-300 h-10 bg-white">
                        <SelectValue placeholder="Floors" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1 Floor" className="text-xs">1 Floor</SelectItem>
                        <SelectItem value="2 Floors" className="text-xs">2 Floors</SelectItem>
                        <SelectItem value="3 Floors" className="text-xs">3 Floors</SelectItem>
                        <SelectItem value="4+ Floors" className="text-xs">4+ Floors</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-xs font-bold text-gray-700 mb-1 block">Bedrooms</Label>
                    <Select value={editBedrooms} onValueChange={(val) => setEditBedrooms(val)}>
                      <SelectTrigger className="text-xs border-gray-300 h-10 bg-white">
                        <SelectValue placeholder="Bedrooms" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1 BHK" className="text-xs">1 BHK</SelectItem>
                        <SelectItem value="2 BHK" className="text-xs">2 BHK</SelectItem>
                        <SelectItem value="3 BHK" className="text-xs">3 BHK</SelectItem>
                        <SelectItem value="4 BHK" className="text-xs">4 BHK</SelectItem>
                        <SelectItem value="5+ BHK" className="text-xs">5+ BHK</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-xs font-bold text-gray-700 mb-1 block">Bathrooms</Label>
                    <Select value={editBathrooms} onValueChange={(val) => setEditBathrooms(val)}>
                      <SelectTrigger className="text-xs border-gray-300 h-10 bg-white">
                        <SelectValue placeholder="Baths" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1" className="text-xs">1</SelectItem>
                        <SelectItem value="2" className="text-xs">2</SelectItem>
                        <SelectItem value="3" className="text-xs">3</SelectItem>
                        <SelectItem value="4" className="text-xs">4</SelectItem>
                        <SelectItem value="5+" className="text-xs">5+</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs font-bold text-gray-700 mb-1 block">Expected Start Date</Label>
                    <Input
                      type="date"
                      min="1900-01-01"
                      max={editCompletionDate || "2200-12-31"}
                      value={editStartDate}
                      onChange={(e) => setEditStartDate(e.target.value)}
                      className="text-xs border-gray-300 h-10 bg-white"
                    />
                  </div>

                  <div>
                    <Label className="text-xs font-bold text-gray-700 mb-1 block">Target Completion Date</Label>
                    <Input
                      type="date"
                      min={editStartDate || "1900-01-01"}
                      max="2200-12-31"
                      value={editCompletionDate}
                      onChange={(e) => setEditCompletionDate(e.target.value)}
                      className="text-xs border-gray-300 h-10 bg-white"
                    />
                  </div>
                </div>

                <div>
                  <Label className="text-xs font-bold text-gray-700 mb-1 block">Budget Range</Label>
                  <Select value={editBudget} onValueChange={(val) => setEditBudget(val)}>
                    <SelectTrigger className="text-xs border-gray-300 h-10 bg-white">
                      <SelectValue placeholder="Select Budget Range" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="₹350 - ₹550 / sq.ft" className="text-xs">₹350 - ₹550 / sq.ft (Labor only)</SelectItem>
                      <SelectItem value="₹1,500 - ₹1,900 / sq.ft" className="text-xs">₹1,500 - ₹1,900 / sq.ft (Standard Civil / Structure)</SelectItem>
                      <SelectItem value="₹2,000 - ₹2,800 / sq.ft" className="text-xs">₹2,000 - ₹2,800 / sq.ft (Turnkey — Materials + Labor)</SelectItem>
                      <SelectItem value="₹2,800 - ₹4,000+ / sq.ft" className="text-xs">₹2,800 - ₹4,000+ / sq.ft (Premium & Custom Architecture)</SelectItem>
                      <SelectItem value="Below ₹5 Lakhs" className="text-xs">Below ₹5 Lakhs (Small works / repairs)</SelectItem>
                      <SelectItem value="₹5L - ₹15L" className="text-xs">₹5 Lakhs - ₹15 Lakhs</SelectItem>
                      <SelectItem value="₹15L - ₹50L" className="text-xs">₹15 Lakhs - ₹50 Lakhs</SelectItem>
                      <SelectItem value="₹50L+" className="text-xs">₹50 Lakhs+ (Large project)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* 4. Project Photos (Upload / Remove) */}
              <div className="space-y-3 p-4 bg-neutral-50/70 rounded-xl border border-neutral-200/80">
                <div className="flex items-center justify-between border-b pb-2">
                  <div className="flex items-center gap-1.5 font-bold text-gray-900 text-sm">
                    <ImageIcon className="h-4 w-4 text-gray-700" />
                    <span>4. Attached Photos & Drawings</span>
                  </div>
                  <span className="text-2xs font-bold text-gray-500">
                    {editImages.length} attached
                  </span>
                </div>

                <input
                  ref={editFileInputRef}
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={handleEditFileUpload}
                  className="hidden"
                />

                {editImages.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    {editImages.map((imgUrl, idx) => (
                      <div
                        key={idx}
                        className="group relative aspect-4/3 rounded-lg overflow-hidden border border-gray-200 bg-white shadow-2xs"
                      >
                        <img
                          src={imgUrl}
                          alt={`Project photo ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeEditImage(idx)}
                          title="Remove image"
                          className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/75 hover:bg-red-600 text-white transition-colors shadow-xs"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  disabled={isUploadingEditImages}
                  onClick={() => editFileInputRef.current?.click()}
                  className="w-full py-3 px-4 border-2 border-dashed border-gray-300 hover:border-gray-500 rounded-xl text-center bg-white hover:bg-gray-50 transition-all flex items-center justify-center gap-2 font-bold text-gray-700 cursor-pointer disabled:opacity-50"
                >
                  {isUploadingEditImages ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-black" />
                      <span>Attaching new photo(s)...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4 text-black" />
                      <span>Attach More Photos or Drawings</span>
                    </>
                  )}
                </button>
              </div>

              {/* 5. Contact Details & Privacy / Visibility Preferences */}
              <div className="space-y-3.5 p-4 bg-neutral-50/70 rounded-xl border border-neutral-200/80">
                <div className="flex items-center gap-1.5 font-bold text-gray-900 text-sm border-b pb-2">
                  <User className="h-4 w-4 text-gray-700" />
                  <span>5. Contact & Privacy Settings</span>
                </div>

                <div>
                  <Label className="text-xs font-bold text-gray-700 mb-1 block">Contact Name</Label>
                  <Input
                    value={editContactName}
                    onChange={(e) => setEditContactName(e.target.value)}
                    className="text-xs border-gray-300 h-10 bg-white"
                    placeholder="Your name"
                  />
                </div>

                {/* Phone & Direct Call Toggle */}
                <div className="p-3 bg-white rounded-lg border border-gray-200 space-y-2.5">
                  <div>
                    <Label className="text-xs font-bold text-gray-700 mb-1 block">Mobile Number</Label>
                    <div className="flex gap-2">
                      <span className="h-10 px-2.5 bg-gray-100 border border-gray-300 rounded-lg flex items-center text-xs font-semibold text-gray-600">
                        +91
                      </span>
                      <Input
                        type="tel"
                        maxLength={10}
                        value={editContactPhone}
                        onChange={(e) => setEditContactPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                        className="text-xs border-gray-300 h-10 bg-white font-mono flex-1"
                        placeholder="10-digit mobile number"
                      />
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5 pt-2 border-t border-gray-100">
                    <input
                      type="checkbox"
                      id="editAllowPhoneCalls"
                      checked={editAllowPhoneCalls}
                      onChange={(e) => setEditAllowPhoneCalls(e.target.checked)}
                      className="mt-0.5 rounded border-gray-300 text-black focus:ring-black h-4 w-4 cursor-pointer"
                    />
                    <label htmlFor="editAllowPhoneCalls" className="text-xs text-gray-700 cursor-pointer select-none">
                      <span className="font-bold flex items-center gap-1.5 text-gray-900">
                        <Phone className="h-3.5 w-3.5 text-gray-700" />
                        Show Mobile Number to Verified Contractors
                      </span>
                      <span className="text-gray-500 text-[11px] block mt-0.5">
                        {editAllowPhoneCalls
                          ? "Contractors can view your phone number to call directly or send quotes on WhatsApp."
                          : "Phone number is hidden. Contractors cannot see your phone."}
                      </span>
                    </label>
                  </div>
                </div>

                {/* Email & Display Toggle */}
                <div className="p-3 bg-white rounded-lg border border-gray-200 space-y-2.5">
                  <div>
                    <Label className="text-xs font-bold text-gray-700 mb-1 block">Email Address</Label>
                    <Input
                      type="email"
                      value={editContactEmail}
                      onChange={(e) => setEditContactEmail(e.target.value)}
                      className="text-xs border-gray-300 h-10 bg-white"
                      placeholder="e.g. user@example.com"
                    />
                  </div>

                  <div className="flex items-start gap-2.5 pt-2 border-t border-gray-100">
                    <input
                      type="checkbox"
                      id="editShowEmail"
                      checked={editShowEmail}
                      onChange={(e) => setEditShowEmail(e.target.checked)}
                      className="mt-0.5 rounded border-gray-300 text-black focus:ring-black h-4 w-4 cursor-pointer"
                    />
                    <label htmlFor="editShowEmail" className="text-xs text-gray-700 cursor-pointer select-none">
                      <span className="font-bold flex items-center gap-1.5 text-gray-900">
                        <Mail className="h-3.5 w-3.5 text-gray-700" />
                        Show Email Address to Contractors
                      </span>
                      <span className="text-gray-500 text-[11px] block mt-0.5">
                        {editShowEmail
                          ? "Contractors can view your email to send formal project bids and drawings."
                          : "Email address is hidden from the project brief."}
                      </span>
                    </label>
                  </div>
                </div>
              </div>

              {/* 6. Scope of Work & Description */}
              <div className="space-y-2 p-4 bg-neutral-50/70 rounded-xl border border-neutral-200/80">
                <div className="flex items-center justify-between border-b pb-2">
                  <div className="flex items-center gap-1.5 font-bold text-gray-900 text-sm">
                    <FileText className="h-4 w-4 text-black" />
                    <span>6. Detailed Scope & Notes</span>
                  </div>
                  <span className="text-[10px] text-gray-400">Pure description text</span>
                </div>
                <Textarea
                  rows={4}
                  value={editDescription}
                  onChange={(e) => setEditDescription(autoCapitalizeFirstLetter(e.target.value))}
                  onBlur={() => setEditDescription(toSentenceCase(editDescription.trim()))}
                  className="text-xs border-gray-300 font-sans leading-relaxed bg-white"
                  placeholder="Enter custom requirements, measurements, specific materials, architectural preferences..."
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between px-6 py-3.5 border-t border-gray-100 bg-neutral-50 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditingProject(null)}
                className="text-xs font-bold border-gray-300"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={isSavingEdit || isUploadingEditImages}
                onClick={handleSaveEdit}
                className="bg-black hover:bg-neutral-800 text-white text-xs font-bold gap-2 shadow-xs px-5"
              >
                {isSavingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                Save Changes
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Confirm Delete Project Modal (Removes live from Browse Open Projects) ── */}
      {confirmDeleteProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-gray-200 p-6 space-y-4">
            <div className="h-12 w-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="h-6 w-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="font-display font-bold text-base text-gray-900">
                Remove Project?
              </h3>
              <p className="text-xs text-gray-600">
                Are you sure you want to remove <span className="font-bold text-gray-900">"{confirmDeleteProject.title}"</span>?
              </p>
              <p className="text-xs text-red-600 bg-red-50 p-2.5 rounded-lg border border-red-100 mt-2 text-left">
                This project will be removed immediately from <strong>Browse Open Projects</strong>. Contractors will no longer be able to view or send quotes for it.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                disabled={Boolean(isDeletingProjectId)}
                onClick={() => setConfirmDeleteProject(null)}
                className="text-xs font-bold border-gray-300"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={Boolean(isDeletingProjectId)}
                onClick={handleConfirmDelete}
                className="bg-black hover:bg-neutral-800 text-white text-xs font-bold gap-2 shadow-xs"
              >
                {isDeletingProjectId ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Yes, Remove Project
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Contractor Responses Modal (Homeowner checks contractor profile & negotiates) ── */}
      <ContractorResponsesModal
        isOpen={Boolean(responsesProject)}
        onClose={() => setResponsesProject(null)}
        project={responsesProject}
      />

      {/* ── Standalone Solid Black Lightbox for direct ?viewPhoto= links ── */}
      {viewPhotoParam && (
        <div
          className="fixed inset-0 z-[999999] bg-[#000000] flex flex-col items-center justify-between p-3 sm:p-6 select-none animate-in fade-in duration-150"
          onClick={closeViewPhoto}
        >
          {/* Top Control Bar */}
          <div
            className="w-full max-w-5xl flex items-center justify-between text-white py-2 px-1 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs sm:text-sm font-semibold tracking-wide text-neutral-200 truncate">
                Project Plan & Photo Viewer
              </span>
            </div>

            <div className="flex items-center gap-2">
              <a
                href={viewPhotoParam}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-300 hover:text-white bg-neutral-900 border border-neutral-800 hover:bg-neutral-800 transition-colors"
                title="Open original file in new tab"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Open Original</span>
              </a>
              <button
                type="button"
                onClick={closeViewPhoto}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
                aria-label="Close photo view"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Photo Display Viewport */}
          <div
            className="relative w-full max-w-5xl flex-1 flex items-center justify-center p-2 min-h-0"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={viewPhotoParam}
              alt="Project Photo Preview"
              className="max-w-full max-h-[80vh] w-auto h-auto object-contain rounded-lg shadow-2xl border border-neutral-900"
            />
          </div>

          {/* Footer note */}
          <div
            className="w-full max-w-xl flex flex-col items-center gap-1 py-2 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-[11px] text-neutral-500">Click anywhere outside or press Escape to close</p>
          </div>
        </div>
      )}
    </Layout>
  );
};

export default JobBoard;
