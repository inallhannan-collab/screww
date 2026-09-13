import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, isValidUUID } from "@/hooks/useAuth";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Star, MapPin, Phone, CheckCircle, Clock, HardHat, 
  Briefcase, Image as ImageIcon, MessageSquare, 
  ChevronLeft, Calendar, ShieldCheck, Award, 
  TrendingUp, IndianRupee, Mail, ArrowRight, Loader2, AlertTriangle, Calculator, Send, Lock, Edit
} from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import TrustBadge from "@/components/TrustBadge";
import StructuredBriefModal from "@/components/StructuredBriefModal";
import InstantEstimateModal from "@/components/InstantEstimateModal";
import WriteReviewModal from "@/components/WriteReviewModal";
import ListPagination from "@/components/ListPagination";
import { useQueryClient } from "@tanstack/react-query";
import { getDefaultTradeBanner, getDefaultTradeBio } from "@/lib/tradeBanners";

const REVIEWS_PER_PAGE = 2;

const ContractorProfile = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [isRequestingConsultation, setIsRequestingConsultation] = useState(false);
  const [hasRequestedConsultation, setHasRequestedConsultation] = useState(false);
  const [isBriefModalOpen, setIsBriefModalOpen] = useState(false);
  const [isEstimateModalOpen, setIsEstimateModalOpen] = useState(false);
  const [isWriteReviewOpen, setIsWriteReviewOpen] = useState(false);
  const [reviewsPage, setReviewsPage] = useState(1);

  const { data: contractor, isLoading, error } = useQuery({
    queryKey: ["contractor-profile", id],
    queryFn: async () => {
      if (!id) throw new Error("Contractor ID is required");

      const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      let data: any = null;

      if (isUUID) {
        // Try direct ID lookup first
        const { data: byId } = await supabase
          .from("contractor_profiles")
          .select(`
            *,
            profiles (*),
            contractor_portfolio (*),
            trust_score_components (*)
          `)
          .eq("id", id)
          .maybeSingle();

        if (byId) {
          data = byId;
        } else {
          // If not found by id, try by user_id
          const { data: byUser } = await supabase
            .from("contractor_profiles")
            .select(`
              *,
              profiles (*),
              contractor_portfolio (*),
              trust_score_components (*)
            `)
            .eq("user_id", id)
            .maybeSingle();
          if (byUser) data = byUser;
        }
      } else {
        // id is not a UUID (e.g. "me" or phone format)
        if (user?.id && isValidUUID(user.id)) {
          const { data: byAuthUser } = await supabase
            .from("contractor_profiles")
            .select(`
              *,
              profiles (*),
              contractor_portfolio (*),
              trust_score_components (*)
            `)
            .eq("user_id", user.id)
            .maybeSingle();
          if (byAuthUser) data = byAuthUser;
        }

        if (!data) {
          const cleanPhone = String(id).replace(/\D/g, "").slice(-10);
          if (cleanPhone.length === 10) {
            const { data: prof } = await supabase
              .from("profiles")
              .select("id")
              .eq("phone", cleanPhone)
              .maybeSingle();
            if (prof?.id) {
              const { data: byPhoneUser } = await supabase
                .from("contractor_profiles")
                .select(`
                  *,
                  profiles (*),
                  contractor_portfolio (*),
                  trust_score_components (*)
                `)
                .eq("user_id", prof.id)
                .maybeSingle();
              if (byPhoneUser) data = byPhoneUser;
            }
          }
        }
      }

      // If data is still null (e.g. Supabase RLS blocked an authenticated user from reading another contractor's profile),
      // perform an anonymous REST fetch with the anon apikey to guarantee public profile access
      if (!data && isUUID) {
        try {
          const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
          const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
          if (supabaseUrl && supabaseKey) {
            const resById = await fetch(
              `${supabaseUrl}/rest/v1/contractor_profiles?select=*,profiles(*),contractor_portfolio(*),trust_score_components(*)&id=eq.${id}`,
              {
                headers: {
                  apikey: supabaseKey,
                  Authorization: `Bearer ${supabaseKey}`,
                },
              }
            );
            const arrById = await resById.json();
            if (Array.isArray(arrById) && arrById.length > 0) {
              data = arrById[0];
            } else {
              const resByUser = await fetch(
                `${supabaseUrl}/rest/v1/contractor_profiles?select=*,profiles(*),contractor_portfolio(*),trust_score_components(*)&user_id=eq.${id}`,
                {
                  headers: {
                    apikey: supabaseKey,
                    Authorization: `Bearer ${supabaseKey}`,
                  },
                }
              );
              const arrByUser = await resByUser.json();
              if (Array.isArray(arrByUser) && arrByUser.length > 0) {
                data = arrByUser[0];
              }
            }
          }
        } catch (e) {
          console.warn("Anon fetch fallback:", e);
        }
      }

      if (data) {
        // Fetch project requests separately to count ongoing/completed
        const { data: projects } = await supabase
          .from("project_requests")
          .select("*")
          .eq("contractor_id", data.id);

        const isOwner = Boolean(
          user && (
            user.id === data.user_id || 
            user.id === data.id ||
            (user.email && data.profiles?.email && user.email.toLowerCase() === data.profiles.email.toLowerCase()) ||
            (user.phone && data.profiles?.phone && user.phone.slice(-10) === data.profiles.phone.slice(-10))
          )
        );
        const userMeta = isOwner ? user?.user_metadata : {};

        let localData: any = {};
        if (isOwner) {
          try {
            const b = localStorage.getItem(`screww_contractor_profile_${data.user_id}`) || localStorage.getItem("screww_contractor_profile");
            if (b) {
              const parsed = JSON.parse(b);
              if (parsed.user_id === data.user_id || parsed.id === data.id) {
                localData = parsed;
              }
            }
          } catch (e) {}
        }

        const portfolioTableImages = (data.contractor_portfolio || []).map((p: any) => p.image_url).filter(Boolean);

        const mergedPortfolioImages = (data.portfolio_images && data.portfolio_images.length > 0)
          ? data.portfolio_images
          : (portfolioTableImages.length > 0)
          ? portfolioTableImages
          : (localData.portfolio_images && localData.portfolio_images.length > 0)
          ? localData.portfolio_images
          : userMeta?.portfolio_images || [];

        const defaultBanner = getDefaultTradeBanner(data.category);
        const defaultBio = getDefaultTradeBio(data.category, data.business_name, data.years_experience);

        const refBanner = (typeof data.reference_contacts === "object" && !Array.isArray(data.reference_contacts))
          ? (data.reference_contacts as any)?.banner_url
          : undefined;

        const refPricingUnit = (typeof data.reference_contacts === "object" && !Array.isArray(data.reference_contacts))
          ? (data.reference_contacts as any)?.pricing_unit
          : undefined;

        const customBanner = (refBanner && refBanner !== "/contr_1.png")
          ? refBanner
          : ((data as any).banner_url && (data as any).banner_url !== "/contr_1.png")
          ? (data as any).banner_url
          : (isOwner && localData.banner_url && localData.banner_url !== "/contr_1.png" ? localData.banner_url : undefined)
          || (isOwner && userMeta?.banner_url && userMeta?.banner_url !== "/contr_1.png" ? userMeta.banner_url : undefined);

        const mergedBannerUrl = customBanner || defaultBanner;

        const mergedBio = (data.bio && data.bio !== "Professional contractor ready for your construction project." && !data.bio.includes("providing high-quality construction services"))
          ? data.bio
          : (isOwner ? localData.bio || userMeta?.bio : undefined) || defaultBio;

        return {
          ...data,
          bio: mergedBio,
          banner_url: mergedBannerUrl,
          pricing_unit: refPricingUnit || (data as any).pricing_unit || (isOwner ? localData.pricing_unit || userMeta?.pricing_unit : undefined) || "sq.ft",
          portfolio_images: mergedPortfolioImages,
          projects: projects || []
        };
      }

      // If DB has no record yet, fallback to localStorage backup if this is the logged-in contractor
      const localBackup = (user?.id ? localStorage.getItem(`screww_contractor_profile_${user.id}`) : null) || localStorage.getItem("screww_contractor_profile");
      if (localBackup) {
        try {
          const parsed = JSON.parse(localBackup);
          if (parsed.id === id || parsed.user_id === id || user?.id === id || !id || id === "me") {
            const defaultBanner = getDefaultTradeBanner(parsed.category);
            const defaultBio = getDefaultTradeBio(parsed.category, parsed.business_name, parsed.years_experience);
            const customBanner = (parsed.banner_url && parsed.banner_url !== "/contr_1.png") ? parsed.banner_url : undefined;
            return {
              id: parsed.id || id,
              user_id: parsed.user_id || user?.id || id,
              business_name: parsed.business_name || user?.user_metadata?.full_name || "Professional Contractor",
              bio: parsed.bio || defaultBio,
              category: parsed.category || "general",
              years_experience: parsed.years_experience || 0,
              pricing_min: parsed.pricing_min || 450,
              pricing_max: parsed.pricing_max || 550,
              pricing_unit: parsed.pricing_unit || user?.user_metadata?.pricing_unit || "sq.ft",
              areas_served: parsed.areas_served || [],
              is_verified: parsed.is_verified || false,
              approval_status: parsed.approval_status || "approved",
              trust_score: parsed.trust_score || 85,
              portfolio_images: parsed.portfolio_images || [],
              banner_url: customBanner || defaultBanner,
              profiles: {
                avatar_url: parsed.avatar_url || user?.user_metadata?.avatar_url || "",
                full_name: parsed.business_name || user?.user_metadata?.full_name || "Professional",
                phone: user?.user_metadata?.phone || "",
                email: user?.email || ""
              },
              contractor_portfolio: (parsed.portfolio_images || []).map((img: string, i: number) => ({
                id: `local-${i}`,
                image_url: img,
                title: "Portfolio Image",
                description: ""
              })),
              projects: []
            };
          }
        } catch (e) {
          console.warn("Could not parse local profile backup", e);
        }
      }

      throw new Error("Contractor profile not found");
    },
    enabled: !!id,
    staleTime: 1000 * 60 * 3, // Cache for 3 minutes for instant fast navigation
  });

  const targetContractorId = contractor?.id || id;
  const isTargetUUID = Boolean(targetContractorId && isValidUUID(targetContractorId));
  const { data: reviews, isLoading: isLoadingReviews } = useQuery({
    queryKey: ["contractor-reviews", targetContractorId],
    queryFn: async () => {
      if (!isTargetUUID) return [];
      const { data, error } = await supabase
        .from("contractor_reviews")
        .select("*, homeowner:homeowner_id(full_name, avatar_url)")
        .eq("contractor_id", targetContractorId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: isTargetUUID,
    staleTime: 1000 * 60 * 3,
  });

  // Find if current user already submitted a review for this contractor (placed before early returns for React hooks rules)
  const myReview = useMemo(() => {
    if (!user || !reviews) return null;
    return reviews.find((r: any) => 
      r.homeowner_id === user.id || 
      (user.id && (r.homeowner?.id === user.id || r.homeowner_id === (user as any).profile_id))
    ) || null;
  }, [user, reviews]);

  useEffect(() => {
    if (!contractor) return;

    // Do NOT count as a view if the contractor is viewing their own profile page!
    const isOwner = user && (user.id === contractor.user_id || user.id === contractor.id);
    if (isOwner) {
      return;
    }

    try {
      const key = `screww_profile_views_${contractor.id}`;
      const current = parseInt(localStorage.getItem(key) || "0", 10);
      localStorage.setItem(key, String(current + 1));
      if (contractor.user_id && contractor.user_id !== contractor.id) {
        localStorage.setItem(`screww_profile_views_${contractor.user_id}`, String(current + 1));
      }
    } catch (e) {
      console.error("Failed to update profile view count", e);
    }
  }, [contractor?.id, contractor?.user_id, user?.id]);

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
      let homeownerId = user.id;
      if (!isValidUUID(homeownerId)) {
        const cleanPhone = (user.user_metadata?.phone || (user as any).phone || homeownerId.replace(/\D/g, "")).slice(-10);
        if (cleanPhone.length === 10) {
          const { data } = await supabase.from("profiles").select("id").eq("phone", cleanPhone).order("created_at", { ascending: false }).limit(1);
          if (data && data[0]?.id) homeownerId = data[0].id;
        }
      }

      const { error } = await supabase
        .from("project_requests")
        .insert({
          contractor_id: id,
          homeowner_id: homeownerId,
          title: `Quote Request for ${contractor.category?.replace("_", " ")}`,
          description: `General quote request for ${contractor.business_name} from ${user.user_metadata?.full_name || user.email}`,
          status: "pending",
          customer_name: user.user_metadata?.full_name || user.email,
          customer_email: user.email,
          customer_phone: user.user_metadata?.phone || user.phone || null
        });

      if (error) throw error;
      toast.success("Quote request sent! The contractor will review your project details and get back to you soon.");
    } catch (err: any) {
      console.error("Error sending quote request:", err);
      toast.error(err?.message || "Failed to send request. Please try again.");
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
      let homeownerId = user.id;
      if (!isValidUUID(homeownerId)) {
        const cleanPhone = (user.user_metadata?.phone || (user as any).phone || homeownerId.replace(/\D/g, "")).slice(-10);
        if (cleanPhone.length === 10) {
          const { data } = await supabase.from("profiles").select("id").eq("phone", cleanPhone).order("created_at", { ascending: false }).limit(1);
          if (data && data[0]?.id) homeownerId = data[0].id;
        }
      }

      const { error } = await supabase
        .from("project_requests")
        .insert({
          contractor_id: id,
          homeowner_id: homeownerId,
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
    } catch (err: any) {
      console.error("Error scheduling consultation:", err);
      toast.error(err?.message || "Failed to schedule consultation. Please try again.");
    } finally {
      setIsRequestingConsultation(false);
    }
  };

  const isVerifiedPro = Boolean(contractor.is_verified) && contractor.approval_status === "approved";
  const isOwnProfile = Boolean(
    user && (
      user.id === contractor.user_id || 
      user.id === contractor.id ||
      (user.email && contractor.profiles?.email && user.email.toLowerCase() === contractor.profiles.email.toLowerCase()) ||
      (user.phone && contractor.profiles?.phone && user.phone.slice(-10) === contractor.profiles.phone.slice(-10)) ||
      (user.user_metadata?.phone && contractor.profiles?.phone && String(user.user_metadata.phone).slice(-10) === contractor.profiles.phone.slice(-10))
    )
  );


  const handleOpenReviewModal = () => {
    if (!user) {
      toast.error("Please login to review");
      navigate("/auth?mode=login");
      return;
    }
    if (isOwnProfile) {
      toast.error("You cannot rate or review your own profile.");
      return;
    }
    setIsWriteReviewOpen(true);
  };

  const totalReviewPages = Math.max(1, Math.ceil((reviews?.length || 0) / REVIEWS_PER_PAGE));
  const paginatedReviews = (reviews || []).slice(
    (reviewsPage - 1) * REVIEWS_PER_PAGE,
    reviewsPage * REVIEWS_PER_PAGE
  );

  // If contractor does not set any banner, default strictly to their trade's banner
  const bannerCandidate = (contractor as any).banner_url || (contractor as any).cover_image;
  const profileBanner = (bannerCandidate && typeof bannerCandidate === "string" && bannerCandidate !== "/contr_1.png" && bannerCandidate !== "true")
    ? bannerCandidate
    : getDefaultTradeBanner(contractor.category || (contractor as any).trade);

  const pricingMetric = (typeof (contractor as any).reference_contacts === "object" && !Array.isArray((contractor as any).reference_contacts))
    ? (contractor as any).reference_contacts?.pricing_unit
    : (contractor as any).pricing_unit || "sq.ft";

  const catLower = (contractor.category || (contractor as any).trade || "").toLowerCase();
  const isInteriorProfile = catLower.includes("interior");
  const isArchitectProfile = catLower.includes("architect") || catLower.includes("planner");
  const portfolioImages = contractor.portfolio_images || [];

  return (
    <Layout>
      {/* Hero Section with Contractor Banner or trade default - displayed at 100% natural brightness */}
      <section 
        className="relative pt-10 pb-20 md:pt-14 md:pb-24 overflow-hidden text-white bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: `url('${profileBanner}')`,
        }}
      >
        <div className="container relative z-10">
          <Button 
            variant="ghost" 
            className="text-white bg-black/40 hover:bg-black/60 backdrop-blur-xs mb-6 -ml-2 text-xs font-bold drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] rounded-lg px-3 py-1.5"
            onClick={() => {
              if (isInteriorProfile) navigate("/interior");
              else if (isArchitectProfile) navigate("/planner");
              else navigate("/contractors");
            }}
          >
            <ChevronLeft className="mr-1.5 h-4 w-4" />{" "}
            {isInteriorProfile 
              ? "Back to Interior Designers" 
              : isArchitectProfile 
              ? "Back to Planners & Architects" 
              : "Back to Contractors"}
          </Button>

          <div className="flex flex-col md:flex-row gap-7 items-start">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative shrink-0"
            >
              <div className="relative">
                <img
                  src={(Array.isArray(contractor.profiles) ? (contractor.profiles[0] as any)?.avatar_url : (contractor.profiles as any)?.avatar_url) || profile?.avatar_url || "/placeholder.svg"} 
                  alt={contractor.business_name} 
                  className="w-28 h-28 md:w-36 md:h-36 rounded-2xl object-cover border-4 border-white/20 shadow-2xl bg-white"
                />
                {isVerifiedPro && (
                  <div className="absolute -bottom-2 -right-2 bg-black text-white p-1.5 rounded-xl shadow-lg border border-white/20">
                    <ShieldCheck className="h-5 w-5 fill-black text-white" />
                  </div>
                )}
              </div>
            </motion.div>

            <div className="flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <Badge className="bg-white/20 hover:bg-white/30 text-white backdrop-blur-md border-white/20 uppercase font-black tracking-wider text-xs">
                  {isInteriorProfile 
                    ? "Interior Designer & Studio" 
                    : isArchitectProfile 
                    ? "Architect & Project Planner" 
                    : contractor.category?.replace("_", " ")}
                </Badge>
                {isVerifiedPro && (
                  <Badge className="bg-white text-black font-extrabold text-xs flex items-center gap-1 shadow-md">
                    <CheckCircle className="h-3.5 w-3.5 fill-black text-white" /> VERIFIED PROFESSIONAL
                  </Badge>
                )}
                {isOwnProfile && (
                  <Button 
                    size="sm" 
                    variant="outline" 
                    className="h-7 text-xs bg-white/10 hover:bg-white/20 border-white/30 text-white font-bold ml-auto"
                    onClick={() => navigate("/dashboard")}
                  >
                    Edit Profile
                  </Button>
                )}
              </div>

              <h1 className="text-3xl md:text-5xl font-black font-display tracking-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
                {contractor.business_name}
              </h1>

              <div className="flex flex-wrap items-center gap-y-2 gap-x-6 text-sm text-white font-semibold drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
                <div className="flex items-center gap-1.5">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  <span className="text-white font-black text-base">{averageRating ? averageRating.toFixed(1) : "New"}</span>
                  <span className="text-white/80 font-normal">({reviews?.length || 0} reviews)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-white" />
                  <span>{contractor.years_experience} Years In Business</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-white" />
                  <span>{contractor.areas_served?.[0] || "Available for Projects"}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <div className="container -mt-8 relative z-20 pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Info Columns */}
          <div className="lg:col-span-2 space-y-8">
            <Card className="border border-border/60 shadow-lg rounded-2xl overflow-hidden bg-card">
              <Tabs defaultValue="about" className="w-full">
                <div className="border-b border-border/60 px-6 pt-3 bg-muted/30">
                  <TabsList className="bg-transparent border-0 gap-6 p-0 h-auto">
                    <TabsTrigger 
                      value="about" 
                      className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground font-bold px-2 py-3"
                    >
                      {isInteriorProfile ? "About & Design Rates" : isArchitectProfile ? "About & Planning Rates" : "About & Pricing"}
                    </TabsTrigger>
                    <TabsTrigger 
                      value="portfolio" 
                      className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground font-bold px-2 py-3"
                    >
                      {isInteriorProfile 
                        ? `Interior Portfolio (${portfolioImages.length})` 
                        : isArchitectProfile 
                        ? `Blueprints & Drawings (${portfolioImages.length})` 
                        : `Portfolio (${portfolioImages.length})`}
                    </TabsTrigger>
                    <TabsTrigger 
                      value="reviews" 
                      className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground font-bold px-2 py-3"
                    >
                      Reviews ({reviews?.length || 0})
                    </TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="about" className="p-8 mt-0 space-y-8">
                  <div>
                    <h3 className="text-xl font-bold text-foreground mb-4 flex items-center gap-2">
                      <Briefcase className="h-5 w-5 text-accent" /> Business Bio
                    </h3>
                    <p className="text-muted-foreground leading-relaxed text-lg whitespace-pre-wrap">
                      {contractor.bio || getDefaultTradeBio(contractor.category || (contractor as any).trade, contractor.business_name, contractor.years_experience)}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-secondary/30 p-6 rounded-2xl border border-border/50">
                      <h4 className="font-bold text-foreground mb-3 flex items-center gap-2">
                        <IndianRupee className="h-4 w-4 text-accent" /> Pricing Estimate
                      </h4>
                      <div className="text-2xl font-bold text-primary flex items-baseline gap-1.5 flex-wrap">
                        {contractor.pricing_min && contractor.pricing_min > 0 ? (
                          <>
                            <span>
                              ₹{contractor.pricing_min.toLocaleString()}
                              {contractor.pricing_max && contractor.pricing_max > contractor.pricing_min ? ` - ₹${contractor.pricing_max.toLocaleString()}` : ""}
                            </span>
                            <span className="text-sm font-semibold text-muted-foreground">/ {pricingMetric}</span>
                          </>
                        ) : (
                          <span className="text-lg font-bold text-foreground">Contact for Custom Quote</span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-2 font-medium">Rate per {pricingMetric} (varies depending on project scope)</p>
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

                  {/* Featured Portfolio Gallery Preview */}
                  {contractor.portfolio_images && contractor.portfolio_images.length > 0 && (
                    <div className="pt-4 border-t">
                      <div className="flex items-center justify-between mb-4">
                        <h4 className="font-bold text-foreground text-lg flex items-center gap-2">
                          <ImageIcon className="h-5 w-5 text-accent" /> Featured Photos & Past Work ({contractor.portfolio_images.length})
                        </h4>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                        {contractor.portfolio_images.slice(0, 6).map((imgUrl: string, idx: number) => (
                          <div key={`preview-photo-${idx}`} className="aspect-square rounded-xl overflow-hidden border shadow-xs group">
                            <img src={imgUrl} alt={`Work photo ${idx + 1}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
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
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                    <div>
                      <h3 className="text-xl font-bold text-foreground flex items-center gap-2">
                        <MessageSquare className="h-5 w-5 text-accent" /> Client Testimonials & Ratings
                      </h3>
                      {reviews && reviews.length > 0 && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Showing {Math.min((reviewsPage - 1) * REVIEWS_PER_PAGE + 1, reviews.length)} - {Math.min(reviewsPage * REVIEWS_PER_PAGE, reviews.length)} of {reviews.length} reviews (Page {reviewsPage} of {totalReviewPages})
                        </p>
                      )}
                    </div>
                    {!isOwnProfile && (
                      <Button
                        onClick={handleOpenReviewModal}
                        className="bg-accent text-accent-foreground hover:bg-accent/90 font-bold text-xs h-9 rounded-xl shadow-xs"
                      >
                        {myReview ? (
                          <>
                            <Edit className="h-3.5 w-3.5 mr-1.5" /> Edit Your Review
                          </>
                        ) : (
                          <>
                            <Star className="h-3.5 w-3.5 mr-1.5 fill-current" /> Write a Review / Rate
                          </>
                        )}
                      </Button>
                    )}
                  </div>

                  <div className="space-y-6">
                    {reviews && reviews.length > 0 ? (
                      <>
                        <div className="space-y-4">
                          {paginatedReviews.map((rev) => {
                            const isMyThisReview = !isOwnProfile && Boolean(
                              user && (
                                rev.homeowner_id === user.id || 
                                (myReview && rev.id === myReview.id)
                              )
                            );
                            return (
                              <div 
                                key={rev.id} 
                                className={`p-6 rounded-2xl border transition-all ${
                                  isMyThisReview 
                                    ? 'bg-amber-50/40 border-amber-300 shadow-xs' 
                                    : 'bg-card/50 border-border/70'
                                }`}
                              >
                                <div className="flex justify-between items-start mb-4">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <div className="flex gap-0.5">
                                      {Array.from({ length: 5 }).map((_, i) => (
                                        <Star 
                                          key={i} 
                                          className={`h-4 w-4 ${i < rev.rating ? 'fill-black text-black' : 'text-gray-200 fill-gray-200'}`} 
                                        />
                                      ))}
                                    </div>
                                    {isMyThisReview && (
                                      <Badge variant="outline" className="text-[10px] font-bold border-amber-300 text-amber-800 bg-amber-100/60">
                                        Your Review
                                      </Badge>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-3">
                                    {isMyThisReview && (
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={handleOpenReviewModal}
                                        className="h-7 px-2 text-xs font-bold text-gray-900 hover:bg-amber-100/70"
                                      >
                                        <Edit className="h-3 w-3 mr-1" /> Edit
                                      </Button>
                                    )}
                                    <span className="text-xs text-muted-foreground font-medium">
                                      {new Date(rev.created_at).toLocaleDateString()}
                                    </span>
                                  </div>
                                </div>
                                <p className="text-foreground/80 leading-relaxed mb-4">"{rev.feedback}"</p>
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center font-bold text-accent text-xs">
                                    {(rev as any).homeowner?.full_name?.charAt(0) || "C"}
                                  </div>
                                  <span className="font-bold text-sm">{(rev as any).homeowner?.full_name || "A Verified Client"}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Numbered Pagination (1-2-3) */}
                        <ListPagination
                          currentPage={reviewsPage}
                          totalPages={totalReviewPages}
                          onPageChange={(p) => setReviewsPage(p)}
                          className="pt-4"
                        />
                      </>
                    ) : (
                      <div className="text-center py-12 rounded-2xl border-2 border-dashed border-muted">
                        <MessageSquare className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
                        <p className="text-muted-foreground font-medium mb-3">No reviews yet for this professional.</p>
                        {!isOwnProfile ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleOpenReviewModal}
                            className="font-semibold text-xs"
                          >
                            <Star className="h-3.5 w-3.5 mr-1.5 text-accent" /> Be the first to leave a review
                          </Button>
                        ) : (
                          <p className="text-xs text-muted-foreground">Reviews submitted by homeowners and clients will appear here.</p>
                        )}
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
                        {user ? (
                          profile?.phone || "Private Contact"
                        ) : (
                          <button
                            onClick={() => navigate("/auth")}
                            className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
                          >
                            <Lock className="h-3.5 w-3.5" /> Login to View
                          </button>
                        )}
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
                        {(!profile?.email || profile.email.endsWith("@screww.in")) 
                          ? "Not given" 
                          : profile.email}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  {isOwnProfile ? (
                    <div className="p-4 rounded-xl bg-gray-900 border border-gray-800 text-white space-y-3 shadow-sm">
                      <p className="text-xs font-semibold text-gray-300">
                        This is your public profile as seen by clients.
                      </p>
                      <Button 
                        onClick={() => navigate("/dashboard")}
                        className="w-full font-bold h-10 rounded-xl bg-black hover:bg-neutral-800 text-white border border-gray-700 text-xs shadow-md"
                      >
                        Go to My Dashboard
                      </Button>
                    </div>
                  ) : (
                    <>
                      <Button 
                        onClick={() => setIsBriefModalOpen(true)}
                        className="w-full font-extrabold h-11 rounded-xl bg-[#1a1a1a] hover:bg-black text-white shadow-md text-xs"
                      >
                        <Send className="h-4 w-4 mr-2" /> Request Quote with Brief
                      </Button>

                      <Button 
                        variant="outline"
                        onClick={() => setIsEstimateModalOpen(true)}
                        className="w-full font-bold h-11 rounded-xl border-gray-300 hover:bg-gray-50 text-gray-800 text-xs"
                      >
                        <Calculator className="h-4 w-4 mr-2 text-gray-600" /> Calculate Instant Estimate
                      </Button>

                      <Button 
                        onClick={handleScheduleConsultation}
                        disabled={isRequestingConsultation || hasRequestedConsultation}
                        variant="ghost"
                        className="w-full font-semibold h-9 rounded-xl text-xs text-muted-foreground"
                      >
                        {isRequestingConsultation ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                        ) : hasRequestedConsultation ? (
                          <CheckCircle className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />
                        ) : null}
                        {hasRequestedConsultation 
                          ? "Consultation Scheduled" 
                          : isInteriorProfile 
                          ? "Schedule Design Consultation" 
                          : isArchitectProfile 
                          ? "Schedule Architectural Consultation" 
                          : "Schedule Consultation"}
                      </Button>
                    </>
                  )}
                </div>
                <p className="text-[10px] text-center text-muted-foreground font-medium">
                  {isInteriorProfile 
                    ? "Verified SCREWW interior design studio." 
                    : isArchitectProfile 
                    ? "Verified SCREWW architect & project planner." 
                    : "Secure platform for verified trade & construction professionals."}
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

      <WriteReviewModal
        isOpen={isWriteReviewOpen}
        onClose={() => setIsWriteReviewOpen(false)}
        contractorId={contractor.id}
        contractorName={contractor.business_name}
        contractorUserId={contractor.user_id}
        contractorEmail={contractor.profiles?.email || profile?.email}
        contractorPhone={contractor.profiles?.phone || profile?.phone}
        existingReview={myReview}
        onReviewSubmitted={() => {
          queryClient.invalidateQueries({ queryKey: ["contractor-profile", id] });
          queryClient.invalidateQueries({ queryKey: ["contractor-reviews"] });
        }}
      />
    </Layout>
  );
};

export default ContractorProfile;
