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
  ChevronLeft, Building2, ShoppingBag, Globe, Info, Image as ImageIcon, AlertTriangle
} from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";

const SupplierProfile = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isInquiring, setIsInquiring] = useState(false);
  const [hasInquired, setHasInquired] = useState(false);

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

  const { data: reviews, isLoading: isLoadingReviews, refetch: refetchReviews } = useQuery({
    queryKey: ["supplier-reviews", supplier?.user_id || id],
    queryFn: async () => {
      if (!supplier?.user_id) return [];
      
      // First, get all profile IDs for this user
      const { data: profiles, error: pError } = await supabase
        .from("supplier_profiles")
        .select("id")
        .eq("user_id", supplier.user_id);
      
      if (pError || !profiles) return [];
      const profileIds = profiles.map(p => p.id);

      // Then get all reviews for any of those profiles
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
      
      if (error) {
        console.error("Error fetching reviews:", error);
        return [];
      }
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

  const handleBulkQuoteRequest = async () => {
    if (!user) {
      toast.error("Please log in to request a bulk quote");
      return;
    }

    try {
      const { error } = await supabase
        .from("supplier_requests")
        .insert({
          supplier_id: supplier.id,
          customer_id: user.id,
          customer_name: user.user_metadata?.full_name || user.email,
          customer_email: user.email,
          customer_phone: user.user_metadata?.phone || user.phone || null,
          type: "bulk_quote",
          status: "pending"
        });

      if (error) throw error;
      toast.success(`Bulk quote request sent to ${supplier.business_name}! You will receive a response within 24 hours.`);
    } catch (err) {
      console.error("Error sending bulk quote request:", err);
      toast.error("Failed to send request. Please try again.");
    }
  };

  const handleInquiry = async () => {
    if (!user) {
      toast.error("Please log in to send an inquiry");
      return;
    }

    if (isInquiring || hasInquired) return;
    setIsInquiring(true);
    
    try {
      const { error } = await supabase
        .from("supplier_requests")
        .insert({
          supplier_id: supplier.id,
          customer_id: user.id,
          customer_name: user.user_metadata?.full_name || user.email,
          customer_email: user.email,
          customer_phone: user.user_metadata?.phone || user.phone || null,
          type: "inquiry",
          status: "pending",
          message: `Inquiry about materials from ${supplier.business_name}`
        });

      if (error) throw error;
      setHasInquired(true);
      toast.success(`Inquiry sent! You can track it in your "My Projects" dashboard.`);
    } catch (err) {
      console.error("Error sending inquiry:", err);
      toast.error("Failed to send inquiry. Please try again.");
    } finally {
      setIsInquiring(false);
    }
  };

  return (
    <Layout>
      {/* Hero Section */}
      <section className="relative bg-primary pt-12 pb-24 md:pt-16 md:pb-32 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary to-[hsl(224,58%,22%)]" />
        <div className="absolute inset-0 opacity-[0.04]" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='40' height='40' viewBox='0 0 40 40' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%23ffffff' fill-opacity='1'%3E%3Cpath d='M20 20h20v20H20zM0 0h20v20H0z'/%3E%3C/g%3E%3C/svg%3E")`,
        }} />
        <div className="container relative z-10">
          <Button 
            variant="ghost" 
            className="text-primary-foreground/70 hover:text-primary-foreground mb-6 -ml-2"
            onClick={() => navigate(-1)}
          >
            <ChevronLeft className="mr-2 h-4 w-4" /> Back to Search
          </Button>

          <div className="flex flex-col md:flex-row gap-8 items-start">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative group"
            >
              {/* Main Profile Photo (DP) */}
              <div className="relative">
                <img 
                  src={supplier.display_photo_url || profile?.avatar_url || "https://images.unsplash.com/photo-1581094794329-c8112a89af12?auto=format&fit=crop&q=80&w=400"} 
                  alt={supplier.business_name}
                  className="w-32 h-32 md:w-40 md:h-40 rounded-2xl object-cover border-4 border-white/10 shadow-2xl transition-transform duration-500 group-hover:scale-[1.02]"
                />
                
                {/* Company Logo Overlay */}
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

              {supplier.is_verified ? (
                <div className="absolute -top-3 -right-3 bg-primary text-primary-foreground rounded-full p-2 shadow-lg border-2 border-primary z-30" title="Verified Supplier">
                  <CheckCircle className="h-5 w-5" />
                </div>
              ) : (
                <div className="absolute -top-3 -right-3 bg-primary/10 text-primary rounded-full p-2 shadow-lg border-2 border-primary z-30" title="Unverified Supplier">
                  <AlertTriangle className="h-5 w-5" />
                </div>
              )}
            </motion.div>

            <div className="flex-1 space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-3xl md:text-5xl font-display font-extrabold text-white tracking-tight">
                  {supplier.business_name}
                </h1>
                <div className="flex gap-2">
                  <Badge className="bg-accent text-accent-foreground font-semibold uppercase tracking-wider">
                    Official Supplier
                  </Badge>
                      <div className="flex flex-wrap gap-2 pt-2">
                        {supplier.delivery_time && (
                          <Badge className="bg-primary/10 text-primary border-primary/20 flex items-center gap-1">
                            <Truck className="h-3 w-3" /> Delivery: {supplier.delivery_time}
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-primary-foreground border-primary-foreground/20">
                          <Truck className="w-3 h-3 mr-1" /> Delivery Available
                        </Badge>
                      </div>
                </div>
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
                  <ShieldCheck className="h-5 w-5 text-accent" />
                  Verified Business
                </span>
              </div>

              <div className="flex flex-wrap gap-4 pt-4">
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="container -mt-12 relative z-20 pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column: Details */}
          <div className="lg:col-span-8 space-y-8">
            <Card className="border-none shadow-xl shadow-black/5 overflow-hidden">
              <Tabs defaultValue="about" className="w-full">
                <div className="px-6 pt-6 border-b">
                      <TabsList className="bg-muted/50 p-1 mb-0 w-full md:w-auto h-12">
                        <TabsTrigger value="about" className="data-[state=active]:bg-white data-[state=active]:shadow-sm px-8 h-10">About</TabsTrigger>
                        <TabsTrigger value="materials" className="data-[state=active]:bg-white data-[state=active]:shadow-sm px-8 h-10">Materials</TabsTrigger>
                        <TabsTrigger value="gallery" className="data-[state=active]:bg-white data-[state=active]:shadow-sm px-8 h-10">Gallery</TabsTrigger>
                        <TabsTrigger value="reviews" className="data-[state=active]:bg-white data-[state=active]:shadow-sm px-8 h-10">Reviews</TabsTrigger>
                      </TabsList>
                </div>

                <TabsContent value="about" className="p-8 mt-0 space-y-8">
                  <div>
                    <h3 className="text-xl font-bold text-foreground mb-4 flex items-center gap-2">
                      <Building2 className="h-5 w-5 text-accent" /> Business Description
                    </h3>
                    <p className="text-muted-foreground leading-relaxed text-lg whitespace-pre-wrap">
                      {supplier.bio || `Welcome to ${supplier.business_name}. High-quality construction materials supplier.`}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-secondary/30 p-6 rounded-2xl border border-border/50">
                      <h4 className="font-bold text-foreground mb-3 flex items-center gap-2">
                        <ShoppingBag className="h-4 w-4 text-accent" /> Order Type
                      </h4>
                      <div className="text-xl font-bold text-primary">Retail & Wholesale</div>
                      <p className="text-xs text-muted-foreground mt-2 font-medium">Custom quotes available for bulk orders</p>
                    </div>
                    
                    <div className="bg-secondary/30 p-6 rounded-2xl border border-border/50">
                      <h4 className="font-bold text-foreground mb-3 flex items-center gap-2">
                        <Globe className="h-4 w-4 text-accent" /> Service Reach
                      </h4>
                      <div className="text-xl font-bold text-primary">{supplier.location || "City-wide"}</div>
                      <p className="text-xs text-muted-foreground mt-2 font-medium">Reliable delivery to your site</p>
                    </div>
                  </div>
                </TabsContent>

                  <TabsContent value="materials" className="p-8 mt-0">
                    <h3 className="text-xl font-bold text-foreground mb-6 flex items-center gap-2">
                      <Package className="h-5 w-5 text-accent" /> Available Materials
                    </h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {supplier.supplier_materials && supplier.supplier_materials.length > 0 ? (
                        supplier.supplier_materials.map((item: any, idx: number) => (
                          <div key={idx} className="flex items-center justify-between p-4 rounded-xl border bg-card/50 shadow-sm group hover:border-primary/30 transition-colors">
                            <div className="flex items-center gap-3">
                              <div className={`p-2 rounded-lg ${item.is_out_of_stock ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary'}`}>
                                <Package className="h-5 w-5" />
                              </div>
                              <span className="font-bold text-foreground/80">{item.name}</span>
                            </div>
                            <div className="flex gap-1">
                              {item.is_out_of_stock ? (
                                <Badge variant="secondary" className="bg-muted text-muted-foreground border-none">Out of Stock</Badge>
                              ) : (
                                <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">In Stock</Badge>
                              )}
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="col-span-2 py-12 text-center border-2 border-dashed rounded-2xl">
                          <Package className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                          <p className="text-muted-foreground font-medium">No materials listed yet by this supplier.</p>
                        </div>
                      )}
                    </div>
                  </TabsContent>

                  <TabsContent value="gallery" className="p-8 mt-0">
                    <h3 className="text-xl font-bold text-foreground mb-6 flex items-center gap-2">
                      <ImageIcon className="h-5 w-5 text-accent" /> Business Gallery
                    </h3>
                    
                    {supplier.portfolio_images && supplier.portfolio_images.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {supplier.portfolio_images.map((url: string, idx: number) => (
                          <div key={idx} className="group relative overflow-hidden rounded-2xl border aspect-square shadow-sm hover:shadow-xl transition-all duration-300">
                            <img 
                              src={url} 
                              alt={`Gallery item ${idx + 1}`} 
                              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-12 rounded-2xl border-2 border-dashed border-muted">
                        <ImageIcon className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
                        <p className="text-muted-foreground font-medium">No gallery images available yet.</p>
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="reviews" className="p-8 mt-0">
                    <div className="flex justify-between items-center mb-6">
                      <h3 className="text-xl font-bold text-foreground flex items-center gap-2">
                        <Star className="h-5 w-5 text-accent" /> Customer Reviews
                      </h3>
                    </div>
                    
                    {isLoadingReviews ? (
                      <div className="flex justify-center py-12">
                        <Loader2 className="h-8 w-8 animate-spin text-primary/30" />
                      </div>
                    ) : Array.isArray(reviews) && reviews.length > 0 ? (
                      <div className="space-y-6">
                        {reviews.map((review: any, idx: number) => (
                          <div key={idx} className="p-6 rounded-2xl bg-secondary/30 border border-border/50">
                            <div className="flex justify-between items-start mb-4">
                              <div className="flex gap-1">
                                {[...Array(5)].map((_, i) => (
                                  <Star key={i} className={`h-4 w-4 ${i < review.rating ? 'fill-accent text-accent' : 'text-muted-foreground/30'}`} />
                                ))}
                              </div>
                              <span className="text-xs text-muted-foreground">
                                {new Date(review.created_at).toLocaleDateString()}
                              </span>
                            </div>
                            <p className="text-foreground leading-relaxed italic mb-4">"{review.feedback}"</p>
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center font-bold text-accent text-xs">
                                {review.profiles?.full_name?.charAt(0) || "H"}
                              </div>
                              <span className="font-bold text-sm">{review.profiles?.full_name || "Homeowner"}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-12 rounded-2xl border-2 border-dashed border-muted">
                        <Star className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
                        <p className="text-muted-foreground font-medium">No reviews yet for this supplier.</p>
                      </div>
                    )}
                  </TabsContent>

              </Tabs>
            </Card>
          </div>

          {/* Right Column: Sidebar */}
          <div className="lg:col-span-4 space-y-6">
            <Card className="border-none shadow-xl shadow-black/5 overflow-hidden sticky top-8">
              <div className="bg-primary/5 p-6 border-b text-center">
                <h3 className="font-display font-bold text-xl">Order & Contact</h3>
              </div>
              <CardContent className="p-6 space-y-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/30 group hover:bg-muted/50 transition-colors">
                    <div className="p-3 rounded-lg bg-white shadow-sm text-accent group-hover:scale-110 transition-transform">
                      <Phone className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Phone</p>
                      <p className="font-bold text-foreground">
                        {user ? (supplier.phone || profile?.phone || "Private Contact") : "•••••••••• (Login to view)"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/30 group hover:bg-muted/50 transition-colors">
                    <div className="p-3 rounded-lg bg-white shadow-sm text-accent group-hover:scale-110 transition-transform">
                      <Mail className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Email</p>
                      <p className="font-bold text-foreground truncate max-w-[180px]">
                        {profile?.email || "verified_supplier@screww.com"}
                      </p>
                    </div>
                  </div>
                </div>


                <Button 
                  onClick={handleInquiry}
                  disabled={isInquiring || hasInquired}
                  className={`w-full font-bold h-12 rounded-xl mt-6 transition-all ${
                    hasInquired 
                      ? "bg-primary/15 text-primary hover:bg-primary/15 cursor-default" 
                      : "bg-primary text-primary-foreground"
                  }`}
                >
                  {isInquiring ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : hasInquired ? (
                    <CheckCircle className="h-4 w-4 mr-2" />
                  ) : null}
                  {hasInquired ? "Inquiry Sent" : "Inquire About Materials"}
                </Button>
                <p className="text-[10px] text-center text-muted-foreground font-medium">
                  Approved Industry Leader • SCREWW Marketplace
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default SupplierProfile;
