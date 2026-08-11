import { useState } from "react";
import Layout from "@/components/Layout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { suppliers as seedSuppliers, materialCategories, indianCities } from "@/data/seedData";
import { Link } from "react-router-dom";
import { Search, Star, MapPin, Phone, Filter, Package, ArrowRight, Loader2, CheckCircle, Clock, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Loading from "@/components/Loading";

const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4 } },
};

interface SupplierItem {
  id: string;
  name: string;
  category: string;
  allCategories: string[];
  materials: string[];
  location: string;
  rawAreas: string[];
  rating: string;
  image: string;
  logo: string | null;
  phone: string;
  verified: boolean;
}

const Suppliers = () => {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All Categories");
  const [city, setCity] = useState("");

  const { data: dbSuppliers, isLoading } = useQuery({
    queryKey: ["suppliers-list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("supplier_profiles")
        .select(`
          *,
          profiles (avatar_url, phone),
          supplier_reviews (rating),
          supplier_materials(category)
        `)
        .eq("approval_status", "approved");
      if (error) throw error;
      return data;
    },
  });

  const suppliersData: SupplierItem[] = dbSuppliers?.map((s: any) => {
    const materialCats = s.supplier_materials 
      ? Array.from(new Set(s.supplier_materials.map((m: any) => m.category).filter(Boolean))) as string[]
      : [];

    return {
      id: s.id,
      name: s.business_name || "Unknown Supplier",
      category: materialCats.length > 0 ? materialCats[0] : "Building Materials",
      allCategories: materialCats,
      materials: s.location ? [s.location] : ["Building Materials"], 
      location: (s.areas_served && s.areas_served.length > 0) ? s.areas_served.join(", ") : (s.location || "Multiple Locations"),
      rawAreas: s.areas_served || [],
      rating: s.supplier_reviews && s.supplier_reviews.length > 0 
        ? (s.supplier_reviews.reduce((acc: number, r: any) => acc + r.rating, 0) / s.supplier_reviews.length).toFixed(1)
        : "New",
      image: s.display_photo_url || s.profiles?.avatar_url || "https://images.unsplash.com/photo-1581094794329-c8112a89af12?auto=format&fit=crop&q=80&w=400",
      logo: s.logo_url,
      phone: s.phone || s.profiles?.phone || "No phone listed",
      verified: s.is_verified
    };
  }) || [];

  const filtered = suppliersData.filter((s) => {
    if (s.allCategories.length === 0) return false;

    const matchesSearch = s.name.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = selectedCategory === "All Categories" || s.allCategories.includes(selectedCategory);
    const matchesCity = city === "" || city === "All Cities" || 
      (s.rawAreas && s.rawAreas.some((area: string) => area.toLowerCase().includes(city.toLowerCase()))) ||
      s.location.toLowerCase().includes(city.toLowerCase());

    return matchesSearch && matchesCategory && matchesCity;
  }).sort((a, b) => {
    const rA = a.rating === "New" ? 0 : parseFloat(a.rating);
    const rB = b.rating === "New" ? 0 : parseFloat(b.rating);
    return rB - rA;
  });

  return (
    <Layout>
      <section className="relative overflow-hidden bg-primary py-16 md:py-20">
        <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary/95 to-[hsl(224,58%,18%)]" />
        {/* Blue Tiles pattern */}
        <div className="absolute inset-0 opacity-10 pointer-events-none" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='48' height='48' viewBox='0 0 48 48' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%2360a5fa' fill-opacity='0.4'%3E%3Cpath d='M0 0h24v24H0zM24 24h24v24H24z'/%3E%3Cpath d='M24 0h24v24H24zM0 24h24v24H0z' fill='%233b82f6' fill-opacity='0.2'/%3E%3C/g%3E%3C/svg%3E")`,
        }} />
        <div className="container relative z-10">
          <motion.div initial="hidden" animate="visible" variants={fadeUp}>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-sm text-white mb-4 backdrop-blur-sm">
              <Package className="h-4 w-4 text-accent" /> Premium Construction Supplies
            </div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-white md:text-5xl lg:text-6xl leading-[1.1]">
              Material <span className="text-accent">Suppliers</span>
            </h1>
            <p className="mt-3 text-white/90 font-medium text-lg md:text-xl max-w-2xl leading-relaxed">
              Source quality construction materials — cement, steel, tiles, wood — from trusted local suppliers.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center gap-2 rounded-2xl bg-card p-2.5 shadow-2xl shadow-black/25 border border-border/80 max-w-3xl">
              <div className="flex w-full items-center flex-1">
                <Search className="ml-3 h-5 w-5 text-muted-foreground shrink-0" />
                <Input
                  placeholder="Search materials or suppliers..."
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

      <div className="container py-8">
        <div className="mb-6 flex items-center gap-2 overflow-x-auto pb-2">
          <Filter className="h-4 w-4 text-muted-foreground shrink-0" />
          {materialCategories.map((cat) => (
            <Button
              key={cat}
              size="sm"
              variant={selectedCategory === cat ? "default" : "outline"}
              className={`shrink-0 rounded-full ${
                selectedCategory === cat
                  ? "bg-primary text-primary-foreground hover:bg-primary/90"
                  : "hover:border-primary/30"
              }`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </Button>
          ))}
        </div>

        <p className="mb-5 text-sm text-muted-foreground font-medium">{filtered.length} suppliers found</p>

        {isLoading ? (
          <Loading message="Loading expert suppliers..." className="py-20" />
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Package className="h-12 w-12 text-muted-foreground/30 mb-4" />
            <h3 className="text-xl font-bold">No suppliers found</h3>
            <p className="text-muted-foreground">Try adjusting your filters or search terms.</p>
          </div>
        ) : (
          <motion.div initial="hidden" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.08 } } }} className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((s) => (
              <motion.div key={s.id} variants={fadeUp}>
                <Card className="overflow-hidden border shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
                  <div className="h-44 overflow-hidden relative group">
                    <img src={s.image} alt={s.name} className="h-full w-full object-cover transition-transform duration-500 hover:scale-105" />
                    {s.logo && (
                      <div className="absolute bottom-3 left-3 w-10 h-10 bg-white rounded-lg shadow-lg p-1 border border-primary/5 z-10 transition-transform group-hover:scale-110">
                        <img src={s.logo} alt="Brand" className="w-full h-full object-contain" />
                      </div>
                    )}
                  </div>
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-display font-bold text-foreground truncate">{s.name}</h3>
                          {s.verified ? (
                            <span className="flex items-center gap-0.5 rounded-md bg-emerald-500/15 text-emerald-600 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0">
                              <CheckCircle className="h-3 w-3 text-emerald-600" /> Verified
                            </span>
                          ) : (
                            <span className="flex items-center gap-0.5 rounded-md bg-blue-500/15 text-blue-600 border border-blue-500/30 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0">
                              <AlertTriangle className="h-3 w-3 text-blue-600" /> Unverified
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-primary font-semibold flex items-center gap-1">
                          <Package className="h-3.5 w-3.5" /> {s.category}
                        </p>
                      </div>
                      <span className="flex items-center gap-1 text-sm font-medium bg-primary/10 text-primary rounded-lg px-2 py-1 shrink-0">
                        <Star className="h-3.5 w-3.5 fill-primary text-primary" /> {s.rating}
                      </span>
                    </div>
                    <div className="mt-4 flex items-center gap-3 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {s.location}</span>
                      <span className="h-1 w-1 rounded-full bg-muted-foreground/30" />
                      <span className="flex items-center gap-1 text-primary font-medium"><Clock className="h-3 w-3" /> Available</span>
                    </div>
                    <div className="mt-5 flex gap-2">
                      <Link to={`/supplier/${s.id}`} className="flex-1">
                        <Button size="sm" className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold shadow-sm shadow-primary/20">
                          View Profile <ArrowRight className="ml-1 h-3 w-3" />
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
    </Layout>
  );
};

export default Suppliers;
