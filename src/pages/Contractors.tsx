import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Layout from "@/components/Layout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trades, indianCities } from "@/data/seedData";
import { Search, Star, MapPin, Phone, CheckCircle, Filter, ArrowRight, Loader2, Clock, HardHat, Calculator, Send, Briefcase, IndianRupee } from "lucide-react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Loading from "@/components/Loading";
import { getCookie, safeSetCookie, hasCookieConsent } from "@/lib/cookies";
import TrustBadge from "@/components/TrustBadge";
import InstantEstimateModal from "@/components/InstantEstimateModal";
import StructuredBriefModal from "@/components/StructuredBriefModal";

const fadeUp = {
  hidden: { opacity: 0, y: 0 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4 } },
};

const Contractors = () => {
  const [search, setSearch] = useState(() => {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get("search") || "";
  });

  const [selectedTrade, setSelectedTrade] = useState(() => {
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

  const [budgetRange, setBudgetRange] = useState<string>(() => {
    return localStorage.getItem("screww_contractor_budget") || "All Budgets";
  });

  const [availability, setAvailability] = useState<string>(() => {
    return localStorage.getItem("screww_contractor_avail") || "All";
  });

  // Modals state
  const [estimateContractor, setEstimateContractor] = useState<{ id: string; name: string; trade: string } | null>(null);
  const [briefContractor, setBriefContractor] = useState<{ id: string; name: string } | null>(null);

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
    localStorage.setItem("screww_contractor_avail", availability);
  }, [selectedTrade, budgetRange, availability]);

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

    const minPrice = c.pricing_min && c.pricing_min > 0 ? c.pricing_min : 15000;

    return {
      id: c.id,
      name: c.business_name || "Unknown Contractor",
      trade: c.category ? c.category.replace("_", " ") : "general",
      rawCategory: c.category || "general",
      rating: avgRating,
      reviewCount: reviews.length,
      jobsCompleted: completedJobs,
      startingPrice: minPrice,
      maxPrice: c.pricing_max || minPrice * 3,
      location: c.areas_served?.length > 0 ? c.areas_served.join(", ") : "Various Locations",
      rawAreas: c.areas_served || [],
      experience: c.years_experience ? `${c.years_experience} yrs` : "1+ yrs",
      yearsExpNum: c.years_experience || 1,
      verified: c.is_verified ? true : false,
      bannerImage: c.contractor_portfolio?.[0]?.image_url || null,
      avatarImage: c.profiles?.avatar_url || null,
      description: c.bio || "Verified construction and repair specialist available for projects.",
      phone: c.profiles?.phone || "No phone listed"
    };
  }) || [];

  const filtered = contractorsData.filter((c) => {
    const matchesSearch = c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.trade.toLowerCase().includes(search.toLowerCase());
    const matchesTrade = selectedTrade === "All Trades" || c.trade.toLowerCase() === selectedTrade.toLowerCase();
    const matchesCity = city === "" || city === "All Cities" || 
      c.rawAreas.some((area: string) => area.toLowerCase().includes(city.toLowerCase())) ||
      c.location.toLowerCase().includes(city.toLowerCase());

    // Budget filtering
    let matchesBudget = true;
    if (budgetRange === "Under ₹50k") matchesBudget = c.startingPrice <= 50000;
    else if (budgetRange === "₹50k - ₹2L") matchesBudget = c.startingPrice >= 30000 && c.startingPrice <= 200000;
    else if (budgetRange === "₹2L+") matchesBudget = c.startingPrice >= 200000;

    return matchesSearch && matchesTrade && matchesCity && matchesBudget;
  }).sort((a, b) => {
    const rA = a.rating === "New" ? 0 : parseFloat(a.rating);
    const rB = b.rating === "New" ? 0 : parseFloat(b.rating);
    if (rB !== rA) return rB - rA;
    return b.reviewCount - a.reviewCount;
  });

  return (
    <Layout>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-primary py-16 md:py-20">
        <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary/95 to-[hsl(224,58%,18%)]" />
        <div className="absolute inset-0 opacity-10 pointer-events-none" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='48' height='48' viewBox='0 0 48 48' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%2360a5fa' fill-opacity='0.4'%3E%3Cpath d='M0 0h24v24H0zM24 24h24v24H24z'/%3E%3Cpath d='M24 0h24v24H24zM0 24h24v24H0z' fill='%233b82f6' fill-opacity='0.2'/%3E%3C/g%3E%3C/svg%3E")`,
        }} />
        <div className="container relative z-10">
          <motion.div initial="hidden" animate="visible" variants={fadeUp} className="flex flex-col items-center text-center max-w-3xl mx-auto">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-sm text-white mb-4 backdrop-blur-sm">
              <HardHat className="h-4 w-4 text-accent" /> Verified Trade Professionals
            </div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-white md:text-5xl lg:text-6xl leading-[1.1]">
              Find Trusted <span className="text-accent">Contractors</span>
            </h1>
            <p className="mt-3 text-white/90 font-medium text-lg md:text-xl max-w-2xl leading-relaxed">
              Browse verified pros, compare starting prices, calculate instant estimates, and send structured briefs.
            </p>
            
            <div className="mt-8 flex flex-col sm:flex-row items-center gap-2 rounded-2xl bg-card p-2.5 shadow-2xl shadow-black/25 border border-border/80 max-w-2xl w-full mx-auto text-left">
              <div className="flex w-full items-center flex-1">
                <Search className="ml-3 h-5 w-5 text-muted-foreground shrink-0" />
                <Input
                  placeholder="Search by name or trade..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-foreground font-medium"
                />
              </div>
              <div className="hidden sm:block w-px h-8 bg-border"></div>
              <div className="flex w-full items-center flex-1 border-t sm:border-t-0 pt-2 sm:pt-0">
                <MapPin className="ml-3 h-5 w-5 text-muted-foreground shrink-0" />
                <Select value={city} onValueChange={setCity}>
                  <SelectTrigger className="border-0 bg-transparent focus:ring-0 focus:ring-offset-0 w-full shadow-none text-foreground font-medium">
                    <SelectValue placeholder="City / Location..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All Cities">All Cities</SelectItem>
                    {indianCities.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Sticky Filter Chips Header */}
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur-md border-b border-border/60 py-3 shadow-xs">
        <div className="container flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 text-xs font-bold text-muted-foreground uppercase tracking-wider shrink-0 mr-1">
            <Filter className="h-3.5 w-3.5 text-primary" /> Filters:
          </div>

          {/* Trade Category Filter */}
          <Select value={selectedTrade} onValueChange={setSelectedTrade}>
            <SelectTrigger className="h-9 w-[150px] rounded-full text-xs font-semibold bg-muted/50 border-border">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              {trades.map((t) => (
                <SelectItem key={t} value={t} className="text-xs font-medium">
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Budget Range Filter */}
          <Select value={budgetRange} onValueChange={setBudgetRange}>
            <SelectTrigger className="h-9 w-[140px] rounded-full text-xs font-semibold bg-muted/50 border-border">
              <SelectValue placeholder="Budget" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All Budgets" className="text-xs">All Budgets</SelectItem>
              <SelectItem value="Under ₹50k" className="text-xs">Under ₹50k</SelectItem>
              <SelectItem value="₹50k - ₹2L" className="text-xs">₹50k - ₹2 Lakhs</SelectItem>
              <SelectItem value="₹2L+" className="text-xs">₹2 Lakhs+</SelectItem>
            </SelectContent>
          </Select>

          {/* Availability Filter */}
          <Select value={availability} onValueChange={setAvailability}>
            <SelectTrigger className="h-9 w-[150px] rounded-full text-xs font-semibold bg-muted/50 border-border">
              <SelectValue placeholder="Availability" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All" className="text-xs">Any Availability</SelectItem>
              <SelectItem value="Immediate" className="text-xs">Immediate (48h)</SelectItem>
              <SelectItem value="This Week" className="text-xs">This Week</SelectItem>
              <SelectItem value="This Month" className="text-xs">This Month</SelectItem>
            </SelectContent>
          </Select>

          {(selectedTrade !== "All Trades" || budgetRange !== "All Budgets" || availability !== "All" || search || city) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSelectedTrade("All Trades");
                setBudgetRange("All Budgets");
                setAvailability("All");
                setSearch("");
                setCity("");
              }}
              className="h-9 text-xs text-muted-foreground hover:text-foreground rounded-full"
            >
              Reset All
            </Button>
          )}

          <div className="ml-auto text-xs text-muted-foreground font-semibold">
            {filtered.length} contractors available
          </div>
        </div>
      </div>

      {/* Main Listings */}
      <div className="container py-8">
        {isLoading ? (
          <Loading message="Loading verified contractors..." className="py-24" />
        ) : filtered.length === 0 ? (
          <div className="py-20 text-center space-y-3">
            <p className="text-lg text-muted-foreground font-medium">No contractors found matching your criteria.</p>
            <Button variant="outline" className="font-semibold rounded-xl" onClick={() => { setSearch(""); setSelectedTrade("All Trades"); setBudgetRange("All Budgets"); }}>
              Clear All Filters
            </Button>
          </div>
        ) : (
          <motion.div initial="hidden" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.08 } } }} className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((c) => (
              <motion.div key={c.id} variants={fadeUp}>
                <Card className="group overflow-hidden border shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1 bg-card flex flex-col h-full">
                  {c.bannerImage ? (
                    <div className="relative h-28 w-full overflow-hidden bg-muted">
                      <img 
                        src={c.bannerImage} 
                        alt={c.name} 
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" 
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                      {c.avatarImage && (
                        <img 
                          src={c.avatarImage} 
                          alt={c.name} 
                          className="absolute bottom-2 left-4 h-12 w-12 rounded-xl object-cover shadow-md border-2 border-white bg-card" 
                        />
                      )}
                    </div>
                  ) : (
                    <div className="pt-6 px-6 flex items-center gap-3">
                      {c.avatarImage ? (
                        <img 
                          src={c.avatarImage} 
                          alt={c.name} 
                          className="h-12 w-12 rounded-xl object-cover shadow-sm border border-border shrink-0" 
                        />
                      ) : (
                        <div className="h-12 w-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center font-extrabold text-primary text-lg shrink-0">
                          {c.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                    </div>
                  )}

                  <CardContent className={`${c.bannerImage ? "pt-4" : "pt-2"} px-6 pb-6 flex-1 flex flex-col justify-between`}>
                    <div>
                      {/* Name & Trust Badge Row */}
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="min-w-0 flex-1">
                          <h3 className="font-display font-bold text-foreground text-lg truncate group-hover:text-primary transition-colors">{c.name}</h3>
                          <p className="text-xs text-primary font-bold capitalize mt-0.5">{c.trade}</p>
                        </div>
                        <TrustBadge
                          isVerified={c.verified}
                          rating={c.rating}
                          jobsCount={c.jobsCompleted}
                          size="sm"
                        />
                      </div>

                      {/* Scannable Trust Signal Row */}
                      <div className="my-3 py-2 px-3 bg-muted/40 rounded-xl border border-border/50 grid grid-cols-3 gap-1 text-center">
                        <div className="flex flex-col items-center justify-center">
                          <span className="flex items-center gap-0.5 text-xs font-black text-foreground">
                            <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" /> {c.rating}
                          </span>
                          <span className="text-[10px] text-muted-foreground font-medium">({c.reviewCount} revs)</span>
                        </div>
                        <div className="flex flex-col items-center justify-center border-x border-border/60">
                          <span className="flex items-center gap-0.5 text-xs font-black text-foreground">
                            <Briefcase className="h-3.5 w-3.5 text-primary" /> {c.experience}
                          </span>
                          <span className="text-[10px] text-muted-foreground font-medium">Experience</span>
                        </div>
                        <div className="flex flex-col items-center justify-center">
                          <span className="flex items-center gap-0.5 text-xs font-black text-foreground">
                            <CheckCircle className="h-3.5 w-3.5 text-emerald-600" /> {c.jobsCompleted}
                          </span>
                          <span className="text-[10px] text-muted-foreground font-medium">Jobs Done</span>
                        </div>
                      </div>

                      {/* Pricing Tag */}
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs text-muted-foreground flex items-center gap-1 font-medium">
                          <MapPin className="h-3 w-3 text-muted-foreground" /> {c.location}
                        </span>
                        <div className="bg-primary/10 text-primary border border-primary/20 px-2.5 py-1 rounded-lg text-xs font-extrabold flex items-center gap-1">
                          <IndianRupee className="h-3 w-3" /> Starting ₹{c.startingPrice.toLocaleString()}
                        </div>
                      </div>

                      <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed mb-4">{c.description}</p>
                    </div>

                    {/* Actions */}
                    <div className="space-y-2 pt-2 border-t border-border/60">
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEstimateContractor({ id: c.id, name: c.name, trade: c.trade })}
                          className="h-9 text-xs font-bold rounded-xl border-primary/30 text-primary hover:bg-primary/5"
                        >
                          <Calculator className="h-3.5 w-3.5 mr-1" /> Quick Estimate
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => setBriefContractor({ id: c.id, name: c.name })}
                          className="h-9 text-xs font-bold rounded-xl bg-accent text-accent-foreground hover:bg-accent/90"
                        >
                          <Send className="h-3.5 w-3.5 mr-1" /> Send Brief
                        </Button>
                      </div>

                      <Link to={`/contractor/${c.id}`} className="block">
                        <Button size="sm" variant="ghost" className="w-full h-8 text-xs text-muted-foreground hover:text-foreground font-semibold">
                          View Full Profile <ArrowRight className="ml-1 h-3 w-3" />
                        </Button>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </motion.div>
        )}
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
