import { useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Star, MapPin, Phone, CheckCircle, Clock, Package, 
  Truck, ShieldCheck, Mail, ArrowRight, Loader2,
  ChevronLeft, Building2, ShoppingBag, Globe, Info, Image as ImageIcon, AlertTriangle, Send
} from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import TrustBadge from "@/components/TrustBadge";
import StructuredBriefModal from "@/components/StructuredBriefModal";
import { useRfqCart } from "@/components/RfqCart";

const SupplierProfile = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isBriefModalOpen, setIsBriefModalOpen] = useState(false);
  const { addToRfq } = useRfqCart();

  const { data: supplier, isLoading, error } = useQuery({
    queryKey: ["supplier-profile", id],
    queryFn: async () => {
      if (!id) throw new Error("Supplier ID is required");

      const { data, error } = await supabase
        .from("supplier_profiles")
        .select(`
          *,
          profiles (*),
          supplier_materials (*)
        `)
        .eq("id", id)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!id
  });

  const { data: reviews, isLoading: isLoadingReviews } = useQuery({
    queryKey: ["supplier-reviews", supplier?.user_id || id],
    queryFn: async () => {
      if (!supplier?.user_id) return [];
      
      const { data: profiles } = await supabase
        .from("supplier_profiles")
        .select("id")
        .eq("user_id", supplier.user_id);
      
      if (!profiles) return [];
      const profileIds = profiles.map(p => p.id);

      const { data, error } = await supabase
        .from("supplier_reviews")
        .select(`
          *,
          profiles:homeowner_id (
            full_name,
            avatar_url
          )
        `)
        .in("supplier_id", profileIds)
        .order("created_at", { ascending: false });
      
      if (error) return [];
      return data;
    },
    enabled: !!supplier?.user_id
  });

  const averageRating = (Array.isArray(reviews) && reviews.length > 0)
    ? reviews.reduce((acc: number, rev: any) => acc + rev.rating, 0) / reviews.length
    : 0;
    
  const totalReviews = Array.isArray(reviews) ? reviews.length : 0;

  if (isLoading) {
    return (
      <Layout>
        <div className="flex h-[80vh] flex-col items-center justify-center gap-4">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="text-muted-foreground font-medium">Loading supplier profile...</p>
        </div>
      </Layout>
    );
  }

  if (error || !supplier) {
    return (
      <Layout>
        <div className="container py-20 text-center">
          <h2 className="text-2xl font-bold mb-4">Supplier not found</h2>
          <Button onClick={() => navigate("/suppliers")}>Back to Marketplace</Button>
        </div>
      </Layout>
    );
  }

  const profile = Array.isArray(supplier.profiles) ? supplier.profiles[0] : (supplier.profiles as any);

  return (
    <Layout>
      {/* Hero Section */}
      <section className="relative bg-primary pt-12 pb-24 md:pt-16 md:pb-32 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary to-[hsl(224,58%,22%)]" />
        <div className="container relative z-10">
          <Button 
            variant="ghost" 
            className="text-primary-foreground/70 hover:text-primary-foreground mb-6 -ml-2"
            onClick={() => navigate(-1)}
          >
            <ChevronLeft className="mr-2 h-4 w-4" /> Back to Suppliers
          </Button>

          <div className="flex flex-col md:flex-row gap-8 items-start">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative group"
            >
              <div className="relative">
                <img 
                  src={supplier.display_photo_url || profile?.avatar_url || "https://images.unsplash.com/photo-1581094794329-c8112a89af12?auto=format&fit=crop&q=80&w=400"} 
                  alt={supplier.business_name}
                  className="w-32 h-32 md:w-40 md:h-40 rounded-2xl object-cover border-4 border-white/10 shadow-2xl"
                />
                
                {supplier.logo_url && (
                  <div className="absolute -bottom-2 -left-2 w-12 h-12 md:w-16 md:h-16 bg-white rounded-xl shadow-xl p-1.5 border-2 border-primary/10 overflow-hidden z-20">
                    <img 
                      src={supplier.logo_url} 
                      alt="Company Logo" 
                      className="w-full h-full object-contain"
                    />
                  </div>
                )}
              </div>
            </motion.div>

            <div className="flex-1 space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-3xl md:text-5xl font-display font-extrabold text-white tracking-tight">
                  {supplier.business_name}
                </h1>
                <TrustBadge
                  isVerified={supplier.is_verified}
                  rating={averageRating}
                  jobsCount={totalReviews}
                  size="lg"
                />
              </div>

              <div className="flex flex-wrap items-center gap-6 text-primary-foreground/80 font-medium">
                <span className="flex items-center gap-2">
                  <Star className="h-5 w-5 fill-accent text-accent" />
                  <span className="text-white text-lg font-bold">
                    {totalReviews > 0 ? averageRating.toFixed(1) : "New"}
                  </span>
                  {totalReviews > 0 && (
                    <span className="text-primary-foreground/60 text-sm">
                      ({totalReviews} reviews)
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-accent" />
                  {supplier.location || "Multiple Locations"}
                </span>
                <span className="flex items-center gap-2">
                  <Truck className="h-5 w-5 text-accent" />
                  {supplier.delivery_time || "Delivery Available"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="container -mt-12 relative z-20 pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column */}
          <div className="lg:col-span-8 space-y-8">
            <Card className="border-none shadow-xl shadow-black/5 overflow-hidden">
              <Tabs defaultValue="materials" className="w-full">
                <div className="px-6 pt-6 border-b">
                  <TabsList className="bg-muted/50 p-1 mb-0 w-full md:w-auto h-12">
                    <TabsTrigger value="materials" className="data-[state=active]:bg-white data-[state=active]:shadow-sm px-8 h-10">Products & Catalog</TabsTrigger>
                    <TabsTrigger value="about" className="data-[state=active]:bg-white data-[state=active]:shadow-sm px-8 h-10">About</TabsTrigger>
                    <TabsTrigger value="reviews" className="data-[state=active]:bg-white data-[state=active]:shadow-sm px-8 h-10">Reviews ({totalReviews})</TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="materials" className="p-8 mt-0 space-y-6">
                  <div className="flex justify-between items-center">
                    <h3 className="text-xl font-bold text-foreground flex items-center gap-2">
                      <Package className="h-5 w-5 text-accent" /> Product Catalog & Inventory
                    </h3>
                    <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">
                      Standardized Spec Fields
                    </Badge>
                  </div>
                  
                  <div className="grid grid-cols-1 gap-4">
                    {supplier.supplier_materials && supplier.supplier_materials.length > 0 ? (
                      supplier.supplier_materials.map((item: any) => {
                        const isOut = item.is_out_of_stock;
                        const unitPrice = item.price || 450;
                        const unit = item.unit || "unit";

                        return (
                          <div key={item.id} className="p-5 rounded-2xl border bg-card shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <h4 className="font-extrabold text-foreground text-base">{item.name}</h4>
                                {isOut ? (
                                  <Badge variant="destructive" className="text-[10px] uppercase font-bold">Out of Stock</Badge>
                                ) : (
                                  <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/30 text-[10px] uppercase font-bold">In Stock</Badge>
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground">Category: <span className="font-semibold text-foreground">{item.category || "Building Materials"}</span></p>
                              <div className="text-lg font-black text-primary font-display">
                                ₹{unitPrice.toLocaleString()} <span className="text-xs font-normal text-muted-foreground">per {unit}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 self-end sm:self-center">
                              {!isOut && (
                                <Button
                                  onClick={() => addToRfq({
                                    id: item.id,
                                    name: item.name,
                                    category: item.category || "Building Materials",
                                    supplierId: supplier.id,
                                    supplierName: supplier.business_name,
                                    unitPrice,
                                    unit
                                  })}
                                  className="bg-primary text-primary-foreground hover:bg-primary/90 font-extrabold text-xs rounded-xl h-10 px-4 shadow-xs"
                                >
                                  + Add to RFQ Cart
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="py-12 text-center border-2 border-dashed rounded-2xl">
                        <Package className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                        <p className="text-muted-foreground font-medium">No material products listed yet.</p>
                      </div>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="about" className="p-8 mt-0 space-y-6">
                  <div>
                    <h3 className="text-xl font-bold text-foreground mb-3">About {supplier.business_name}</h3>
                    <p className="text-muted-foreground leading-relaxed text-base">
                      {supplier.bio || `${supplier.business_name} is a verified construction materials supplier based in ${supplier.location || "India"}.`}
                    </p>
                  </div>
                </TabsContent>

                <TabsContent value="reviews" className="p-8 mt-0">
                  {isLoadingReviews ? (
                    <div className="flex justify-center py-12">
                      <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                  ) : Array.isArray(reviews) && reviews.length > 0 ? (
                    <div className="space-y-4">
                      {reviews.map((rev: any) => (
                        <div key={rev.id} className="p-5 rounded-2xl bg-muted/30 border border-border/60 space-y-2">
                          <div className="flex justify-between items-center">
                            <div className="flex gap-1">
                              {[...Array(5)].map((_, i) => (
                                <Star key={i} className={`h-4 w-4 ${i < rev.rating ? 'fill-amber-500 text-amber-500' : 'text-muted-foreground/30'}`} />
                              ))}
                            </div>
                            <span className="text-xs text-muted-foreground">{new Date(rev.created_at).toLocaleDateString()}</span>
                          </div>
                          <p className="text-sm text-foreground italic">"{rev.feedback}"</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-12 border-2 border-dashed rounded-2xl">
                      <Star className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                      <p className="text-muted-foreground">No customer reviews yet.</p>
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            </Card>
          </div>

          {/* Right Column */}
          <div className="lg:col-span-4 space-y-6">
            <Card className="border-none shadow-xl shadow-black/5 overflow-hidden sticky top-8">
              <div className="bg-primary/5 p-6 border-b text-center">
                <h3 className="font-display font-bold text-xl">Direct RFQ Inquiry</h3>
              </div>
              <CardContent className="p-6 space-y-6">
                <div className="space-y-4 text-xs text-muted-foreground">
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/40">
                    <Phone className="h-4 w-4 text-primary shrink-0" />
                    <span className="font-bold text-foreground">{user ? (supplier.phone || profile?.phone || "Phone Verified") : "•••••••••• (Sign in)"}</span>
                  </div>
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/40">
                    <MapPin className="h-4 w-4 text-primary shrink-0" />
                    <span className="font-bold text-foreground">{supplier.location || "Multiple Cities"}</span>
                  </div>
                </div>

                <Button 
                  onClick={() => setIsBriefModalOpen(true)}
                  className="w-full h-12 bg-accent text-accent-foreground hover:bg-accent/90 font-extrabold text-sm rounded-xl shadow-lg shadow-accent/20"
                >
                  <Send className="h-4 w-4 mr-2" /> Send Custom Bulk RFQ Brief
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <StructuredBriefModal
        isOpen={isBriefModalOpen}
        onClose={() => setIsBriefModalOpen(false)}
        recipientId={supplier.id}
        recipientName={supplier.business_name}
        recipientType="supplier"
      />
    </Layout>
  );
};

export default SupplierProfile;
