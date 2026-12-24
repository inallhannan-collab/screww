import { useState, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getContractorContact } from "@/lib/privateData";
import { useAuth, isValidUUID } from "@/hooks/useAuth";
import { isContractorAccount as isContractorRoleUser } from "@/lib/roles";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Star, MapPin, Phone, CheckCircle, Check, Clock,
  Briefcase, Image as ImageIcon, MessageSquare,
  ChevronLeft, ChevronRight, ArrowLeft, Calendar, ShieldCheck, Award,
  TrendingUp, IndianRupee, Mail, ArrowRight, Loader2, AlertTriangle, Calculator, Send, Lock, Edit, Edit3, AlertCircle, User, Globe, Bookmark, MoreVertical, Share2, Camera
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogSrOnly,
} from "@/components/ui/dialog";
import ScrewwIcon from "@/components/ScrewwIcon";
import { motion } from "framer-motion";
import { toast } from "sonner";
import TrustBadge from "@/components/TrustBadge";
import StructuredBriefModal from "@/components/StructuredBriefModal";
import RequestCallbackModal from "@/components/RequestCallbackModal";
import WriteReviewModal from "@/components/WriteReviewModal";
import ContractorEditProfileModal from "@/components/ContractorEditProfileModal";
import ListPagination from "@/components/ListPagination";
import ContractorPostsFeed from "@/components/ContractorPostsFeed";
import ProjectExperienceTimeline from "@/components/ProjectExperienceTimeline";
import ProjectExperienceModal from "@/components/ProjectExperienceModal";
import {
  ProjectExperience,
  fetchContractorProjects,
  PROJECT_EXPERIENCE_UPDATED_EVENT,
} from "@/services/contractorExperienceService";
import { useQueryClient } from "@tanstack/react-query";
import { getDefaultTradeBanner, getDefaultTradeBio, normalizeCategoryToEnum } from "@/lib/tradeBanners";
import { isGenericContractorName, sanitizeContractorName } from "@/lib/contractorUtils";
import { publicOrigin } from "@/lib/siteUrl";
import { isContractorSaved, toggleSaveContractor, SAVED_CONTRACTORS_UPDATED_EVENT } from "@/services/savedContractorsService";

const REVIEWS_PER_PAGE = 6;

const isGenericName = isGenericContractorName;

export { getDefaultPricingForCategory } from "@/lib/tradeBanners";

const ContractorProfile = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentSection = searchParams.get("section");

  const openSection = (sectionKey: string) => {
    setSearchParams({ section: sectionKey });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goBackToTitles = () => {
    setSearchParams({});
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const sectionTitleMap: Record<string, string> = {
    "about": "About & Overview",
    "portfolio": "Portfolio & Projects",
    "recent-work": "Recent Work & Site Updates",
    "reviews": "Client Reviews & Testimonials",
    "contact": "Contact Information & Area"
  };
  const [activeNavTab, setActiveNavTab] = useState("overview");
  const queryClient = useQueryClient();
  const { user, role, loading, openAuthModal } = useAuth();
  const [isRequestingConsultation, setIsRequestingConsultation] = useState(false);
  const [isBriefModalOpen, setIsBriefModalOpen] = useState(false);
  const [isCallbackModalOpen, setIsCallbackModalOpen] = useState(false);
  const [isWriteReviewOpen, setIsWriteReviewOpen] = useState(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [reviewsPage, setReviewsPage] = useState(1);
  const [isContractorAccount, setIsContractorAccount] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isPortfolioModalOpen, setIsPortfolioModalOpen] = useState(false);
  const [isSeeAllPricesOpen, setIsSeeAllPricesOpen] = useState(false);
  const [isReviewsModalOpen, setIsReviewsModalOpen] = useState(false);
  const [liveAvailability, setLiveAvailability] = useState<"available" | "busy" | null>(null);

  // Past Projects & Experience Timeline state
  const [projectExperiences, setProjectExperiences] = useState<ProjectExperience[]>([]);
  const [isExperienceModalOpen, setIsExperienceModalOpen] = useState(false);
  const [editingExperience, setEditingExperience] = useState<ProjectExperience | null>(null);
  const [isMobileView, setIsMobileView] = useState(() => {
    if (typeof window !== "undefined") {
      return window.innerWidth < 1024;
    }
    return false;
  });

  useEffect(() => {
    const handleResize = () => {
      setIsMobileView(window.innerWidth < 1024);
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const y = window.scrollY;
          // Hysteresis threshold to prevent scroll jitter/fluctuation
          setIsScrolled((prev) => {
            if (!prev && y > 75) return true;
            if (prev && y < 35) return false;
            return prev;
          });
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const targetId = id;
    if (!targetId) return;
    const checkSaved = () => {
      setIsSaved(isContractorSaved(targetId, user?.id));
    };
    checkSaved();
    window.addEventListener(SAVED_CONTRACTORS_UPDATED_EVENT, checkSaved);
    window.addEventListener("storage", checkSaved);
    return () => {
      window.removeEventListener(SAVED_CONTRACTORS_UPDATED_EVENT, checkSaved);
      window.removeEventListener("storage", checkSaved);
    };
  }, [id, user?.id]);

  // If link was shared for a particular post, redirect to feed single-post view
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const postId = params.get("post");
    if (postId) {
      navigate(`/feed?post=${encodeURIComponent(postId)}`, { replace: true });
      return;
    }
    if (window.location.hash === "#posts-section") {
      const timer = setTimeout(() => {
        const el = document.getElementById("posts-section");
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [id, navigate]);

  const isContractorUser = isContractorRoleUser(user, role);


  useEffect(() => {
    let isMounted = true;
    const checkContractor = async () => {
      if (!user?.id || !isValidUUID(user.id)) return;
      if (isContractorUser) {
        if (isMounted) setIsContractorAccount(true);
        return;
      }
      try {
        const { data } = await supabase
          .from("contractor_profiles")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle();
        if (isMounted && data) {
          setIsContractorAccount(true);
        }
      } catch {
        // ignore
      }
    };
    if (user) {
      checkContractor();
    }
    return () => {
      isMounted = false;
    };
  }, [user, isContractorUser]);

  const cannotReviewAsContractor = isContractorUser || isContractorAccount;

  const { data: contractor, isLoading, error } = useQuery({
    queryKey: ["contractor-profile", id],
    queryFn: async () => {
      if (!id) throw new Error("Contractor ID is required");

      const cleanId = String(id).trim();
      const isUUID = isValidUUID(cleanId);
      let data: any = null;

      // Robust helper to query contractor_profiles with graceful fallback joins
      const PUBLIC_CONTRACTOR_COLS = "id, user_id, business_name, category, city, address, areas_served, years_experience, is_verified, approval_status, banner_url, pricing_min, pricing_max, bio, reference_contacts, trust_score, portfolio_images, created_at, updated_at";

      const fetchSupabaseContractor = async (field: "id" | "user_id", val: string) => {
        try {
          const { data: full, error: errFull } = await supabase
            .from("contractor_profiles")
            .select(`
              ${PUBLIC_CONTRACTOR_COLS},
              profiles:public_profiles (*),
              contractor_portfolio (*),
              trust_score_components (*)
            `)
            .eq(field, val)
            .maybeSingle();
          if (full && !errFull) return full;
        } catch { /* ignore */ }

        try {
          const { data: withProf, error: errProf } = await supabase
            .from("contractor_profiles")
            .select(`
              ${PUBLIC_CONTRACTOR_COLS},
              profiles:public_profiles (*),
              contractor_portfolio (*)
            `)
            .eq(field, val)
            .maybeSingle();
          if (withProf && !errProf) return withProf;
        } catch { /* ignore */ }

        try {
          const { data: base, error: errBase } = await supabase
            .from("contractor_profiles")
            .select(PUBLIC_CONTRACTOR_COLS)
            .eq(field, val)
            .maybeSingle();
          if (base && !errBase) return base;
        } catch { /* ignore */ }

        return null;
      };

      // 1. If UUID, check contractor_profiles by id or user_id
      if (isUUID) {
        data = await fetchSupabaseContractor("id", cleanId);
        if (!data) {
          data = await fetchSupabaseContractor("user_id", cleanId);
        }
      }

      // 2. Anonymous REST fetch fallback if Supabase client had auth/RLS hurdles
      if (!data && isUUID) {
        try {
          const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
          const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
          if (supabaseUrl && supabaseKey) {
            for (const col of ["id", "user_id"]) {
              const res = await fetch(
                `${supabaseUrl}/rest/v1/contractor_profiles?select=${PUBLIC_CONTRACTOR_COLS},profiles:public_profiles(*),contractor_portfolio(*)&${col}=eq.${cleanId}`,
                {
                  headers: {
                    apikey: supabaseKey,
                    Authorization: `Bearer ${supabaseKey}`,
                  },
                }
              );
              const arr = await res.json();
              if (Array.isArray(arr) && arr.length > 0) {
                data = arr[0];
                break;
              }
            }
          }
        } catch (e) {
          console.warn("Anon fetch fallback:", e);
        }
      }

      // 3. Check if cleanId is a phone number
      if (!data) {
        const cleanPhone = cleanId.replace(/\D/g, "").slice(-10);
        if (cleanPhone.length === 10) {
          try {
            const { data: prof } = await supabase
              .from("profiles")
              .select("id")
              .eq("phone", cleanPhone)
              .maybeSingle();
            if (prof?.id) {
              data = await fetchSupabaseContractor("user_id", prof.id);
            }
          } catch { /* ignore */ }
        }
      }

      // 4. Check if cleanId points to a feed post ID (e.g. post_123 or post-123)
      if (!data && (cleanId.startsWith("post_") || cleanId.startsWith("post-") || cleanId.startsWith("portfolio-"))) {
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith("screww_contractor_posts_")) {
              const raw = localStorage.getItem(k);
              if (raw) {
                const arr = JSON.parse(raw);
                if (Array.isArray(arr)) {
                  const m = arr.find((p: any) => p.id === cleanId);
                  if (m) {
                    const cid = m.contractorId || m.contractorUserId || k.replace("screww_contractor_posts_", "");
                    if (cid && cid !== cleanId) {
                      data = (await fetchSupabaseContractor("id", cid)) || (await fetchSupabaseContractor("user_id", cid));
                      if (data) break;
                    }
                  }
                }
              }
            }
          }
        } catch { /* ignore */ }
      }

      // 5. Check localStorage for contractor profile backups
      if (!data) {
        // Direct key
        try {
          const direct = localStorage.getItem(`screww_contractor_profile_${cleanId}`);
          if (direct) {
            const parsed = JSON.parse(direct);
            if (parsed) data = parsed;
          }
        } catch { /* ignore */ }

        // Default or me/contractor fallback
        if (!data && (cleanId === "contractor" || cleanId === "me")) {
          try {
            const def = localStorage.getItem("screww_contractor_profile");
            if (def) {
              const parsed = JSON.parse(def);
              if (parsed) data = parsed;
            }
          } catch { /* ignore */ }
        }

        // Scan all contractor profile keys in localStorage
        if (!data) {
          try {
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i);
              if (k && k.startsWith("screww_contractor_profile_")) {
                const raw = localStorage.getItem(k);
                if (raw) {
                  const parsed = JSON.parse(raw);
                  if (
                    parsed &&
                    (parsed.id === cleanId ||
                      parsed.user_id === cleanId ||
                      k.replace("screww_contractor_profile_", "") === cleanId ||
                      (cleanId === "contractor" && (parsed.business_name || parsed.id)))
                  ) {
                    data = parsed;
                    break;
                  }
                }
              }
            }
          } catch { /* ignore */ }
        }
      }

      // 6. If cleanId is 'contractor' or 'me', resolve the currently logged in user
      if (!data && (cleanId === "contractor" || cleanId === "me") && user?.id) {
        data = (await fetchSupabaseContractor("user_id", user.id)) || (await fetchSupabaseContractor("id", user.id));
      }

      // 7. Check by contractor business_name if slug or text name provided
      if (!data && cleanId.length >= 3 && cleanId !== "contractor" && cleanId !== "undefined" && cleanId !== "null") {
        try {
          const { data: byName } = await supabase
            .from("contractor_profiles")
            .select(`
              *,
              profiles:public_profiles (*),
              contractor_portfolio (*)
            `)
            .ilike("business_name", `%${cleanId}%`)
            .limit(1)
            .maybeSingle();
          if (byName) data = byName;
        } catch { /* ignore */ }
      }

      // 8. If cleanId is 'contractor', 'undefined', or empty, fallback to the first approved contractor in Supabase
      if (!data && (cleanId === "contractor" || cleanId === "undefined" || cleanId === "null")) {
        try {
          const { data: firstOne } = await supabase
            .from("contractor_profiles")
            .select(`
              *,
              profiles:public_profiles (*),
              contractor_portfolio (*)
            `)
            .eq("approval_status", "approved")
            .limit(1)
            .maybeSingle();
          if (firstOne) data = firstOne;
        } catch { /* ignore */ }
      }

      if (data) {
        // Fetch project requests separately to count ongoing/completed
        let projectsList: any[] = [];
        try {
          const { data: dbProjects } = await supabase
            .from("project_requests")
            .select("*")
            .eq("contractor_id", data.id);
          projectsList = dbProjects ? [...dbProjects] : [];
        } catch (e) {
          console.warn("Could not fetch project requests:", e);
        }

        try {
          const localProjectsKey = `screww_contractor_projects_${data.user_id || data.id}`;
          const localProjectsRaw = localStorage.getItem(localProjectsKey);
          if (localProjectsRaw) {
            const localProjects = JSON.parse(localProjectsRaw);
            if (Array.isArray(localProjects)) {
              const existingIds = new Set(projectsList.map((p: any) => p.id));
              for (const lp of localProjects) {
                if (!existingIds.has(lp.id)) {
                  projectsList.unshift(lp);
                }
              }
            }
          }
        } catch (e) { /* ignore */ }

        let directProfile: any = null;
        if (data.user_id) {
          try {
            const { data: pRec } = await supabase
              .from("public_profiles")
              .select("*")
              .eq("id", data.user_id)
              .maybeSingle();
            if (pRec) directProfile = pRec;
          } catch (e) { /* ignore */ }
        }

        const profileObj = directProfile || (Array.isArray(data.profiles) ? data.profiles[0] : data.profiles);

        const isOwner = Boolean(
          user && (
            user.id === data.user_id ||
            user.id === data.id ||
            (user.email && profileObj?.email && user.email.toLowerCase() === profileObj.email.toLowerCase()) ||
            (user.phone && profileObj?.phone && user.phone.slice(-10) === profileObj.phone.slice(-10))
          )
        );
        const userMeta = isOwner ? user?.user_metadata : {};

        let localData: any = {};
        if (isOwner) {
          try {
            const b = localStorage.getItem(`screww_contractor_profile_${data.user_id}`);
            if (b) {
              const parsed = JSON.parse(b);
              if (parsed.user_id === data.user_id || parsed.id === data.id) {
                localData = parsed;
              }
            }
          } catch (e) {
            console.warn("Could not read local backup in query:", e);
          }
        }

        const customBanner = (data.banner_url && data.banner_url !== "/contr_1.png" && data.banner_url !== "white")
          ? data.banner_url
          : (typeof data.reference_contacts === "object" && !Array.isArray(data.reference_contacts) && (data.reference_contacts as any)?.banner_url !== "white" ? (data.reference_contacts as any)?.banner_url : undefined);

        const mergedBannerUrl = customBanner || "/screww-default-banner.svg";

        const mergedBio = (data.bio && data.bio.trim() && data.bio !== "Professional contractor ready for your construction project." && !data.bio.includes("providing high-quality construction services") && !data.bio.includes("Welcome to"))
          ? data.bio.trim()
          : "";

        const rawBiz = data.business_name;
        const refName = (typeof data.reference_contacts === "object" && !Array.isArray(data.reference_contacts))
          ? (data.reference_contacts as any)?.business_name || (data.reference_contacts as any)?.full_name
          : null;

        const profileFullName = profileObj?.full_name?.trim();
        const localBiz = localData?.business_name?.trim() || localData?.full_name?.trim();

        const resolvedName = sanitizeContractorName([
          !isGenericName(rawBiz) ? rawBiz : null,
          profileFullName,
          localBiz,
          refName,
          rawBiz,
        ], "Contractor");

        const rawRates =
          (Array.isArray((data.reference_contacts as any)?.pricing_rates) && (data.reference_contacts as any).pricing_rates.length > 0 ? (data.reference_contacts as any).pricing_rates : null) ||
          (Array.isArray((data as any).pricing_rates) && (data as any).pricing_rates.length > 0 ? (data as any).pricing_rates : null) ||
          [];

        const primaryRateFromList = rawRates.find((r: any) => Number(r?.min) > 0 || Number(r?.pricing_min) > 0);

        const refPricingMin = (typeof data.reference_contacts === "object" && !Array.isArray(data.reference_contacts))
          ? (data.reference_contacts as any)?.pricing_min
          : undefined;

        const refPricingMax = (typeof data.reference_contacts === "object" && !Array.isArray(data.reference_contacts))
          ? (data.reference_contacts as any)?.pricing_max
          : undefined;

        const refSpecialty = (typeof data.reference_contacts === "object" && !Array.isArray(data.reference_contacts))
          ? (data.reference_contacts as any)?.specialty_title
          : null;

        const resolvedCategory = (data.category && data.category !== "general")
          ? data.category
          : (refSpecialty || data.category || "general");

        const resolvedPricingMin = Number(
          data.pricing_min ||
          refPricingMin ||
          primaryRateFromList?.min ||
          primaryRateFromList?.pricing_min ||
          0
        );

        const resolvedPricingMax = Number(
          data.pricing_max ||
          refPricingMax ||
          primaryRateFromList?.max ||
          primaryRateFromList?.pricing_max ||
          0
        );

        const refPricingUnit = (typeof data.reference_contacts === "object" && !Array.isArray(data.reference_contacts))
          ? (data.reference_contacts as any)?.pricing_unit
          : undefined;

        const resolvedPricingUnit =
          refPricingUnit ||
          primaryRateFromList?.unit ||
          (data as any).pricing_unit ||
          "sq.ft";

        const resolvedRates = rawRates.length > 0
          ? rawRates.map((r: any, idx: number) => ({
              id: r.id || `rate-${idx + 1}`,
              title: r.title || (idx === 0 ? "Standard Base Rate" : `Service Rate #${idx + 1}`),
              min: Number(r.min ?? r.pricing_min ?? resolvedPricingMin),
              max: r.max ? Number(r.max) : (idx === 0 && resolvedPricingMax > resolvedPricingMin ? resolvedPricingMax : undefined),
              unit: r.unit || r.pricing_unit || resolvedPricingUnit || "sq.ft",
            }))
          : resolvedPricingMin > 0
            ? [
                {
                  id: "primary",
                  title: "Standard Base Rate",
                  min: resolvedPricingMin,
                  max: resolvedPricingMax > resolvedPricingMin ? resolvedPricingMax : undefined,
                  unit: resolvedPricingUnit || "sq.ft",
                }
              ]
            : [];

        const resolvedAvatar =
          profileObj?.avatar_url ||
          (Array.isArray(data.profiles) ? (data.profiles[0] as any)?.avatar_url : (data.profiles as any)?.avatar_url) ||
          (data as any).avatar_url ||
          (typeof data.reference_contacts === "object" ? (data.reference_contacts as any)?.avatar_url : null);

        const mergedPortfolioImages =
          (Array.isArray(data.portfolio_images) && data.portfolio_images.length > 0)
            ? data.portfolio_images
            : (Array.isArray(data.contractor_portfolio) && data.contractor_portfolio.length > 0)
              ? data.contractor_portfolio.map((p: any) => p.image_url).filter(Boolean)
              : [];

        const refLanguages = (typeof data.reference_contacts === "object" && !Array.isArray(data.reference_contacts))
          ? (data.reference_contacts as any)?.languages
          : undefined;

        const resolvedLanguages = Array.isArray(refLanguages) && refLanguages.length > 0
          ? refLanguages
          : [];

        return {
          ...data,
          category: resolvedCategory,
          avatar_url: resolvedAvatar,
          business_name: resolvedName,
          bio: mergedBio,
          banner_url: mergedBannerUrl,
          pricing_min: resolvedPricingMin,
          pricing_max: resolvedPricingMax,
          pricing_unit: resolvedPricingUnit,
          pricing_rates: resolvedRates,
          portfolio_images: mergedPortfolioImages,
          languages: resolvedLanguages,
          projects: projectsList
        };
      }

      // Check if id corresponds to a profile in profiles table
      if (isUUID) {
        try {
          const { data: profRec } = await supabase
            .from("public_profiles")
            .select("*")
            .eq("id", id)
            .maybeSingle();

          if (profRec) {
            return {
              id: profRec.id,
              user_id: profRec.id,
              business_name: profRec.full_name || "Contractor",
              bio: "",
              category: "general",
              years_experience: 0,
              pricing_min: 0,
              pricing_max: 0,
              pricing_unit: "sq.ft",
              areas_served: [],
              is_verified: false,
              approval_status: "approved",
              trust_score: 85,
              portfolio_images: [],
              banner_url: "",
              profiles: profRec,
              contractor_portfolio: [],
              projects: []
            };
          }
        } catch (e) { /* ignore */ }
      }

      // Final fallback: if any approved contractor exists in Supabase, load them to avoid a broken link
      try {
        const { data: fallbackAny } = await supabase
          .from("contractor_profiles")
          .select("*, profiles:public_profiles(*), contractor_portfolio(*)")
          .eq("approval_status", "approved")
          .limit(1)
          .maybeSingle();
        if (fallbackAny) {
          const profObj = Array.isArray(fallbackAny.profiles) ? fallbackAny.profiles[0] : fallbackAny.profiles;
          return {
            ...fallbackAny,
            business_name: fallbackAny.business_name || profObj?.full_name || "Contractor",
            category: fallbackAny.category || "general",
            pricing_min: Number(fallbackAny.pricing_min || 0),
            pricing_max: Number(fallbackAny.pricing_max || 0),
            pricing_unit: (fallbackAny as any).pricing_unit || (fallbackAny as any).reference_contacts?.pricing_unit || "sq.ft",
            areas_served: Array.isArray(fallbackAny.areas_served) ? fallbackAny.areas_served : [],
            portfolio_images: Array.isArray(fallbackAny.portfolio_images) ? fallbackAny.portfolio_images : [],
            projects: []
          };
        }
      } catch { /* ignore */ }

      throw new Error("Contractor profile not found");
    },
    enabled: !!id,
    staleTime: 1000 * 60 * 3, // Cache for 3 minutes for instant fast navigation
  });

  const targetContractorId = contractor?.id || id;
  const isTargetUUID = Boolean(targetContractorId && isValidUUID(targetContractorId));
  const { data: reviews, isLoading: isLoadingReviews } = useQuery({
    queryKey: ["contractor-reviews", targetContractorId],
    queryFn: async () => {
      if (!isTargetUUID) return [];
      const { data, error } = await supabase
        .from("contractor_reviews")
        // homeowner_id links to both profiles and public_profiles: name the link (an ambiguous embed is
        // refused with PGRST201). Reviewer names are public data, so read them from public_profiles.
        .select("*, homeowner:public_profiles!contractor_reviews_homeowner_id_public_fkey(id, full_name, avatar_url)")
        .eq("contractor_id", targetContractorId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: isTargetUUID,
    staleTime: 1000 * 60 * 3,
  });

  // Find if current user already submitted a review for this contractor (placed before early returns for React hooks rules)
  const myReview = useMemo(() => {
    if (!user || !reviews) return null;
    return reviews.find((r: any) =>
      r.homeowner_id === user.id ||
      (user.id && (r.homeowner?.id === user.id || r.homeowner_id === (user as any).profile_id))
    ) || null;
  }, [user, reviews]);

  const isOwnProfile = useMemo(() => {
    if (!user || !contractor) return false;
    const profileEmail = (contractor.profiles as any)?.email;
    const profilePhone = (contractor.profiles as any)?.phone;
    const userPhone = user.phone || user.user_metadata?.phone || "";

    return Boolean(
      user.id === contractor.user_id ||
      user.id === contractor.id ||
      user.id === id ||
      (user.email && profileEmail && user.email.toLowerCase() === profileEmail.toLowerCase()) ||
      (userPhone && profilePhone && String(userPhone).replace(/\D/g, "").slice(-10) === String(profilePhone).replace(/\D/g, "").slice(-10))
    );
  }, [user, contractor, id]);

  // Listen for real-time / local work availability changes
  useEffect(() => {
    const handleAvailabilityUpdate = (e: any) => {
      if (contractor && (e.detail?.contractorId === contractor.id || e.detail?.userId === contractor.user_id)) {
        if (e.detail.status === "available" || e.detail.status === "busy") {
          setLiveAvailability(e.detail.status);
        }
      }
    };
    window.addEventListener("screww:availability_updated", handleAvailabilityUpdate);
    return () => window.removeEventListener("screww:availability_updated", handleAvailabilityUpdate);
  }, [contractor]);

  // The saved profile value is the truth; a live update in this tab (the owner toggling) wins until reload.
  const dbAvailability =
    typeof contractor?.reference_contacts === "object" && !Array.isArray(contractor?.reference_contacts)
      ? (contractor?.reference_contacts as { availability_status?: string } | null)?.availability_status
      : undefined;
  const contractorAvailability: "available" | "busy" =
    liveAvailability || (dbAvailability === "busy" ? "busy" : "available");

  // Load and sync project experiences for this contractor
  const loadProjectExperiences = useCallback(async () => {
    const targetCid = contractor?.id || (isOwnProfile ? user?.id : null);
    const altCid = contractor?.user_id || (isOwnProfile ? user?.id : null);
    if (!targetCid && !altCid) return;
    try {
      const list = await fetchContractorProjects(targetCid || "", isOwnProfile, altCid || undefined);
      setProjectExperiences(list);
    } catch (err) {
      console.warn("Could not load project experiences:", err);
    }
  }, [contractor?.id, contractor?.user_id, isOwnProfile, user?.id]);

  useEffect(() => {
    loadProjectExperiences();
  }, [loadProjectExperiences]);

  useEffect(() => {
    const handleExperiencesUpdated = () => {
      loadProjectExperiences();
    };
    window.addEventListener(PROJECT_EXPERIENCE_UPDATED_EVENT, handleExperiencesUpdated);
    window.addEventListener("storage", handleExperiencesUpdated);
    return () => {
      window.removeEventListener(PROJECT_EXPERIENCE_UPDATED_EVENT, handleExperiencesUpdated);
      window.removeEventListener("storage", handleExperiencesUpdated);
    };
  }, [loadProjectExperiences]);

  // If contractor has not completed onboarding, they must land on /onboarding
  useEffect(() => {
    if (isOwnProfile && contractor && contractor.onboarding_completed === false) {
      if (user?.id) {
        localStorage.setItem(`screww_onboarding_completed_${user.id}`, "false");
      }
      navigate("/onboarding", { replace: true });
    }
  }, [isOwnProfile, contractor, user?.id, navigate]);

  useEffect(() => {
    if (!contractor?.id) return;

    // Do NOT increment profile views when contractor views their own profile
    if (isOwnProfile) return;

    // Persistent unique viewer identification
    let visitorClientId = "";
    try {
      visitorClientId = localStorage.getItem("screww_visitor_client_id") || "";
      if (!visitorClientId) {
        visitorClientId = `client_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        localStorage.setItem("screww_visitor_client_id", visitorClientId);
      }
    } catch {
      visitorClientId = "guest";
    }

    const viewerIdentifier = user?.id ? `user_${user.id}` : `guest_${visitorClientId}`;

    // 1. Check local storage: if this user / device already viewed this profile, do NOT increment
    const viewedKey = `screww_profile_viewed_${contractor.id}_${viewerIdentifier}`;
    if (localStorage.getItem(viewedKey)) return;

    const recordUniqueView = async () => {
      try {
        // 2. Check DB unique viewers array on contractor profile
        const { data: latestCp } = await supabase
          .from("contractor_profiles")
          .select("reference_contacts")
          .eq("id", contractor.id)
          .maybeSingle();

        const refContacts = (typeof latestCp?.reference_contacts === "object" && latestCp?.reference_contacts)
          ? latestCp.reference_contacts
          : (typeof contractor.reference_contacts === "object" && contractor.reference_contacts ? contractor.reference_contacts : {});

        const existingViewers: string[] = Array.isArray(refContacts.unique_viewers)
          ? refContacts.unique_viewers
          : [];

        if (existingViewers.includes(viewerIdentifier)) {
          // Already recorded in database for this contractor
          try { localStorage.setItem(viewedKey, "true"); } catch { /* ignore */ }
          return;
        }

        // 3. Also check profile_views table if logged-in user
        if (user?.id) {
          const { data: existingDbView } = await supabase
            .from("profile_views" as any)
            .select("id")
            .eq("target_id", contractor.id)
            .eq("viewer_id", user.id)
            .maybeSingle();

          if ((existingDbView as any)?.id) {
            try { localStorage.setItem(viewedKey, "true"); } catch { /* ignore */ }
            return;
          }
        }

        // Mark as viewed locally
        try { localStorage.setItem(viewedKey, "true"); } catch { /* ignore */ }

        // Add to unique viewers list
        const updatedViewers = Array.from(new Set([...existingViewers, viewerIdentifier]));
        const newCount = updatedViewers.length;

        const updatedRef = {
          ...refContacts,
          unique_viewers: updatedViewers,
          profile_views: newCount,
        };

        await supabase
          .from("contractor_profiles")
          .update({ reference_contacts: updatedRef })
          .eq("id", contractor.id);

        // Insert record into profile_views table
        try {
          await supabase
            .from("profile_views" as any)
            .insert({
              target_id: contractor.id,
              target_type: "contractor",
              target_user_id: contractor.user_id || null,
              viewer_id: user?.id || null,
              viewer_name: user?.user_metadata?.full_name || "Anonymous Visitor",
              viewer_role: role || "homeowner", // the server sets the real value from user_roles
              viewer_location: user?.user_metadata?.city || ""
            } as any);
        } catch (pvErr) {
          console.warn("Could not insert profile_view record:", pvErr);
        }

        // Update local storage counters
        const idKey = `screww_profile_views_${contractor.id}`;
        const userKey = contractor.user_id ? `screww_profile_views_${contractor.user_id}` : null;
        localStorage.setItem(idKey, String(newCount));
        if (userKey) localStorage.setItem(userKey, String(newCount));
      } catch (e) {
        console.error("Failed to update unique profile view count:", e);
      }
    };

    recordUniqueView();
  }, [contractor?.id, contractor?.user_id, isOwnProfile, user?.id]);

  const reviewList = useMemo(() => (Array.isArray(reviews) ? reviews : []), [reviews]);
  const averageRating = useMemo(() => {
    if (reviewList.length === 0) return 4.2;
    const sum = reviewList.reduce((acc: number, r: any) => acc + (Number(r.rating) || 5), 0);
    return Number((sum / reviewList.length).toFixed(1));
  }, [reviewList]);
  const avgRating = averageRating;

  const ongoingProjects = contractor?.projects?.filter((p: any) => p.status === "in_progress" || p.status === "accepted") || [];
  const completedProjects = contractor?.projects?.filter((p: any) => p.status === "completed") || [];

  // Handle Supabase join which might return an array or a single object
  const profile = Array.isArray(contractor?.profiles)
    ? contractor.profiles[0]
    : (contractor?.profiles as any);

  const handleRequestQuote = async () => {
    if (!user) {
      toast.error("Please log in to request a quote");
      return;
    }

    if (cannotReviewAsContractor) {
      toast.error("Contractor accounts cannot request quotes from other contractors. Only homeowners and clients can request quotes.");
      return;
    }

    try {
      if (user?.id && isValidUUID(user.id)) {
        const { data: isContractorDoc } = await supabase
          .from("contractor_profiles")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle();

        if (isContractorDoc) {
          setIsContractorAccount(true);
          toast.error("Contractor accounts cannot request quotes from other contractors. Only homeowners and clients can request quotes.");
          return;
        }
      }

      let homeownerId = user.id;
      if (!isValidUUID(homeownerId)) {
        const cleanPhone = (user.user_metadata?.phone || (user as any).phone || homeownerId.replace(/\D/g, "")).slice(-10);
        if (cleanPhone.length === 10) {
          const { data } = await supabase.from("profiles").select("id").eq("phone", cleanPhone).order("created_at", { ascending: false }).limit(1);
          if (data && data[0]?.id) homeownerId = data[0].id;
        }
      }

      const isSynthetic = Boolean(user.email && user.email.toLowerCase().endsWith("@screww.in"));
      const realEmail = user.email && !isSynthetic ? user.email : null;
      const customerName = user.user_metadata?.full_name || (!isSynthetic && user.email ? user.email : "Client");

      const { error } = await supabase
        .from("project_requests")
        .insert({
          contractor_id: contractor.id,
          homeowner_id: homeownerId,
          title: `Quote Request for ${contractor.category?.replace("_", " ")}`,
          description: `General quote request for ${contractor.business_name} from ${customerName}`,
          status: "pending",
          customer_name: customerName,
          customer_email: realEmail,
          customer_phone: user.user_metadata?.phone || user.phone || null
        });

      if (error) throw error;
      toast.success("Quote request sent! The contractor will review your project details and get back to you soon.");
    } catch (err: any) {
      console.error("Error sending quote request:", err);
      const errMsg = String(err?.message || "").toLowerCase();
      if (
        errMsg.includes("project_requests_homeowner_id_fkey") ||
        errMsg.includes("foreign key constraint")
      ) {
        toast.error("Contractor accounts cannot request quotes from other contractors. Only registered homeowners can create quote requests.");
      } else {
        toast.error(err?.message || "Failed to send request. Please try again.");
      }
    }
  };

  const handleScheduleConsultation = async () => {
    if (!user) {
      toast.error("Please log in to schedule a consultation");
      return;
    }

    if (cannotReviewAsContractor) {
      toast.error("Contractor accounts cannot schedule consultations with other contractors. Only homeowners and clients can schedule consultations.");
      return;
    }

    if (isRequestingConsultation) return;
    setIsRequestingConsultation(true);

    try {
      if (user?.id && isValidUUID(user.id)) {
        const { data: isContractorDoc } = await supabase
          .from("contractor_profiles")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle();

        if (isContractorDoc) {
          setIsContractorAccount(true);
          toast.error("Contractor accounts cannot schedule consultations with other contractors. Only homeowners and clients can schedule consultations.");
          setIsRequestingConsultation(false);
          return;
        }
      }

      let homeownerId = user.id;
      if (!isValidUUID(homeownerId)) {
        const cleanPhone = (user.user_metadata?.phone || (user as any).phone || homeownerId.replace(/\D/g, "")).slice(-10);
        if (cleanPhone.length === 10) {
          const { data } = await supabase.from("profiles").select("id").eq("phone", cleanPhone).order("created_at", { ascending: false }).limit(1);
          if (data && data[0]?.id) homeownerId = data[0].id;
        }
      }

      const isSynthetic = Boolean(user.email && user.email.toLowerCase().endsWith("@screww.in"));
      const realEmail = user.email && !isSynthetic ? user.email : null;
      const customerName = user.user_metadata?.full_name || (!isSynthetic && user.email ? user.email : "Client");

      const { error } = await supabase
        .from("project_requests")
        .insert({
          contractor_id: contractor.id,
          homeowner_id: homeownerId,
          title: "Consultation Call Request",
          description: `Requested a consultation call with ${contractor.business_name} for homeowner ${customerName}`,
          status: "pending",
          customer_name: customerName,
          customer_email: realEmail,
          customer_phone: user.user_metadata?.phone || user.phone || null
        });

      if (error) throw error;
      toast.success("Callback requested! The contractor has been notified to call you.");
    } catch (err: any) {
      console.error("Error scheduling consultation:", err);
      const errMsg = String(err?.message || "").toLowerCase();
      if (
        errMsg.includes("project_requests_homeowner_id_fkey") ||
        errMsg.includes("foreign key constraint")
      ) {
        toast.error("Contractor accounts cannot schedule consultations with other contractors. Only registered homeowners can book consultations.");
      } else {
        toast.error(err?.message || "Failed to schedule consultation. Please try again.");
      }
    } finally {
      setIsRequestingConsultation(false);
    }
  };

  const isVerifiedPro = Boolean(contractor?.is_verified) && contractor?.approval_status === "approved";


  const handleOpenReviewModal = () => {
    if (!user) {
      openAuthModal({
        title: "Sign In to Write a Review",
        description: "Please sign in or register to share your rating and review for this contractor.",
        initialMode: "login",
        roleHint: "homeowner",
        onSuccess: () => {
          setIsWriteReviewOpen(true);
        },
      });
      return;
    }
    if (isOwnProfile) {
      toast.error("You cannot rate or review your own profile.");
      return;
    }
    if (cannotReviewAsContractor) {
      toast.error("Contractor accounts cannot review other contractors. Only homeowners and clients can leave ratings.");
      return;
    }
    setIsWriteReviewOpen(true);
  };

  const totalReviewPages = Math.max(1, Math.ceil((reviews?.length || 0) / REVIEWS_PER_PAGE));
  const paginatedReviews = (reviews || []).slice(
    (reviewsPage - 1) * REVIEWS_PER_PAGE,
    reviewsPage * REVIEWS_PER_PAGE
  );

  // If contractor did not upload a custom banner from their device, use SCREWW logo banner as default
  const isCustomUploadedBanner = (url?: string | null): boolean => {
    if (!url || typeof url !== "string") return false;
    const clean = url.trim().toLowerCase();
    if (
      clean === "white" ||
      clean === "/contr_1.png" ||
      clean.includes("default-banner") ||
      clean.startsWith("/screww/") ||
      clean.includes("placeholder")
    ) {
      return false;
    }
    return clean.startsWith("http://") || clean.startsWith("https://") || clean.startsWith("blob:") || clean.startsWith("data:image/");
  };

  const rawBannerCandidate = (contractor as any)?.banner_url || (contractor as any)?.cover_image;
  const isWhiteBanner = rawBannerCandidate === "white";
  const profileBanner = (!isWhiteBanner && isCustomUploadedBanner(rawBannerCandidate))
    ? rawBannerCandidate
    : "/screww-default-banner.svg";

  const pricingMetric = (typeof (contractor as any)?.reference_contacts === "object" && !Array.isArray((contractor as any)?.reference_contacts))
    ? (contractor as any)?.reference_contacts?.pricing_unit
    : (contractor as any)?.pricing_unit || "sq.ft";

  const refPricingRates = (typeof (contractor as any)?.reference_contacts === "object" && !Array.isArray((contractor as any)?.reference_contacts))
    ? (contractor as any)?.reference_contacts?.pricing_rates
    : undefined;

  const allPricingRates: Array<{ id?: string; title?: string; min: number | string; max?: number | string; unit: string }> = (() => {
    if (Array.isArray((contractor as any)?.pricing_rates) && (contractor as any)?.pricing_rates.length > 0) {
      return (contractor as any)?.pricing_rates;
    }
    if (Array.isArray(refPricingRates) && refPricingRates.length > 0) {
      return refPricingRates;
    }
    if (Number(contractor?.pricing_min) > 0) {
      return [
        {
          id: "primary",
          title: "Standard Base Rate",
          min: contractor?.pricing_min,
          max: contractor?.pricing_max,
          unit: pricingMetric
        }
      ];
    }
    return [];
  })();

  const catLower = (contractor?.category || (contractor as any)?.trade || "").toLowerCase();
  const isInteriorProfile = catLower.includes("interior");
  const isArchitectProfile = catLower.includes("architect") || catLower.includes("planner");
  const portfolioImages = contractor?.portfolio_images || [];

  const localContractorAvatar = (() => {
    if (!isOwnProfile || !user?.id) return null;
    try {
      const stored = localStorage.getItem(`screww_contractor_profile_${user.id}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        return parsed.avatar_url;
      }
    } catch {
      return null;
    }
    return null;
  })();

  const rawAvatar = (contractor as any)?.avatar_url ||
    (Array.isArray(contractor?.profiles) ? (contractor?.profiles[0] as any)?.avatar_url : (contractor?.profiles as any)?.avatar_url) ||
    (typeof contractor?.reference_contacts === "object" ? (contractor?.reference_contacts as any)?.avatar_url : null) ||
    profile?.avatar_url ||
    (isOwnProfile ? (user?.user_metadata?.avatar_url || localContractorAvatar) : null);
  const isPostOrWorkImage = (url?: string | null): boolean => {
    if (!url || typeof url !== "string") return false;
    const clean = url.trim().toLowerCase();
    return (
      clean.includes("placeholder") ||
      clean.includes("contr_1") ||
      clean.includes("hero-clean-bg") ||
      clean.includes("/posts/") ||
      clean.includes("/portfolio/") ||
      portfolioImages.some((pImg: string) => typeof pImg === "string" && pImg.trim().toLowerCase() === clean) ||
      Boolean(contractor?.banner_url && contractor.banner_url.trim().toLowerCase() === clean)
    );
  };
  const contractorAvatarUrl = (rawAvatar && !isPostOrWorkImage(rawAvatar)) ? rawAvatar : null;

  const refSpecialty = (typeof (contractor as any)?.reference_contacts === "object" && !Array.isArray((contractor as any)?.reference_contacts))
    ? (contractor as any)?.reference_contacts?.specialty_title
    : null;
  const userOccupation = isOwnProfile ? (user?.user_metadata?.occupation || user?.user_metadata?.category) : null;
  const resolvedCategoryName = refSpecialty || (contractor?.category && contractor.category.toLowerCase() !== "general"
    ? contractor.category.replace(/_/g, " ")
    : (userOccupation || "General Contractor"));

  const displayCategory = isInteriorProfile
    ? "Interior Designer & Studio"
    : isArchitectProfile
      ? "Architect & Project Planner"
      : resolvedCategoryName;

  const handleToggleSave = () => {
    if (!contractor) return;
    const nowSaved = toggleSaveContractor(
      {
        id: contractor.id,
        userId: contractor.user_id,
        name: contractor.business_name || (contractor.profiles as any)?.full_name || "Contractor",
        trade: displayCategory,
        location: contractor.areas_served?.[0] || "Available for Projects",
        experience: contractor.years_experience ? `${contractor.years_experience} Years` : "Verified",
        rating: averageRating || 4.8,
        avatarImage: contractorAvatarUrl || "",
        verified: isVerifiedPro,
      },
      user?.id
    );
    setIsSaved(nowSaved);
    if (nowSaved) {
      toast.success(`Saved ${contractor.business_name} to your saved contractors`);
    } else {
      toast.info(`Removed ${contractor.business_name} from saved contractors`);
    }
  };

  const handleShareProfile = async () => {
    const profileId = contractor?.id || id;
    const shareUrl = `${publicOrigin()}/contractor/${profileId}`;
    const contractorName = contractor?.business_name || (contractor?.profiles as any)?.full_name || "Contractor";
    const shareTitle = `${contractorName} | Verified Professional on SCREWW`;
    const shareText = `Check out ${contractorName}'s profile and projects on SCREWW: ${shareUrl}`;

    let shared = false;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        shared = true;
        toast.success("Profile shared successfully!");
      } catch (err: any) {
        if (err?.name === "AbortError") {
          return;
        }
      }
    }

    if (!shared) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(shareUrl);
        } else {
          const input = document.createElement("input");
          input.value = shareUrl;
          document.body.appendChild(input);
          input.select();
          document.execCommand("copy");
          document.body.removeChild(input);
        }
        toast.success("Contractor profile link copied to clipboard!");
      } catch {
        toast.error("Could not copy link to clipboard");
      }
    }
  };

  const contractorInitials = useMemo(() => {
    const name = contractor?.business_name || (contractor?.profiles as any)?.full_name || "Contractor";
    const words = name.trim().split(/\s+/);
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }, [contractor?.business_name, contractor?.profiles]);

  const contractorTags = useMemo(() => {
    const tags: string[] = [displayCategory];
    if (contractor?.areas_served && Array.isArray(contractor.areas_served)) {
      for (const a of contractor.areas_served) {
        if (a && typeof a === "string" && !tags.includes(a)) tags.push(a);
      }
    }
    if (contractor?.city && !tags.includes(contractor.city)) {
      tags.push(contractor.city);
    }
    if (contractor?.languages && Array.isArray(contractor.languages)) {
      for (const l of contractor.languages) {
        if (l && typeof l === "string") tags.push(l);
      }
    }
    if (isVerifiedPro) tags.push("Verified Contractor");
    tags.push("Direct Booking");
    return Array.from(new Set(tags));
  }, [displayCategory, contractor?.areas_served, contractor?.city, contractor?.languages, isVerifiedPro]);

  const displayRates = useMemo(() => {
    return allPricingRates;
  }, [allPricingRates]);

  const formattedTrade = useMemo(() => {
    const rawTrade = contractor?.category || "general";
    const catLower = normalizeCategoryToEnum(rawTrade);
    return catLower === "general"
      ? "BUILDER"
      : catLower === "interior_designer"
      ? "INTERIOR DESIGNER"
      : catLower === "architect"
      ? "PLANNER"
      : (catLower as string).replace(/_/g, " ").toUpperCase();
  }, [contractor?.category]);

  const displayLocation = useMemo(() => {
    if (contractor?.city && contractor?.areas_served?.length > 0) {
      return `${contractor.city}, ${contractor.areas_served.join(", ")}`;
    }
    if (contractor?.city) return contractor.city;
    if (contractor?.areas_served?.[0]) return contractor.areas_served[0];
    return "Various Locations";
  }, [contractor?.city, contractor?.areas_served]);

  // Contractor business phone: only via get_contractor_contact() for signed-in users.
  const [contactPhone, setContactPhone] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    setContactPhone(null);
    if (!user || !contractor?.id) return;
    getContractorContact(contractor.id).then((p) => {
      if (!cancelled) setContactPhone(p);
    });
    return () => {
      cancelled = true;
    };
  }, [user, contractor?.id]);

  const displayPhone = useMemo(() => {
    let raw: string | null = null;

    if (isOwnProfile) {
      // Viewing own profile: show only if contractor has a linked phone number
      const isSyntheticEmail = Boolean(user?.email && user.email.toLowerCase().endsWith("@screww.in"));
      const userPhone = user?.phone || user?.user_metadata?.phone;
      if (userPhone || isSyntheticEmail) {
        raw = userPhone || contactPhone || null;
      }
    } else {
      // Viewing as a homeowner / visitor: strictly show the contractor's contact phone, never the visitor's phone!
      raw = contactPhone;
      if (!raw && !user) return "Sign in to see the phone number";
    }

    if (!raw) return "Contact via quote or callback";
    const digits = String(raw).replace(/\D/g, "").slice(-10);
    if (digits.length === 10) {
      return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
    }
    return raw;
  }, [contactPhone, isOwnProfile, user, user?.phone, user?.user_metadata?.phone, user?.email]);

  const displayAdditionalPhones = useMemo(() => {
    const ref = contractor?.reference_contacts;
    const addArr = typeof ref === "object" && Array.isArray(ref?.additional_phones) ? ref.additional_phones : [];
    return addArr
      .map((p: any) => String(p).replace(/\D/g, "").slice(-10))
      .filter((p: string) => p.length === 10)
      .map((p: string) => `+91 ${p.slice(0, 5)} ${p.slice(5)}`);
  }, [contractor?.reference_contacts]);

  const displayEmail = useMemo(() => {
    const em = profile?.email || contractor?.email;
    if (!em || em.endsWith("@screww.in")) return isVerifiedPro ? "Verified Contact on Screww" : "Contact via quote or callback";
    return em;
  }, [profile?.email, contractor?.email, isVerifiedPro]);

  const basePriceDisplay = useMemo(() => {
    const minVal = Number(contractor?.pricing_min) || Number(allPricingRates[0]?.min);
    if (minVal > 0) {
      return `From ₹${minVal.toLocaleString("en-IN")}`;
    }
    return "Custom Quote";
  }, [contractor?.pricing_min, allPricingRates]);

  const baseUnitDisplay = useMemo(() => {
    const minVal = Number(contractor?.pricing_min) || Number(allPricingRates[0]?.min);
    if (minVal > 0) {
      return `per ${pricingMetric || allPricingRates[0]?.unit || "sq.ft"}, see details below`;
    }
    return "Based on project requirements";
  }, [contractor?.pricing_min, allPricingRates, pricingMetric]);

  const experienceDisplay = useMemo(() => {
    const yrs = Number(contractor?.years_experience);
    if (yrs > 0) return `${yrs}+ years`;
    if (isVerifiedPro) return "Verified";
    return "—";
  }, [contractor?.years_experience, isVerifiedPro]);

  const experienceSubDisplay = useMemo(() => {
    const yrs = Number(contractor?.years_experience);
    if (yrs > 0) return "of experience";
    if (isVerifiedPro) return "Verified Professional";
    return "Experience unlisted";
  }, [contractor?.years_experience, isVerifiedPro]);

  const completedProjectsCount = useMemo(() => {
    if (contractorAvailability === "busy") {
      return "Busy";
    }
    const expCount = projectExperiences.length;
    if (expCount > 0) return `${expCount}+`;
    const count = completedProjects.length;
    if (count > 0) return `${count}+`;
    if (ongoingProjects.length > 0) return `${ongoingProjects.length}`;
    return "Available";
  }, [projectExperiences.length, completedProjects, ongoingProjects, contractorAvailability]);

  const completedProjectsSubDisplay = useMemo(() => {
    if (contractorAvailability === "busy") {
      if (projectExperiences.length > 0) {
        return `${projectExperiences.length}+ past projects · in project`;
      }
      if (completedProjects.length > 0) {
        return `${completedProjects.length}+ completed · in project`;
      }
      if (ongoingProjects.length > 0) {
        return `${ongoingProjects.length} active project${ongoingProjects.length === 1 ? "" : "s"}`;
      }
      return "currently in project";
    }
    if (projectExperiences.length > 0) return "verified past projects";
    const count = completedProjects.length;
    if (count > 0) return "projects completed";
    if (ongoingProjects.length > 0) return "active projects";
    return "open for new projects";
  }, [projectExperiences.length, completedProjects, ongoingProjects, contractorAvailability]);

  if (isLoading) {
    return (
      <Layout hideFooter={true}>
        <div className="flex h-[80vh] flex-col items-center justify-center gap-4 bg-white">
          <Loader2 className="h-10 w-10 animate-spin text-gray-900" />
          <p className="text-gray-500 font-medium text-sm">Loading...</p>
        </div>
      </Layout>
    );
  }

  if (error || !contractor) {
    return (
      <Layout hideFooter={true}>
        <div className="min-h-[70vh] flex flex-col items-center justify-center text-center px-4 bg-white">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Contractor not found</h2>
          <p className="text-sm text-gray-600 mb-6 max-w-sm">
            We couldn't find this contractor's profile. It may have been updated or removed.
          </p>
          <button
            type="button"
            onClick={() => navigate("/contractors")}
            className="px-5 py-2.5 rounded-xl bg-black text-white text-sm font-semibold hover:bg-gray-800 transition cursor-pointer shadow-xs"
          >
            Back to Marketplace
          </button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout hideFooter={true}>
      <div className="bg-white text-gray-900 selection:bg-gray-200 min-h-screen pb-24">
        {/* Top Control Bar for Owner & Actions */}
        {isOwnProfile && (
          <div className="bg-gray-50 border-b border-gray-200 py-2.5 px-4 sm:px-6">
            <div className="max-w-5xl mx-auto flex items-center justify-between">
              <span className="text-xs font-medium text-gray-600">You are previewing your public profile</span>
              <button
                type="button"
                onClick={() => setIsEditProfileOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-gray-300 text-xs font-semibold text-gray-800 hover:bg-gray-50 shadow-xs cursor-pointer transition"
              >
                <Edit className="w-3.5 h-3.5 text-gray-500" />
                Edit profile
              </button>
            </div>
          </div>
        )}

        {/* Main Content Container */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 pb-12 space-y-10">
          
          {/* 1. Header Section */}
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 pb-2">
            <div className="flex items-start gap-4 sm:gap-5">
              {/* Title Card DP Thumbnail - Identical to Contractors Page */}
              <div
                onClick={isOwnProfile ? () => setIsEditProfileOpen(true) : undefined}
                className={`relative w-20 h-20 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-slate-900 shrink-0 border border-gray-100 flex items-center justify-center shadow-xs select-none ${
                  isOwnProfile ? "cursor-pointer group hover:ring-2 hover:ring-primary/50 transition-all" : ""
                }`}
                title={isOwnProfile ? "Click to change or crop profile photo" : undefined}
              >
                {contractorAvatarUrl ? (
                  <img
                    src={contractorAvatarUrl}
                    alt={contractor.business_name || (contractor.profiles as any)?.full_name || "Contractor"}
                    className="w-full h-full object-cover pointer-events-none"
                    onError={(e) => {
                      (e.currentTarget as HTMLElement).style.display = "none";
                      const fb = e.currentTarget.parentElement?.querySelector(".avatar-fallback") as HTMLElement;
                      if (fb) fb.style.display = "flex";
                    }}
                  />
                ) : null}
                <div className={`w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-black flex flex-col items-center justify-center text-white select-none p-2 text-center pointer-events-none ${contractorAvatarUrl ? "hidden avatar-fallback" : "flex"}`}>
                  <span className="font-display font-black text-4xl sm:text-5xl text-white/95 drop-shadow-md">
                    {(contractor.business_name || (contractor.profiles as any)?.full_name || "C").charAt(0).toUpperCase()}
                  </span>
                  <span className="text-[9px] sm:text-[10px] uppercase font-bold text-gray-400 mt-1.5 tracking-widest px-2 py-0.5 rounded bg-white/10 max-w-[95%] truncate">
                    {formattedTrade}
                  </span>
                </div>
                {isOwnProfile && (
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white pointer-events-none backdrop-blur-[2px]">
                    <Camera className="w-5 h-5 mb-0.5 text-white" />
                    <span className="text-[10px] font-semibold tracking-wide">Change DP</span>
                  </div>
                )}
              </div>

              {/* Title & Meta Info */}
              <div className="space-y-1">
                <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
                  <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
                    {contractor.business_name || (contractor.profiles as any)?.full_name || "Contractor"}
                  </h1>


                  {/* Share option beside contractor name */}
                  <button
                    type="button"
                    onClick={handleShareProfile}
                    className="inline-flex min-h-[40px] items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-gray-200 bg-white hover:bg-gray-100 text-gray-700 hover:text-gray-950 text-xs font-semibold shadow-2xs transition-all active:scale-95 cursor-pointer"
                    title={`Share ${contractor.business_name || "contractor"}'s profile`}
                    aria-label="Share contractor profile"
                  >
                    <Share2 className="w-3.5 h-3.5 text-gray-600" />
                    <span>Share</span>
                  </button>

                  {isOwnProfile && (
                    <button
                      type="button"
                      onClick={() => setIsEditProfileOpen(true)}
                      className="p-1.5 rounded-md hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition"
                      title="Edit Profile"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <p className="text-xs sm:text-sm font-bold text-gray-800 uppercase tracking-wider">
                  {formattedTrade}
                </p>

                <p className="text-xs sm:text-sm text-gray-500 font-normal flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-gray-400" />
                  {displayLocation}
                </p>

                <div className="flex items-center gap-3 text-sm text-gray-800 pt-0.5">
                  {reviewList.length > 0 ? (
                    <span className="flex items-center gap-1 font-semibold text-gray-900">
                      <Star className="w-4 h-4 fill-black text-black" />
                      {avgRating.toFixed(1)}
                      <span className="font-normal text-gray-600">
                        ({reviewList.length} {reviewList.length === 1 ? "review" : "reviews"})
                      </span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-xs sm:text-sm text-gray-500 font-medium">
                      <Star className="w-3.5 h-3.5 text-gray-300" />
                      New on Screww
                    </span>
                  )}
                  {isVerifiedPro && (
                    <span className="flex items-center gap-1 font-semibold text-gray-900 text-xs sm:text-sm">
                      <Check className="w-4 h-4 text-black stroke-[2.5]" />
                      Verified
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 min-w-[200px] w-full md:w-auto self-stretch md:self-auto">
              {isOwnProfile ? (
                <>
                  <button
                    type="button"
                    onClick={() => setIsEditProfileOpen(true)}
                    className="w-full bg-[#0a0a0a] hover:bg-black text-white text-sm font-semibold py-3 px-6 rounded-xl transition duration-150 text-center cursor-pointer shadow-xs active:scale-[0.99] flex items-center justify-center gap-2"
                  >
                    <Edit3 className="w-4 h-4" />
                    Edit Profile
                  </button>
                  <button
                    type="button"
                    onClick={handleShareProfile}
                    className="w-full bg-white hover:bg-gray-50 border border-gray-300 text-gray-900 text-sm font-semibold py-3 px-6 rounded-xl transition duration-150 text-center cursor-pointer shadow-xs active:scale-[0.99] flex items-center justify-center gap-2"
                  >
                    <Share2 className="w-4 h-4" />
                    Share Profile
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (role === "contractor") {
                        toast.error("Contractor accounts cannot request quotes.");
                        return;
                      }
                      setIsBriefModalOpen(true);
                    }}
                    className="w-full bg-[#0a0a0a] hover:bg-black text-white text-sm font-semibold py-3 px-6 rounded-xl transition duration-150 text-center cursor-pointer shadow-xs active:scale-[0.99]"
                  >
                    Request a quote
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (role === "contractor") {
                        toast.error("Contractor accounts cannot request callbacks.");
                        return;
                      }
                      setIsCallbackModalOpen(true);
                    }}
                    className="w-full bg-white hover:bg-gray-50 border border-gray-300 text-gray-900 text-sm font-semibold py-3 px-6 rounded-xl transition duration-150 text-center cursor-pointer shadow-xs active:scale-[0.99]"
                  >
                    Request a callback
                  </button>
                </>
              )}
            </div>
          </div>

          {/* 2. Key 3-Card Metrics Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            <div className="bg-white rounded-2xl border border-gray-200 p-6 flex flex-col justify-center shadow-xs">
              <div className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
                {basePriceDisplay}
              </div>
              <div className="text-xs sm:text-sm text-gray-500 mt-1 font-normal">
                {baseUnitDisplay}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-6 flex flex-col justify-center shadow-xs">
              <div className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
                {experienceDisplay}
              </div>
              <div className="text-xs sm:text-sm text-gray-500 mt-1 font-normal">
                {experienceSubDisplay}
              </div>
            </div>

            <div
              onClick={() => {
                const el = document.getElementById("experience-timeline-section");
                if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="bg-white rounded-2xl border border-gray-200 p-6 flex flex-col justify-center shadow-xs cursor-pointer hover:border-black/50 transition-colors"
              title="Click to view Project Experience Timeline"
            >
              <div className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
                {completedProjectsCount}
              </div>
              <div className="text-xs sm:text-sm text-gray-500 mt-1 font-normal">
                {completedProjectsSubDisplay}
              </div>
            </div>
          </div>

          {/* 3. About Section */}
          <div className="space-y-3">
            <h2 className="text-lg sm:text-xl font-bold text-gray-900">About</h2>
            <p className="text-sm sm:text-base text-gray-700 leading-relaxed max-w-4xl font-normal">
              {contractor?.bio?.trim()
                ? contractor.bio
                : `Professional ${displayCategory} on Screww. Request a quote or callback to discuss project plans, estimates, and schedules.`}
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              {contractorTags.map((tag, idx) => (
                <span
                  key={idx}
                  className="bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-medium px-3.5 py-1.5 rounded-full transition-colors cursor-default"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* 4. Prices Section */}
          <div className="space-y-3">
            <h2 className="text-lg sm:text-xl font-bold text-gray-900">Prices</h2>
            
            {displayRates.length > 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs divide-y divide-gray-100">
                {displayRates
                  .slice(0, isSeeAllPricesOpen ? displayRates.length : 3)
                  .map((rate: any, idx: number) => {
                    const serviceTitle = rate.title || rate.service_name || "General Construction";
                    const minPrice = rate.min ?? rate.rate_min;
                    const maxPrice = rate.max ?? rate.rate_max;
                    return (
                      <div key={idx} className="p-4 sm:p-5 flex items-center justify-between gap-4">
                        <div>
                          <div className="text-sm sm:text-base font-bold text-gray-900">
                            {serviceTitle}
                          </div>
                          <div className="text-xs text-gray-500 mt-0.5">
                            per {rate.unit || "sq ft"}
                          </div>
                        </div>
                        <div className="text-sm sm:text-base font-bold text-gray-900 whitespace-nowrap">
                          {minPrice && maxPrice
                            ? `₹${Number(minPrice).toLocaleString()} – ₹${Number(maxPrice).toLocaleString()}`
                            : minPrice
                            ? `From ₹${Number(minPrice).toLocaleString()}`
                            : maxPrice
                            ? `Up to ₹${Number(maxPrice).toLocaleString()}`
                            : "On Request"}
                        </div>
                      </div>
                    );
                  })}

                {displayRates.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setIsSeeAllPricesOpen(!isSeeAllPricesOpen)}
                    className="w-full py-3.5 text-center text-sm font-semibold text-gray-900 hover:bg-gray-50 transition cursor-pointer border-t border-gray-100 underline"
                  >
                    {isSeeAllPricesOpen
                      ? "Show less"
                      : `See all prices (${displayRates.length})`}
                  </button>
                )}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-gray-200 p-6 text-sm text-gray-600 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <span>Customized pricing based on your project requirements. Request a quote for an exact estimate.</span>
                <button
                  type="button"
                  onClick={() => {
                    if (isOwnProfile) {
                      setIsEditProfileOpen(true);
                    } else if (role === "contractor") {
                      toast.error("Contractor accounts cannot request quotes.");
                    } else {
                      setIsBriefModalOpen(true);
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-black text-white text-xs font-semibold hover:bg-gray-800 transition whitespace-nowrap self-start sm:self-auto cursor-pointer"
                >
                  {isOwnProfile ? "Edit pricing" : "Request quote"}
                </button>
              </div>
            )}

            <p className="text-xs text-gray-500 font-normal">
              Final price depends on your project. Request a quote for an exact figure.
            </p>
          </div>

          {/* 5. Project Experience Timeline */}
          {contractor && (
            <ProjectExperienceTimeline
              projects={projectExperiences}
              contractorId={contractor.id}
              contractorName={contractor.business_name}
              isOwner={isOwnProfile}
              onAddProject={() => {
                setEditingExperience(null);
                setIsExperienceModalOpen(true);
              }}
              onEditProject={(proj) => {
                setEditingExperience(proj);
                setIsExperienceModalOpen(true);
              }}
              onProjectsUpdated={loadProjectExperiences}
            />
          )}

          {/* 6. Dedicated Feed Posts & Updates Section */}
          <div id="posts-section" className="space-y-4 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-gray-900 flex items-center gap-2">
                  <span>Feed Posts & Work Updates</span>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-neutral-100 text-neutral-800 border border-neutral-200">
                    Community Feed
                  </span>
                </h2>
                <p className="text-xs sm:text-sm text-gray-500 mt-0.5 font-normal">
                  Live site progress, updates, and photos posted by {contractor?.business_name || "this contractor"} in the feed.
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-6 shadow-xs">
              <ContractorPostsFeed
                contractorId={contractor.id}
                contractorName={contractor.business_name}
                contractorAvatar={contractorAvatarUrl}
                trade={displayCategory}
                isVerified={isVerifiedPro}
                isOwnProfile={isOwnProfile}
                portfolioImages={portfolioImages}
                initialBio={contractor.bio}
                currentUserName={user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Client"}
                currentUserAvatar={user?.user_metadata?.avatar_url}
              />
            </div>
          </div>

          {/* 7. Reviews & Contact Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 pt-2">
            {/* Reviews Card */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 flex flex-col justify-between shadow-xs">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-gray-900">Reviews</h2>
                <p className="text-xs sm:text-sm text-gray-600 mt-1 font-normal">
                  {reviewList.length > 0
                    ? `${avgRating.toFixed(1)} out of 5 · ${reviewList.length} ${reviewList.length === 1 ? "review" : "reviews"}`
                    : "No client reviews submitted yet"}
                </p>
              </div>

              <div className="pt-6">
                <button
                  type="button"
                  onClick={() => setIsReviewsModalOpen(true)}
                  className="inline-flex min-h-[40px] items-center text-xs sm:text-sm font-bold text-gray-900 hover:text-black group cursor-pointer"
                >
                  {reviewList.length > 0 ? "Read reviews" : "View reviews & ratings"}{" "}
                  <span className="ml-1 group-hover:translate-x-0.5 transition-transform">→</span>
                </button>
              </div>
            </div>

            {/* Contact Card */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 flex flex-col justify-between shadow-xs">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-gray-900">Contact</h2>
                <div className="mt-2 space-y-1.5">
                  {displayPhone !== "Contact via quote or callback" ? (
                    <div>
                      <a
                        href={`tel:${displayPhone.replace(/\s+/g, "")}`}
                        className="text-xs sm:text-sm text-gray-900 font-medium hover:underline inline-flex items-center gap-1.5"
                      >
                        <Phone className="h-3.5 w-3.5 text-neutral-500 shrink-0" />
                        <span>{displayPhone}</span>
                        {displayAdditionalPhones.length > 0 && (
                          <span className="text-[10px] text-neutral-500 font-normal">(Primary)</span>
                        )}
                      </a>
                    </div>
                  ) : (
                    <div className="text-xs sm:text-sm text-gray-900 font-medium">
                      {displayPhone}
                    </div>
                  )}

                  {displayAdditionalPhones.map((addPhone: string, i: number) => (
                    <div key={addPhone}>
                      <a
                        href={`tel:${addPhone.replace(/\s+/g, "")}`}
                        className="text-xs sm:text-sm text-gray-900 font-medium hover:underline inline-flex items-center gap-1.5"
                      >
                        <Phone className="h-3.5 w-3.5 text-neutral-500 shrink-0" />
                        <span>{addPhone}</span>
                        <span className="text-[10px] text-neutral-500 font-normal">(Alternate #{i + 1})</span>
                      </a>
                    </div>
                  ))}

                  <div className="text-xs sm:text-sm text-gray-600 pt-0.5">
                    {displayEmail}
                  </div>
                </div>
              </div>

              <div className="pt-3">
                <p className="text-xs text-gray-500 font-normal">
                  {contractor.service_area_description ||
                    (contractor.areas_served && contractor.areas_served.length > 0
                      ? `Serving ${contractor.areas_served.join(", ")}`
                      : contractor.city
                      ? `Serving ${contractor.city} and surrounding areas`
                      : "Service area available upon inquiry")}
                </p>
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* Sticky Bottom Bar */}
      {typeof document !== "undefined" &&
        createPortal(
          <div className="screww-contractor-sticky-bar px-4 sm:px-8 py-3.5">
            <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-gray-900 truncate">
                  {contractor.business_name || (contractor.profiles as any)?.full_name || "Contractor"}
                  {reviewList.length > 0 ? ` · ${avgRating.toFixed(1)} ★` : ""}
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                    contractorAvailability === "busy"
                      ? "bg-amber-100 text-amber-900"
                      : "bg-emerald-100 text-emerald-900"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      contractorAvailability === "busy" ? "bg-amber-500 animate-pulse" : "bg-emerald-500 animate-pulse"
                    }`}
                  />
                  <span>{contractorAvailability === "busy" ? "Busy" : "Available"}</span>
                </span>
                <button
                  type="button"
                  onClick={handleShareProfile}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-gray-600 hover:text-gray-950 transition cursor-pointer shrink-0"
                  title="Share profile"
                  aria-label="Share profile"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-2.5 flex-shrink-0">
                {isOwnProfile ? (
                  <button
                    type="button"
                    onClick={() => setIsEditProfileOpen(true)}
                    className="px-4 sm:px-5 py-2 rounded-xl bg-[#0a0a0a] hover:bg-black text-white text-xs sm:text-sm font-semibold transition cursor-pointer shadow-xs active:scale-[0.99] flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Profile
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (role === "contractor") {
                          toast.error("Contractor accounts cannot request callbacks.");
                          return;
                        }
                        setIsCallbackModalOpen(true);
                      }}
                      className="px-4 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-xs sm:text-sm font-semibold text-gray-900 transition cursor-pointer shadow-xs"
                    >
                      Request a callback
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (role === "contractor") {
                          toast.error("Contractor accounts cannot request quotes.");
                          return;
                        }
                        setIsBriefModalOpen(true);
                      }}
                      className="px-4 sm:px-5 py-2 rounded-xl bg-[#0a0a0a] hover:bg-black text-white text-xs sm:text-sm font-semibold transition cursor-pointer shadow-xs active:scale-[0.99]"
                    >
                      Request a quote
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Reviews Modal */}
      <Dialog open={isReviewsModalOpen} onOpenChange={setIsReviewsModalOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto bg-white text-gray-900 border-gray-200 p-6">
          <DialogSrOnly description="Reviews and ratings from clients of this professional." />
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-gray-900 flex items-center justify-between">
              <span>Client Reviews</span>
              {!isOwnProfile && role !== "contractor" && (
                <button
                  type="button"
                  onClick={() => {
                    setIsReviewsModalOpen(false);
                    setIsWriteReviewOpen(true);
                  }}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-black text-white hover:bg-gray-800 transition cursor-pointer"
                >
                  Write a review
                </button>
              )}
            </DialogTitle>
          </DialogHeader>

          <div className="pt-4 space-y-6">
            {/* Rating Summary */}
            <div className="flex items-center gap-4 p-4 rounded-xl bg-gray-50 border border-gray-100">
              <div className="text-3xl font-extrabold text-gray-900">
                {reviewList.length > 0 ? avgRating.toFixed(1) : "—"}
              </div>
              <div>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`w-4 h-4 ${
                        reviewList.length > 0 && star <= Math.round(avgRating)
                          ? "fill-black text-black"
                          : "text-gray-200"
                      }`}
                    />
                  ))}
                </div>
                <div className="text-xs text-gray-500 mt-1">
                  {reviewList.length > 0
                    ? `Based on ${reviewList.length} ${isVerifiedPro ? "verified" : "client"} ${reviewList.length === 1 ? "review" : "reviews"}`
                    : "No client reviews submitted yet"}
                </div>
              </div>
            </div>

            {/* Reviews List */}
            {reviewList.length === 0 ? (
              <div className="text-center py-8 text-gray-500 text-sm">
                No client reviews submitted yet. Be the first to review!
              </div>
            ) : (
              <div className="divide-y divide-gray-100 space-y-4">
                {reviewList.map((rev: any) => (
                  <div key={rev.id} className="pt-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm text-gray-900">
                        {rev.homeowner?.full_name || rev.client_name || "Homeowner"}
                      </span>
                      <span className="text-xs text-gray-400">
                        {rev.created_at ? new Date(rev.created_at).toLocaleDateString() : ""}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-3.5 h-3.5 ${
                            star <= rev.rating ? "fill-black text-black" : "text-gray-200"
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-xs sm:text-sm text-gray-700 leading-relaxed">
                      {rev.feedback || rev.comment || "Quality service and professional execution."}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <StructuredBriefModal
        isOpen={isBriefModalOpen}
        onClose={() => setIsBriefModalOpen(false)}
        recipientId={contractor.id}
        recipientName={contractor.business_name}
        recipientType="contractor"
      />

      <RequestCallbackModal
        isOpen={isCallbackModalOpen}
        onClose={() => setIsCallbackModalOpen(false)}
        contractorId={contractor.id}
        contractorName={contractor.business_name}
        contractorPhone={displayPhone !== "Contact via quote or callback" ? displayPhone : null}
      />

      <WriteReviewModal
        isOpen={isWriteReviewOpen}
        onClose={() => setIsWriteReviewOpen(false)}
        contractorId={contractor.id}
        contractorName={contractor.business_name}
        contractorUserId={contractor.user_id}
        contractorEmail={undefined}
        contractorPhone={contactPhone || undefined}
        existingReview={myReview}
        onReviewSubmitted={() => {
          queryClient.invalidateQueries({ queryKey: ["contractor-profile", id] });
          queryClient.invalidateQueries({ queryKey: ["contractor-reviews"] });
        }}
      />

      <ContractorEditProfileModal
        isOpen={isEditProfileOpen}
        onClose={() => setIsEditProfileOpen(false)}
        onProfileUpdated={() => {
          queryClient.invalidateQueries({ queryKey: ["contractor-profile", id] });
          queryClient.invalidateQueries({ queryKey: ["contractor-profile"] });
          queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
          queryClient.invalidateQueries({ queryKey: ["featured-contractors"] });
          loadProjectExperiences();
        }}
      />

      {contractor && (
        <ProjectExperienceModal
          isOpen={isExperienceModalOpen}
          onClose={() => {
            setIsExperienceModalOpen(false);
            setEditingExperience(null);
          }}
          contractorId={contractor.id}
          userId={user?.id}
          initialData={editingExperience}
          completedProjects={completedProjects}
          allProjects={[...ongoingProjects, ...completedProjects]}
          onSaveSuccess={() => {
            loadProjectExperiences();
          }}
        />
      )}
    </Layout>
  );
};

export default ContractorProfile;
