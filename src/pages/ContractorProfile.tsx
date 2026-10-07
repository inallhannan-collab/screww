import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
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
  TrendingUp, IndianRupee, Mail, ArrowRight, Loader2, AlertTriangle, Calculator, Send, Lock, Edit, AlertCircle, User
} from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import TrustBadge from "@/components/TrustBadge";
import StructuredBriefModal from "@/components/StructuredBriefModal";
import WriteReviewModal from "@/components/WriteReviewModal";
import ContractorEditProfileModal from "@/components/ContractorEditProfileModal";
import ListPagination from "@/components/ListPagination";
import ContractorPostsFeed from "@/components/ContractorPostsFeed";
import { useQueryClient } from "@tanstack/react-query";
import { getDefaultTradeBanner, getDefaultTradeBio, normalizeCategoryToEnum } from "@/lib/tradeBanners";

const REVIEWS_PER_PAGE = 2;

const ContractorProfile = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") || "about";
  const queryClient = useQueryClient();
  const { user, role, loading, openAuthModal } = useAuth();
  const [isRequestingConsultation, setIsRequestingConsultation] = useState(false);
  const [hasRequestedConsultation, setHasRequestedConsultation] = useState(false);
  const [isBriefModalOpen, setIsBriefModalOpen] = useState(false);
  const [isWriteReviewOpen, setIsWriteReviewOpen] = useState(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [reviewsPage, setReviewsPage] = useState(1);
  const [isContractorAccount, setIsContractorAccount] = useState(false);

  const isContractorUser = Boolean(
    role === "contractor" ||
    user?.user_metadata?.role === "contractor" ||
    user?.user_metadata?.account_type === "contractor" ||
    localStorage.getItem("screww_cached_role") === "contractor" ||
    (user?.id && localStorage.getItem(`screww_contractor_profile_${user.id}`)) ||
    localStorage.getItem("screww_contractor_profile")
  );


  useEffect(() => {
    let isMounted = true;
    const checkContractor = async () => {
      if (!user?.id || !isValidUUID(user.id)) return;
      if (isContractorUser) {
        if (isMounted) setIsContractorAccount(true);
        return;
      }
      try {
        const { data } = await supabase
          .from("contractor_profiles")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle();
        if (isMounted && data) {
          setIsContractorAccount(true);
        }
      } catch {
        // ignore
      }
    };
    if (user) {
      checkContractor();
    }
    return () => {
      isMounted = false;
    };
  }, [user, isContractorUser]);

  const cannotReviewAsContractor = isContractorUser || isContractorAccount;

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

        let directProfile: any = null;
        if (data.user_id) {
          try {
            const { data: pRec } = await supabase
              .from("profiles")
              .select("*")
              .eq("id", data.user_id)
              .maybeSingle();
            if (pRec) directProfile = pRec;
          } catch (e) { }
        }

        const profileObj = directProfile || (Array.isArray(data.profiles) ? data.profiles[0] : data.profiles);

        const isOwner = Boolean(
          user && (
            user.id === data.user_id ||
            user.id === data.id ||
            (user.email && profileObj?.email && user.email.toLowerCase() === profileObj.email.toLowerCase()) ||
            (user.phone && profileObj?.phone && user.phone.slice(-10) === profileObj.phone.slice(-10))
          )
        );
        const userMeta = isOwner ? user?.user_metadata : {};

        let localData: any = {};
        if (isOwner) {
          try {
            const b = localStorage.getItem(`screww_contractor_profile_${data.user_id}`);
            if (b) {
              const parsed = JSON.parse(b);
              if (parsed.user_id === data.user_id || parsed.id === data.id) {
                localData = parsed;
              }
            }
          } catch (e) {
            console.warn("Could not read local backup in query:", e);
          }
        }

        const customBanner = (data.banner_url && data.banner_url !== "/contr_1.png" && data.banner_url !== "white")
          ? data.banner_url
          : (typeof data.reference_contacts === "object" && !Array.isArray(data.reference_contacts) && (data.reference_contacts as any)?.banner_url !== "white" ? (data.reference_contacts as any)?.banner_url : undefined)
          || (isOwner && localData.banner_url && localData.banner_url !== "/contr_1.png" && localData.banner_url !== "white" ? localData.banner_url : undefined)
          || (isOwner && userMeta?.banner_url && userMeta?.banner_url !== "/contr_1.png" && userMeta?.banner_url !== "white" ? userMeta.banner_url : undefined);

        const mergedBannerUrl = customBanner || "";

        const mergedBio = (data.bio && data.bio !== "Professional contractor ready for your construction project." && !data.bio.includes("providing high-quality construction services") && !data.bio.includes("Welcome to"))
          ? data.bio
          : (isOwner ? localData.bio || userMeta?.bio : undefined) || "";

        const rawBiz = data.business_name;
        const resolvedName = (rawBiz && rawBiz !== "My Business")
          ? rawBiz
          : (profileObj?.full_name || (isOwner ? userMeta?.full_name || (userMeta?.business_name !== "My Business" ? userMeta?.business_name : null) : null) || "Professional Contractor");

        const refPricingMin = (typeof data.reference_contacts === "object" && !Array.isArray(data.reference_contacts))
          ? (data.reference_contacts as any)?.pricing_min
          : undefined;

        const refPricingMax = (typeof data.reference_contacts === "object" && !Array.isArray(data.reference_contacts))
          ? (data.reference_contacts as any)?.pricing_max
          : undefined;

        const resolvedPricingMin = Number(
          data.pricing_min ||
          refPricingMin ||
          (isOwner ? localData.pricing_min || userMeta?.pricing_min : null) ||
          0
        );

        const resolvedPricingMax = Number(
          data.pricing_max ||
          refPricingMax ||
          (isOwner ? localData.pricing_max || userMeta?.pricing_max : null) ||
          0
        );

        const refSpecialty = (typeof data.reference_contacts === "object" && !Array.isArray(data.reference_contacts))
          ? (data.reference_contacts as any)?.specialty_title
          : null;

        const resolvedCategory = (data.category && data.category !== "general")
          ? data.category
          : (refSpecialty || (isOwner ? (userMeta?.occupation || userMeta?.category) : null) || data.category || "general");

        const refPricingUnit = (typeof data.reference_contacts === "object" && !Array.isArray(data.reference_contacts))
          ? (data.reference_contacts as any)?.pricing_unit
          : undefined;

        const resolvedAvatar =
          profileObj?.avatar_url ||
          (Array.isArray(data.profiles) ? (data.profiles[0] as any)?.avatar_url : (data.profiles as any)?.avatar_url) ||
          (data as any).avatar_url ||
          (typeof data.reference_contacts === "object" ? (data.reference_contacts as any)?.avatar_url : null) ||
          (isOwner ? localData.avatar_url || userMeta?.avatar_url : null);

        const mergedPortfolioImages =
          (Array.isArray(data.portfolio_images) && data.portfolio_images.length > 0)
            ? data.portfolio_images
            : (Array.isArray(data.contractor_portfolio) && data.contractor_portfolio.length > 0)
              ? data.contractor_portfolio.map((p: any) => p.image_url).filter(Boolean)
              : (isOwner && Array.isArray(localData.portfolio_images) && localData.portfolio_images.length > 0)
                ? localData.portfolio_images
                : (isOwner && Array.isArray(userMeta?.portfolio_images))
                  ? userMeta.portfolio_images
                  : [];

        return {
          ...data,
          category: resolvedCategory,
          avatar_url: resolvedAvatar,
          business_name: resolvedName,
          bio: mergedBio,
          banner_url: mergedBannerUrl,
          pricing_min: resolvedPricingMin,
          pricing_max: resolvedPricingMax,
          pricing_unit: refPricingUnit || (data as any).pricing_unit || (isOwner ? localData.pricing_unit || userMeta?.pricing_unit : undefined) || "sq.ft",
          portfolio_images: mergedPortfolioImages,
          projects: projects || []
        };
      }

      // If DB has no record yet, fallback to localStorage backup if this is the logged-in contractor
      const localBackup = user?.id ? localStorage.getItem(`screww_contractor_profile_${user.id}`) : null;
      if (localBackup) {
        try {
          const parsed = JSON.parse(localBackup);
          if (parsed.id === id || parsed.user_id === id || user?.id === id || !id || id === "me") {
            const customBanner = (parsed.banner_url && parsed.banner_url !== "/contr_1.png" && parsed.banner_url !== "white") ? parsed.banner_url : "";
            const parsedBiz = (parsed.business_name && parsed.business_name !== "My Business") ? parsed.business_name : user?.user_metadata?.full_name || "Professional Contractor";
            return {
              id: parsed.id || id,
              user_id: parsed.user_id || user?.id || id,
              business_name: parsedBiz,
              bio: parsed.bio || "",
              category: parsed.category || "general",
              years_experience: parsed.years_experience || 0,
              pricing_min: Number(parsed.pricing_min || 0),
              pricing_max: Number(parsed.pricing_max || 0),
              pricing_unit: parsed.pricing_unit || user?.user_metadata?.pricing_unit || "sq.ft",
              areas_served: parsed.areas_served || [],
              is_verified: parsed.is_verified || false,
              approval_status: parsed.approval_status || "approved",
              trust_score: parsed.trust_score || 85,
              portfolio_images: parsed.portfolio_images || [],
              banner_url: customBanner || "",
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

      // If still no profile found, check if this is the logged-in contractor
      const isOwner = Boolean(
        user && (
          user.id === id ||
          id === "me" ||
          (user.user_metadata?.phone && String(id).replace(/\D/g, "").slice(-10) === user.user_metadata.phone.replace(/\D/g, "").slice(-10)) ||
          user.email === id
        )
      );

      if (isOwner && user) {
        const uMeta = user.user_metadata || {};
        const parsedBiz = uMeta.business_name || uMeta.full_name || "Professional Contractor";
        const customBanner = (uMeta.banner_url && uMeta.banner_url !== "/contr_1.png" && uMeta.banner_url !== "white") ? uMeta.banner_url : "";
        const cat = uMeta.category || "general";
        const bioText = uMeta.bio || "Professional contractor ready for your construction project.";

        // Background auto-healing: Persist to DB so subsequent visits and public visitors can also see it
        try {
          supabase.from("contractor_profiles").upsert({
            user_id: user.id,
            business_name: parsedBiz,
            category: normalizeCategoryToEnum(cat),
            approval_status: "approved",
            onboarding_completed: true,
            bio: bioText,
            years_experience: Number(uMeta.years_experience || 0),
            pricing_min: Number(uMeta.pricing_min || 0),
            pricing_max: Number(uMeta.pricing_max || 0),
            reference_contacts: {
              specialty_title: uMeta.occupation || "Builder",
              pricing_unit: uMeta.pricing_unit || "sq.ft",
              banner_url: customBanner,
            },
            areas_served: uMeta.areas_served || ["Vizag"],
          }, { onConflict: "user_id" }).then(() => { });
        } catch (e) { }

        return {
          id: user.id,
          user_id: user.id,
          business_name: parsedBiz,
          bio: bioText,
          category: cat,
          years_experience: Number(uMeta.years_experience || 0),
          pricing_min: Number(uMeta.pricing_min || 0),
          pricing_max: Number(uMeta.pricing_max || 0),
          pricing_unit: uMeta.pricing_unit || "sq.ft",
          areas_served: uMeta.areas_served || ["Vizag"],
          is_verified: false,
          approval_status: "approved",
          trust_score: 85,
          portfolio_images: uMeta.portfolio_images || [],
          banner_url: customBanner,
          profiles: {
            avatar_url: uMeta.avatar_url || "",
            full_name: parsedBiz,
            phone: uMeta.phone || (user as any).phone || "",
            email: user.email || ""
          },
          contractor_portfolio: (uMeta.portfolio_images || []).map((img: string, i: number) => ({
            id: `local-${i}`,
            image_url: img,
            title: "Portfolio Image",
            description: ""
          })),
          projects: []
        };
      }

      // Check if id corresponds to a profile in profiles table
      if (isUUID) {
        try {
          const { data: profRec } = await supabase
            .from("profiles")
            .select("*")
            .eq("id", id)
            .maybeSingle();

          if (profRec) {
            return {
              id: profRec.id,
              user_id: profRec.id,
              business_name: profRec.full_name || "Professional Contractor",
              bio: "Professional contractor on SCREWW platform.",
              category: "general",
              years_experience: 1,
              pricing_min: 0,
              pricing_max: 0,
              pricing_unit: "sq.ft",
              areas_served: profRec.location ? [profRec.location] : ["Vizag"],
              is_verified: false,
              approval_status: "approved",
              trust_score: 85,
              portfolio_images: [],
              banner_url: "",
              profiles: profRec,
              contractor_portfolio: [],
              projects: []
            };
          }
        } catch (e) { }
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

  const isOwnProfile = useMemo(() => {
    if (!user || !contractor) return false;
    const profileEmail = (contractor.profiles as any)?.email;
    const profilePhone = (contractor.profiles as any)?.phone;
    const userPhone = user.phone || user.user_metadata?.phone || "";

    return Boolean(
      user.id === contractor.user_id ||
      user.id === contractor.id ||
      user.id === id ||
      (user.email && profileEmail && user.email.toLowerCase() === profileEmail.toLowerCase()) ||
      (userPhone && profilePhone && String(userPhone).replace(/\D/g, "").slice(-10) === String(profilePhone).replace(/\D/g, "").slice(-10))
    );
  }, [user, contractor, id]);

  useEffect(() => {
    if (!contractor?.id) return;

    // Do NOT increment profile views when contractor views their own profile
    if (isOwnProfile) return;

    // Persistent unique viewer identification
    let visitorClientId = "";
    try {
      visitorClientId = localStorage.getItem("screww_visitor_client_id") || "";
      if (!visitorClientId) {
        visitorClientId = `client_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        localStorage.setItem("screww_visitor_client_id", visitorClientId);
      }
    } catch {
      visitorClientId = "guest";
    }

    const viewerIdentifier = user?.id ? `user_${user.id}` : `guest_${visitorClientId}`;

    // 1. Check local storage: if this user / device already viewed this profile, do NOT increment
    const viewedKey = `screww_profile_viewed_${contractor.id}_${viewerIdentifier}`;
    if (localStorage.getItem(viewedKey)) return;

    const recordUniqueView = async () => {
      try {
        // 2. Check DB unique viewers array on contractor profile
        const { data: latestCp } = await supabase
          .from("contractor_profiles")
          .select("reference_contacts")
          .eq("id", contractor.id)
          .maybeSingle();

        const refContacts = (typeof latestCp?.reference_contacts === "object" && latestCp?.reference_contacts)
          ? latestCp.reference_contacts
          : (typeof contractor.reference_contacts === "object" && contractor.reference_contacts ? contractor.reference_contacts : {});

        const existingViewers: string[] = Array.isArray(refContacts.unique_viewers)
          ? refContacts.unique_viewers
          : [];

        if (existingViewers.includes(viewerIdentifier)) {
          // Already recorded in database for this contractor
          try { localStorage.setItem(viewedKey, "true"); } catch { }
          return;
        }

        // 3. Also check profile_views table if logged-in user
        if (user?.id) {
          const { data: existingDbView } = await supabase
            .from("profile_views" as any)
            .select("id")
            .eq("target_id", contractor.id)
            .eq("viewer_id", user.id)
            .maybeSingle();

          if ((existingDbView as any)?.id) {
            try { localStorage.setItem(viewedKey, "true"); } catch { }
            return;
          }
        }

        // Mark as viewed locally
        try { localStorage.setItem(viewedKey, "true"); } catch { }

        // Add to unique viewers list
        const updatedViewers = Array.from(new Set([...existingViewers, viewerIdentifier]));
        const newCount = updatedViewers.length;

        const updatedRef = {
          ...refContacts,
          unique_viewers: updatedViewers,
          profile_views: newCount,
        };

        await supabase
          .from("contractor_profiles")
          .update({ reference_contacts: updatedRef })
          .eq("id", contractor.id);

        // Insert record into profile_views table
        try {
          await supabase
            .from("profile_views" as any)
            .insert({
              target_id: contractor.id,
              target_type: "contractor",
              target_user_id: contractor.user_id || null,
              viewer_id: user?.id || null,
              viewer_name: user?.user_metadata?.full_name || "Anonymous Visitor",
              viewer_role: user?.user_metadata?.role || "homeowner",
              viewer_location: user?.user_metadata?.city || ""
            } as any);
        } catch (pvErr) {
          console.warn("Could not insert profile_view record:", pvErr);
        }

        // Update local storage counters
        const idKey = `screww_profile_views_${contractor.id}`;
        const userKey = contractor.user_id ? `screww_profile_views_${contractor.user_id}` : null;
        localStorage.setItem(idKey, String(newCount));
        if (userKey) localStorage.setItem(userKey, String(newCount));
      } catch (e) {
        console.error("Failed to update unique profile view count:", e);
      }
    };

    recordUniqueView();
  }, [contractor?.id, contractor?.user_id, isOwnProfile, user?.id]);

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

    if (cannotReviewAsContractor) {
      toast.error("Contractor accounts cannot request quotes from other contractors. Only homeowners and clients can request quotes.");
      return;
    }

    try {
      if (user?.id && isValidUUID(user.id)) {
        const { data: isContractorDoc } = await supabase
          .from("contractor_profiles")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle();

        if (isContractorDoc) {
          setIsContractorAccount(true);
          toast.error("Contractor accounts cannot request quotes from other contractors. Only homeowners and clients can request quotes.");
          return;
        }
      }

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
      const errMsg = String(err?.message || "").toLowerCase();
      if (
        errMsg.includes("project_requests_homeowner_id_fkey") ||
        errMsg.includes("foreign key constraint")
      ) {
        toast.error("Contractor accounts cannot request quotes from other contractors. Only registered homeowners can create quote requests.");
      } else {
        toast.error(err?.message || "Failed to send request. Please try again.");
      }
    }
  };

  const handleScheduleConsultation = async () => {
    if (!user) {
      toast.error("Please log in to schedule a consultation");
      return;
    }

    if (cannotReviewAsContractor) {
      toast.error("Contractor accounts cannot schedule consultations with other contractors. Only homeowners and clients can schedule consultations.");
      return;
    }

    if (isRequestingConsultation || hasRequestedConsultation) return;
    setIsRequestingConsultation(true);

    try {
      if (user?.id && isValidUUID(user.id)) {
        const { data: isContractorDoc } = await supabase
          .from("contractor_profiles")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle();

        if (isContractorDoc) {
          setIsContractorAccount(true);
          toast.error("Contractor accounts cannot schedule consultations with other contractors. Only homeowners and clients can schedule consultations.");
          setIsRequestingConsultation(false);
          return;
        }
      }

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
      const errMsg = String(err?.message || "").toLowerCase();
      if (
        errMsg.includes("project_requests_homeowner_id_fkey") ||
        errMsg.includes("foreign key constraint")
      ) {
        toast.error("Contractor accounts cannot schedule consultations with other contractors. Only registered homeowners can book consultations.");
      } else {
        toast.error(err?.message || "Failed to schedule consultation. Please try again.");
      }
    } finally {
      setIsRequestingConsultation(false);
    }
  };

  const isVerifiedPro = Boolean(contractor.is_verified) && contractor.approval_status === "approved";


  const handleOpenReviewModal = () => {
    if (!user) {
      openAuthModal({
        title: "Sign In to Write a Review",
        description: "Please sign in or register to share your rating and review for this contractor.",
        initialMode: "login",
        roleHint: "homeowner",
        onSuccess: () => {
          setIsWriteReviewOpen(true);
        },
      });
      return;
    }
    if (isOwnProfile) {
      toast.error("You cannot rate or review your own profile.");
      return;
    }
    if (cannotReviewAsContractor) {
      toast.error("Contractor accounts cannot review other contractors. Only homeowners and clients can leave ratings.");
      return;
    }
    setIsWriteReviewOpen(true);
  };

  const totalReviewPages = Math.max(1, Math.ceil((reviews?.length || 0) / REVIEWS_PER_PAGE));
  const paginatedReviews = (reviews || []).slice(
    (reviewsPage - 1) * REVIEWS_PER_PAGE,
    reviewsPage * REVIEWS_PER_PAGE
  );

  // If contractor does not set any banner, keep clean white banner as default
  const bannerCandidate = (contractor as any).banner_url || (contractor as any).cover_image;
  const isWhiteBanner = !bannerCandidate || bannerCandidate === "/contr_1.png" || bannerCandidate === "true" || bannerCandidate === "white" || bannerCandidate === "";
  const profileBanner = (!isWhiteBanner && typeof bannerCandidate === "string") ? bannerCandidate : "";

  const pricingMetric = (typeof (contractor as any).reference_contacts === "object" && !Array.isArray((contractor as any).reference_contacts))
    ? (contractor as any).reference_contacts?.pricing_unit
    : (contractor as any).pricing_unit || "sq.ft";

  const refPricingRates = (typeof (contractor as any).reference_contacts === "object" && !Array.isArray((contractor as any).reference_contacts))
    ? (contractor as any).reference_contacts?.pricing_rates
    : undefined;

  const allPricingRates: Array<{ id?: string; title?: string; min: number | string; max?: number | string; unit: string }> = (() => {
    if (Array.isArray(refPricingRates) && refPricingRates.length > 0) {
      return refPricingRates;
    }
    if (Number(contractor.pricing_min) > 0) {
      return [
        {
          id: "primary",
          title: "Base Estimate",
          min: contractor.pricing_min,
          max: contractor.pricing_max,
          unit: pricingMetric
        }
      ];
    }
    return [];
  })();

  const catLower = (contractor.category || (contractor as any).trade || "").toLowerCase();
  const isInteriorProfile = catLower.includes("interior");
  const isArchitectProfile = catLower.includes("architect") || catLower.includes("planner");
  const portfolioImages = contractor.portfolio_images || [];

  const localContractorAvatar = (() => {
    if (!isOwnProfile || !user?.id) return null;
    try {
      const stored = localStorage.getItem(`screww_contractor_profile_${user.id}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        return parsed.avatar_url;
      }
    } catch {
      return null;
    }
    return null;
  })();

  const rawAvatar = (contractor as any).avatar_url ||
    (Array.isArray(contractor.profiles) ? (contractor.profiles[0] as any)?.avatar_url : (contractor.profiles as any)?.avatar_url) ||
    (typeof contractor.reference_contacts === "object" ? (contractor.reference_contacts as any)?.avatar_url : null) ||
    profile?.avatar_url ||
    (isOwnProfile ? (user?.user_metadata?.avatar_url || localContractorAvatar) : null);
  const contractorAvatarUrl = (rawAvatar && rawAvatar !== "/placeholder.svg" && !rawAvatar.includes("placeholder")) ? rawAvatar : null;

  const refSpecialty = (typeof (contractor as any).reference_contacts === "object" && !Array.isArray((contractor as any).reference_contacts))
    ? (contractor as any).reference_contacts?.specialty_title
    : null;
  const userOccupation = isOwnProfile ? (user?.user_metadata?.occupation || user?.user_metadata?.category) : null;
  const resolvedCategoryName = refSpecialty || (contractor.category && contractor.category.toLowerCase() !== "general"
    ? contractor.category.replace(/_/g, " ")
    : (userOccupation || "General Contractor"));

  const displayCategory = isInteriorProfile
    ? "Interior Designer & Studio"
    : isArchitectProfile
      ? "Architect & Project Planner"
      : resolvedCategoryName;

  return (
    <Layout>
      {/* Hero Section with Contractor Banner or clean white */}
      <section
        className={`relative pt-10 pb-20 md:pt-14 md:pb-24 overflow-hidden ${isWhiteBanner ? "bg-white text-gray-900 border-b border-gray-200" : "text-white bg-cover bg-center bg-no-repeat"
          }`}
        style={!isWhiteBanner ? {
          backgroundImage: `url('${profileBanner}')`,
        } : undefined}
      >
        <div className="container relative z-10">
          <Button
            variant="ghost"
            className={`mb-6 -ml-2 text-xs font-bold rounded-lg px-3 py-1.5 ${isWhiteBanner
              ? "text-gray-800 bg-gray-100 hover:bg-gray-200 border border-gray-200 shadow-2xs"
              : "text-white bg-black/40 hover:bg-black/60 backdrop-blur-xs drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]"
              }`}
            onClick={() => {
              if (isInteriorProfile) navigate("/contractors?trade=Interior+Designer");
              else if (isArchitectProfile) navigate("/contractors?trade=Planner");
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
              className="relative shrink-0 flex flex-col items-center"
            >
              <div className="relative">
                {contractorAvatarUrl ? (
                  <img
                    src={contractorAvatarUrl}
                    alt={contractor.business_name}
                    className={`w-28 h-28 md:w-36 md:h-36 rounded-2xl object-cover bg-white ${isWhiteBanner ? "border-2 border-gray-200 shadow-lg" : "border-4 border-white/20 shadow-2xl"
                      }`}
                    onError={(e) => {
                      (e.currentTarget as HTMLElement).style.display = 'none';
                      const fallback = e.currentTarget.parentElement?.querySelector('.avatar-fallback') as HTMLElement;
                      if (fallback) fallback.style.display = 'flex';
                    }}
                  />
                ) : null}
                <div className={`avatar-fallback w-28 h-28 md:w-36 md:h-36 rounded-2xl ${isWhiteBanner ? "border-2 border-gray-200 bg-gray-100 text-gray-800 shadow-lg" : "border-4 border-white/20 bg-slate-900 text-white shadow-2xl"
                  } items-center justify-center font-black text-4xl md:text-5xl uppercase font-display select-none ${contractorAvatarUrl ? 'hidden' : 'flex'}`}>
                  {(contractor.business_name || (contractor.profiles as any)?.full_name || "C").charAt(0).toUpperCase()}
                </div>
                {isVerifiedPro && (
                  <div
                    className="absolute -bottom-2 -right-2 p-1.5 rounded-xl shadow-lg border border-white/20 bg-black text-white"
                    title="Verified Professional"
                  >
                    <CheckCircle className="h-4 w-4 fill-black text-white" />
                  </div>
                )}
              </div>
            </motion.div>

            <div className="flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <Badge className={isWhiteBanner ? "bg-gray-100 text-gray-800 border-gray-300 uppercase font-black tracking-wider text-xs" : "bg-white/20 hover:bg-white/30 text-white backdrop-blur-md border-white/20 uppercase font-black tracking-wider text-xs"}>
                  {displayCategory}
                </Badge>
                {isVerifiedPro ? (
                  <Badge className="bg-black text-white border-black font-extrabold text-xs flex items-center gap-1.5 shadow-sm">
                    <CheckCircle className="h-3.5 w-3.5 fill-black text-white" /> VERIFIED PROFESSIONAL
                  </Badge>
                ) : isOwnProfile ? (
                  <Badge className={isWhiteBanner ? "bg-amber-50 text-amber-800 border-amber-300 font-bold text-xs flex items-center gap-1.5 shadow-xs" : "bg-amber-500/25 text-amber-200 border-amber-400/60 font-bold text-xs flex items-center gap-1.5 shadow-sm backdrop-blur-md"}>
                    <Clock className={`h-3.5 w-3.5 ${isWhiteBanner ? 'text-amber-600' : 'text-amber-300'} animate-pulse`} /> Verification Pending Admin Review
                  </Badge>
                ) : null}
                {isOwnProfile && (
                  <Button
                    size="sm"
                    variant="outline"
                    className={`h-7 text-xs font-bold ml-auto ${isWhiteBanner ? "bg-gray-100 hover:bg-gray-200 border-gray-300 text-gray-800" : "bg-white/10 hover:bg-white/20 border-white/30 text-white"
                      }`}
                    onClick={() => setIsEditProfileOpen(true)}
                  >
                    <User className="w-3.5 h-3.5 mr-1.5" /> Edit Profile
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className={`text-3xl md:text-5xl font-black font-display tracking-tight ${isWhiteBanner ? "text-gray-900" : "text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]"
                  }`}>
                  {contractor.business_name}
                </h1>
                {isVerifiedPro && (
                  <span className="inline-flex items-center justify-center shrink-0" title="Verified Professional">
                    <CheckCircle className="h-6 w-6 md:h-7 md:w-7 fill-black text-white drop-shadow-sm" />
                  </span>
                )}
              </div>

              <div className={`flex flex-wrap items-center gap-y-2 gap-x-6 text-sm font-semibold ${isWhiteBanner ? "text-gray-700" : "text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
                }`}>
                <div className="flex items-center gap-1.5">
                  <Star className={`h-4 w-4 fill-black ${isWhiteBanner ? 'text-black' : 'text-white'}`} />
                  <span className={`${isWhiteBanner ? 'text-gray-900' : 'text-white'} font-black text-base`}>{averageRating ? averageRating.toFixed(1) : "New"}</span>
                  <span className={`${isWhiteBanner ? 'text-gray-500' : 'text-white/80'} font-normal`}>({reviews?.length || 0} reviews)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className={`h-4 w-4 ${isWhiteBanner ? 'text-gray-500' : 'text-white'}`} />
                  <span>{contractor.years_experience} Years In Business</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin className={`h-4 w-4 ${isWhiteBanner ? 'text-gray-500' : 'text-white'}`} />
                  <span>{contractor.areas_served?.[0] || "Available for Projects"}</span>
                </div>
                {allPricingRates.length > 0 ? (
                  <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${isWhiteBanner ? "bg-gray-100 border-gray-200 text-gray-800" : "bg-black/30 backdrop-blur-xs border-white/20 text-white"
                    }`}>
                    <IndianRupee className={`h-4 w-4 ${isWhiteBanner ? 'text-emerald-600' : 'text-emerald-400'}`} />
                    <span>
                      ₹{Number(allPricingRates[0].min || contractor.pricing_min).toLocaleString()}
                      {allPricingRates[0].max && Number(allPricingRates[0].max) > Number(allPricingRates[0].min) ? ` - ₹${Number(allPricingRates[0].max).toLocaleString()}` : ""}
                      <span className={`${isWhiteBanner ? 'text-gray-500' : 'text-white/80'} font-normal`}> / {allPricingRates[0].unit || pricingMetric}</span>
                    </span>
                    {allPricingRates.length > 1 && (
                      <span className={`ml-1 text-[10px] px-1.5 py-0.5 rounded-full font-bold border ${isWhiteBanner ? "bg-emerald-100 text-emerald-800 border-emerald-300" : "bg-emerald-500/30 text-emerald-200 border-emerald-400/40"
                        }`}>
                        +{allPricingRates.length - 1} more
                      </span>
                    )}
                  </div>
                ) : (
                  <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium text-xs ${isWhiteBanner ? "bg-gray-100 border-gray-200 text-gray-700" : "bg-black/30 backdrop-blur-xs border-white/20 text-white/90"
                    }`}>
                    <span>Contact for Custom Quote</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <div className="container -mt-8 relative z-20 pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Main Info Columns */}
          <div className="lg:col-span-8 space-y-8">
            <Card className="border border-border/60 shadow-lg rounded-2xl overflow-hidden bg-card">
              <Tabs defaultValue={(initialTab === "portfolio" || initialTab === "media") ? "posts" : (initialTab || "about")} className="w-full">
                <div className="border-b border-border/60 px-6 pt-3 bg-muted/30">
                  <TabsList className="bg-transparent border-0 gap-6 p-0 h-auto">
                    <TabsTrigger
                      value="about"
                      className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground font-bold px-2 py-3"
                    >
                      {isInteriorProfile ? "About & Design Rates" : isArchitectProfile ? "About & Planning Rates" : "About & Pricing"}
                    </TabsTrigger>
                    <TabsTrigger
                      value="posts"
                      className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground font-bold px-2 py-3"
                    >
                      Media & Posts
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
                      {contractor.bio || "No professional bio added yet."}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-secondary/30 p-6 rounded-2xl border border-border/50">
                      <h4 className="font-bold text-foreground mb-3 flex items-center justify-between">
                        <span className="flex items-center gap-2">
                          <IndianRupee className="h-4 w-4 text-accent" /> Pricing & Metric Estimates
                        </span>
                        {allPricingRates.length > 1 && (
                          <span className="text-[10px] font-bold bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                            {allPricingRates.length} Metrics Configured
                          </span>
                        )}
                      </h4>
                      {allPricingRates.length > 0 ? (
                        <div className="space-y-2.5">
                          {allPricingRates.map((rate, rIdx) => (
                            <div key={rate.id || rIdx} className="bg-background/80 p-3 rounded-xl border border-border/60 flex items-center justify-between gap-3 shadow-2xs">
                              <div className="space-y-0.5">
                                <p className="text-xs font-bold text-foreground">
                                  {rate.title || (rIdx === 0 ? "Standard Base Rate" : `Service Rate #${rIdx + 1}`)}
                                </p>
                                <p className="text-[11px] text-muted-foreground font-medium">
                                  Chargeable per <span className="font-bold text-foreground">{rate.unit}</span>
                                </p>
                              </div>
                              <div className="text-right">
                                <span className="text-base font-extrabold text-primary">
                                  ₹{Number(rate.min).toLocaleString()}
                                  {rate.max && Number(rate.max) > Number(rate.min) ? ` - ₹${Number(rate.max).toLocaleString()}` : ""}
                                </span>
                                <span className="text-[10px] text-muted-foreground block font-medium">/ {rate.unit}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-base font-bold text-foreground">Contact for Custom Quote</span>
                      )}
                      <p className="text-xs text-muted-foreground mt-3 font-medium">
                        Rates vary depending on project materials, specifications, and scope of work.
                      </p>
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

                <TabsContent value="posts" className="p-6 sm:p-8 mt-0">
                  <ContractorPostsFeed
                    contractorId={contractor.id}
                    contractorName={contractor.business_name}
                    contractorAvatar={contractorAvatarUrl}
                    trade={displayCategory}
                    isVerified={isVerifiedPro}
                    isOwnProfile={isOwnProfile}
                    portfolioImages={portfolioImages}
                    initialBio={contractor.bio}
                    currentUserName={user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Client"}
                    currentUserAvatar={user?.user_metadata?.avatar_url}
                  />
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
                      cannotReviewAsContractor ? (
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold">
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          <span>Contractors cannot review other contractors</span>
                        </div>
                      ) : (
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
                      )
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
                                className={`p-6 rounded-2xl border transition-all ${isMyThisReview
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
                          cannotReviewAsContractor ? (
                            <p className="text-xs text-destructive font-medium flex items-center justify-center gap-1.5">
                              <AlertCircle className="h-4 w-4 shrink-0" /> Contractors cannot review other contractors
                            </p>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={handleOpenReviewModal}
                              className="font-semibold text-xs"
                            >
                              <Star className="h-3.5 w-3.5 mr-1.5 text-accent" /> Be the first to leave a review
                            </Button>
                          )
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
            <Card className="border-none shadow-xl shadow-black/5 overflow-hidden sticky top-20">
              <div className="bg-primary/5 p-6 border-b text-center">
                <h3 className="font-display font-bold text-xl">Contact Information</h3>
              </div>
              <CardContent className="p-6 space-y-6">
                <div className="space-y-4">
                  {allPricingRates.length > 0 ? (
                    <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 space-y-2.5">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-lg bg-emerald-600 text-white shadow-sm shrink-0">
                          <IndianRupee className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-xs text-emerald-800 dark:text-emerald-300 font-semibold uppercase tracking-wider">Pricing Estimates</p>
                          <p className="text-[11px] text-muted-foreground">{allPricingRates.length} {allPricingRates.length === 1 ? "metric" : "metrics"} configured</p>
                        </div>
                      </div>
                      <div className="space-y-1.5 pt-1.5 border-t border-emerald-500/20">
                        {allPricingRates.map((rate, idx) => (
                          <div key={rate.id || idx} className="flex items-center justify-between text-xs py-1 border-b border-emerald-500/10 last:border-0">
                            <span className="text-foreground/80 font-medium truncate max-w-[130px]" title={rate.title || `Rate #${idx + 1}`}>
                              {rate.title || (idx === 0 ? "Base Rate" : `Rate #${idx + 1}`)}:
                            </span>
                            <span className="font-extrabold text-foreground text-xs">
                              ₹{Number(rate.min).toLocaleString()}
                              {rate.max && Number(rate.max) > Number(rate.min) ? ` - ₹${Number(rate.max).toLocaleString()}` : ""}
                              <span className="text-[10px] text-muted-foreground font-normal ml-0.5">/ {rate.unit}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/40 border border-border/50 group">
                      <div className="p-3 rounded-lg bg-white shadow-sm text-gray-700 group-hover:scale-110 transition-transform">
                        <IndianRupee className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Pricing</p>
                        <p className="font-extrabold text-foreground text-sm">
                          Contact for Custom Quote
                        </p>
                      </div>
                    </div>
                  )}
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
                            onClick={() =>
                              openAuthModal({
                                title: "Sign In to View Contact Details",
                                description: "Sign in or register to view verified contractor phone numbers and contact details.",
                                initialMode: "login",
                                roleHint: "homeowner",
                              })
                            }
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
                  ) : cannotReviewAsContractor ? (
                    <div className="space-y-3">
                      <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-center space-y-2">
                        <AlertCircle className="h-6 w-6 text-red-600 dark:text-red-400 mx-auto" />
                        <div>
                          <p className="text-xs font-bold text-red-900 dark:text-red-200">
                            Contractor Account Restricted
                          </p>
                          <p className="text-[11px] text-red-700 dark:text-red-300 mt-0.5 leading-relaxed">
                            You cannot schedule consultations or request quotes from other contractors. Consultations are available exclusively to homeowners and clients.
                          </p>
                        </div>
                      </div>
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

      <ContractorEditProfileModal
        isOpen={isEditProfileOpen}
        onClose={() => setIsEditProfileOpen(false)}
        onProfileUpdated={() => {
          queryClient.invalidateQueries({ queryKey: ["contractor-profile", id] });
          queryClient.invalidateQueries({ queryKey: ["contractor-profile"] });
          queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
          queryClient.invalidateQueries({ queryKey: ["featured-contractors"] });
        }}
      />
    </Layout>
  );
};

export default ContractorProfile;
