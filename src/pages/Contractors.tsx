import { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { trades, indianCities } from "@/data/seedData";
import {
  Search, Star, MapPin, CheckCircle, Clock, ChevronUp, X, Check
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Loading from "@/components/Loading";
import { getCookie, safeSetCookie, hasCookieConsent } from "@/lib/cookies";
import InstantEstimateModal from "@/components/InstantEstimateModal";
import StructuredBriefModal from "@/components/StructuredBriefModal";
import CityAutocomplete from "@/components/CityAutocomplete";
import ListPagination from "@/components/ListPagination";
import { getDefaultTradeBanner } from "@/lib/tradeBanners";

const tradeDefaultImages: Record<string, string> = {
  mason: "/screww/10.png",
  electrician: "/screww/11.png",
  plumber: "/screww/9.png",
  carpenter: "/screww/8.png",
  painter: "/screww/14.png",
  builder: "/screww/12.png",
  contractor: "/screww/12.png",
  general: "/screww/12.png",
  tiler: "/screww/13.png",
  interior: "/screww/15.png",
  planner: "/screww/16.png",
};

const popularTrades = ["Builder", "Mason", "Electrician", "Carpenter", "Plumber", "Tiler", "Painter"];

const ITEMS_PER_PAGE = 8;

const Contractors = () => {
  const location = useLocation();
  const listTopRef = useRef<HTMLDivElement>(null);

  const [search, setSearch] = useState("");

  const [selectedTrade, setSelectedTrade] = useState(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const urlTrade = urlParams.get("trade");
    if (urlTrade) return urlTrade;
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

  const [budgetRange, setBudgetRange] = useState<string>(() => {
    return localStorage.getItem("screww_contractor_budget") || "All Budgets";
  });

  const [minRating, setMinRating] = useState<number>(0);
  const [minExperience, setMinExperience] = useState<number>(0);
  const [sortBy, setSortBy] = useState<string>("top-rated");
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Modals state
  const [estimateContractor, setEstimateContractor] = useState<{ id: string; name: string; trade: string } | null>(null);
  const [briefContractor, setBriefContractor] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    const urlParams = new URLSearchParams(location.search);
    const tradeParam = urlParams.get("trade");
    const searchParam = urlParams.get("search");
    const cityParam = urlParams.get("city");

    if (tradeParam) setSelectedTrade(tradeParam);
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
    localStorage.setItem("screww_contractor_budget", budgetRange);
  }, [selectedTrade, budgetRange]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedTrade, city, budgetRange, minRating, minExperience, sortBy]);

  const { data: dbContractors, isLoading, error: queryError } = useQuery({
    queryKey: ["contractors-list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contractor_profiles")
        .select(`
          *,
          profiles (phone, avatar_url, full_name),
          contractor_portfolio (image_url),
          contractor_reviews (rating),
          project_requests (id, status)
        `)
        .eq("approval_status", "approved");

      if (error) throw error;
      return data;
    },
  });

  if (queryError) {
    console.error("Contractors: Query error:", queryError);
  }

  const contractorsData = dbContractors?.map((c: any) => {
    const reviews = c.contractor_reviews || [];
    const avgRating = reviews.length > 0
      ? (reviews.reduce((sum: number, r: any) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : "New";

    const completedJobs = c.project_requests
      ? c.project_requests.filter((p: any) => p.status === "completed").length
      : 0;

    const minPrice = c.pricing_min && c.pricing_min > 0 ? c.pricing_min : 450;
    const maxPrice = c.pricing_max && c.pricing_max > 0 ? c.pricing_max : 550;
    const catLower = (!c.category || c.category.toLowerCase() === "general") ? "builder" : c.category.toLowerCase();

    // Pick image: portfolio or trade default
    const fallbackImage = tradeDefaultImages[catLower] || getDefaultTradeBanner(catLower);
    const image = c.contractor_portfolio?.[0]?.image_url || fallbackImage;

    const formattedTrade = (!c.category || c.category.toLowerCase() === "general")
      ? "Builder"
      : c.category.split("_").map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

    const customPricingUnit = (typeof c.reference_contacts === "object" && !Array.isArray(c.reference_contacts))
      ? (c.reference_contacts as any)?.pricing_unit
      : (c as any).pricing_unit;
    const priceUnit = customPricingUnit || (minPrice > 5000 ? "project" : "sq.ft");

    return {
      id: c.id,
      name: c.business_name || "Professional Contractor",
      trade: formattedTrade,
      rawCategory: catLower,
      rating: avgRating,
      reviewCount: reviews.length,
      jobsCompleted: completedJobs,
      startingPrice: minPrice,
      maxPrice: maxPrice,
      priceUnit: priceUnit,
      location: c.areas_served?.length > 0 ? c.areas_served.join(", ") : "Various Locations",
      rawAreas: c.areas_served || [],
      experience: c.years_experience ? `${c.years_experience} Years Experience` : "1+ Years Experience",
      yearsExpNum: c.years_experience || 1,
      verified: Boolean(c.is_verified) && c.approval_status === "approved",
      image,
      avatarImage: c.profiles?.avatar_url || null,
      phone: c.profiles?.phone || "No phone listed"
    };
  })
  // STRICT CATEGORY SEGREGATION: Exclude Interior Designers and Planners/Architects from the Contractors page
  ?.filter((c: any) => {
    const cat = (c.rawCategory || "").toLowerCase();
    const tr = (c.trade || "").toLowerCase();
    const isInterior = cat.includes("interior") || tr.includes("interior");
    const isPlanner = cat.includes("planner") || cat.includes("architect") || tr.includes("planner") || tr.includes("architect");
    return !isInterior && !isPlanner;
  }) || [];

  const filtered = contractorsData.filter((c) => {
    const matchesSearch = !search.trim() ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.trade.toLowerCase().includes(search.toLowerCase());

    const matchesTrade = selectedTrade === "All Trades"
      ? (c.rawCategory !== "interior_designer" && c.rawCategory !== "architect")
      : (c.trade.toLowerCase() === selectedTrade.toLowerCase() ||
         c.trade.toLowerCase().includes(selectedTrade.toLowerCase()));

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

    let matchesBudget = true;
    if (budgetRange === "Under ₹50k") matchesBudget = c.startingPrice <= 50000;
    else if (budgetRange === "₹50k - ₹2L") matchesBudget = c.startingPrice >= 30000 && c.startingPrice <= 200000;
    else if (budgetRange === "₹2L+") matchesBudget = c.startingPrice >= 200000;

    return matchesSearch && matchesTrade && matchesCity && matchesRating && matchesExp && matchesBudget;
  }).sort((a, b) => {
    if (sortBy === "top-rated") {
      const rA = a.rating === "New" ? 0 : parseFloat(a.rating);
      const rB = b.rating === "New" ? 0 : parseFloat(b.rating);
      return rB - rA;
    }
    if (sortBy === "experience") return b.yearsExpNum - a.yearsExpNum;
    if (sortBy === "projects") return b.jobsCompleted - a.jobsCompleted;
    if (sortBy === "price-low") return a.startingPrice - b.startingPrice;
    if (sortBy === "price-high") return b.startingPrice - a.startingPrice;
    return 0;
  });

  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paginatedContractors = filtered.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    if (listTopRef.current) {
      listTopRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const clearAllFilters = () => {
    setSelectedTrade("All Trades");
    setBudgetRange("All Budgets");
    setMinRating(0);
    setMinExperience(0);
    setSearch("");
    setCity("");
  };

  return (
    <Layout>
      {/* ── Hero Banner with Background Photo (contr_1.png) ── */}
      <section
        className="relative z-40 overflow-visible py-14 md:py-20 text-white bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: "url('/contr_1.png')",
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
            Find Trusted Contractors
          </h1>
          <p className="text-sm md:text-base text-white font-semibold max-w-2xl mb-8 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            Connect with verified and experienced professionals for your construction needs.
          </p>

          {/* Search Card */}
          <div className="bg-white rounded-xl p-2 shadow-2xl border border-white/20 max-w-5xl flex flex-col md:flex-row items-center gap-2 relative z-40">
            {/* Search Input */}
            <div className="flex items-center flex-1 px-3 w-full">
              <Search className="h-4 w-4 text-gray-400 shrink-0 mr-2" />
              <Input
                placeholder="Search by trade or contractor name"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-gray-800 font-medium placeholder:text-gray-400 h-10"
              />
            </div>

            <div className="hidden md:block w-px h-7 bg-gray-200" />

            {/* Trade Select (All Trades) */}
            <div className="flex items-center w-full md:w-44 px-2">
              <Select value={selectedTrade} onValueChange={setSelectedTrade}>
                <SelectTrigger className="border-0 bg-transparent focus:ring-0 focus:ring-offset-0 shadow-none text-gray-700 font-medium h-10">
                  <SelectValue placeholder="All Trades" />
                </SelectTrigger>
                <SelectContent className="z-[110]">
                  <SelectItem value="All Trades">All Trades</SelectItem>
                  {trades.map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="hidden md:block w-px h-7 bg-gray-200" />

            {/* Select City (Adjacent to All Trades) */}
            <div className="flex items-center flex-1 px-3 w-full border-t md:border-t-0 pt-2 md:pt-0 relative">
              <CityAutocomplete
                value=""
                onChange={handleCitySelect}
                onAddCity={handleAddCity}
                placeholder={city ? "+ Add another city..." : "Select City e.g. Vizag, Hyderabad"}
                inputClassName="border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-gray-800 font-medium placeholder:text-gray-400 h-10"
                dropdownClassName="w-full sm:min-w-[220px] sm:max-w-xs"
              />
            </div>

            {/* Search Button */}
            <Button
              onClick={() => {}}
              className="w-full md:w-auto bg-[#2b2b2b] hover:bg-[#1a1a1a] text-white px-8 font-bold h-10 rounded-lg shrink-0 transition-colors"
            >
              Search
            </Button>
          </div>

          {/* Selected Cities Badges */}
          {city && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-white/90 font-medium text-xs">Filtering by:</span>
              {city.split(",").map(c => c.trim()).filter(Boolean).map(cityName => (
                <Badge
                  key={cityName}
                  variant="secondary"
                  className="bg-white/90 text-gray-900 border-none font-bold text-xs px-2.5 py-1 rounded-lg flex items-center gap-1.5 shadow-sm"
                >
                  <MapPin className="h-3 w-3 text-primary" />
                  {cityName}
                  <button
                    onClick={() => handleRemoveCity(cityName)}
                    className="ml-1 hover:text-red-600 rounded-full p-0.5"
                    title="Remove city filter"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
              <button
                onClick={() => setCity("")}
                className="text-xs text-white/80 hover:text-white underline font-medium ml-1"
              >
                Clear all locations
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ── Sticky Stable Search & Filter Bar on Scroll ── */}
      <div className="sticky top-16 z-30 bg-white/95 backdrop-blur-md border-b border-gray-200 shadow-xs py-2.5 transition-all">
        <div className="container flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search contractor or trade..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-xs bg-gray-50 border-gray-200 rounded-lg"
            />
          </div>

          <div className="flex items-center gap-2">
            {/* All Trades */}
            <Select value={selectedTrade} onValueChange={setSelectedTrade}>
              <SelectTrigger className="h-9 w-36 text-xs bg-gray-50 border-gray-200 rounded-lg">
                <SelectValue placeholder="All Trades" />
              </SelectTrigger>
              <SelectContent className="z-[110]">
                <SelectItem value="All Trades">All Trades</SelectItem>
                {trades.map((t) => (
                  <SelectItem key={t} value={t}>{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Select City (Adjacent to All Trades) */}
            <div className="w-40 sm:w-48 relative">
              <CityAutocomplete
                value=""
                onChange={handleCitySelect}
                onAddCity={handleAddCity}
                placeholder={city ? "+ Add City" : "Select City"}
                inputClassName="h-9 text-xs bg-gray-50 border-gray-200 rounded-lg"
                align="right"
                dropdownClassName="w-48 sm:w-52"
              />
            </div>

            {(search || city || selectedTrade !== "All Trades" || minRating > 0 || minExperience > 0) && (
              <button
                onClick={clearAllFilters}
                className="text-xs text-blue-600 font-semibold hover:underline px-2"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Main Content Grid (Left Filters + Right Uniform Rectangle Cards) ── */}
      <div ref={listTopRef} className="bg-[#f8f9fa] min-h-screen py-8">
        <div className="container">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">

            {/* ── Left Sidebar Filters (Sticky) ── */}
            <div className="lg:col-span-1">
              <div className="bg-white rounded-xl p-5 border border-gray-200 shadow-xs space-y-6 lg:sticky lg:top-32">
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <h3 className="font-display font-bold text-gray-900 text-base">Filters</h3>
                  <button
                    onClick={clearAllFilters}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    Clear All
                  </button>
                </div>

                {/* Trade Filter */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <label className="text-xs font-bold uppercase tracking-wider text-gray-700">Trade</label>
                    <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
                  </div>
                  <div className="space-y-2 text-sm text-gray-600">
                    {popularTrades.map((t) => (
                      <label key={t} className="flex items-center gap-2.5 cursor-pointer hover:text-gray-900">
                        <input
                          type="checkbox"
                          checked={selectedTrade.toLowerCase() === t.toLowerCase()}
                          onChange={() => setSelectedTrade(selectedTrade.toLowerCase() === t.toLowerCase() ? "All Trades" : t)}
                          className="rounded border-gray-300 text-[#17253d] focus:ring-[#17253d]"
                        />
                        <span>{t}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Rating Filter */}
                <div className="pt-3 border-t border-gray-100">
                  <div className="flex items-center justify-between mb-3">
                    <label className="text-xs font-bold uppercase tracking-wider text-gray-700">Rating</label>
                    <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
                  </div>
                  <div className="space-y-2 text-sm text-gray-600">
                    {[
                      { val: 4.5, label: "4.5 & above" },
                      { val: 4.0, label: "4.0 & above" },
                      { val: 3.5, label: "3.5 & above" },
                    ].map((r) => (
                      <label key={r.val} className="flex items-center gap-2 cursor-pointer hover:text-gray-900">
                        <input
                          type="checkbox"
                          checked={minRating === r.val}
                          onChange={() => setMinRating(minRating === r.val ? 0 : r.val)}
                          className="rounded border-gray-300 text-[#17253d] focus:ring-[#17253d]"
                        />
                        <span className="flex items-center gap-1 text-xs font-medium">
                          <Star className="h-3.5 w-3.5 fill-black text-black" /> {r.label}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Experience Filter */}
                <div className="pt-3 border-t border-gray-100">
                  <div className="flex items-center justify-between mb-3">
                    <label className="text-xs font-bold uppercase tracking-wider text-gray-700">Experience</label>
                    <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
                  </div>
                  <div className="space-y-2 text-sm text-gray-600">
                    {[
                      { val: 10, label: "10+ Years" },
                      { val: 5, label: "5+ Years" },
                      { val: 2, label: "2+ Years" },
                    ].map((exp) => (
                      <label key={exp.val} className="flex items-center gap-2 cursor-pointer hover:text-gray-900">
                        <input
                          type="checkbox"
                          checked={minExperience === exp.val}
                          onChange={() => setMinExperience(minExperience === exp.val ? 0 : exp.val)}
                          className="rounded border-gray-300 text-[#17253d] focus:ring-[#17253d]"
                        />
                        <span className="text-xs font-medium">{exp.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Budget Range Filter */}
                <div className="pt-3 border-t border-gray-100">
                  <div className="flex items-center justify-between mb-3">
                    <label className="text-xs font-bold uppercase tracking-wider text-gray-700">Budget Range</label>
                    <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
                  </div>
                  <Select value={budgetRange} onValueChange={setBudgetRange}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="All Budgets" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="All Budgets">All Budgets</SelectItem>
                      <SelectItem value="Under ₹50k">Under ₹50k</SelectItem>
                      <SelectItem value="₹50k - ₹2L">₹50k - ₹2 Lakhs</SelectItem>
                      <SelectItem value="₹2L+">₹2 Lakhs+</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

              </div>
            </div>

            {/* ── Right Column: Rectangle Contractor Cards ── */}
            <div className="lg:col-span-3 space-y-4">
              {/* Header Bar */}
              <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-gray-900">
                    {filtered.length} Contractors Found
                  </h2>
                  <p className="text-xs text-gray-500">
                    Showing results for <span className="font-semibold text-gray-800">{selectedTrade}</span> in <span className="font-semibold text-gray-800">{city || "All Cities"}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 text-xs font-medium text-gray-600">
                  <span>Sort by:</span>
                  <Select value={sortBy} onValueChange={setSortBy}>
                    <SelectTrigger className="h-8 w-36 text-xs bg-gray-50 border-gray-200">
                      <SelectValue placeholder="Top Rated" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="top-rated">Top Rated</SelectItem>
                      <SelectItem value="experience">Experience</SelectItem>
                      <SelectItem value="projects">Most Projects</SelectItem>
                      <SelectItem value="price-low">Price: Low to High</SelectItem>
                      <SelectItem value="price-high">Price: High to Low</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Listings */}
              {isLoading ? (
                <Loading message="Loading verified contractors..." className="py-20" />
              ) : filtered.length === 0 ? (
                <div className="bg-white rounded-xl p-12 text-center border border-gray-200 space-y-3">
                  <p className="text-base text-gray-500 font-medium">No contractors found matching your selected filters.</p>
                  <Button
                    variant="outline"
                    onClick={clearAllFilters}
                    className="font-bold text-xs"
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
                        {/* Fixed Uniform Image Thumbnail - Clickable Link to Profile */}
                        <Link
                          to={`/contractor/${c.id}`}
                          className="relative block w-full sm:w-48 h-44 rounded-xl overflow-hidden bg-gray-100 shrink-0 border border-gray-100 group cursor-pointer"
                        >
                          <img
                            src={c.image}
                            alt={c.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </Link>

                        {/* Details strictly: Name first, then Role (Trade), Experience, Location, Reviews */}
                        <div className="space-y-2 flex-1 min-w-0">
                          {/* Business Name & Verified Pro Badge */}
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-display text-lg font-bold text-gray-900 hover:text-gray-700 transition-colors">
                              <Link to={`/contractor/${c.id}`}>{c.name}</Link>
                            </h3>
                            {c.verified && (
                              <span className="inline-flex items-center justify-center text-black" title="Verified">
                                <CheckCircle className="h-4 w-4 fill-black text-white" />
                              </span>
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

                          {/* Reviews / Rating */}
                          <div className="flex items-center gap-1.5 text-xs font-bold text-gray-900 pt-0.5">
                            <Star className="h-4 w-4 fill-black text-black" />
                            <span>{c.rating}</span>
                            <span className="text-gray-400 font-normal">({c.reviewCount} reviews)</span>
                          </div>
                        </div>
                      </div>

                      {/* Right Side: View Profile + Contact Buttons */}
                      <div className="w-full md:w-44 shrink-0 flex flex-col gap-2 justify-center self-stretch border-t md:border-t-0 md:border-l border-gray-100 pt-3 md:pt-0 md:pl-5">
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
        </div>
      </div>

      {/* Modals */}
      {estimateContractor && (
        <InstantEstimateModal
          isOpen={true}
          onClose={() => setEstimateContractor(null)}
          contractorId={estimateContractor.id}
          contractorName={estimateContractor.name}
          defaultTrade={estimateContractor.trade}
        />
      )}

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
