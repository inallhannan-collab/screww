import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import Layout from "@/components/Layout";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { contractors, testimonials, indianCities } from "@/data/seedData";
import {
  Search, HardHat, Package, BookOpen, Star, ArrowRight,
  CheckCircle, MapPin, Phone, ChevronRight, Shield, Users, Building2, Calculator, ShieldCheck, Clock, AlertTriangle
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
  visible: { transition: { staggerChildren: 0.15 } },
};

const Index = () => {
  const { role, loading } = useAuth();
  const navigate = useNavigate();
  
  const [homeSearch, setHomeSearch] = useState("");
  const [homeCity, setHomeCity] = useState("All Cities");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  useEffect(() => {
    if (!hasCookieConsent()) return; // respect user preference

    // Load city preference from cookie
    const savedCity = getCookie("screww_user_location");
    if (savedCity) setHomeCity(savedCity);

    // Load recent searches from cookie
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

  const { data: featuredContractors } = useQuery({
    queryKey: ["featured-contractors", homeCity],
    queryFn: async () => {
      let query = supabase
        .from("contractor_profiles")
        .select(`
          *,
          profiles (avatar_url),
          contractor_reviews (rating)
        `)
        .eq("approval_status", "approved");
      
      // If location preference exists, query contractors serving that location
      if (homeCity && homeCity !== "All Cities") {
        query = query.contains("areas_served", [homeCity]);
      }
      
      const { data, error } = await query.limit(3);
      if (error) throw error;
      
      // Fallback to any approved contractors if none serving this city
      if (!data || data.length === 0) {
        const { data: fallbackData, error: fallbackError } = await supabase
          .from("contractor_profiles")
          .select(`
            *,
            profiles (avatar_url),
            contractor_reviews (rating)
          `)
          .eq("approval_status", "approved")
          .limit(3);
        if (fallbackError) throw fallbackError;
        return fallbackData;
      }
      return data;
    }
  });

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

  const handleTagSearch = (tag: string) => {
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

  useEffect(() => {
    if (!loading) {
      if (role === "contractor") navigate("/dashboard", { replace: true });
      else if (role === "supplier") navigate("/supplier-dashboard", { replace: true });
      else if (role === "admin") navigate("/admin", { replace: true });
      else if (role === "homeowner") navigate("/homeowner-dashboard", { replace: true });
    }
  }, [role, loading, navigate]);

  // Show a professional loading screen while auth is resolving
  if (loading) {
    return (
      <Layout>
        <Loading message="Verifying your account..." className="h-[80vh]" />
      </Layout>
    );
  }

  if (role && role !== "homeowner") {
    console.log("Index: Role detected, pending redirect to:", role);
    return (
      <Layout>
        <Loading message="Redirecting to your dashboard..." className="h-[80vh]" />
      </Layout>
    );
  }

  return (
    <Layout>
      {/* Hero */}
      <section className="relative overflow-hidden bg-primary py-24 md:py-32">
        <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary/95 to-[hsl(224,58%,18%)]" />
        {/* Blue Tiles pattern */}
        <div className="absolute inset-0 opacity-10 pointer-events-none" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='48' height='48' viewBox='0 0 48 48' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%2360a5fa' fill-opacity='0.4'%3E%3Cpath d='M0 0h24v24H0zM24 24h24v24H24z'/%3E%3Cpath d='M24 0h24v24H24zM0 24h24v24H0z' fill='%233b82f6' fill-opacity='0.2'/%3E%3C/g%3E%3C/svg%3E")`,
        }} />
        <div className="container relative z-10">
          <motion.div initial="hidden" animate="visible" variants={stagger} className="text-center">
            <motion.div variants={fadeUp} className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-4 py-1.5 text-sm text-white mb-6 backdrop-blur-sm">
              <Shield className="h-4 w-4 text-accent" /> Simplifying Construction for Homes
            </motion.div>
            <motion.h1 variants={fadeUp} className="mx-auto max-w-4xl font-display text-4xl font-extrabold tracking-tight text-white md:text-6xl lg:text-7xl leading-[1.1]">
              Build Your Dream Home with{" "}
              <span className="text-accent">Confidence</span>
            </motion.h1>
            <motion.p variants={fadeUp} className="mx-auto mt-6 max-w-2xl text-lg text-white/90 md:text-xl font-medium leading-relaxed">
              From foundation to finish — find verified contractors, source quality materials, estimate costs, and master construction knowledge.
            </motion.p>
            <motion.div variants={fadeUp} className="mx-auto mt-10 flex max-w-2xl flex-col sm:flex-row items-center gap-2 rounded-2xl bg-card p-2 shadow-2xl shadow-black/25 border border-border/80">
              <div className="flex w-full items-center flex-1">
                <Search className="ml-3 h-5 w-5 text-muted-foreground shrink-0" />
                <Input
                  placeholder="Search contractors or trades..."
                  value={homeSearch}
                  onChange={(e) => setHomeSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearchSubmit()}
                  className="border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-foreground font-medium"
                />
              </div>
              <div className="hidden sm:block w-px h-8 bg-border"></div>
              <div className="flex w-full items-center flex-1 border-t sm:border-t-0 pt-2 sm:pt-0">
                <MapPin className="ml-3 h-5 w-5 text-muted-foreground shrink-0" />
                <Select value={homeCity} onValueChange={handleCityChange}>
                  <SelectTrigger className="border-0 bg-transparent focus:ring-0 focus:ring-offset-0 w-full shadow-none text-foreground font-medium">
                    <SelectValue placeholder="All Cities" />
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
                className="w-full sm:w-auto bg-primary text-primary-foreground hover:bg-primary/90 shadow-md shadow-primary/30 rounded-xl px-6 font-bold h-11 shrink-0"
              >
                Search
              </Button>
            </motion.div>
            
            {/* Recent Searches Suggestions (Cookies Integration) */}
            {recentSearches.length > 0 ? (
              <motion.div variants={fadeUp} className="mt-4 flex flex-wrap justify-center gap-2 items-center text-xs">
                <span className="text-primary-foreground/60 font-semibold flex items-center gap-1">
                  <Clock className="h-3 w-3" /> Recent Searches:
                </span>
                {recentSearches.map((s) => (
                  <span 
                    key={s} 
                    onClick={() => handleTagSearch(s)}
                    className="bg-primary-foreground/10 hover:bg-primary-foreground/20 text-accent font-bold px-3 py-1 rounded-full cursor-pointer transition-all border border-primary-foreground/5"
                  >
                    {s}
                  </span>
                ))}
                <button 
                  onClick={clearRecentSearches}
                  className="text-primary-foreground/45 hover:text-primary-foreground/70 font-semibold hover:underline ml-1"
                >
                  Clear history
                </button>
              </motion.div>
            ) : (
              <motion.div variants={fadeUp} className="mt-4 flex flex-wrap justify-center gap-2 items-center">
                <span className="font-semibold text-primary-foreground/60 text-sm">Popular:</span>
                {["Plumber", "Electrician", "Architect", "Carpenter"].map((t) => (
                  <span 
                    key={t} 
                    onClick={() => handleTagSearch(t)}
                    className="rounded-full border border-primary-foreground/20 bg-primary-foreground/5 px-4 py-2 text-sm font-semibold text-primary-foreground/80 hover:bg-primary-foreground/15 hover:text-accent cursor-pointer transition-colors min-h-[36px] flex items-center"
                  >
                    {t}
                  </span>
                ))}
              </motion.div>
            )}
          </motion.div>
        </div>
      </section>

      {/* Tagline Bar */}
      <section className="relative z-10 -mt-8">
        <div className="container">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="flex items-center justify-center rounded-2xl bg-card p-6 shadow-xl md:p-8 border border-border"
          >
            <h2 className="font-display text-2xl md:text-4xl font-extrabold tracking-tight text-foreground/90 uppercase text-center w-full">
              Crafting Dreams, <span className="text-primary">Building Reality</span>
            </h2>
          </motion.div>
        </div>
      </section>

      {/* Feature Cards */}
      <section className="container py-20">
        <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={stagger} className="text-center mb-12">
          <motion.h2 variants={fadeUp} className="font-display text-3xl font-bold text-foreground md:text-4xl">
            Everything You Need to Build
          </motion.h2>
          <motion.p variants={fadeUp} className="mt-3 text-muted-foreground max-w-lg mx-auto">
            One platform, complete construction support — from planning to finishing.
          </motion.p>
        </motion.div>
        <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={stagger} className="grid gap-6 md:grid-cols-2 max-w-4xl mx-auto">
          {[
            {
              icon: HardHat, title: "Find Contractors",
              desc: "Browse verified professionals across all trades — masons, plumbers, electricians, architects, and more.",
              to: "/contractors", gradient: "from-primary to-[hsl(224,58%,40%)]",
            },
            {
              icon: Package, title: "Material Suppliers",
              desc: "Source quality materials — cement, steel, tiles, wood — from trusted suppliers with transparent pricing.",
              to: "/suppliers", gradient: "from-primary/80 to-primary",
            },
          ].map((f) => (
            <motion.div key={f.title} variants={fadeUp}>
              <Link to={f.to}>
                <Card className="group cursor-pointer border-0 shadow-lg hover:shadow-xl transition-all duration-300 hover:-translate-y-1.5 overflow-hidden">
                  <CardContent className="p-0">
                    <div className={`bg-gradient-to-br ${f.gradient} p-6`}>
                      <f.icon className="h-8 w-8 text-white" />
                    </div>
                    <div className="p-6">
                      <h3 className="font-display text-lg font-bold text-foreground">{f.title}</h3>
                      <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
                      <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary group-hover:gap-2.5 transition-all">
                        Explore <ArrowRight className="h-4 w-4" />
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* How It Works */}
      <section className="bg-secondary py-20">
        <div className="container">
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={stagger} className="text-center mb-14">
            <motion.h2 variants={fadeUp} className="font-display text-3xl font-bold text-foreground md:text-4xl">
              How SCREWW Works
            </motion.h2>
            <motion.p variants={fadeUp} className="mt-3 text-muted-foreground">
              Hire a contractor in 3 simple steps
            </motion.p>
          </motion.div>
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={stagger} className="grid gap-8 md:grid-cols-3">
            {[
              { step: "01", title: "Search & Filter", desc: "Find contractors by trade, location, budget, and ratings." },
              { step: "02", title: "Review & Compare", desc: "Check portfolios, read reviews, and compare pricing estimates." },
              { step: "03", title: "Book & Build", desc: "Contact your contractor, get a quote, and start building." },
            ].map((s) => (
              <motion.div key={s.step} variants={fadeUp} className="text-center">
                <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
                  <span className="font-display text-2xl font-extrabold text-primary">{s.step}</span>
                </div>
                <h3 className="font-display text-lg font-bold text-foreground">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground max-w-xs mx-auto">{s.desc}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Featured Contractors */}
      <section className="container py-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-4">
          <div>
            <h2 className="font-display text-3xl font-bold text-foreground">
              {homeCity && homeCity !== "All Cities" ? `Top Contractors in ${homeCity}` : "Top-Rated Contractors"}
            </h2>
            <p className="mt-2 text-muted-foreground">
              {homeCity && homeCity !== "All Cities" ? `Verified local professionals serving ${homeCity}` : "Verified professionals trusted by homeowners"}
            </p>
          </div>
          <Link to="/contractors">
            <Button variant="outline" className="hidden md:flex font-semibold">
              View All <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          </Link>
        </div>
        
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {featuredContractors && featuredContractors.length > 0 ? (
            featuredContractors.map((c: any) => {
              const reviews = c.contractor_reviews || [];
              const avgRating = reviews.length > 0 
                ? (reviews.reduce((sum: number, r: any) => sum + r.rating, 0) / reviews.length).toFixed(1)
                : "New";
              
              return (
                <Card key={c.id} className="overflow-hidden border shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
                  <CardContent className="p-6">
                    <div className="flex items-center gap-4">
                      {c.profiles?.avatar_url ? (
                        <img 
                          src={c.profiles.avatar_url} 
                          alt={c.business_name} 
                          className="h-14 w-14 rounded-xl object-cover shadow-sm shrink-0" 
                        />
                      ) : (
                        <div className="h-14 w-14 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center font-bold text-primary text-xl shrink-0">
                          {c.business_name?.charAt(0)?.toUpperCase()}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="font-display font-bold text-foreground truncate">{c.business_name}</h4>
                          {c.is_verified ? (
                            <span className="flex items-center gap-0.5 rounded-md bg-emerald-500/15 text-emerald-600 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0">
                              <CheckCircle className="h-3 w-3 text-emerald-600" /> Verified
                            </span>
                          ) : (
                            <span className="flex items-center gap-0.5 rounded-md bg-blue-500/15 text-blue-600 border border-blue-500/30 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0">
                              <AlertTriangle className="h-3 w-3 text-blue-600" /> Unverified
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-primary font-semibold">{c.category?.replace("_", " ")}</p>
                      </div>
                    </div>
                    <div className="mt-4 flex items-center gap-4 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1 font-medium">
                        <Star className="h-4 w-4 fill-primary text-primary" /> {avgRating}
                        <span className="text-xs font-normal">({reviews.length})</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> {c.areas_served?.[0] || "Multiple Locations"}
                      </span>
                    </div>
                    <p className="mt-3 text-sm text-muted-foreground line-clamp-2 leading-relaxed">{c.bio || "Quality construction professional."}</p>
                    <div className="mt-5 flex gap-2">
                      <Link to={`/contractor/${c.id}`} className="flex-1">
                        <Button size="sm" className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold shadow-sm shadow-primary/20">
                          View Profile
                        </Button>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          ) : (
            [...Array(3)].map((_, i) => (
              <div key={i} className="h-64 rounded-2xl bg-muted animate-pulse" />
            ))
          )}
        </div>
        <div className="mt-8 text-center md:hidden">
          <Link to="/contractors">
            <Button variant="outline" className="font-semibold">View All Contractors</Button>
          </Link>
        </div>
      </section>


      {/* Testimonials */}
      <section className="container py-20">
        <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={stagger}>
          <motion.h2 variants={fadeUp} className="text-center font-display text-3xl font-bold text-foreground mb-3">
            What Our Users Say
          </motion.h2>
          <motion.p variants={fadeUp} className="text-center text-muted-foreground mb-10">
            Real stories from real homeowners
          </motion.p>
          <motion.div variants={stagger} className="grid gap-6 md:grid-cols-3">
            {testimonials.map((t, i) => (
              <motion.div key={i} variants={fadeUp}>
                <Card className="border shadow-sm hover:shadow-md transition-shadow h-full">
                  <CardContent className="p-6">
                    <div className="flex gap-0.5 mb-4">
                      {Array.from({ length: t.rating }).map((_, j) => (
                        <Star key={j} className="h-4 w-4 fill-primary text-primary" />
                      ))}
                    </div>
                    <p className="text-sm text-foreground leading-relaxed">"{t.text}"</p>
                    <div className="mt-5 flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <span className="font-display font-bold text-primary text-sm">
                          {t.name.split(" ").map(n => n[0]).join("")}
                        </span>
                      </div>
                      <div>
                        <p className="font-display font-semibold text-foreground text-sm">{t.name}</p>
                        <p className="text-xs text-muted-foreground">{t.role}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </motion.div>
        </motion.div>
      </section>

      {/* Final CTA */}
      <section className="relative overflow-hidden bg-primary py-20">
        <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary/95 to-[hsl(224,58%,18%)]" />
        {/* Blue Tiles grid pattern */}
        <div className="absolute inset-0 opacity-10 pointer-events-none" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='48' height='48' viewBox='0 0 48 48' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%2360a5fa' fill-opacity='0.4'%3E%3Cpath d='M0 0h24v24H0zM24 24h24v24H24z'/%3E%3Cpath d='M24 0h24v24H0zM0 24h24v24H0z' fill='%233b82f6' fill-opacity='0.2'/%3E%3C/g%3E%3C/svg%3E")`,
        }} />
        <div className="container relative z-10 text-center">
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={stagger}>
            <motion.h2 variants={fadeUp} className="font-display text-3xl font-bold text-white md:text-4xl">
              Ready to Start Building?
            </motion.h2>
            <motion.p variants={fadeUp} className="mx-auto mt-4 max-w-lg text-white/90 font-medium leading-relaxed">
              Join thousands of homeowners and contractors on SCREWW.
              <br />
              <span className="text-accent font-bold">From Foundation to Finish — All in One Place.</span>
            </motion.p>
            <motion.div variants={fadeUp} className="mt-8 flex justify-center gap-3">
              <Link to="/auth?mode=signup">
                <Button size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90 shadow-xl shadow-accent/30 font-bold px-8 h-12 text-base">
                  Sign Up Free <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </motion.div>
          </motion.div>
        </div>
      </section>
    </Layout>
  );
};

export default Index;
