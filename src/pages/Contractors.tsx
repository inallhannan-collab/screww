import { useState, useEffect, useRef, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { trades, indianCities } from "@/data/seedData";
import {
  Search, Star, MapPin, CheckCircle, Clock, ChevronUp, X, Check, SlidersHorizontal, Filter, IndianRupee, Globe, Bookmark, ChevronRight, Lock
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import Loading from "@/components/Loading";
import { getCookie, safeSetCookie, hasCookieConsent } from "@/lib/cookies";
import StructuredBriefModal from "@/components/StructuredBriefModal";
import CityAutocomplete from "@/components/CityAutocomplete";
import ListPagination from "@/components/ListPagination";
import { getDefaultTradeBanner, normalizeCategoryToEnum, getDefaultPricingForCategory } from "@/lib/tradeBanners";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import {
  getSavedContractors,
  toggleSaveContractor,
  SavedContractor,
  SAVED_CONTRACTORS_UPDATED_EVENT,
} from "@/services/savedContractorsService";
import { isGenericContractorName, sanitizeContractorName } from "@/lib/contractorUtils";

const tradeDefaultImages: Record<string, string> = {
  mason: "/screww/10.webp",
  electrician: "/screww/11.webp",
  plumber: "/screww/9.webp",
  carpenter: "/screww/8.webp",
  painter: "/screww/14.webp",
  builder: "/screww/12.webp",
  contractor: "/screww/12.webp",
  general: "/screww/12.webp",
  tiler: "/screww/13.webp",
  interior: "/screww/15.webp",
  planner: "/screww/16.webp",
};

const popularTrades = ["Builder", "Mason", "Electrician", "Carpenter", "Plumber", "Tiler", "Painter", "Interior Designer", "Planner", "Other Construction Trades"];

const ITEMS_PER_PAGE = 8;

const normalizeTrade = (raw: string | null | undefined): string => {
  if (!raw) return "All Trades";
  const clean = raw.trim();
  const lower = clean.toLowerCase();
  if (!lower || lower === "all" || lower === "all trades") return "All Trades";
  const exact = trades.find((t) => t.toLowerCase() === lower);
  if (exact) return exact;
  if (lower.includes("interior")) return "Interior Designer";
  if (lower.includes("plan") || lower.includes("architect")) return "Planner";
  return clean;
};

const Contractors = () => {
  const { user, role, loading, openAuthModal } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const listTopRef = useRef<HTMLDivElement>(null);

  // Automatically prompt authentication modal if an unauthenticated user enters /contractors or /contractor directly
  useEffect(() => {
    if (!loading && !user) {
      openAuthModal({
        initialMode: "signup",
        title: "Join SCREWW to Explore Contractors",
        description: "Sign in or create an account to view verified contractors, compare rates, and request quotes.",
        roleHint: "homeowner",
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
        },
      });
    }
  }, [loading, user]);

  const [savedContractorsList, setSavedContractorsList] = useState<SavedContractor[]>(() => {
    try {
      return getSavedContractors(user?.id);
    } catch {
      return [];
    }
  });

  const [savedContractorIds, setSavedContractorIds] = useState<Set<string>>(() => {
    try {
      const list = getSavedContractors(user?.id);
      return new Set(list.map((c) => String(c.id)));
    } catch {
      return new Set();
    }
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("view") === "saved" || params.get("saved") === "true") {
      navigate("/saved-contractors", { replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    const list = getSavedContractors(user?.id);
    setSavedContractorsList(list);
    setSavedContractorIds(new Set(list.map((c) => String(c.id))));

    const onSavedUpdated = () => {
      const updated = getSavedContractors(user?.id);
      setSavedContractorsList(updated);
      setSavedContractorIds(new Set(updated.map((c) => String(c.id))));
    };

    window.addEventListener(SAVED_CONTRACTORS_UPDATED_EVENT, onSavedUpdated);
    window.addEventListener("storage", onSavedUpdated);
    return () => {
      window.removeEventListener(SAVED_CONTRACTORS_UPDATED_EVENT, onSavedUpdated);
      window.removeEventListener("storage", onSavedUpdated);
    };
  }, [user?.id]);

  // Listen for real-time / local work availability updates
  useEffect(() => {
    const handleAvailabilityUpdate = () => {
      queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
    };
    window.addEventListener("screww:availability_updated", handleAvailabilityUpdate);
    return () => window.removeEventListener("screww:availability_updated", handleAvailabilityUpdate);
  }, [queryClient]);

  const handleToggleSaveContractor = (e: React.MouseEvent, c: any) => {
    e.preventDefault();
    e.stopPropagation();

    const isNowSaved = toggleSaveContractor(
      {
        id: c.id,
        userId: c.userId || c.user_id,
        name: c.name,
        trade: c.trade,
        location: c.location,
        experience: c.experience,
        rating: c.rating,
        avatarImage: c.avatarImage,
        verified: c.verified,
      },
      user?.id
    );

    setSavedContractorIds((prev) => {
      const next = new Set(prev);
      if (isNowSaved) {
        next.add(String(c.id));
        toast.success(`Saved ${c.name} to your saved contractors`);
      } else {
        next.delete(String(c.id));
        toast.info(`Removed ${c.name} from saved contractors`);
      }
      return next;
    });
  };

  const [search, setSearch] = useState("");

  const [selectedTrade, setSelectedTrade] = useState(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const urlTrade = urlParams.get("trade");
    if (urlTrade) return normalizeTrade(urlTrade);
    return localStorage.getItem("screww_contractor_trade") || "All Trades";
  });

  const [city, setCity] = useState(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const c = urlParams.get("city");
    if (c) return c;
    if (!hasCookieConsent()) return "";
    const saved = getCookie("screww_user_location");
    return saved && saved !== "All Cities" ? saved : "";
  });

  const handleCitySelect = (selected: string) => {
    if (!selected || selected === "All Cities") {
      setCity("");
      return;
    }
    setCity(selected);
  };

  const handleAddCity = (selected: string) => {
    if (!selected || selected === "All Cities") return;
    const currentList = city.split(",").map(c => c.trim()).filter(Boolean);
    if (!currentList.some(c => c.toLowerCase() === selected.toLowerCase())) {
      setCity([...currentList, selected].join(", "));
    }
  };

  const handleRemoveCity = (cityToRemove: string) => {
    const currentList = city.split(",").map(c => c.trim()).filter(Boolean);
    const nextList = currentList.filter(c => c.toLowerCase() !== cityToRemove.toLowerCase());
    setCity(nextList.join(", "));
  };

  const [minRating, setMinRating] = useState<number>(0);
  const [minExperience, setMinExperience] = useState<number>(0);
  const [sortBy, setSortBy] = useState<string>("top-rated");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isStickyDropdownOpen, setIsStickyDropdownOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      if (isStickyDropdownOpen) return;
      const scrollPos = window.scrollY || document.documentElement.scrollTop || 0;
      if (scrollPos > 240) {
        setIsScrolled(true);
      } else if (scrollPos <= 90) {
        setIsScrolled(false);
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, [isStickyDropdownOpen]);

  // Modals state
  const [briefContractor, setBriefContractor] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    const urlParams = new URLSearchParams(location.search);
    const tradeParam = urlParams.get("trade");
    const searchParam = urlParams.get("search");
    const cityParam = urlParams.get("city");

    if (tradeParam) setSelectedTrade(normalizeTrade(tradeParam));
    if (searchParam !== null) setSearch(searchParam);
    if (cityParam) setCity(cityParam);
  }, [location.search]);

  useEffect(() => {
    if (city) {
      safeSetCookie("screww_user_location", city);
    } else {
      safeSetCookie("screww_user_location", "All Cities");
    }
  }, [city]);

  useEffect(() => {
    localStorage.setItem("screww_contractor_trade", selectedTrade);
  }, [selectedTrade]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedTrade, city, minRating, minExperience, sortBy]);

  const { data: dbContractors, isLoading, error: queryError } = useQuery({
    queryKey: ["contractors-list"],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contractor_profiles")
        .select(`
          id,
          user_id,
          business_name,
          category,
          city,
          areas_served,
          years_experience,
          is_verified,
          approval_status,
          banner_url,
          pricing_min,
          pricing_max,
          bio,
          reference_contacts,
          created_at,
          updated_at,
          profiles (phone, avatar_url, full_name),
          contractor_portfolio (image_url),
          contractor_reviews (rating),
          project_requests (id, status)
        `)
        .eq("approval_status", "approved")
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) {
        console.error("Contractors fetch error:", error);
        return [];
      }

      // Fetch profiles mapping for user_ids to guarantee avatar_url and phone are available even if foreign key relation wasn't traversed
      const userIds = (data || []).map((c: any) => c.user_id).filter(Boolean);
      let profilesMap: Record<string, any> = {};
      if (userIds.length > 0) {
        try {
          const { data: pData } = await supabase
            .from("profiles")
            .select("id, phone, avatar_url, full_name")
            .in("id", userIds);
          if (pData) {
            profilesMap = Object.fromEntries(pData.map((p: any) => [p.id, p]));
          }
        } catch (e) {
          console.warn("Could not fetch supplementary profiles map:", e);
        }
      }

      return (data || []).map((c: any) => ({
        ...c,
        profileData: profilesMap[c.user_id] || (Array.isArray(c.profiles) ? c.profiles[0] : c.profiles)
      }));
    },
  });

  if (queryError) {
    console.error("Contractors: Query error:", queryError);
  }

  const rawContractorsData = useMemo(() => {
    return dbContractors?.map((c: any) => {
    const reviews = c.contractor_reviews || [];
    const avgRating = reviews.length > 0
      ? (reviews.reduce((sum: number, r: any) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : "New";

    const completedJobs = c.project_requests
      ? c.project_requests.filter((p: any) => p.status === "completed").length
      : 0;

    const refMin = (typeof c.reference_contacts === "object" && !Array.isArray(c.reference_contacts))
      ? (c.reference_contacts as any)?.pricing_min
      : undefined;
    const refMax = (typeof c.reference_contacts === "object" && !Array.isArray(c.reference_contacts))
      ? (c.reference_contacts as any)?.pricing_max
      : undefined;

    const refPricingRates = (typeof c.reference_contacts === "object" && !Array.isArray(c.reference_contacts))
      ? (c.reference_contacts as any)?.pricing_rates
      : undefined;

    const rateFirstMin = Array.isArray(refPricingRates) && Number(refPricingRates[0]?.min) > 0 ? Number(refPricingRates[0].min) : 0;
    const rateFirstMax = Array.isArray(refPricingRates) && Number(refPricingRates[0]?.max) > 0 ? Number(refPricingRates[0].max) : 0;

    const rawMin = (c.pricing_min != null && Number(c.pricing_min) > 0)
      ? Number(c.pricing_min)
      : (refMin != null && Number(refMin) > 0 ? Number(refMin) : (rateFirstMin > 0 ? rateFirstMin : 0));
    const rawMax = (c.pricing_max != null && Number(c.pricing_max) > 0)
      ? Number(c.pricing_max)
      : (refMax != null && Number(refMax) > 0 ? Number(refMax) : (rateFirstMax > 0 ? rateFirstMax : 0));

    const refSpecialty = (typeof c.reference_contacts === "object" && !Array.isArray(c.reference_contacts))
      ? (c.reference_contacts as any)?.specialty_title
      : null;

    let tradeCandidate = (c.category && c.category.toLowerCase() !== "general")
      ? c.category
      : (refSpecialty || c.category || "builder");

    const catLower = normalizeCategoryToEnum(tradeCandidate);
    const tradeDef = getDefaultPricingForCategory(tradeCandidate || catLower);

    const minPrice = rawMin > 0 ? rawMin : 0;
    const maxPrice = rawMax > 0 ? rawMax : 0;

    // Pick image: portfolio or trade default
    const fallbackImage = tradeDefaultImages[catLower] || getDefaultTradeBanner(catLower);
    const image = c.contractor_portfolio?.[0]?.image_url || fallbackImage;

    const formattedTrade = refSpecialty
      ? (refSpecialty.charAt(0).toUpperCase() + refSpecialty.slice(1))
      : (catLower === "general"
        ? "Builder"
        : catLower === "interior_designer"
        ? "Interior Designer"
        : (catLower as string) === "architect" || (catLower as string) === "planner"
        ? "Planner"
        : catLower.split("_").map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(" "));

    const customPricingUnit = (typeof c.reference_contacts === "object" && !Array.isArray(c.reference_contacts))
      ? (c.reference_contacts as any)?.pricing_unit
      : (c as any).pricing_unit;
    const priceUnit = customPricingUnit || (minPrice > 5000 ? "project" : "sq.ft");

    const ratesCount = Array.isArray(refPricingRates) && refPricingRates.length > 0 ? refPricingRates.length : (minPrice > 0 ? 1 : 0);

    const directP = c.profileData || (Array.isArray(c.profiles) ? c.profiles[0] : c.profiles);

    const isGenericName = isGenericContractorName;

    const rawBiz = c.business_name;
    const profileFullName = directP?.full_name?.trim();
    const refBiz = (typeof c.reference_contacts === "object" && !Array.isArray(c.reference_contacts))
      ? ((c.reference_contacts as any)?.business_name || (c.reference_contacts as any)?.full_name)
      : null;

    let localBiz = null;
    if (c.user_id) {
      try {
        const localBackup = localStorage.getItem(`screww_contractor_profile_${c.user_id}`);
        if (localBackup) {
          const parsed = JSON.parse(localBackup);
          if (parsed.business_name && !isGenericName(parsed.business_name)) {
            localBiz = parsed.business_name.trim();
          } else if (parsed.full_name && !isGenericName(parsed.full_name)) {
            localBiz = parsed.full_name.trim();
          }
        }
      } catch (e) {}
    }

    const resolvedName = sanitizeContractorName([
      !isGenericName(rawBiz) ? rawBiz : null,
      profileFullName,
      localBiz,
      refBiz,
      rawBiz,
    ], "Contractor");

    let localAvatar = null;
    if (c.user_id) {
      try {
        const localBackup = localStorage.getItem(`screww_contractor_profile_${c.user_id}`);
        if (localBackup) {
          const parsed = JSON.parse(localBackup);
          if ((parsed.id === c.id || parsed.user_id === c.user_id) && parsed.avatar_url) {
            localAvatar = parsed.avatar_url;
          }
        }
      } catch (e) { }
    }

    const rawAvatarCandidate =
      (directP?.avatar_url && directP.avatar_url.trim()) ||
      ((typeof c.reference_contacts === "object" && !Array.isArray(c.reference_contacts)) && (c.reference_contacts as any)?.avatar_url) ||
      ((c as any).avatar_url && (c as any).avatar_url.trim()) ||
      localAvatar ||
      null;

    const resolvedAvatar = (rawAvatarCandidate && !rawAvatarCandidate.includes("placeholder"))
      ? rawAvatarCandidate
      : null;

    const refLanguages = (typeof c.reference_contacts === "object" && !Array.isArray(c.reference_contacts))
      ? (c.reference_contacts as any)?.languages
      : [];
    let localLanguages = null;
    if (c.user_id) {
      try {
        const localBackup = localStorage.getItem(`screww_contractor_profile_${c.user_id}`);
        if (localBackup) {
          const parsed = JSON.parse(localBackup);
          if (parsed.languages && Array.isArray(parsed.languages)) {
            localLanguages = parsed.languages;
          }
        }
      } catch (e) { }
    }
    const resolvedLanguages = (Array.isArray(refLanguages) && refLanguages.length > 0)
      ? refLanguages
      : (Array.isArray(localLanguages) && localLanguages.length > 0)
        ? localLanguages
        : [];

    const refAvailability = (typeof c.reference_contacts === "object" && !Array.isArray(c.reference_contacts))
      ? (c.reference_contacts as any)?.availability_status
      : null;
    let localAvailability = null;
    if (c.id) {
      localAvailability = localStorage.getItem(`screww_contractor_availability_${c.id}`);
    }
    if (!localAvailability && c.user_id) {
      localAvailability = localStorage.getItem(`screww_contractor_availability_${c.user_id}`);
    }
    const resolvedAvailability: "available" | "busy" =
      localAvailability === "available" || localAvailability === "busy"
        ? localAvailability
        : refAvailability === "busy"
        ? "busy"
        : "available";

    return {
      id: c.id,
      name: resolvedName,
      trade: formattedTrade,
      rawCategory: catLower,
      availability: resolvedAvailability,
      rating: avgRating,
      reviewCount: reviews.length,
      jobsCompleted: completedJobs,
      startingPrice: minPrice,
      maxPrice: maxPrice,
      priceUnit: priceUnit,
      ratesCount: ratesCount,
      pricingRates: Array.isArray(refPricingRates) ? refPricingRates : [],
      location: c.areas_served?.length > 0 ? c.areas_served.join(", ") : "Various Locations",
      rawAreas: c.areas_served || [],
      languages: resolvedLanguages,
      experience: c.years_experience ? `${c.years_experience} Years Experience` : "",
      yearsExpNum: c.years_experience || 0,
      verified: Boolean(c.is_verified) && c.approval_status === "approved",
      image,
      avatarImage: resolvedAvatar,
      phone: c.profiles?.phone || "No phone listed"
    };
  }) || [];
  }, [dbContractors]);

  const contractorsData = rawContractorsData;

  const filtered = useMemo(() => {
    return contractorsData.filter((c) => {
      const matchesSearch = !search.trim() ||
        c.name.toLowerCase().includes(search.toLowerCase()) ||
        c.trade.toLowerCase().includes(search.toLowerCase());

      const matchesTrade = selectedTrade === "All Trades"
        ? true
        : (selectedTrade === "Other Construction Trades" || selectedTrade.toLowerCase() === "other")
          ? (c.rawCategory === "general" || c.rawCategory === "welder" || c.rawCategory === "roofer" || !["builder", "mason", "electrician", "carpenter", "plumber", "tiler", "painter", "interior_designer", "interior designer", "architect", "planner"].includes(c.trade.toLowerCase()))
          : (
            c.trade.toLowerCase() === selectedTrade.toLowerCase() ||
            c.trade.toLowerCase().includes(selectedTrade.toLowerCase()) ||
            (selectedTrade.toLowerCase().includes("interior") && (c.rawCategory.includes("interior") || c.trade.toLowerCase().includes("interior"))) ||
            (selectedTrade.toLowerCase().includes("plan") && (c.rawCategory.includes("architect") || c.rawCategory.includes("plan") || c.trade.toLowerCase().includes("plan") || c.trade.toLowerCase().includes("architect")))
          );

      const activeCities = city ? city.split(",").map(c => c.trim().toLowerCase()).filter(Boolean) : [];
      const matchesCity = activeCities.length === 0 || activeCities.includes("all cities") ||
        activeCities.some(ac =>
          c.rawAreas.some((area: string) => area.toLowerCase().includes(ac)) ||
          c.location.toLowerCase().includes(ac)
        );

      let matchesRating = true;
      if (minRating > 0) {
        const numRating = parseFloat(c.rating);
        matchesRating = !isNaN(numRating) && numRating >= minRating;
      }

      let matchesExp = true;
      if (minExperience > 0) {
        matchesExp = c.yearsExpNum >= minExperience;
      }

      return matchesSearch && matchesTrade && matchesCity && matchesRating && matchesExp;
    }).sort((a, b) => {
      if (sortBy === "top-rated") {
        const rA = a.rating === "New" ? 0 : parseFloat(a.rating);
        const rB = b.rating === "New" ? 0 : parseFloat(b.rating);
        return rB - rA;
      }
      if (sortBy === "location-asc") return (a.location || "").localeCompare(b.location || "");
      if (sortBy === "location-desc") return (b.location || "").localeCompare(a.location || "");
      if (sortBy === "experience") return b.yearsExpNum - a.yearsExpNum;
      if (sortBy === "projects") return b.jobsCompleted - a.jobsCompleted;
      return 0;
    });
  }, [contractorsData, search, selectedTrade, city, minRating, minExperience, sortBy]);

  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paginatedContractors = useMemo(() => {
    return filtered.slice(
      (currentPage - 1) * ITEMS_PER_PAGE,
      currentPage * ITEMS_PER_PAGE
    );
  }, [filtered, currentPage]);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    if (listTopRef.current) {
      listTopRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const clearAllFilters = () => {
    setSelectedTrade("All Trades");
    setMinRating(0);
    setMinExperience(0);
    setSearch("");
    setCity("");
    setSortBy("top-rated");
  };

  if (loading) {
    return (
      <Layout>
        <Loading />
      </Layout>
    );
  }

  if (!user) {
    return (
      <Layout>
        <div className="container max-w-xl mx-auto px-4 py-16 sm:py-24 flex flex-col items-center justify-center">
          <div className="w-full bg-white rounded-2xl border border-gray-200 p-8 sm:p-10 text-center shadow-xs">
            <div className="w-16 h-16 rounded-2xl bg-black text-white flex items-center justify-center mx-auto mb-5 shadow-xs">
              <Lock className="w-7 h-7 text-white" />
            </div>
            <h1 className="font-display text-2xl font-bold text-gray-950 mb-2">
              Sign in to View Contractors
            </h1>
            <p className="text-sm text-gray-600 mb-8 max-w-md mx-auto leading-relaxed">
              Explore verified contractors, check portfolios, compare pricing, and send direct project quotes on SCREWW.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button
                type="button"
                onClick={() => {
                  openAuthModal({
                    initialMode: "signup",
                    title: "Join SCREWW to Explore Contractors",
                    description: "Sign in or create an account to view verified contractors, compare rates, and request quotes.",
                    roleHint: "homeowner",
                    onSuccess: () => {
                      queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
                    },
                  });
                }}
                className="bg-black hover:bg-neutral-800 text-white font-bold h-11 px-6 rounded-xl shadow-xs"
              >
                Sign In / Join SCREWW
              </Button>
              <Link to="/">
                <Button
                  variant="outline"
                  type="button"
                  className="w-full sm:w-auto border-gray-300 font-semibold h-11 px-6 rounded-xl"
                >
                  Return to Home
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      {/* ── Direct Sticky Filters Bar (Stays directly at top throughout scrolling) ── */}
      <div
        className={`fixed top-16 left-0 right-0 z-40 bg-white/95 dark:bg-[#121212]/95 backdrop-blur-md shadow-xs dark:border-b dark:border-[#222222] transition-all duration-300 ease-out ${
          isScrolled
            ? "translate-y-0 opacity-100 pointer-events-auto"
            : "-translate-y-3 opacity-0 pointer-events-none"
        }`}
      >
        <div className="container max-w-7xl px-3 sm:px-6 py-2">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2 sm:gap-2.5 bg-gray-50/95 dark:bg-[#18181b] rounded-xl p-1.5 sm:p-2 border border-gray-200/80 dark:border-[#2a2a2e] shadow-2xs">
            {/* 1. Search Input */}
            <div className="flex items-center flex-1 min-w-[180px] px-2.5 h-10 sm:h-11 bg-white lg:bg-transparent dark:bg-[#141416] lg:dark:bg-transparent rounded-lg border lg:border-0 border-gray-200 dark:border-[#2a2a2e]">
              <Search className="h-4.5 w-4.5 text-gray-400 shrink-0 mr-2" />
              <Input
                placeholder="Search by trade or contractor name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-xs sm:text-sm md:text-base text-gray-900 dark:text-white font-medium placeholder:text-gray-400 dark:placeholder:text-gray-500 h-full p-0"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="text-gray-400 hover:text-gray-700 text-base font-bold px-1"
                >
                  ×
                </button>
              )}
            </div>

            <div className="hidden lg:block w-px h-7 bg-gray-200 dark:bg-[#2a2a2e] shrink-0" />

            {/* Dropdown Filters Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:flex lg:items-center gap-2 shrink-0">
              {/* 2. All Trades Filter */}
              <div className="w-full lg:w-44">
                <Select
                  value={selectedTrade}
                  onValueChange={setSelectedTrade}
                  onOpenChange={setIsStickyDropdownOpen}
                >
                  <SelectTrigger className="h-10 sm:h-11 w-full text-xs sm:text-sm md:text-base bg-white lg:bg-transparent dark:bg-[#141416] lg:dark:bg-transparent border border-gray-200 lg:border-0 dark:border-[#2a2a2e] rounded-lg shadow-none font-semibold text-gray-900 dark:text-white cursor-pointer px-2.5">
                    <SelectValue placeholder="All Trades" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    side="bottom"
                    sideOffset={6}
                    align="start"
                    className="max-h-72 w-56 overflow-y-auto bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#2a2a2e] shadow-xl rounded-xl"
                  >
                    <SelectItem value="All Trades" className="font-bold text-gray-900 dark:text-white text-sm sm:text-base py-2">
                      All Trades
                    </SelectItem>
                    {trades.map((t) => (
                      <SelectItem key={t} value={t} className="text-sm sm:text-base font-medium py-2">
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="hidden lg:block w-px h-7 bg-gray-200 dark:bg-[#2a2a2e] shrink-0" />

              {/* 3. City Filter */}
              <div className="w-full lg:w-40 flex items-center">
                <MapPin className="h-4.5 w-4.5 text-gray-400 shrink-0 mr-1.5 hidden sm:block" />
                <Select
                  value={city || "all"}
                  onValueChange={(val) => setCity(val === "all" ? "" : val)}
                  onOpenChange={setIsStickyDropdownOpen}
                >
                  <SelectTrigger className="h-10 sm:h-11 w-full text-xs sm:text-sm md:text-base bg-white lg:bg-transparent dark:bg-[#141416] lg:dark:bg-transparent border border-gray-200 lg:border-0 dark:border-[#2a2a2e] rounded-lg shadow-none font-semibold text-gray-900 dark:text-white cursor-pointer px-2.5">
                    <div className="truncate">
                      <SelectValue placeholder="All Cities">
                        {city || "All Cities"}
                      </SelectValue>
                    </div>
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    side="bottom"
                    sideOffset={6}
                    align="start"
                    className="max-h-72 w-56 overflow-y-auto bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#2a2a2e] shadow-xl rounded-xl"
                  >
                    <SelectItem value="all" className="font-bold text-gray-900 text-sm sm:text-base py-2">
                      All Cities
                    </SelectItem>
                    {indianCities.map((c) => (
                      <SelectItem key={c} value={c} className="text-sm sm:text-base font-medium py-2">
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="hidden lg:block w-px h-7 bg-gray-200 dark:bg-[#2a2a2e] shrink-0" />

              {/* 4. Rating Filter */}
              <div className="w-full lg:w-36">
                <Select
                  value={minRating === 0 ? "any" : String(minRating)}
                  onValueChange={(v) => setMinRating(v === "any" ? 0 : parseFloat(v))}
                  onOpenChange={setIsStickyDropdownOpen}
                >
                  <SelectTrigger className="h-10 sm:h-11 w-full text-xs sm:text-sm md:text-base bg-white lg:bg-transparent dark:bg-[#141416] lg:dark:bg-transparent border border-gray-200 lg:border-0 dark:border-[#2a2a2e] rounded-lg shadow-none font-semibold text-gray-900 dark:text-white cursor-pointer px-2.5">
                    <SelectValue placeholder="Rating" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    side="bottom"
                    sideOffset={6}
                    align="start"
                    className="max-h-64 w-48 overflow-y-auto bg-white border border-gray-200 shadow-xl rounded-xl"
                  >
                    <SelectItem value="any" className="font-semibold text-gray-900 text-sm sm:text-base py-2">All Ratings</SelectItem>
                    <SelectItem value="4.5" className="text-sm sm:text-base py-2">★ 4.5+ Stars</SelectItem>
                    <SelectItem value="4.0" className="text-sm sm:text-base py-2">★ 4.0+ Stars</SelectItem>
                    <SelectItem value="3.5" className="text-sm sm:text-base py-2">★ 3.5+ Stars</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="hidden lg:block w-px h-7 bg-gray-200 dark:bg-[#2a2a2e] shrink-0" />

              {/* 5. Sort Filter */}
              <div className="w-full lg:w-44">
                <Select
                  value={sortBy}
                  onValueChange={setSortBy}
                  onOpenChange={setIsStickyDropdownOpen}
                >
                  <SelectTrigger className="h-10 sm:h-11 w-full text-xs sm:text-sm md:text-base bg-white lg:bg-transparent dark:bg-[#141416] lg:dark:bg-transparent border border-gray-200 lg:border-0 dark:border-[#2a2a2e] rounded-lg shadow-none font-semibold text-gray-900 dark:text-white cursor-pointer px-2.5">
                    <SelectValue placeholder="Sort" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    side="bottom"
                    sideOffset={6}
                    align="end"
                    className="max-h-64 w-52 overflow-y-auto bg-white border border-gray-200 shadow-xl rounded-xl"
                  >
                    <SelectItem value="top-rated" className="text-sm sm:text-base py-2 font-medium">Top Rated</SelectItem>
                    <SelectItem value="location-asc" className="text-sm sm:text-base py-2 font-medium">Location (A to Z)</SelectItem>
                    <SelectItem value="location-desc" className="text-sm sm:text-base py-2 font-medium">Location (Z to A)</SelectItem>
                    <SelectItem value="experience" className="text-sm sm:text-base py-2 font-medium">Experience</SelectItem>
                    <SelectItem value="projects" className="text-sm sm:text-base py-2 font-medium">Most Projects</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Clear Filters / Reset */}
            {(search || selectedTrade !== "All Trades" || city || minRating > 0 || sortBy !== "top-rated") && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearAllFilters}
                className="text-xs sm:text-sm text-gray-600 hover:text-black font-semibold h-9 sm:h-10 px-2.5 shrink-0 cursor-pointer"
              >
                Reset
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* ── Hero Banner with Background Photo (contr_1.png) ── */}
      <section
        className="relative z-40 overflow-visible py-14 md:py-20 text-white bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: "url('/contr_1.webp')",
        }}
      >
        {/* Photo shown completely with full brightness - no dark overlay */}
        <div className="container relative z-10">
          {/* Breadcrumbs */}
          <div className="text-xs text-white font-bold mb-3 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
            <Link to="/" className="hover:underline hover:text-white">Home</Link>
            <span className="mx-2">›</span>
            <span className="text-white">Contractors</span>
          </div>

          <h1 className="font-display text-3xl md:text-5xl font-black tracking-tight text-white mb-2 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
            {selectedTrade !== "All Trades" && city && city !== "All Cities"
              ? `Verified ${selectedTrade}s in ${city}`
              : selectedTrade !== "All Trades"
              ? `Verified ${selectedTrade}s & Construction Experts`
              : city && city !== "All Cities"
              ? `Verified Construction Contractors in ${city}`
              : "Find Trusted Construction Contractors & Trades"}
          </h1>
          <p className="hidden md:block text-sm md:text-base text-white font-semibold max-w-2xl mb-8 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            {selectedTrade !== "All Trades"
              ? `Browse top-rated, background-verified ${selectedTrade.toLowerCase()} contractors${city && city !== "All Cities" ? ` active in ${city}` : " across India"}. Transparent rates and direct quotes.`
              : "Connect with verified and experienced building professionals, civil contractors, and skilled trades for your construction needs."}
          </p>

          {/* Search Card */}
          <div className="bg-white rounded-xl p-2 shadow-2xl border border-white/20 max-w-5xl flex flex-col md:flex-row items-stretch md:items-center gap-1.5 md:gap-0 relative z-40">
            {/* Search Input */}
            <div className="flex items-center flex-1 px-3 w-full h-11 md:h-10">
              <Search className="h-4 w-4 text-gray-400 shrink-0 mr-2" />
              <Input
                placeholder="Search by trade or contractor name"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-gray-800 font-medium placeholder:text-gray-400 h-full"
              />
            </div>

            <div className="hidden md:block w-px h-7 bg-gray-200" />
            <div className="block md:hidden w-full h-px bg-gray-100" />

            {/* Trade Select (All Trades) */}
            <div className="flex items-center w-full md:w-44 px-3 h-11 md:h-10">
              <Select value={selectedTrade} onValueChange={setSelectedTrade}>
                <SelectTrigger className="border-0 bg-transparent focus:ring-0 focus:ring-offset-0 shadow-none text-gray-700 font-medium h-full w-full cursor-pointer">
                  <SelectValue placeholder="All Trades" />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  side="bottom"
                  avoidCollisions={false}
                  sideOffset={6}
                  align="start"
                  className="max-h-60 overflow-y-auto"
                >
                  <SelectItem value="All Trades">All Trades</SelectItem>
                  {trades.map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="hidden md:block w-px h-7 bg-gray-200" />
            <div className="block md:hidden w-full h-px bg-gray-100" />

            {/* Select City (Adjacent to All Trades) */}
            <div className="flex items-center flex-1 px-3 w-full h-11 md:h-10 relative">
              <CityAutocomplete
                value=""
                onChange={handleCitySelect}
                onAddCity={handleAddCity}
                placeholder={city ? "+ Add another city..." : "Select City e.g. Vizag, Hyderabad"}
                inputClassName="border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-gray-800 font-medium placeholder:text-gray-400 h-full"
                dropdownClassName="w-full sm:min-w-[220px] sm:max-w-xs"
              />
            </div>

            {/* Search Button */}
            <Button
              onClick={() => { }}
              className="w-full md:w-auto bg-[#2b2b2b] hover:bg-[#1a1a1a] text-white px-8 font-bold h-11 md:h-10 rounded-lg shrink-0 transition-colors cursor-pointer"
            >
              Search
            </Button>
          </div>

          {/* Selected Cities Badges */}
          {city && (
            <div className="mt-3.5 inline-flex flex-wrap items-center gap-2.5 text-xs sm:text-sm bg-black/50 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/25 shadow-lg">
              <span className="text-white font-bold text-xs sm:text-sm drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] tracking-wide">
                Filtering by:
              </span>
              {city.split(",").map(c => c.trim()).filter(Boolean).map(cityName => (
                <Badge
                  key={cityName}
                  variant="secondary"
                  className="bg-white text-gray-950 border border-white font-bold text-xs px-2.5 py-1 rounded-lg flex items-center gap-1.5 shadow-sm"
                >
                  <MapPin className="h-3 w-3 text-neutral-900" />
                  {cityName}
                  <button
                    type="button"
                    onClick={() => handleRemoveCity(cityName)}
                    className="ml-1 hover:text-red-600 rounded-full p-0.5 transition-colors cursor-pointer"
                    title="Remove city filter"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
              <button
                type="button"
                onClick={() => setCity("")}
                className="text-xs sm:text-sm text-white hover:text-white font-bold underline underline-offset-4 decoration-white decoration-2 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] ml-1 hover:opacity-90 transition-all cursor-pointer"
              >
                Clear all locations
              </button>
            </div>
          )}
        </div>
      </section>


      {/* ── Main Content with Dropdown Filters ("Dropbox") & Full Width Listings ── */}
      <div ref={listTopRef} className="bg-white flex-1 py-8">
        <div className="container max-w-5xl space-y-4">

          {/* Header Bar with Dropdown Filters */}
          <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-gray-900">
                {filtered.length} Contractors Found
              </h2>
              <p className="text-xs text-gray-500">
                Showing results for <span className="font-semibold text-gray-800">{selectedTrade}</span> in <span className="font-semibold text-gray-800">{city || "All Cities"}</span>
              </p>
            </div>

            {/* Filter Dropdowns - Rating & Sort Side-by-Side */}
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
              {/* 1. Rating Box */}
              <div className="w-full sm:w-40">
                <Select
                  value={minRating === 0 ? "any" : String(minRating)}
                  onValueChange={(v) => setMinRating(v === "any" ? 0 : parseFloat(v))}
                >
                  <SelectTrigger className="h-10 w-full text-sm bg-white border-gray-200 text-gray-800 rounded-lg shadow-none font-semibold cursor-pointer">
                    <SelectValue placeholder="Rating" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    side="bottom"
                    avoidCollisions={false}
                    sideOffset={6}
                    align="start"
                    className="max-h-60 overflow-y-auto"
                  >
                    <SelectItem value="any" className="text-sm font-medium py-2">All Ratings</SelectItem>
                    <SelectItem value="4.5" className="text-sm font-medium py-2">★ 4.5+</SelectItem>
                    <SelectItem value="4.0" className="text-sm font-medium py-2">★ 4.0+</SelectItem>
                    <SelectItem value="3.5" className="text-sm font-medium py-2">★ 3.5+</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* 2. Sort Box */}
              <div className="w-full sm:w-44">
                <Select value={sortBy} onValueChange={setSortBy}>
                  <SelectTrigger className="h-10 w-full text-sm bg-white border-gray-200 text-gray-800 rounded-lg shadow-none font-semibold cursor-pointer">
                    <SelectValue placeholder="Sort: Top Rated" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    side="bottom"
                    avoidCollisions={false}
                    sideOffset={6}
                    align="start"
                    className="max-h-60 overflow-y-auto"
                  >
                    <SelectItem value="top-rated" className="text-sm font-medium py-2">Top Rated</SelectItem>
                    <SelectItem value="location-asc" className="text-sm font-medium py-2">Location (A to Z)</SelectItem>
                    <SelectItem value="location-desc" className="text-sm font-medium py-2">Location (Z to A)</SelectItem>
                    <SelectItem value="experience" className="text-sm font-medium py-2">Experience</SelectItem>
                    <SelectItem value="projects" className="text-sm font-medium py-2">Most Projects</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* Active Filter Badges */}
          {(selectedTrade !== "All Trades" || minRating > 0 || minExperience > 0 || Boolean(search) || Boolean(city)) && (
            <div className="flex flex-wrap items-center gap-2 text-xs pt-0.5">
              <span className="text-gray-500 font-medium">Active filters:</span>
              {search && (
                <Badge variant="secondary" className="gap-1 bg-white border border-gray-200 text-gray-800 font-semibold py-1">
                  Search: "{search}"
                  <button onClick={() => setSearch("")} className="hover:text-red-600 ml-1 cursor-pointer">
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              )}
              {selectedTrade !== "All Trades" && (
                <Badge variant="secondary" className="gap-1 bg-white border border-gray-200 text-gray-800 font-semibold py-1">
                  Trade: {selectedTrade}
                  <button onClick={() => setSelectedTrade("All Trades")} className="hover:text-red-600 ml-1 cursor-pointer">
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              )}
              {city && (
                <Badge variant="secondary" className="gap-1 bg-white border border-gray-200 text-gray-800 font-semibold py-1">
                  Location: {city}
                  <button onClick={() => setCity("")} className="hover:text-red-600 ml-1 cursor-pointer">
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              )}
              {minRating > 0 && (
                <Badge variant="secondary" className="gap-1 bg-white border border-gray-200 text-gray-800 font-semibold py-1">
                  Rating: ★ {minRating}+
                  <button onClick={() => setMinRating(0)} className="hover:text-red-600 ml-1 cursor-pointer">
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              )}
              {minExperience > 0 && (
                <Badge variant="secondary" className="gap-1 bg-white border border-gray-200 text-gray-800 font-semibold py-1">
                  Experience: {minExperience}+ yrs
                  <button onClick={() => setMinExperience(0)} className="hover:text-red-600 ml-1 cursor-pointer">
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              )}
              <button
                onClick={clearAllFilters}
                className="text-xs text-blue-600 hover:underline font-semibold ml-1 cursor-pointer"
              >
                Reset all
              </button>
            </div>
          )}

          {/* Listings */}
          {isLoading ? (
            <Loading message="Loading..." className="py-20" />
          ) : filtered.length === 0 ? (
            <div className="bg-white rounded-xl p-12 text-center border border-gray-200 space-y-3">
              <p className="text-base text-gray-500 font-medium">No contractors found matching your selected filters.</p>
              <Button
                variant="outline"
                onClick={clearAllFilters}
                className="font-bold text-xs cursor-pointer"
              >
                Clear All Filters
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {paginatedContractors.map((c) => (
                <div
                  key={c.id}
                  className="bg-white rounded-xl border border-gray-200 p-4 sm:p-5 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col md:flex-row gap-5 items-start md:items-center justify-between"
                >
                  {/* Left Side: Thumbnail Photo + Details (Trade, Name, Experience, Location, Reviews) */}
                  <div className="flex flex-col sm:flex-row gap-4 sm:gap-5 items-start sm:items-center flex-1 min-w-0 w-full">
                    {/* Title Card DP Thumbnail - Clickable Link to Profile */}
                    <div
                      onClick={() => navigate(`/contractor/${c.id}`)}
                      className="relative block w-full sm:w-48 h-44 rounded-xl overflow-hidden bg-slate-900 shrink-0 border border-gray-100 group cursor-pointer flex items-center justify-center shadow-xs select-none"
                      role="link"
                      tabIndex={0}
                    >
                      {c.avatarImage ? (
                        <img
                          src={c.avatarImage}
                          alt={c.name}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 pointer-events-none"
                          onError={(e) => {
                            (e.currentTarget as HTMLElement).style.display = 'none';
                            const fallback = e.currentTarget.parentElement?.querySelector('.avatar-fallback') as HTMLElement;
                            if (fallback) fallback.style.display = 'flex';
                          }}
                        />
                      ) : null}
                      <div className={`w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-black flex flex-col items-center justify-center text-white select-none group-hover:scale-105 transition-transform duration-300 p-4 text-center pointer-events-none ${c.avatarImage ? 'hidden avatar-fallback' : 'flex'}`}>
                        <span className="font-display font-black text-5xl text-white/95 drop-shadow-md">
                          {(c.name || "C").charAt(0).toUpperCase()}
                        </span>
                        <span className="text-[10px] uppercase font-bold text-gray-400 mt-2 tracking-widest px-2.5 py-0.5 rounded bg-white/10 max-w-[90%] truncate">
                          {c.trade}
                        </span>
                      </div>
                    </div>

                    {/* Details strictly: Name first, then Role (Trade), Experience, Location, Reviews */}
                    <div className="space-y-2 flex-1 min-w-0 w-full">
                      {/* Business Name Row: Name on left, Save symbol on extreme right */}
                      <div className="flex items-center justify-between gap-3 w-full">
                        <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
                          <h3 
                            onClick={() => navigate(`/contractor/${c.id}`)}
                            className="font-display text-base sm:text-lg font-bold text-gray-900 hover:text-black transition-colors cursor-pointer select-none"
                          >
                            <Link to={`/contractor/${c.id}`} className="hover:underline">
                              {c.name}
                            </Link>
                          </h3>
                          {c.verified && (
                            <span className="inline-flex items-center justify-center text-black shrink-0" title="Verified">
                              <CheckCircle className="h-4 w-4 fill-black text-white" />
                            </span>
                          )}
                          {/* Live Availability Status Badge */}
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 border ${
                              c.availability === "busy"
                                ? "bg-amber-50 text-amber-900 border-amber-200"
                                : "bg-emerald-50 text-emerald-900 border-emerald-200"
                            }`}
                            title={c.availability === "busy" ? "Contractor is busy on active projects" : "Contractor is available and accepting new projects"}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${c.availability === "busy" ? "bg-amber-500" : "bg-emerald-500 animate-pulse"}`} />
                            <span>{c.availability === "busy" ? "Busy" : "Available"}</span>
                          </span>
                        </div>

                        {/* Save Option (Bookmark symbol) on extreme right on line of the name of contractor */}
                        {role !== "contractor" && (
                          <button
                            type="button"
                            onClick={(e) => handleToggleSaveContractor(e, c)}
                            className="p-1.5 -mr-1 rounded-lg hover:bg-neutral-100 text-neutral-400 hover:text-black transition-all cursor-pointer flex items-center justify-center shrink-0 ml-auto"
                            title={savedContractorIds.has(String(c.id)) ? "Remove from saved" : "Save contractor"}
                            aria-label={savedContractorIds.has(String(c.id)) ? "Remove from saved" : "Save contractor"}
                          >
                            <Bookmark
                              className={`h-5 w-5 transition-all active:scale-90 ${
                                savedContractorIds.has(String(c.id))
                                  ? "fill-black text-black"
                                  : "text-neutral-400 group-hover:text-black"
                              }`}
                            />
                          </button>
                        )}
                      </div>

                      {/* Role / Trade */}
                      <div className="text-xs font-bold uppercase tracking-wider text-gray-900">
                        {c.trade}
                      </div>

                      {/* Experience */}
                      <div className="flex items-center gap-1.5 text-xs text-gray-600 font-medium">
                        <Clock className="h-3.5 w-3.5 text-gray-400" />
                        <span>{c.experience}</span>
                      </div>

                      {/* Location */}
                      <div className="flex items-center gap-1.5 text-xs text-gray-500">
                        <MapPin className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                        <span className="truncate">{c.location}</span>
                      </div>

                      {/* Languages Known */}
                      {c.languages && c.languages.length > 0 && (
                        <div className="flex items-center gap-1.5 text-xs text-gray-500">
                          <Globe className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                          <span className="truncate">{c.languages.join(", ")}</span>
                        </div>
                      )}

                      {/* Reviews / Rating */}
                      <div className="flex items-center gap-1.5 text-xs font-bold text-gray-900 pt-0.5">
                        <Star className="h-4 w-4 fill-black text-black" />
                        <span>{c.rating}</span>
                        <span className="text-gray-400 font-normal">({c.reviewCount} reviews)</span>
                      </div>

                      {/* Pricing Estimate */}
                      {c.startingPrice > 0 ? (
                        <div className="flex items-center flex-wrap gap-1.5 text-xs font-semibold text-emerald-700 pt-0.5">
                          <IndianRupee className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span>
                            Pricing Estimate: ₹{Number(c.startingPrice).toLocaleString()}
                            {c.maxPrice && Number(c.maxPrice) > Number(c.startingPrice) ? ` - ₹${Number(c.maxPrice).toLocaleString()}` : ""}
                            <span className="text-gray-500 font-normal ml-0.5">/ {c.priceUnit || "sq.ft"}</span>
                          </span>
                          {c.ratesCount > 1 && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200/60 ml-1">
                              +{c.ratesCount - 1} more rate{c.ratesCount - 1 > 1 ? "s" : ""}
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

                  {/* Right Side: View Profile + Contact Buttons (Hidden on mobile for homeowner accounts) */}
                  <div className={`${role !== "contractor" ? "hidden md:flex" : "flex"} w-full md:w-44 shrink-0 flex-col gap-2 justify-center self-stretch border-t md:border-t-0 md:border-l border-gray-100 pt-3 md:pt-0 md:pl-5`}>
                    <Link to={`/contractor/${c.id}`} className="block w-full">
                      <Button
                        size="sm"
                        className="w-full bg-[#2b2b2b] hover:bg-[#1a1a1a] text-white text-xs font-bold h-9 rounded-lg shadow-xs transition-colors"
                      >
                        View Profile
                      </Button>
                    </Link>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setBriefContractor({ id: c.id, name: c.name })}
                      className="w-full border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold h-9 rounded-lg"
                    >
                      Contact
                    </Button>
                  </div>

                </div>
              ))}

              {/* Numbered Pagination (1-2-3) */}
              <ListPagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={handlePageChange}
              />
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      {briefContractor && (
        <StructuredBriefModal
          isOpen={true}
          onClose={() => setBriefContractor(null)}
          recipientId={briefContractor.id}
          recipientName={briefContractor.name}
          recipientType="contractor"
        />
      )}
    </Layout>
  );
};

export default Contractors;
