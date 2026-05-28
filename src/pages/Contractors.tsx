import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Layout from "@/components/Layout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trades, indianCities } from "@/data/seedData";
import { Search, Star, MapPin, Phone, CheckCircle, Filter, ArrowRight, Loader2, Clock, AlertTriangle } from "lucide-react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Loading from "@/components/Loading";
import { getCookie, safeSetCookie, hasCookieConsent } from "@/lib/cookies";

const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4 } },
};

const Contractors = () => {
  const [search, setSearch] = useState(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const q = urlParams.get("search");
    return q || "";
  });
  const [selectedTrade, setSelectedTrade] = useState("All Trades");
  const [city, setCity] = useState(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const c = urlParams.get("city");
    if (c) return c;

    if (!hasCookieConsent()) return "";
    const saved = getCookie("screww_user_location");
    return saved && saved !== "All Cities" ? saved : "";
  });

  useEffect(() => {
    if (city) {
      safeSetCookie("screww_user_location", city);
    } else {
      safeSetCookie("screww_user_location", "All Cities");
    }
  }, [city]);
  const { data: dbContractors, isLoading, error: queryError } = useQuery({
    queryKey: ["contractors-list"],
    queryFn: async () => {
      console.log("Contractors: Fetching approved contractors...");
      const { data, error } = await supabase
        .from("contractor_profiles")
        .select(`
          *,
          profiles (phone, avatar_url, full_name),
          contractor_portfolio (image_url),
          contractor_reviews (rating)
        `)
        .eq("approval_status", "approved");
      
      if (error) {
        console.error("Contractors: Supabase error:", error);
        throw error;
      }
      
      console.log("Contractors: Fetched data count:", data?.length || 0);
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
    
    return {
      id: c.id,
      name: c.business_name || "Unknown Contractor",
      trade: c.category || "general",
      rating: avgRating,
      reviewCount: reviews.length,
      location: c.areas_served?.length > 0 ? c.areas_served.join(", ") : "Various Locations",
      rawAreas: c.areas_served || [],
      experience: c.years_experience ? `${c.years_experience} years` : "New",
      verified: c.is_verified ? true : false,
      image: c.contractor_portfolio?.[0]?.image_url || c.profiles?.avatar_url || "https://images.unsplash.com/photo-1541888086225-ee5137ff7fb0?auto=format&fit=crop&q=80&w=400",
      description: c.bio || "No description provided.",
      phone: c.profiles?.phone || "No phone listed"
    };
  }) || [];

  const filtered = contractorsData.filter((c) => {
    const matchesSearch = c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.trade.toLowerCase().includes(search.toLowerCase());
    const matchesTrade = selectedTrade === "All Trades" || c.trade.toLowerCase() === selectedTrade.toLowerCase();
    const matchesCity = city === "" || city === "All Cities" || 
      c.rawAreas.some((area: string) => area.toLowerCase().includes(city.toLowerCase()));
    return matchesSearch && matchesTrade && matchesCity;
  }).sort((a, b) => {
    const rA = a.rating === "New" ? 0 : parseFloat(a.rating);
    const rB = b.rating === "New" ? 0 : parseFloat(b.rating);
    
    // Sort by rating first (Highest to Lowest)
    if (rB !== rA) return rB - rA;
    
    // Tie-breaker: review count (Most reviews first)
    return b.reviewCount - a.reviewCount;
  });

  return (
    <Layout>
      <section className="bg-primary py-14 md:py-16">
        <div className="container">
          <h1 className="font-display text-3xl font-extrabold text-primary-foreground md:text-4xl">
            Find Trusted Contractors
          </h1>
          <p className="mt-2 text-primary-foreground/60 text-lg">
            Browse verified professionals for every construction need
          </p>
          <div className="mt-6 flex flex-col sm:flex-row items-center gap-2 rounded-2xl bg-card p-2 shadow-xl max-w-2xl">
            <div className="flex w-full items-center flex-1">
              <Search className="ml-3 h-5 w-5 text-muted-foreground shrink-0" />
              <Input
                placeholder="Search by name or trade..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0"
              />
            </div>
            <div className="hidden sm:block w-px h-8 bg-border"></div>
            <div className="flex w-full items-center flex-1 border-t sm:border-t-0 pt-2 sm:pt-0">
              <MapPin className="ml-3 h-5 w-5 text-muted-foreground shrink-0" />
              <Select value={city} onValueChange={setCity}>
                <SelectTrigger className="border-0 bg-transparent focus:ring-0 focus:ring-offset-0 w-full shadow-none">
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
        </div>
      </section>

      <div className="container py-8">
        <div className="mb-6 flex items-center gap-2 overflow-x-auto pb-2">
          <Filter className="h-4 w-4 text-muted-foreground shrink-0" />
          {trades.map((trade) => (
            <Button
              key={trade}
              size="sm"
              variant={selectedTrade === trade ? "default" : "outline"}
              className={`shrink-0 rounded-full ${
                selectedTrade === trade
                  ? "bg-primary text-primary-foreground hover:bg-primary/90"
                  : "hover:border-primary/30"
              }`}
              onClick={() => setSelectedTrade(trade)}
            >
              {trade}
            </Button>
          ))}
        </div>

        <p className="mb-5 text-sm text-muted-foreground font-medium">{filtered.length} contractors found</p>

        <motion.div initial="hidden" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.08 } } }} className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => (
            <motion.div key={c.id} variants={fadeUp}>
              <Card className="overflow-hidden border shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
                <CardContent className="p-6">
                  <div className="flex items-center gap-4">
                    <img src={c.image} alt={c.name} className="h-16 w-16 rounded-xl object-cover shadow-sm" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-display font-bold text-foreground truncate">{c.name}</h3>
                        {c.verified ? (
                          <span className="flex items-center gap-0.5 rounded-md bg-green-100 px-1.5 py-0.5 text-[10px] font-bold text-green-700 uppercase tracking-wider shrink-0">
                            <CheckCircle className="h-3 w-3" /> Verified
                          </span>
                        ) : (
                          <span className="flex items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 uppercase tracking-wider shrink-0">
                            <AlertTriangle className="h-3 w-3" /> Unverified
                          </span>
                        )}
                        <span className="flex items-center gap-0.5 rounded-md bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 uppercase tracking-wider shrink-0">
                          <Clock className="h-3 w-3" /> Available
                        </span>
                      </div>
                      <p className="text-sm text-accent font-semibold">{c.trade}</p>
                      <p className="text-xs text-muted-foreground">{c.experience} experience</p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center gap-4 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1 font-medium">
                      <Star className="h-4 w-4 fill-accent text-accent" /> {c.rating}
                      <span className="text-xs font-normal">({c.reviewCount})</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3 w-3" /> {c.location}
                    </span>
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground line-clamp-2 leading-relaxed">{c.description}</p>
                  <div className="mt-5 flex gap-2">
                    <Link to={`/contractor/${c.id}`} className="flex-1">
                      <Button size="sm" className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-semibold shadow-sm shadow-accent/20">
                        View Profile <ArrowRight className="ml-1 h-3 w-3" />
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </motion.div>

        {isLoading ? (
          <Loading message="Loading verified contractors..." className="py-24" />
        ) : filtered.length === 0 ? (
          <div className="py-20 text-center">
            <p className="text-lg text-muted-foreground">No contractors found matching your criteria.</p>
            <Button variant="outline" className="mt-4 font-medium" onClick={() => { setSearch(""); setSelectedTrade("All Trades"); }}>
              Clear Filters
            </Button>
          </div>
        ) : null}
      </div>
    </Layout>
  );
};

export default Contractors;
