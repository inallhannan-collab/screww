import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Search, Star, MapPin, CheckCircle, Clock, ChevronUp, Compass, IndianRupee
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Loading from "@/components/Loading";
import StructuredBriefModal from "@/components/StructuredBriefModal";
import CityAutocomplete from "@/components/CityAutocomplete";
import ListPagination from "@/components/ListPagination";

const ITEMS_PER_PAGE = 10;

const Planner = () => {
  const listTopRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState("");
  const [city, setCity] = useState("");
  const [minRating, setMinRating] = useState<number>(0);
  const [minExperience, setMinExperience] = useState<number>(0);
  const [sortBy, setSortBy] = useState<string>("top-rated");
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Modals state
  const [briefContractor, setBriefContractor] = useState<{ id: string; name: string } | null>(null);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, city, minRating, minExperience, sortBy]);

  const { data: dbContractors, isLoading } = useQuery({
    queryKey: ["planner-contractors-list"],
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
        .limit(60);

      if (error) {
        console.error("Planners fetch error:", error);
        return [];
      }
      return data || [];
    },
  });

  const plannersData = (dbContractors || [])
    .map((c: any) => {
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

      const rawMin = (c.pricing_min != null && Number(c.pricing_min) > 0)
        ? Number(c.pricing_min)
        : (refMin != null && Number(refMin) > 0 ? Number(refMin) : 0);
      const rawMax = (c.pricing_max != null && Number(c.pricing_max) > 0)
        ? Number(c.pricing_max)
        : (refMax != null && Number(refMax) > 0 ? Number(refMax) : 0);

      const minPrice = rawMin;
      const maxPrice = rawMax;
      const image = c.contractor_portfolio?.[0]?.image_url || "/screww/16.webp";

      const customPricingUnit = (typeof c.reference_contacts === "object" && !Array.isArray(c.reference_contacts))
        ? (c.reference_contacts as any)?.pricing_unit
        : (c as any).pricing_unit;
      const priceUnit = customPricingUnit || "sq.ft";

      const rawBiz = c.business_name;
      const resolvedName = (rawBiz && rawBiz !== "My Business")
        ? rawBiz
        : (c.profiles?.full_name || "Architectural & Planning Studio");

      const directP = Array.isArray(c.profiles) ? c.profiles[0] : c.profiles;
      const rawAvatarCandidate =
        (directP?.avatar_url && directP.avatar_url.trim()) ||
        ((typeof c.reference_contacts === "object" && !Array.isArray(c.reference_contacts)) && (c.reference_contacts as any)?.avatar_url) ||
        ((c as any).avatar_url && (c as any).avatar_url.trim()) ||
        null;

      const resolvedAvatar = (rawAvatarCandidate && !rawAvatarCandidate.includes("placeholder"))
        ? rawAvatarCandidate
        : null;

      return {
        id: c.id,
        name: resolvedName,
        trade: c.category === "architect" ? "Architect" : c.category === "project_planner" ? "Project Planner" : (c.category?.replace("_", " ") || "Project Planner"),
        rawCategory: c.category || "architect",
        rating: avgRating,
        reviewCount: reviews.length,
        jobsCompleted: completedJobs,
        startingPrice: minPrice,
        maxPrice: maxPrice,
        priceUnit: priceUnit,
        location: c.areas_served?.length > 0 ? c.areas_served.join(", ") : "All Cities",
        rawAreas: c.areas_served || [],
        experience: c.years_experience ? `${c.years_experience} Years Experience` : "4+ Years Experience",
        yearsExpNum: c.years_experience || 4,
        verified: Boolean(c.is_verified) && c.approval_status === "approved",
        image,
        avatarImage: resolvedAvatar,
        description: (c.bio && !c.bio.includes("providing high-quality construction services")) ? c.bio : "Professional blueprints, 2D/3D floor planning, structural engineering drawings, municipal approvals, and BOQ estimations.",
        phone: c.profiles?.phone || "Private Contact"
      };
    })
    .filter(c => {
      const cat = (c.rawCategory || "").toLowerCase();
      const tr = (c.trade || "").toLowerCase();
      return cat.includes("architect") || cat.includes("planner") || tr.includes("architect") || tr.includes("planner");
    });

  const filtered = plannersData.filter((c) => {
    const matchesSearch = !search.trim() ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.trade.toLowerCase().includes(search.toLowerCase());

    const matchesCity = city === "" || city === "All Cities" ||
      c.rawAreas.some((area: string) => area.toLowerCase().includes(city.toLowerCase())) ||
      c.location.toLowerCase().includes(city.toLowerCase());

    let matchesRating = true;
    if (minRating > 0) {
      const numRating = parseFloat(c.rating);
      matchesRating = !isNaN(numRating) && numRating >= minRating;
    }

    let matchesExp = true;
    if (minExperience > 0) {
      matchesExp = c.yearsExpNum >= minExperience;
    }

    return matchesSearch && matchesCity && matchesRating && matchesExp;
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

  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paginatedPlanners = filtered.slice(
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
    setSearch("");
    setCity("");
    setMinRating(0);
    setMinExperience(0);
  };

  return (
    <Layout>
      {/* ── Hero Banner ── */}
      <section
        className="relative z-40 overflow-visible py-12 md:py-16 text-white"
        style={{
          backgroundImage: "url('/screww/16.webp')",
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
        }}
      >
        <div className="absolute inset-0 bg-black/55" />

        <div className="container relative z-10">
          <div className="text-xs text-white/75 font-medium mb-3">
            <Link to="/" className="hover:underline hover:text-white">Home</Link>
            <span className="mx-2">›</span>
            <span className="text-white">Project Planners</span>
          </div>

          <h1 className="font-display text-3xl md:text-5xl font-extrabold tracking-tight text-white mb-2">
            Find Project Planners & Architects
          </h1>
          <p className="text-sm md:text-base text-white/85 max-w-2xl mb-8">
            Get accurate blueprints, structural drawings, project cost estimation, and schedule management.
          </p>

          {/* Search Card */}
          <div className="bg-white rounded-xl p-2 shadow-2xl border border-white/20 max-w-5xl flex flex-col md:flex-row items-center gap-2 relative z-40">
            <div className="flex items-center flex-1 px-3 w-full">
              <Search className="h-4 w-4 text-gray-400 shrink-0 mr-2" />
              <Input
                placeholder="Search planners, architects, or drawing services"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-gray-800 font-medium placeholder:text-gray-400 h-10"
              />
            </div>

            <div className="hidden md:block w-px h-7 bg-gray-200" />

            <div className="flex items-center flex-1 px-3 w-full border-t md:border-t-0 pt-2 md:pt-0">
              <CityAutocomplete
                value={city}
                onChange={setCity}
                placeholder="Enter city e.g. Vizag, Hyderabad"
                inputClassName="border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-gray-800 font-medium placeholder:text-gray-400 h-10"
              />
            </div>

            <Button
              onClick={() => {}}
              className="w-full md:w-auto bg-[#2b2b2b] hover:bg-[#1a1a1a] text-white px-8 font-bold h-10 rounded-lg shrink-0 transition-colors"
            >
              Search
            </Button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-white/80 font-medium mr-1">Popular Services:</span>
            {["2D Floor Plans", "3D Elevation Design", "Structural Drawings", "BOQ & Cost Estimate", "Municipal Approvals"].map((s) => (
              <button
                key={s}
                onClick={() => setSearch(s)}
                className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white font-medium border border-white/20 transition-all"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ── Sticky Stable Search & Filter Bar on Scroll ── */}
      <div className="sticky top-16 z-30 bg-white/95 backdrop-blur-md border-b border-gray-200 shadow-xs py-2.5 transition-all">
        <div className="container flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-xl">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search architect or project planner..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9 text-xs bg-gray-50 border-gray-200 rounded-lg"
              />
            </div>
            <div className="w-40 sm:w-48 relative">
              <CityAutocomplete
                value={city}
                onChange={setCity}
                placeholder={city ? city : "All Cities"}
                inputClassName="h-9 text-xs bg-gray-50 border-gray-200 rounded-lg"
                align="right"
                dropdownClassName="w-48 sm:w-52"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {(search || city || minRating > 0 || minExperience > 0) && (
              <button
                onClick={clearAllFilters}
                className="text-xs text-blue-600 font-semibold hover:underline px-2"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Content Grid ── */}
      <div ref={listTopRef} className="bg-[#f8f9fa] min-h-screen py-8">
        <div className="container">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">

            {/* Left Filter Sidebar */}
            <div className="lg:col-span-1">
              <div className="bg-white rounded-xl p-5 border border-gray-200 shadow-xs space-y-6 lg:sticky lg:top-24">
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <span className="font-display font-bold text-gray-900 text-sm">Filters</span>
                  <button onClick={clearAllFilters} className="text-xs text-blue-600 font-semibold hover:underline">
                    Clear All
                  </button>
                </div>

                {/* Location Filter */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <label className="text-xs font-bold uppercase tracking-wider text-gray-700">Location / City</label>
                    <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
                  </div>
                  <CityAutocomplete
                    placeholder="Enter city..."
                    value={city}
                    onChange={setCity}
                    inputClassName="h-9 text-xs border-gray-200 rounded-lg"
                  />
                </div>

                {/* Rating Filter */}
                <div className="pt-3 border-t border-gray-100">
                  <div className="flex items-center justify-between mb-3">
                    <label className="text-xs font-bold uppercase tracking-wider text-gray-700">Rating</label>
                    <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
                  </div>
                  <div className="space-y-2 text-sm text-gray-600">
                    {[4.5, 4.0, 3.5].map((r) => (
                      <label key={r} className="flex items-center gap-2 cursor-pointer hover:text-gray-900">
                        <input
                          type="checkbox"
                          checked={minRating === r}
                          onChange={() => setMinRating(minRating === r ? 0 : r)}
                          className="rounded border-gray-300 text-[#17253d]"
                        />
                        <span className="flex items-center gap-1 text-xs font-medium">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> {r} & above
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
                    {[8, 5, 2].map((exp) => (
                      <label key={exp} className="flex items-center gap-2 cursor-pointer hover:text-gray-900">
                        <input
                          type="checkbox"
                          checked={minExperience === exp}
                          onChange={() => setMinExperience(minExperience === exp ? 0 : exp)}
                          className="rounded border-gray-300 text-[#17253d]"
                        />
                        <span className="text-xs font-medium">{exp}+ Years</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Cards List */}
            <div className="lg:col-span-3 space-y-4">
              <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-gray-900">
                    {filtered.length} Planners & Architects Found
                  </h2>
                  <p className="text-xs text-gray-500">
                    Verified architects in <span className="font-semibold text-gray-800">{city || "All Cities"}</span>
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
                      <SelectItem value="location-asc">Location (A to Z)</SelectItem>
                      <SelectItem value="location-desc">Location (Z to A)</SelectItem>
                      <SelectItem value="experience">Experience</SelectItem>
                      <SelectItem value="projects">Most Projects</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {isLoading ? (
                <Loading message="Loading..." className="py-20" />
              ) : filtered.length === 0 ? (
                <div className="bg-white rounded-xl p-12 text-center border border-gray-200">
                  <Compass className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="font-bold text-gray-800 text-lg">No project planners matching your search.</p>
                  <p className="text-xs text-muted-foreground mt-1">Try changing your search terms or location.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {paginatedPlanners.map((planner) => (
                    <div
                      key={planner.id}
                      className="bg-white rounded-xl border border-gray-200 p-4 sm:p-5 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col md:flex-row gap-5 items-start md:items-center justify-between"
                    >
                      {/* Left Side: Thumbnail Photo + Details (Trade, Name, Experience, Location, Reviews) */}
                      <div className="flex flex-col sm:flex-row gap-4 sm:gap-5 items-start sm:items-center flex-1 min-w-0 w-full">
                        {/* Title Card DP Thumbnail - Clickable */}
                        <Link
                          to={`/contractor/${planner.id}`}
                          className="relative block w-full sm:w-48 h-44 rounded-xl overflow-hidden bg-slate-900 shrink-0 border border-gray-100 group cursor-pointer flex items-center justify-center shadow-xs"
                        >
                          {planner.avatarImage ? (
                            <img
                              src={planner.avatarImage}
                              alt={planner.name}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              onError={(e) => {
                                (e.currentTarget as HTMLElement).style.display = 'none';
                                const fallback = e.currentTarget.parentElement?.querySelector('.avatar-fallback') as HTMLElement;
                                if (fallback) fallback.style.display = 'flex';
                              }}
                            />
                          ) : null}
                          <div className={`w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-black flex flex-col items-center justify-center text-white select-none group-hover:scale-105 transition-transform duration-300 p-4 text-center ${planner.avatarImage ? 'hidden avatar-fallback' : 'flex'}`}>
                            <span className="font-display font-black text-5xl text-white/95 drop-shadow-md">
                              {(planner.name || "A").charAt(0).toUpperCase()}
                            </span>
                            <span className="text-[10px] uppercase font-bold text-gray-400 mt-2 tracking-widest px-2.5 py-0.5 rounded bg-white/10 max-w-[90%] truncate">
                              {planner.trade}
                            </span>
                          </div>
                        </Link>

                        {/* Details strictly: Trade, Name, Experience, Location, Reviews */}
                        <div className="space-y-2 flex-1 min-w-0">
                          {/* Studio Name & Verified Pro Badge */}
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-display text-lg font-bold text-gray-900 hover:text-gray-700 transition-colors">
                              <Link to={`/contractor/${planner.id}`}>{planner.name}</Link>
                            </h3>
                            {planner.verified && (
                              <span className="inline-flex items-center justify-center text-black" title="Verified">
                                <CheckCircle className="h-4 w-4 fill-black text-white" />
                              </span>
                            )}
                          </div>

                          {/* Trade */}
                          <div className="text-xs font-bold uppercase tracking-wider text-gray-900">
                            {planner.trade}
                          </div>

                          {/* Experience */}
                          <div className="flex items-center gap-1.5 text-xs text-gray-600 font-medium">
                            <Clock className="h-3.5 w-3.5 text-gray-400" />
                            <span>{planner.experience}</span>
                          </div>

                          {/* Location */}
                          <div className="flex items-center gap-1.5 text-xs text-gray-500">
                            <MapPin className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                            <span className="truncate">{planner.location}</span>
                          </div>

                          {/* Reviews / Rating */}
                          <div className="flex items-center gap-1.5 text-xs font-bold text-gray-900 pt-0.5">
                            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                            <span>{planner.rating}</span>
                            <span className="text-gray-400 font-normal">({planner.reviewCount} reviews)</span>
                          </div>

                          {/* Pricing Estimate */}
                          {planner.startingPrice > 0 ? (
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 pt-0.5">
                              <IndianRupee className="h-3.5 w-3.5 text-emerald-600" />
                              <span>
                                Pricing Estimate: ₹{Number(planner.startingPrice).toLocaleString()}
                                {planner.maxPrice && Number(planner.maxPrice) > Number(planner.startingPrice) ? ` - ₹${Number(planner.maxPrice).toLocaleString()}` : ""}
                                <span className="text-gray-500 font-normal ml-0.5">/ {planner.priceUnit || "sq.ft"}</span>
                              </span>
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

                      {/* Right Side: View Profile + Contact Buttons */}
                      <div className="w-full md:w-44 shrink-0 flex flex-col gap-2 justify-center self-stretch border-t md:border-t-0 md:border-l border-gray-100 pt-3 md:pt-0 md:pl-5">
                        <Link to={`/contractor/${planner.id}`} className="block w-full">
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
                          onClick={() => setBriefContractor({ id: planner.id, name: planner.name })}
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

      {briefContractor && (
        <StructuredBriefModal
          isOpen={!!briefContractor}
          onClose={() => setBriefContractor(null)}
          recipientId={briefContractor.id}
          recipientName={briefContractor.name}
          recipientType="contractor"
        />
      )}
    </Layout>
  );
};

export default Planner;
