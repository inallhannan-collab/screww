import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Star, MapPin, Phone, CheckCircle, Clock, HardHat, 
  Briefcase, Image as ImageIcon, MessageSquare, 
  ChevronLeft, Calendar, ShieldCheck, Award, 
  TrendingUp, IndianRupee, Mail, ArrowRight, Loader2, AlertTriangle, Calculator, Send
} from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import TrustBadge from "@/components/TrustBadge";
import StructuredBriefModal from "@/components/StructuredBriefModal";
import InstantEstimateModal from "@/components/InstantEstimateModal";

const ContractorProfile = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isRequestingConsultation, setIsRequestingConsultation] = useState(false);
  const [hasRequestedConsultation, setHasRequestedConsultation] = useState(false);
  const [isBriefModalOpen, setIsBriefModalOpen] = useState(false);
  const [isEstimateModalOpen, setIsEstimateModalOpen] = useState(false);

  const { data: contractor, isLoading, error } = useQuery({
    queryKey: ["contractor-profile", id],
    queryFn: async () => {
      if (!id) throw new Error("Contractor ID is required");

      const { data, error } = await supabase
        .from("contractor_profiles")
        .select(`
          *,
          profiles (*),
          contractor_portfolio (*),
          trust_score_components (*)
        `)
        .eq("id", id)
        .single();

      if (error) throw error;
      
      // Fetch project requests separately to count ongoing/completed
      const { data: projects, error: projectsError } = await supabase
        .from("project_requests")
        .select("*")
        .eq("contractor_id", id);
      
      if (projectsError) console.error("Error fetching projects:", projectsError);

      return {
        ...data,
        projects: projects || []
      };
    },
    enabled: !!id
  });

  const { data: reviews, isLoading: isLoadingReviews } = useQuery({
    queryKey: ["contractor-reviews", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contractor_reviews")
        .select("*, homeowner:homeowner_id(full_name, avatar_url)")
        .eq("contractor_id", id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!id
  });

  const averageRating = reviews && reviews.length > 0
    ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
    : 0;

  if (isLoading) {
    return (
      <Layout>
        <div className="flex h-[80vh] flex-col items-center justify-center gap-4">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="text-muted-foreground font-medium">Loading professional profile...</p>
        </div>
      </Layout>
    );
  }

  if (error || !contractor) {
    return (
      <Layout>
        <div className="container py-20 text-center">
          <h2 className="text-2xl font-bold mb-4">Contractor not found</h2>
          <Button onClick={() => navigate("/contractors")}>Back to Marketplace</Button>
        </div>
      </Layout>
    );
  }

  const ongoingProjects = contractor.projects?.filter(p => p.status === "in_progress" || p.status === "accepted") || [];
  const completedProjects = contractor.projects?.filter(p => p.status === "completed") || [];

  // Handle Supabase join which might return an array or a single object
  const profile = Array.isArray(contractor.profiles) 
    ? contractor.profiles[0] 
    : (contractor.profiles as any);

  const handleRequestQuote = async () => {
    if (!user) {
      toast.error("Please log in to request a quote");
      return;
    }

    try {
      const { error } = await supabase
        .from("project_requests")
        .insert({
          contractor_id: id,
          homeowner_id: user.id,
          title: `Quote Request for ${contractor.category?.replace("_", " ")}`,
          description: `General quote request for ${contractor.business_name} from ${user.user_metadata?.full_name || user.email}`,
          status: "pending",
          customer_name: user.user_metadata?.full_name || user.email,
          customer_email: user.email,
          customer_phone: user.user_metadata?.phone || user.phone || null
        });

      if (error) throw error;
      toast.success("Quote request sent! The contractor will review your project details and get back to you soon.");
    } catch (err) {
      console.error("Error sending quote request:", err);
      toast.error("Failed to send request. Please try again.");
    }
  };

  const handleScheduleConsultation = async () => {
    if (!user) {
      toast.error("Please log in to schedule a consultation");
      return;
    }

    if (isRequestingConsultation || hasRequestedConsultation) return;
    setIsRequestingConsultation(true);

    try {
      const { error } = await supabase
        .from("project_requests")
        .insert({
          contractor_id: id,
          homeowner_id: user.id,
          title: "Consultation Call Request",
          description: `Requested a consultation call with ${contractor.business_name} for homeowner ${user.user_metadata?.full_name || user.email}`,
          status: "pending",
          customer_name: user.user_metadata?.full_name || user.email,
          customer_email: user.email,
          customer_phone: user.user_metadata?.phone || user.phone || null
        });

      if (error) throw error;
      setHasRequestedConsultation(true);
      toast.success("Consultation scheduled! You will receive a confirmation email with the meeting details.");
    } catch (err) {
      console.error("Error scheduling consultation:", err);
      toast.error("Failed to schedule consultation. Please try again.");
    } finally {
      setIsRequestingConsultation(false);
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
              className="relative shrink-0"
            >
              <div className="w-32 h-32 md:w-40 md:h-40 relative">
                {profile?.avatar_url ? (
                  <img 
                    src={profile.avatar_url} 
                    alt={contractor.business_name}
                    className="w-full h-full rounded-2xl object-cover border-4 border-white/10 shadow-2xl"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                      const fallback = e.currentTarget.nextElementSibling as HTMLElement;
                      if (fallback) fallback.style.display = 'flex';
                    }}
                  />
                ) : null}
                <div 
                  className="w-full h-full rounded-2xl border-4 border-white/10 shadow-2xl bg-white/10 backdrop-blur-sm items-center justify-center"
                  style={{ display: profile?.avatar_url ? 'none' : 'flex' }}
                >
                  <span className="text-5xl md:text-6xl font-black text-white/90 uppercase select-none">
                    {contractor.business_name?.charAt(0) || "C"}
                  </span>
                </div>
              </div>
              {contractor.is_verified ? (
                <div className="absolute -bottom-3 -right-3 bg-primary text-white rounded-full p-2 shadow-lg border-2 border-primary" title="Verified Professional">
                  <CheckCircle className="h-5 w-5" />
                </div>
              ) : (
                <div className="absolute -bottom-3 -right-3 bg-primary text-white rounded-full p-2 shadow-lg border-2 border-primary" title="Unverified Professional">
                  <AlertTriangle className="h-5 w-5" />
                </div>
              )}
            </motion.div>

            <div className="flex-1 space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-3xl md:text-5xl font-display font-extrabold text-white tracking-tight">
                  {contractor.business_name}
                </h1>
                <div className="flex gap-2">
                  <Badge className="bg-accent text-accent-foreground font-semibold">
                    {contractor.category?.replace("_", " ")}
                  </Badge>
                  <Badge variant="outline" className="text-primary-foreground border-primary-foreground/20">
                    <Clock className="w-3 h-3 mr-1" /> {contractor.years_experience} Yrs exp
                  </Badge>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 text-primary-foreground/80 font-medium">
                <span className="flex items-center gap-2">
                  <Star className="h-5 w-5 fill-accent text-accent" />
                  <span className="text-white text-lg font-bold">{averageRating ? averageRating.toFixed(1) : "New"}</span>
                  <span className="text-white/60 text-sm">({reviews?.length || 0} reviews)</span>
                </span>
                <span className="flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-accent" />
                  {contractor.areas_served?.join(", ") || "Multiple Locations"}
                </span>
                <span className="flex items-center gap-2">
                  <Mail className="h-5 w-5 text-accent" />
                  Response Time: <span className="text-white font-bold">Fast</span>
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
                    <TabsTrigger value="portfolio" className="data-[state=active]:bg-white data-[state=active]:shadow-sm px-8 h-10">Portfolio</TabsTrigger>
                    <TabsTrigger value="projects" className="data-[state=active]:bg-white data-[state=active]:shadow-sm px-8 h-10">Projects</TabsTrigger>
                    <TabsTrigger value="reviews" className="data-[state=active]:bg-white data-[state=active]:shadow-sm px-8 h-10">Reviews</TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="about" className="p-8 mt-0 space-y-8">
                  <div>
                    <h3 className="text-xl font-bold text-foreground mb-4 flex items-center gap-2">
                      <Briefcase className="h-5 w-5 text-accent" /> Business Bio
                    </h3>
                    <p className="text-muted-foreground leading-relaxed text-lg whitespace-pre-wrap">
                      {contractor.bio || `Welcome to ${contractor.business_name}. We are professional ${contractor.category?.replace("_", " ")} specialized in providing high-quality construction services. With over ${contractor.years_experience} years of experience, we pride ourselves on reliability, craftsmanship, and customer satisfaction.`}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-secondary/30 p-6 rounded-2xl border border-border/50">
                      <h4 className="font-bold text-foreground mb-3 flex items-center gap-2">
                        <IndianRupee className="h-4 w-4 text-accent" /> Pricing Estimate
                      </h4>
                      <div className="text-2xl font-bold text-primary">
                        ₹{contractor.pricing_min?.toLocaleString()} - ₹{contractor.pricing_max?.toLocaleString()}
                      </div>
                      <p className="text-xs text-muted-foreground mt-2 font-medium">Average project cost depending on scope</p>
                    </div>
                    
                    <div className="bg-secondary/30 p-6 rounded-2xl border border-border/50">
                      <h4 className="font-bold text-foreground mb-3 flex items-center gap-2">
                        <HardHat className="h-4 w-4 text-accent" /> Service Areas
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {contractor.areas_served?.map((area, idx) => (
                          <Badge key={idx} variant="outline" className="bg-white border-border/60">{area}</Badge>
                        ))}
                      </div>
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="portfolio" className="p-8 mt-0">
                  <h3 className="text-xl font-bold text-foreground mb-6 flex items-center gap-2">
                    <ImageIcon className="h-5 w-5 text-accent" /> Business Gallery & Past Work
                  </h3>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {/* New portfolio_images array */}
                    {contractor.portfolio_images?.map((url: string, idx: number) => (
                      <div key={`gallery-${idx}`} className="group relative overflow-hidden rounded-2xl border aspect-square shadow-sm hover:shadow-xl transition-all duration-300">
                        <img 
                          src={url} 
                          alt={`Gallery item ${idx + 1}`} 
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      </div>
                    ))}

                    {/* Existing contractor_portfolio table items */}
                    {contractor.contractor_portfolio?.map((item, idx) => (
                      <div key={`portfolio-${idx}`} className="group relative overflow-hidden rounded-2xl border aspect-video shadow-sm hover:shadow-xl transition-all duration-300 md:col-span-2">
                        <img 
                          src={item.image_url} 
                          alt={item.title} 
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-4 opacity-0 group-hover:opacity-100 transition-opacity">
                          <h4 className="text-white font-bold">{item.title}</h4>
                          <p className="text-white/70 text-sm">{item.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {(!contractor.portfolio_images || contractor.portfolio_images.length === 0) && 
                   (!contractor.contractor_portfolio || contractor.contractor_portfolio.length === 0) && (
                    <div className="text-center py-12 rounded-2xl border-2 border-dashed border-muted">
                      <ImageIcon className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
                      <p className="text-muted-foreground font-medium">No portfolio items available yet.</p>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="projects" className="p-8 mt-0">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div>
                      <h3 className="text-xl font-bold flex items-center gap-2 mb-6">
                        <TrendingUp className="h-5 w-5 text-accent" /> Active Projects
                      </h3>
                      {ongoingProjects.length > 0 ? (
                        <div className="space-y-4">
                          {ongoingProjects.map(p => (
                            <div key={p.id} className="p-5 rounded-2xl bg-accent/5 border border-accent/10 hover:bg-accent/10 transition-colors">
                              <div className="flex justify-between items-start mb-2">
                                <h4 className="font-bold text-foreground leading-tight">{p.title}</h4>
                                <Badge variant="secondary" className="bg-accent/20 text-accent text-[10px] uppercase tracking-wider">Active</Badge>
                              </div>
                              <p className="text-sm text-muted-foreground line-clamp-2 mb-3">{p.description}</p>
                              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                                <span className="flex items-center gap-1"><Calendar className="h-3 w-3" /> Started: {new Date(p.created_at).toLocaleDateString()}</span>
                                {p.price_estimate && <span className="font-medium text-primary">₹{p.price_estimate.toLocaleString()}</span>}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-10 bg-secondary/20 rounded-2xl border border-dashed">
                          <TrendingUp className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
                          <p className="text-muted-foreground text-sm font-medium">No active projects at the moment.</p>
                        </div>
                      )}
                    </div>

                    <div>
                      <h3 className="text-xl font-bold flex items-center gap-2 mb-6">
                        <Award className="h-5 w-5 text-primary" /> Completed Work
                      </h3>
                      {completedProjects.length > 0 ? (
                        <div className="space-y-4">
                          {completedProjects.map(p => (
                            <div key={p.id} className="p-5 rounded-2xl bg-primary/5 border border-primary/15 hover:bg-primary/10 transition-colors">
                              <div className="flex justify-between items-start mb-2">
                                <h4 className="font-bold text-foreground leading-tight">{p.title}</h4>
                                <Badge variant="secondary" className="bg-primary/10 text-primary text-[10px] uppercase tracking-wider">Completed</Badge>
                              </div>
                              <p className="text-sm text-muted-foreground line-clamp-2 mb-3">{p.description}</p>
                              <div className="flex items-center gap-1 text-xs text-primary font-bold">
                                <CheckCircle className="h-3 w-3" /> Successfully Delivered
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-10 bg-secondary/20 rounded-2xl border border-dashed">
                          <Award className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
                          <p className="text-muted-foreground text-sm font-medium">No completed projects listed yet.</p>
                        </div>
                      )}
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="reviews" className="p-8 mt-0">
                   <h3 className="text-xl font-bold text-foreground mb-6 flex items-center gap-2">
                    <MessageSquare className="h-5 w-5 text-accent" /> Client Testimonials
                  </h3>
                  <div className="space-y-6">
                    {reviews && reviews.length > 0 ? (
                      reviews.map((rev) => (
                        <div key={rev.id} className="p-6 rounded-2xl border bg-card/50">
                          <div className="flex justify-between mb-4">
                            <div className="flex gap-0.5">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star key={i} className={`h-4 w-4 ${i < rev.rating ? 'fill-accent text-accent' : 'text-muted-foreground/30'}`} />
                              ))}
                            </div>
                            <span className="text-xs text-muted-foreground font-medium">
                              {new Date(rev.created_at).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-foreground/80 leading-relaxed mb-4">"{rev.feedback}"</p>
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center font-bold text-accent text-xs">
                              {(rev as any).homeowner?.full_name?.charAt(0) || "C"}
                            </div>
                            <span className="font-bold text-sm">{(rev as any).homeowner?.full_name || "A Verified Client"}</span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-12 rounded-2xl border-2 border-dashed border-muted">
                        <MessageSquare className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
                        <p className="text-muted-foreground font-medium">No reviews yet for this professional.</p>
                      </div>
                    )}
                  </div>
                </TabsContent>
              </Tabs>
            </Card>
          </div>

          {/* Right Column: Sidebar */}
          <div className="lg:col-span-4 space-y-6">
            <Card className="border-none shadow-xl shadow-black/5 overflow-hidden sticky top-8">
              <div className="bg-primary/5 p-6 border-b text-center">
                <h3 className="font-display font-bold text-xl">Contact Information</h3>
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
                        {user ? (profile?.phone || "Private Contact") : "•••••••••• (Login to view)"}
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
                        {profile?.email || "verified_pro@screww.com"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <Button 
                    onClick={() => setIsBriefModalOpen(true)}
                    className="w-full font-extrabold h-12 rounded-xl bg-accent text-accent-foreground hover:bg-accent/90 shadow-md shadow-accent/20"
                  >
                    <Send className="h-4 w-4 mr-2" /> Request Quote with Brief
                  </Button>

                  <Button 
                    variant="outline"
                    onClick={() => setIsEstimateModalOpen(true)}
                    className="w-full font-bold h-11 rounded-xl border-primary/30 text-primary hover:bg-primary/5"
                  >
                    <Calculator className="h-4 w-4 mr-2" /> Calculate Instant Estimate
                  </Button>

                  <Button 
                    onClick={handleScheduleConsultation}
                    disabled={isRequestingConsultation || hasRequestedConsultation}
                    variant="ghost"
                    className="w-full font-semibold h-10 rounded-xl text-xs text-muted-foreground"
                  >
                    {isRequestingConsultation ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    ) : hasRequestedConsultation ? (
                      <CheckCircle className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />
                    ) : null}
                    {hasRequestedConsultation ? "Consultation Scheduled" : "Schedule Call"}
                  </Button>
                </div>
                <p className="text-[10px] text-center text-muted-foreground font-medium">
                  Secure platform for verified construction professionals.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <StructuredBriefModal
        isOpen={isBriefModalOpen}
        onClose={() => setIsBriefModalOpen(false)}
        recipientId={contractor.id}
        recipientName={contractor.business_name}
        recipientType="contractor"
      />

      <InstantEstimateModal
        isOpen={isEstimateModalOpen}
        onClose={() => setIsEstimateModalOpen(false)}
        contractorId={contractor.id}
        contractorName={contractor.business_name}
        defaultTrade={contractor.category}
      />
    </Layout>
  );
};

export default ContractorProfile;
