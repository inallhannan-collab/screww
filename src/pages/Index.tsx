import { useEffect, useState } from "react";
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
  { label: "Builder", image: "/screww/12.png", search: "Builder" },
  { label: "Mason", image: "/screww/10.png", search: "Mason" },
  { label: "Electrician", image: "/screww/11.png", search: "Electrician" },
  { label: "Carpenter", image: "/screww/8.png", search: "Carpenter" },
  { label: "Plumber", image: "/screww/9.png", search: "Plumber" },
  { label: "Tiler", image: "/screww/13.png", search: "Tiler" },
  { label: "Painter", image: "/screww/14.png", search: "Painter" },
];

const Index = () => {
  const { role, loading } = useAuth();
  const navigate = useNavigate();

  const [homeSearch, setHomeSearch] = useState("");
  const [homeCity, setHomeCity] = useState("All Cities");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  // For contractor, Browse Projects is their home page
  useEffect(() => {
    if (!loading && role === "contractor") {
      navigate("/projects?tab=browse", { replace: true });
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
      {/* ── Hero Section with screww/1.jpg background ── */}
      <section
        className="relative min-h-[88vh] flex items-center overflow-hidden"
        style={{
          backgroundImage: "url('/screww/1.jpg')",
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
              className="max-w-2xl font-display text-5xl font-extrabold tracking-tight text-white md:text-6xl lg:text-7xl leading-[1.05]"
            >
              Find Trusted<br />Contractors
            </motion.h1>
            <motion.p
              variants={fadeUp}
              className="mt-4 max-w-xl text-base text-white/90 font-medium leading-relaxed md:text-lg hidden md:block"
            >
              Connect with verified professionals, compare quotes,<br className="hidden md:block" />
              read reviews, and get your construction work done right.
            </motion.p>

            {/* Search Bar */}
            <motion.div
              variants={fadeUp}
              className="mt-8 flex max-w-2xl flex-col sm:flex-row items-center gap-0 rounded-xl bg-white p-1.5 shadow-2xl border border-white/20"
            >
              <div className="flex w-full items-center flex-1 px-2">
                <Search className="h-5 w-5 text-gray-400 shrink-0 mr-2" />
                <Input
                  placeholder="Search for contractors or services"
                  value={homeSearch}
                  onChange={(e) => setHomeSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearchSubmit()}
                  className="border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-gray-800 font-medium placeholder:text-gray-400"
                />
              </div>
              <div className="hidden sm:block w-px h-8 bg-gray-200 mx-1" />
              <div className="flex w-full sm:w-auto items-center px-2 sm:px-0">
                <MapPin className="h-5 w-5 text-gray-400 shrink-0 mr-1" />
                <Select value={homeCity} onValueChange={handleCityChange}>
                  <SelectTrigger className="border-0 bg-transparent focus:ring-0 focus:ring-offset-0 shadow-none text-gray-700 font-medium w-36">
                    <SelectValue placeholder="Enter location" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All Cities">All Cities</SelectItem>
                    {indianCities.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                onClick={handleSearchSubmit}
                className="w-full sm:w-auto bg-[#2b2b2b] hover:bg-[#1a1a1a] text-white rounded-lg px-7 font-bold h-11 shrink-0"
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
                    src="/screww/15.png"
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
                    src="/screww/16.png"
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

      {/* ── How It Works ── */}
      <section className="bg-white py-16">
        <div className="container">
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={stagger} className="text-center mb-12">
            <motion.h2 variants={fadeUp} className="font-display text-3xl font-bold text-gray-900">
              How SCREWW Works
            </motion.h2>
            <motion.p variants={fadeUp} className="mt-3 text-gray-500">
              Hire a contractor in 3 simple steps
            </motion.p>
          </motion.div>
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={stagger} className="grid gap-8 md:grid-cols-3 max-w-3xl mx-auto">
            {[
              { step: "01", title: "Search & Filter", desc: "Find contractors by trade, location, budget, and ratings." },
              { step: "02", title: "Review & Compare", desc: "Check portfolios, read reviews, and compare pricing estimates." },
              { step: "03", title: "Book & Build", desc: "Contact your contractor, get a quote, and start building." },
            ].map((s) => (
              <motion.div key={s.step} variants={fadeUp} className="text-center">
                <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gray-100">
                  <span className="font-display text-2xl font-extrabold text-gray-700">{s.step}</span>
                </div>
                <h3 className="font-display text-lg font-bold text-gray-900">{s.title}</h3>
                <p className="mt-2 text-sm text-gray-500 max-w-xs mx-auto">{s.desc}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>
    </Layout>
  );
};

export default Index;
