import { useEffect, useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import Layout from "@/components/Layout";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { indianCities } from "@/data/seedData";
import {
  Search, MapPin, ChevronRight, Clock
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { motion } from "framer-motion";
import Loading from "@/components/Loading";
import { getCookie, safeSetCookie, hasCookieConsent } from "@/lib/cookies";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: "easeOut" } },
};

const stagger = {
  visible: { transition: { staggerChildren: 0.12 } },
};

// Trade categories with images in strict order
const tradeCategories = [
  { label: "Builder", image: "/screww/12.webp", search: "Builder" },
  { label: "Mason", image: "/screww/10.webp", search: "Mason" },
  { label: "Electrician", image: "/screww/11.webp", search: "Electrician" },
  { label: "Carpenter", image: "/screww/8.webp", search: "Carpenter" },
  { label: "Plumber", image: "/screww/9.webp", search: "Plumber" },
  { label: "Tiler", image: "/screww/13.webp", search: "Tiler" },
  { label: "Painter", image: "/screww/14.webp", search: "Painter" },
];

const Index = () => {
  const { role, loading } = useAuth();
  const navigate = useNavigate();

  const [homeSearch, setHomeSearch] = useState("");
  const [homeCity, setHomeCity] = useState("All Cities");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isSelectOpen, setIsSelectOpen] = useState(false);
  const [isFilterBarOpen, setIsFilterBarOpen] = useState(false);
  const dragStartYRef = useRef<number | null>(null);

  const handleDragStart = (e: React.PointerEvent) => {
    dragStartYRef.current = e.clientY;
  };

  const handleDragMove = (e: React.PointerEvent) => {
    if (dragStartYRef.current !== null) {
      const deltaY = e.clientY - dragStartYRef.current;
      if (deltaY > 10) {
        setIsFilterBarOpen(true);
        dragStartYRef.current = null;
      } else if (deltaY < -10) {
        setIsFilterBarOpen(false);
        dragStartYRef.current = null;
      }
    }
  };

  const handleDragEnd = () => {
    dragStartYRef.current = null;
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isFilterBarOpen) {
        setIsFilterBarOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFilterBarOpen]);

  useEffect(() => {
    const handleScroll = () => {
      // Don't calculate or hide if user is currently selecting from the dropdown
      if (isSelectOpen) return;
      const scrollPos = window.scrollY || document.documentElement.scrollTop || 0;
      if (scrollPos > 180) {
        setIsScrolled(true);
      } else if (scrollPos <= 80) {
        setIsScrolled(false);
        setIsFilterBarOpen(false);
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, [isSelectOpen]);

  // For contractor, Contractor Dashboard is their home page
  useEffect(() => {
    if (!loading && role === "contractor") {
      navigate("/contractor-dashboard", { replace: true });
    }
  }, [role, loading, navigate]);

  useEffect(() => {
    if (!hasCookieConsent()) return;

    const savedCity = getCookie("screww_user_location");
    if (savedCity) setHomeCity(savedCity);

    const savedSearches = getCookie("screww_recent_searches");
    if (savedSearches) {
      try {
        const parsed = JSON.parse(savedSearches);
        if (Array.isArray(parsed)) setRecentSearches(parsed);
      } catch (e) {
        console.error("Failed to parse recent searches", e);
      }
    }
  }, []);

  const handleCityChange = (city: string) => {
    setHomeCity(city);
    safeSetCookie("screww_user_location", city);
  };

  const handleSearchSubmit = () => {
    if (homeSearch.trim()) {
      const query = homeSearch.trim();
      const updated = [query, ...recentSearches.filter((s) => s !== query)].slice(0, 5);
      setRecentSearches(updated);
      safeSetCookie("screww_recent_searches", JSON.stringify(updated));
    }

    const params = new URLSearchParams();
    if (homeSearch.trim()) params.append("search", homeSearch.trim());
    if (homeCity && homeCity !== "All Cities") params.append("city", homeCity);

    navigate(`/contractors?${params.toString()}`);
  };

  const handleTradeClick = (tradeName: string) => {
    const updated = [tradeName, ...recentSearches.filter((s) => s !== tradeName)].slice(0, 5);
    setRecentSearches(updated);
    safeSetCookie("screww_recent_searches", JSON.stringify(updated));

    const params = new URLSearchParams();
    params.append("trade", tradeName);
    if (homeCity && homeCity !== "All Cities") params.append("city", homeCity);

    navigate(`/contractors?${params.toString()}`);
  };

  const handleTagSearch = (tag: string) => {
    // If tag matches one of our known trades, route as trade filter
    const knownTrades = ["Carpenter", "Plumber", "Mason", "Electrician", "Builder", "Tiler", "Painter"];
    if (knownTrades.map(t => t.toLowerCase()).includes(tag.toLowerCase())) {
      handleTradeClick(tag);
      return;
    }

    const updated = [tag, ...recentSearches.filter((s) => s !== tag)].slice(0, 5);
    setRecentSearches(updated);
    safeSetCookie("screww_recent_searches", JSON.stringify(updated));

    const params = new URLSearchParams();
    params.append("search", tag);
    if (homeCity && homeCity !== "All Cities") params.append("city", homeCity);

    navigate(`/contractors?${params.toString()}`);
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    safeSetCookie("screww_recent_searches", JSON.stringify([]));
  };

  return (
    <Layout>
      {/* ── Collapsed Horizontal Thin Line & Centered Grip Handle (Visible when scrolled and search is closed) ── */}
      {isScrolled && !isFilterBarOpen && (
        <div className="fixed top-16 left-0 right-0 z-40 transition-all duration-300">
          {/* Horizontal thin line spanning full width */}
          <div className="w-full h-[1.5px] bg-gray-300/80 shadow-2xs relative flex justify-center items-center">
            {/* Little thick small lines handle exactly in the middle */}
            <button
              type="button"
              onClick={() => setIsFilterBarOpen(true)}
              onPointerDown={handleDragStart}
              onPointerMove={handleDragMove}
              onPointerUp={handleDragEnd}
              className="absolute top-1/2 -translate-y-1/2 flex flex-col items-center justify-center gap-[3px] py-1 px-5 bg-white hover:bg-gray-50 border border-gray-200/90 rounded-full shadow-xs hover:shadow-md cursor-grab active:cursor-grabbing transition-all group select-none"
              title="Drag or click to open search & filters"
              aria-label="Open search and filters"
            >
              <div className="w-7 h-[2.5px] bg-gray-400 group-hover:bg-gray-700 rounded-full transition-colors" />
              <div className="w-4 h-[2px] bg-gray-300 group-hover:bg-gray-600 rounded-full transition-colors" />
            </button>
          </div>
        </div>
      )}

      {/* ── Tap Anywhere on Screen Backdrop to Close ── */}
      {isScrolled && isFilterBarOpen && (
        <div
          className="fixed inset-0 top-16 z-35 bg-black/20 backdrop-blur-[1px] animate-in fade-in duration-200"
          onClick={() => setIsFilterBarOpen(false)}
        />
      )}

      {/* ── Sticky Search & All Cities Bar (Drawer sliding down on drag/click) ── */}
      <div
        className={`fixed top-16 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-b border-gray-200/90 shadow-xl transition-all duration-300 ease-out ${
          isScrolled && isFilterBarOpen
            ? "translate-y-0 opacity-100 pointer-events-auto"
            : "-translate-y-full opacity-0 pointer-events-none"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="container max-w-4xl px-3 sm:px-6 pt-2.5 sm:pt-3 pb-2">
          <div className="flex items-center gap-2.5 sm:gap-3 bg-gray-50/90 rounded-xl p-2 border border-gray-200 shadow-2xs">
            {/* Search Input */}
            <div className="flex items-center flex-1 min-w-0 px-2.5 h-10 sm:h-11">
              <Search className="h-4.5 w-4.5 text-gray-400 shrink-0 mr-2.5" />
              <Input
                placeholder="Search for contractors or services"
                value={homeSearch}
                onChange={(e) => setHomeSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearchSubmit()}
                className="border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-sm sm:text-base text-gray-900 font-medium placeholder:text-gray-400 placeholder:text-sm sm:placeholder:text-base h-full p-0"
              />
              {homeSearch && (
                <button
                  type="button"
                  onClick={() => setHomeSearch("")}
                  className="text-gray-400 hover:text-gray-700 text-base font-bold px-1.5"
                >
                  ×
                </button>
              )}
            </div>

            <div className="w-px h-7 bg-gray-200 shrink-0" />

            {/* City Dropdown (All Cities) */}
            <div className="flex items-center shrink-0">
              <MapPin className="h-4.5 w-4.5 text-gray-400 shrink-0 mr-1 hidden sm:block" />
              <Select
                value={homeCity}
                onValueChange={handleCityChange}
                onOpenChange={setIsSelectOpen}
              >
                <SelectTrigger className="border-0 bg-transparent focus:ring-0 focus:ring-offset-0 shadow-none text-sm sm:text-base font-semibold text-gray-800 w-32 sm:w-40 h-10 sm:h-11 cursor-pointer px-2">
                  <SelectValue placeholder="All Cities" />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  side="bottom"
                  sideOffset={6}
                  align="end"
                  className="max-h-64 sm:max-h-72 w-56 overflow-y-auto bg-white border border-gray-200 shadow-xl rounded-xl z-[100]"
                >
                  <SelectItem value="All Cities" className="font-bold text-gray-900 text-sm sm:text-base py-2">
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

            {/* Search Button */}
            <Button
              onClick={handleSearchSubmit}
              className="bg-neutral-900 hover:bg-black text-white rounded-lg px-4 sm:px-6 font-bold text-sm sm:text-base h-10 sm:h-11 shrink-0 cursor-pointer shadow-xs"
            >
              <span className="hidden sm:inline">Search</span>
              <Search className="h-4 w-4 sm:hidden" />
            </Button>
          </div>

          {/* Bottom Pull-Up / Collapse Handle Line */}
          <div className="w-full h-[1.5px] bg-gray-200/90 shadow-2xs relative flex justify-center items-center mt-2.5">
            <button
              type="button"
              onClick={() => setIsFilterBarOpen(false)}
              onPointerDown={handleDragStart}
              onPointerMove={handleDragMove}
              onPointerUp={handleDragEnd}
              className="absolute top-1/2 -translate-y-1/2 flex flex-col items-center justify-center gap-[3px] py-1 px-5 bg-white hover:bg-gray-50 border border-gray-200/90 rounded-full shadow-xs hover:shadow-md cursor-grab active:cursor-grabbing transition-all group select-none"
              title="Drag or click to close search"
              aria-label="Close search dropdown"
            >
              <div className="w-7 h-[2.5px] bg-gray-400 group-hover:bg-gray-700 rounded-full transition-colors" />
              <div className="w-4 h-[2px] bg-gray-300 group-hover:bg-gray-600 rounded-full transition-colors" />
            </button>
          </div>
        </div>
      </div>

      {/* ── Hero Section with screww/1.jpg background ── */}
      <section
        className="relative min-h-[88vh] flex items-center overflow-hidden"
        style={{
          backgroundImage: "url('/screww/1.webp')",
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
        }}
      >
        {/* Light overlay for text readability without charcoal black */}
        <div className="absolute inset-0 bg-black/30" />

        <div className="container relative z-10 pb-20 pt-10">
          <motion.div initial="hidden" animate="visible" variants={stagger}>
            {/* Headline */}
            <motion.h1
              variants={fadeUp}
              className="max-w-2xl font-display text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-white leading-[1.12] break-words"
            >
              Find Trusted<br />Contractors
            </motion.h1>
            <motion.p
              variants={fadeUp}
              className="mt-3.5 max-w-xl text-sm sm:text-base text-white/90 font-medium leading-relaxed hidden sm:block"
            >
              Connect with verified professionals, compare quotes,<br className="hidden md:block" />
              read reviews, and get your construction work done right.
            </motion.p>

            {/* Search Bar */}
            <motion.div
              variants={fadeUp}
              className="mt-6 sm:mt-8 flex w-full max-w-2xl flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-0 rounded-2xl sm:rounded-xl bg-white p-2 sm:p-1.5 shadow-2xl border border-white/20"
            >
              <div className="flex w-full items-center flex-1 px-2 h-11 sm:h-auto">
                <Search className="h-5 w-5 text-gray-400 shrink-0 mr-2" />
                <Input
                  placeholder="Search for contractors or services"
                  value={homeSearch}
                  onChange={(e) => setHomeSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearchSubmit()}
                  className="border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-gray-800 font-medium placeholder:text-gray-400 h-full"
                />
              </div>
              <div className="hidden sm:block w-px h-8 bg-gray-200 mx-1" />
              <div className="flex w-full sm:w-auto items-center px-2 sm:px-0 border-t sm:border-t-0 border-gray-100 pt-2 sm:pt-0">
                <MapPin className="h-5 w-5 text-gray-400 shrink-0 mr-1" />
                <Select value={homeCity} onValueChange={handleCityChange}>
                  <SelectTrigger className="border-0 bg-transparent focus:ring-0 focus:ring-offset-0 shadow-none text-gray-700 font-medium w-full sm:w-36 cursor-pointer">
                    <SelectValue placeholder="Enter location" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    side="bottom"
                    avoidCollisions={false}
                    sideOffset={6}
                    align="start"
                    className="max-h-60 sm:max-h-72 w-[var(--radix-select-trigger-width)] min-w-[220px] sm:w-56 overflow-y-auto bg-white border border-gray-200 shadow-xl rounded-xl z-50"
                  >
                    <SelectItem value="All Cities">All Cities</SelectItem>
                    {indianCities.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                onClick={handleSearchSubmit}
                className="w-full sm:w-auto bg-[#2b2b2b] hover:bg-[#1a1a1a] text-white rounded-lg px-7 font-bold h-11 shrink-0 cursor-pointer"
              >
                Search
              </Button>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ── Trade Category Cards (Builder on Top, then 3+3 on mobile) ── */}
      <section className="bg-white py-12">
        <div className="container">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            variants={stagger}
          >
            <motion.h2
              variants={fadeUp}
              className="font-display text-2xl md:text-3xl font-bold text-gray-900 mb-8 text-center"
            >
              Browse by Trade
            </motion.h2>

            {/* Mobile Layout: Builder on Top, then 3+3 */}
            <div className="block md:hidden space-y-3">
              {/* Builder on top */}
              <motion.div variants={fadeUp}>
                <button
                  onClick={() => handleTradeClick(tradeCategories[0].search)}
                  className="w-full flex items-center gap-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 shadow-xs hover:shadow-md transition-all text-left"
                >
                  <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-slate-200">
                    <img
                      src={tradeCategories[0].image}
                      alt={tradeCategories[0].label}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-600 block">Featured Trade</span>
                    <span className="text-base font-extrabold text-gray-900 block">{tradeCategories[0].label}</span>
                    <span className="text-xs text-gray-500">General construction, civil building & turnkey</span>
                  </div>
                </button>
              </motion.div>

              {/* 3 + 3 Remaining Trades */}
              <div className="grid grid-cols-3 gap-2.5 pt-1">
                {tradeCategories.slice(1).map((cat) => (
                  <motion.div key={cat.label} variants={fadeUp}>
                    <button
                      onClick={() => handleTradeClick(cat.search)}
                      className="group w-full flex flex-col items-center gap-2 p-2 rounded-xl bg-slate-50/60 border border-slate-100 hover:bg-slate-100/60 transition-colors"
                    >
                      <div className="relative w-full aspect-square rounded-xl overflow-hidden shadow-xs border border-gray-100">
                        <img
                          src={cat.image}
                          alt={cat.label}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <span className="text-xs font-bold text-gray-800 text-center truncate w-full">
                        {cat.label}
                      </span>
                    </button>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Desktop Grid (7 Trades in exact order) */}
            <motion.div
              variants={stagger}
              className="hidden md:grid grid-cols-7 gap-4"
            >
              {tradeCategories.map((cat) => (
                <motion.div key={cat.label} variants={fadeUp}>
                  <button
                    onClick={() => handleTradeClick(cat.search)}
                    className="group w-full flex flex-col items-center gap-2.5 focus:outline-none"
                  >
                    <div className="relative w-full aspect-square rounded-2xl overflow-hidden shadow-sm border border-gray-100 group-hover:shadow-md transition-all">
                      <img
                        src={cat.image}
                        alt={cat.label}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <span className="text-sm font-bold text-gray-800 group-hover:text-primary transition-colors text-center">
                      {cat.label}
                    </span>
                  </button>
                </motion.div>
              ))}
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ── Interior & Planner Feature Cards ── */}
      <section className="bg-gray-50 py-14">
        <div className="container">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            variants={stagger}
            className="text-center mb-10"
          >
            <motion.h2 variants={fadeUp} className="font-display text-3xl font-bold text-gray-900">
              Design & Planning Services
            </motion.h2>
            <motion.p variants={fadeUp} className="mt-2 text-gray-500 max-w-lg mx-auto">
              Beyond contractors — get expert interior design and professional project planning.
            </motion.p>
          </motion.div>
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            variants={stagger}
            className="grid gap-6 md:grid-cols-2 max-w-3xl mx-auto"
          >
            {/* Interior Designer */}
            <motion.div variants={fadeUp}>
              <Link
                to={homeCity && homeCity !== "All Cities" ? `/contractors?trade=Interior+Designer&city=${encodeURIComponent(homeCity)}` : "/contractors?trade=Interior+Designer"}
                onClick={(e) => {
                  e.preventDefault();
                  handleTradeClick("Interior Designer");
                }}
                className="block group"
              >
                <div className="relative rounded-2xl overflow-hidden shadow-md hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
                  <img
                    src="/screww/15.webp"
                    alt="Interior Designer"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-56 object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                  <div className="absolute bottom-0 left-0 right-0 p-5">
                    <h3 className="font-display text-xl font-bold text-white">Interior Designer</h3>
                    <p className="text-sm text-white/85 mt-1">
                      Transform your space with expert interior design.
                    </p>
                    <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-white/90 group-hover:gap-3 transition-all">
                      Explore <ChevronRight className="h-4 w-4" />
                    </span>
                  </div>
                </div>
              </Link>
            </motion.div>

            {/* Planner */}
            <motion.div variants={fadeUp}>
              <Link
                to={homeCity && homeCity !== "All Cities" ? `/contractors?trade=Planner&city=${encodeURIComponent(homeCity)}` : "/contractors?trade=Planner"}
                onClick={(e) => {
                  e.preventDefault();
                  handleTradeClick("Planner");
                }}
                className="block group"
              >
                <div className="relative rounded-2xl overflow-hidden shadow-md hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
                  <img
                    src="/screww/16.webp"
                    alt="Project Planner"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-56 object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                  <div className="absolute bottom-0 left-0 right-0 p-5">
                    <h3 className="font-display text-xl font-bold text-white">Project Planner</h3>
                    <p className="text-sm text-white/85 mt-1">
                      Plan your construction project from start to finish.
                    </p>
                    <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-white/90 group-hover:gap-3 transition-all">
                      Explore <ChevronRight className="h-4 w-4" />
                    </span>
                  </div>
                </div>
              </Link>
            </motion.div>
          </motion.div>
        </div>
      </section>
    </Layout>
  );
};

export default Index;
