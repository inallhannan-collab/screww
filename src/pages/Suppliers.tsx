import { useState } from "react";
import Layout from "@/components/Layout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { suppliers as seedSuppliers, materialCategories, indianCities } from "@/data/seedData";
import { Link } from "react-router-dom";
import { Search, Star, MapPin, Phone, Filter, Package, ArrowRight, Loader2, CheckCircle, Clock, AlertTriangle, ShoppingBag, Truck, Layers } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Loading from "@/components/Loading";
import TrustBadge from "@/components/TrustBadge";
import { useRfqCart } from "@/components/RfqCart";

const fadeUp = {
  hidden: { opacity: 0, y: 0 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4 } },
};

interface SupplierItem {
  id: string;
  name: string;
  category: string;
  allCategories: string[];
  materials: any[];
  location: string;
  rawAreas: string[];
  rating: string;
  reviewCount: number;
  image: string;
  logo: string | null;
  phone: string;
  verified: boolean;
  deliveryRadius: string;
}

const Suppliers = () => {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All Categories");
  const [city, setCity] = useState("");
  const [stockFilter, setStockFilter] = useState("All");

  const { addToRfq } = useRfqCart();

  const { data: dbSuppliers, isLoading } = useQuery({
    queryKey: ["suppliers-list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("supplier_profiles")
        .select(`
          id,
          user_id,
          business_name,
          bio,
          location,
          areas_served,
          delivery_time,
          display_photo_url,
          logo_url,
          is_verified,
          approval_status,
          created_at,
          profiles (avatar_url, phone),
          supplier_reviews (rating),
          supplier_materials(*)
        `)
        .eq("approval_status", "approved")
        .order("created_at", { ascending: false })
        .limit(60);
      if (error) throw error;
      return data;
    },
  });

  const suppliersData: SupplierItem[] = dbSuppliers?.map((s: any) => {
    const rawMaterials = s.supplier_materials || [];
    const materialCats = Array.from(new Set(rawMaterials.map((m: any) => m.category).filter(Boolean))) as string[];

    return {
      id: s.id,
      name: s.business_name || "Unknown Supplier",
      category: materialCats.length > 0 ? materialCats[0] : "Building Materials",
      allCategories: materialCats.length > 0 ? materialCats : ["Building Materials"],
      materials: rawMaterials,
      location: (s.areas_served && s.areas_served.length > 0) ? s.areas_served.join(", ") : (s.location || "Multiple Locations"),
      rawAreas: s.areas_served || [],
      rating: s.supplier_reviews && s.supplier_reviews.length > 0 
        ? (s.supplier_reviews.reduce((acc: number, r: any) => acc + r.rating, 0) / s.supplier_reviews.length).toFixed(1)
        : "New",
      reviewCount: s.supplier_reviews?.length || 0,
      image: s.display_photo_url || s.profiles?.avatar_url || "https://images.unsplash.com/photo-1581094794329-c8112a89af12?auto=format&fit=crop&q=80&w=400",
      logo: s.logo_url,
      phone: s.phone || s.profiles?.phone || "No phone listed",
      verified: s.is_verified || false,
      deliveryRadius: s.delivery_time || "25 km radius",
    };
  }) || [];

  const filtered = suppliersData.filter((s) => {
    const matchesSearch = s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.allCategories.some((c) => c.toLowerCase().includes(search.toLowerCase()));

    const matchesCategory = selectedCategory === "All Categories" || s.allCategories.includes(selectedCategory);
    
    const matchesCity = city === "" || city === "All Cities" || 
      (s.rawAreas && s.rawAreas.some((area: string) => area.toLowerCase().includes(city.toLowerCase()))) ||
      s.location.toLowerCase().includes(city.toLowerCase());

    let matchesStock = true;
    if (stockFilter === "In Stock") {
      matchesStock = s.materials.some((m) => !m.is_out_of_stock);
    }

    return matchesSearch && matchesCategory && matchesCity && matchesStock;
  }).sort((a, b) => {
    const rA = a.rating === "New" ? 0 : parseFloat(a.rating);
    const rB = b.rating === "New" ? 0 : parseFloat(b.rating);
    return rB - rA;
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
              <Package className="h-4 w-4 text-accent" /> Premium Construction Supplies
            </div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-white md:text-5xl lg:text-6xl leading-[1.1]">
              Material <span className="text-accent">Suppliers</span>
            </h1>
            <p className="mt-3 text-white/90 font-medium text-lg md:text-xl max-w-2xl leading-relaxed">
              Standardized specs, real-time stock tags & 1-Click consolidated multi-supplier RFQ cart.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center gap-2 rounded-2xl bg-card p-2.5 shadow-2xl shadow-black/25 border border-border/80 max-w-3xl w-full mx-auto text-left">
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
                  <SelectTrigger className="border-0 bg-transparent focus:ring-0 focus:ring-offset-0 w-full shadow-none text-foreground font-medium cursor-pointer">
                    <SelectValue placeholder="City / Location..." />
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
            </div>
          </motion.div>
        </div>
      </section>

      {/* Sticky Filter Bar */}
      <div className="sticky top-16 z-30 bg-background/95 backdrop-blur-md border-b border-border/60 py-3 shadow-xs">
        <div className="container flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 text-xs font-bold text-muted-foreground uppercase tracking-wider shrink-0 mr-1">
            <Filter className="h-3.5 w-3.5 text-primary" /> Filter:
          </div>

          <Select value={selectedCategory} onValueChange={setSelectedCategory}>
            <SelectTrigger className="h-9 w-[170px] rounded-full text-xs font-semibold bg-muted/50 border-border">
              <SelectValue placeholder="Material Category" />
            </SelectTrigger>
            <SelectContent>
              {materialCategories.map((cat) => (
                <SelectItem key={cat} value={cat} className="text-xs">
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={stockFilter} onValueChange={setStockFilter}>
            <SelectTrigger className="h-9 w-[140px] rounded-full text-xs font-semibold bg-muted/50 border-border">
              <SelectValue placeholder="Stock Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All" className="text-xs">All Stock States</SelectItem>
              <SelectItem value="In Stock" className="text-xs">In Stock Only</SelectItem>
            </SelectContent>
          </Select>

          {(selectedCategory !== "All Categories" || stockFilter !== "All" || search || city) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSelectedCategory("All Categories");
                setStockFilter("All");
                setSearch("");
                setCity("");
              }}
              className="h-9 text-xs text-muted-foreground hover:text-foreground rounded-full"
            >
              Reset Filters
            </Button>
          )}

          <div className="ml-auto text-xs text-muted-foreground font-semibold">
            {filtered.length} suppliers found
          </div>
        </div>
      </div>

      {/* Listings */}
      <div className="container py-8">
        {isLoading ? (
          <Loading message="Loading..." className="py-20" />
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
                <Card className="overflow-hidden border shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1 bg-card flex flex-col h-full">
                  <div className="h-44 overflow-hidden relative group bg-muted">
                    <img src={s.image} alt={s.name} className="h-full w-full object-cover transition-transform duration-500 hover:scale-105" />
                    {s.logo && (
                      <div className="absolute bottom-3 left-3 w-10 h-10 bg-white rounded-lg shadow-lg p-1 border border-primary/5 z-10">
                        <img src={s.logo} alt="Brand" className="w-full h-full object-contain" />
                      </div>
                    )}
                  </div>
                  <CardContent className="p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="min-w-0 flex-1">
                          <h3 className="font-display font-bold text-foreground text-lg truncate group-hover:text-primary transition-colors">{s.name}</h3>
                          <p className="text-xs text-primary font-semibold flex items-center gap-1 mt-0.5">
                            <Package className="h-3.5 w-3.5" /> {s.category}
                          </p>
                        </div>
                        <TrustBadge isVerified={s.verified} rating={s.rating} jobsCount={s.reviewCount} size="sm" />
                      </div>

                      {/* Info & Radius */}
                      <div className="flex items-center gap-3 text-xs text-muted-foreground my-3">
                        <span className="flex items-center gap-1 font-medium"><MapPin className="h-3 w-3" /> {s.location}</span>
                        <span className="h-1 w-1 rounded-full bg-muted-foreground/30" />
                        <span className="flex items-center gap-1 text-primary font-semibold"><Truck className="h-3 w-3" /> {s.deliveryRadius}</span>
                      </div>

                      {/* Featured Catalog Items with Specs & Stock Tag */}
                      <div className="space-y-2 my-4">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">Catalog & Stock:</span>
                        {s.materials.length > 0 ? (
                          s.materials.slice(0, 2).map((m: any) => {
                            const isOut = m.is_out_of_stock;
                            const unitPrice = m.price || 450;
                            const unit = m.unit || "unit";
                            
                            return (
                              <div key={m.id} className="p-2.5 rounded-xl bg-muted/40 border border-border/50 flex items-center justify-between text-xs gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-foreground truncate">{m.name}</span>
                                    {isOut ? (
                                      <span className="px-1.5 py-0.5 text-[9px] font-extrabold uppercase bg-red-500/15 text-red-600 rounded">Out of Stock</span>
                                    ) : (
                                      <span className="px-1.5 py-0.5 text-[9px] font-extrabold uppercase bg-emerald-500/15 text-emerald-600 rounded">In Stock</span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-muted-foreground font-medium">₹{unitPrice}/{unit}</p>
                                </div>
                                {!isOut && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => addToRfq({
                                      id: m.id,
                                      name: m.name,
                                      category: m.category || s.category,
                                      supplierId: s.id,
                                      supplierName: s.name,
                                      unitPrice,
                                      unit,
                                    })}
                                    className="h-7 px-2 text-[10px] font-extrabold rounded-lg border-primary/40 text-primary hover:bg-primary/10 shrink-0"
                                  >
                                    + RFQ Cart
                                  </Button>
                                )}
                              </div>
                            );
                          })
                        ) : (
                          <p className="text-xs text-muted-foreground italic">General building materials available on request.</p>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-border/60">
                      <Link to={`/supplier/${s.id}`} className="block">
                        <Button size="sm" className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-bold rounded-xl shadow-sm shadow-primary/20">
                          View Catalog & Order <ArrowRight className="ml-1 h-3.5 w-3.5" />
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
