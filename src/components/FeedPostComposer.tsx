import React, { useState, useEffect, useRef } from "react";
import {
  Image as ImageIcon,
  Film,
  ArrowLeftRight,
  Send,
  X,
  CheckCircle,
  Loader2,
  Plus,
  MapPin,
  Tag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toSentenceCase, autoCapitalizeFirstLetter } from "@/lib/textFormatters";
import { createNotification } from "@/services/notificationService";
import { isGenericContractorName, sanitizeContractorName } from "@/lib/contractorUtils";
import { getNowIST } from "@/lib/timeUtils";
import { compressImage } from "@/lib/utils";

export interface FeedPostComposerProps {
  onPostCreated?: () => void;
}

const TRADE_CATEGORIES = [
  { value: "builder", label: "Builder / Construction Firm" },
  { value: "interior_designer", label: "Interior Designer" },
  { value: "carpenter", label: "Carpenter / Woodwork" },
  { value: "electrician", label: "Electrician" },
  { value: "plumber", label: "Plumber" },
  { value: "mason", label: "Mason / Civil Work" },
  { value: "painter", label: "Painter" },
  { value: "tiler", label: "Tiler & Flooring" },
  { value: "architect", label: "Architect / Planner" },
  { value: "general", label: "General Contractor" },
];

export const FeedPostComposer: React.FC<FeedPostComposerProps> = ({ onPostCreated }) => {
  const { user, role, openAuthModal } = useAuth();

  const [contractorProfile, setContractorProfile] = useState<{
    id: string;
    userId: string;
    businessName: string;
    trade: string;
    avatarUrl: string;
    city: string;
    isVerified: boolean;
  } | null>(null);

  const [isContractorUser, setIsContractorUser] = useState(false);
  const [isOpenModal, setIsOpenModal] = useState(false);
  const [content, setContent] = useState("");
  const [pendingMedia, setPendingMedia] = useState<Array<{ type: "image" | "video" | "before_after"; url: string; name?: string }>>([]);
  const [isBeforeAfterMode, setIsBeforeAfterMode] = useState(false);
  const [beforeImage, setBeforeImage] = useState<string | null>(null);
  const [afterImage, setAfterImage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const contractorTradeRaw = contractorProfile?.trade || "general";
  const contractorTradeLabel =
    TRADE_CATEGORIES.find((t) => t.value === contractorTradeRaw)?.label ||
    (contractorTradeRaw.charAt(0).toUpperCase() + contractorTradeRaw.slice(1));

  // Hidden file inputs
  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const beforeInputRef = useRef<HTMLInputElement>(null);
  const afterInputRef = useRef<HTMLInputElement>(null);

  // Detect and fetch contractor profile
  useEffect(() => {
    let isMounted = true;

    const detectContractor = async () => {
      if (!user) {
        setIsContractorUser(false);
        setContractorProfile(null);
        return;
      }

      // Check role hints
      const cachedRole = localStorage.getItem("screww_cached_role");
      const userMetaRole = user.user_metadata?.role;
      const isRoleContractor = role === "contractor" || userMetaRole === "contractor" || cachedRole === "contractor";

      // 1. Try local backup
      let localProf: any = null;
      try {
        const raw =
          localStorage.getItem(`screww_contractor_profile_${user.id}`) ||
          localStorage.getItem("screww_contractor_profile");
        if (raw) localProf = JSON.parse(raw);
      } catch {}

      // 2. Fetch from Supabase contractor_profiles
      let dbProf: any = null;
      try {
        const { data } = await supabase
          .from("contractor_profiles")
          .select("id, user_id, business_name, category, city, banner_url, reference_contacts, is_verified, approval_status, profiles(full_name, avatar_url)")
          .eq("user_id", user.id)
          .maybeSingle();

        if (data) dbProf = data;
      } catch (err) {
        console.warn("Could not query contractor profile:", err);
      }

      // 3. Also query profiles table for avatar & full_name
      let userProfile: any = null;
      try {
        const { data } = await supabase
          .from("profiles")
          .select("full_name, avatar_url")
          .eq("id", user.id)
          .maybeSingle();
        if (data) userProfile = data;
      } catch {}

      const activeProf = dbProf || localProf;
      const isContractor = Boolean(isRoleContractor || activeProf);

      // Extract real contractor avatar (never use placeholder or default stock photo)
      const rawAvatar =
        (typeof dbProf?.reference_contacts === "object" ? (dbProf.reference_contacts as any)?.avatar_url : null) ||
        localProf?.avatar_url ||
        (Array.isArray(dbProf?.profiles) ? dbProf.profiles[0]?.avatar_url : (dbProf?.profiles as any)?.avatar_url) ||
        userProfile?.avatar_url ||
        user.user_metadata?.avatar_url ||
        "";

      const validAvatar =
        rawAvatar &&
        !rawAvatar.includes("placeholder") &&
        rawAvatar !== "/contr_1.png" &&
        rawAvatar !== "/contr_1.webp" &&
        !rawAvatar.includes("hero-clean-bg") &&
        !rawAvatar.includes("/posts/") &&
        !rawAvatar.includes("/portfolio/")
          ? rawAvatar
          : "";

      // Extract real particular contractor profile/business name
      const resolvedName = sanitizeContractorName([
        userProfile?.full_name,
        dbProf?.business_name,
        localProf?.business_name,
        user.user_metadata?.full_name,
        user.user_metadata?.business_name,
        localProf?.full_name,
        user.email ? user.email.split("@")[0] : null,
      ], "Contractor");

      if (isMounted) {
        if (isContractor) {
          setIsContractorUser(true);
          const profData = {
            id: activeProf?.id || user.id,
            userId: user.id,
            businessName: resolvedName,
            trade: activeProf?.category || "general",
            avatarUrl: validAvatar,
            city: activeProf?.city || "India",
            isVerified: Boolean(activeProf?.is_verified) && activeProf?.approval_status === "approved",
          };
          setContractorProfile(profData);
        } else {
          setIsContractorUser(false);
          setContractorProfile(null);
        }
      }
    };

    detectContractor();
  }, [user, role]);

  const handleOpenComposer = (mode?: "photo" | "video" | "before_after") => {
    if (!user) {
      openAuthModal({
        roleHint: "contractor",
        title: "Contractor Sign In",
        description: "Sign in or register as a contractor to publish project updates to the live Screww Feed.",
      });
      return;
    }

    if (!isContractorUser && role === "homeowner") {
      toast.info("You are currently signed in as a homeowner. Post projects on the Job Board, or switch to a contractor account to publish work showcases.");
      return;
    }

    setIsOpenModal(true);

    if (mode === "photo") {
      setTimeout(() => photoInputRef.current?.click(), 200);
    } else if (mode === "video") {
      setTimeout(() => videoInputRef.current?.click(), 200);
    } else if (mode === "before_after") {
      setIsBeforeAfterMode(true);
    }
  };

  // Upload file helper: uploads to Supabase storage with compressed safe fallback
  const uploadFile = async (file: File): Promise<string> => {
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const contractorKey = contractorProfile?.id || user?.id || "contractor";
      const path = `posts/${contractorKey}/${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
      const { data, error } = await supabase.storage.from("contractor-uploads").upload(path, file, { upsert: true });

      if (!error && data?.path) {
        const { data: urlData } = supabase.storage.from("contractor-uploads").getPublicUrl(data.path);
        if (urlData?.publicUrl) return urlData.publicUrl;
      }
    } catch (err) {
      console.warn("Storage upload failed, falling back to safe compressed data URL:", err);
    }

    // 2. Prevent LocalStorage 5MB Quota Crash: heavily micro-compress fallback data URL if cloud storage failed
    if (file.type.startsWith("image/")) {
      try {
        const compressed = await compressImage(file, 640, 480, 0.6);
        if (compressed) return compressed;
      } catch {}
    }

    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve((e.target?.result as string) || "");
      reader.readAsDataURL(file);
    });
  };

  const onPhotosSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    toast.loading("Uploading photos...", { id: "media-upload" });
    try {
      const uploaded: Array<{ type: "image"; url: string; name: string }> = [];
      for (const f of files) {
        const url = await uploadFile(f);
        uploaded.push({ type: "image", url, name: f.name });
      }
      setPendingMedia((prev) => [...prev, ...uploaded]);
      toast.success(`${files.length} photo${files.length > 1 ? "s" : ""} attached!`, { id: "media-upload" });
    } catch {
      toast.error("Failed to upload photos.", { id: "media-upload" });
    }
    e.target.value = "";
  };

  const onVideoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 100 * 1024 * 1024) {
      toast.error("Video file size must be under 100MB.");
      return;
    }

    toast.loading("Uploading project video...", { id: "video-upload" });
    try {
      const url = await uploadFile(file);
      setPendingMedia((prev) => [...prev, { type: "video", url, name: file.name }]);
      toast.success("Video attached successfully!", { id: "video-upload" });
    } catch {
      toast.error("Failed to upload video.", { id: "video-upload" });
    }
    e.target.value = "";
  };

  const onBeforeSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await uploadFile(file);
    setBeforeImage(url);
    e.target.value = "";
  };

  const onAfterSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await uploadFile(file);
    setAfterImage(url);
    e.target.value = "";
  };

  const removeMedia = (index: number) => {
    setPendingMedia((prev) => prev.filter((_, i) => i !== index));
  };

  const handlePublishPost = async () => {
    const trimmed = toSentenceCase(content.trim());

    // Before and after check
    const mediaToSave: Array<{ type: "image" | "video"; url: string; beforeUrl?: string; afterUrl?: string }> = [];

    if (isBeforeAfterMode) {
      if (!beforeImage || !afterImage) {
        toast.error("Please attach both Before and After photos for comparison.");
        return;
      }
      mediaToSave.push({
        type: "image",
        url: afterImage,
        beforeUrl: beforeImage,
        afterUrl: afterImage,
      });
    }

    for (const m of pendingMedia) {
      mediaToSave.push({
        type: m.type === "video" ? "video" : "image",
        url: m.url,
      });
    }

    if (!trimmed && mediaToSave.length === 0) {
      toast.error("Please add a caption or attach media to share your project update.");
      return;
    }

    const localProfRaw = user?.id ? localStorage.getItem(`screww_contractor_profile_${user.id}`) : localStorage.getItem("screww_contractor_profile");
    let resolvedLocalId: string | null = null;
    if (localProfRaw) {
      try {
        const p = JSON.parse(localProfRaw);
        resolvedLocalId = p.id || p.user_id;
      } catch {}
    }
    const contractorId = contractorProfile?.id || resolvedLocalId || user?.id || "contractor";
    const contractorName = contractorProfile?.businessName || "Professional";
    const contractorAvatar = contractorProfile?.avatarUrl || "";
    const isVerified = Boolean(contractorProfile?.isVerified);
    // Store the raw category value (e.g. "builder"), NOT the display label.
    // Feed.tsx's resolveContractorTrade() will always normalize it to the current label
    // from the contractor's live profile, preventing different posts showing different trades.
    const tradeCategory = contractorProfile?.trade || "general";

    setIsSubmitting(true);
    try {
      const newPostId = `post_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      const newPost = {
        id: newPostId,
        contractorId,
        contractorUserId: user?.id,
        contractorName,
        contractorAvatar,
        trade: tradeCategory,
        isVerified,
        content: trimmed,
        media: mediaToSave,
        createdAt: getNowIST(),
        likesCount: 0,
        likedByMe: false,
        comments: [],
        sharesCount: 0,
      };

      // 1. Fetch existing posts for this contractor from Supabase
      let existingPosts: any[] = [];
      try {
        const { data } = await supabase
          .from("contractor_profiles")
          .select("reference_contacts")
          .eq("id", contractorId)
          .maybeSingle();

        if (data?.reference_contacts && typeof data.reference_contacts === "object") {
          const refs = data.reference_contacts as any;
          if (Array.isArray(refs.social_posts)) {
            existingPosts = refs.social_posts;
          }
        }
      } catch (e) {
        console.warn("Could not fetch remote posts:", e);
      }

      // If contractorId differs from user_id, also check by user_id
      if (existingPosts.length === 0 && user?.id) {
        try {
          const { data } = await supabase
            .from("contractor_profiles")
            .select("reference_contacts")
            .eq("user_id", user.id)
            .maybeSingle();

          if (data?.reference_contacts && typeof data.reference_contacts === "object") {
            const refs = data.reference_contacts as any;
            if (Array.isArray(refs.social_posts)) {
              existingPosts = refs.social_posts;
            }
          }
        } catch {}
      }

      const updatedPosts = [newPost, ...existingPosts];

      // 2. Persist to Supabase contractor_profiles reference_contacts
      try {
        const { data: currentDoc } = await supabase
          .from("contractor_profiles")
          .select("id, user_id, reference_contacts")
          .eq("id", contractorId)
          .maybeSingle();

        const currentRef = (currentDoc?.reference_contacts && typeof currentDoc.reference_contacts === "object")
          ? currentDoc.reference_contacts
          : {};

        const newRef = {
          ...(currentRef as any),
          social_posts: updatedPosts as any,
        };

        const targetUserId = currentDoc?.user_id || user?.id;
        let saved = false;
        if (targetUserId) {
          try {
            const { error: rpcErr } = await (supabase.rpc as any)("save_contractor_profile_direct", {
              p_user_id: targetUserId,
              p_reference_contacts: newRef,
            });
            if (!rpcErr) saved = true;
          } catch (rpcErr) {
            console.warn("RPC direct save failed, falling back to update:", rpcErr);
          }
        }

        if (!saved) {
          await supabase
            .from("contractor_profiles")
            .update({
              reference_contacts: newRef as any,
            })
            .eq("id", contractorId);
        }
      } catch (syncErr) {
        console.warn("Could not sync post to cloud database:", syncErr);
      }

      // 3. Persist to localStorage for instantaneous local sync across tabs
      const localKey1 = `screww_contractor_posts_${contractorId}`;
      const localKey2 = user?.id ? `screww_contractor_posts_${user.id}` : null;
      localStorage.setItem(localKey1, JSON.stringify(updatedPosts));
      if (localKey2) localStorage.setItem(localKey2, JSON.stringify(updatedPosts));

      // 4. Dispatch events to notify Feed page and triggers re-ranking
      window.dispatchEvent(new Event("screww_contractor_posts_updated"));
      window.dispatchEvent(new Event("storage"));

      // Notify contractor that post is published (no AI symbol)
      const recipientUserId = user?.id || contractorProfile?.userId || contractorProfile?.id || contractorId;
      if (recipientUserId) {
        createNotification({
          userId: recipientUserId,
          type: "post_created",
          title: "Post Published",
          message: "Your project update has been successfully published to the Screww Feed.",
          link: "/feed",
          data: {
            postId: newPostId,
            contractorId,
            contractorUserId: user?.id,
          },
        }).catch((e) => console.warn("Failed to create post notification:", e));
      }

      toast.success("Post published live to the Screww Feed!");

      // Reset form
      setContent("");
      setPendingMedia([]);
      setBeforeImage(null);
      setAfterImage(null);
      setIsBeforeAfterMode(false);
      setIsOpenModal(false);

      if (onPostCreated) {
        onPostCreated();
      }
    } catch (err: any) {
      console.error("Failed to publish post:", err);
      toast.error(err?.message || "Failed to publish post. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Homeowners and non-contractors cannot post anything; they can only view posts
  if (!user || role !== "contractor" || !isContractorUser) {
    return null;
  }

  return (
    <>
      {/* ── LinkedIn-Style In-Feed Composer Card ── */}
      <section
        aria-label="Create a post"
        className="bg-white rounded-2xl border border-gray-200/90 shadow-xs p-4 sm:p-5 mb-6 transition-all hover:border-gray-300"
      >
        {/* Top input pill with contractor avatar */}
        <div className="flex items-center gap-3">
          {contractorProfile?.avatarUrl ? (
            <img
              src={contractorProfile.avatarUrl}
              alt={contractorProfile.businessName}
              className="h-11 w-11 rounded-full object-cover border border-gray-200 shrink-0"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
          ) : (
            <div className="h-11 w-11 rounded-full bg-neutral-950 text-white flex items-center justify-center font-bold text-sm shrink-0 border border-neutral-800 shadow-2xs">
              {(contractorProfile?.businessName || "C").charAt(0).toUpperCase()}
            </div>
          )}

          <button
            type="button"
            onClick={() => handleOpenComposer()}
            className="flex-1 bg-gray-50 hover:bg-gray-100/90 border border-gray-200/90 rounded-full py-2.5 px-4 text-xs sm:text-sm text-gray-500 font-medium text-left transition-all hover:border-gray-300 flex items-center justify-between cursor-pointer"
          >
            <span>Start a post, share site progress or completed work...</span>
            <Plus className="h-4 w-4 text-gray-400 shrink-0 hidden sm:block" />
          </button>
        </div>

        {/* Bottom action buttons: Photo, Video, Project Showcase */}
        <div className="mt-3.5 pt-3 border-t border-gray-100 flex items-center justify-between flex-wrap gap-1 sm:gap-2">
          {/* Photo Button */}
          <button
            type="button"
            onClick={() => handleOpenComposer("photo")}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-600 hover:text-gray-950 hover:bg-gray-100/80 transition-colors"
          >
            <ImageIcon className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>Photo</span>
          </button>

          {/* Video Button */}
          <button
            type="button"
            onClick={() => handleOpenComposer("video")}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-600 hover:text-gray-950 hover:bg-gray-100/80 transition-colors"
          >
            <Film className="h-4 w-4 text-blue-600 shrink-0" />
            <span>Video</span>
          </button>

          {/* Transformation / Before & After Button */}
          <button
            type="button"
            onClick={() => handleOpenComposer("before_after")}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-600 hover:text-gray-950 hover:bg-gray-100/80 transition-colors"
          >
            <ArrowLeftRight className="h-4 w-4 text-amber-600 shrink-0" />
            <span>Before & After</span>
          </button>

          {/* Trade / Category Filter Indicator */}
          <button
            type="button"
            onClick={() => handleOpenComposer()}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-600 hover:text-gray-950 hover:bg-gray-100/80 transition-colors hidden sm:inline-flex"
          >
            <Tag className="h-4 w-4 text-purple-600 shrink-0" />
            <span>Showcase Work</span>
          </button>
        </div>
      </section>

      {/* ── LinkedIn-Style Create Post Modal ── */}
      <Dialog open={isOpenModal} onOpenChange={setIsOpenModal}>
        <DialogContent className="max-w-xl p-0 overflow-hidden bg-white sm:rounded-2xl border border-gray-200">
          <DialogHeader className="px-5 pt-4 pb-3 border-b border-gray-100 flex flex-row items-center justify-between">
            <DialogTitle className="font-display text-base font-bold text-gray-900">
              Create a post
            </DialogTitle>
          </DialogHeader>

          {/* Author bar (like LinkedIn's header) */}
          <div className="px-5 pt-4 pb-2 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {contractorProfile?.avatarUrl ? (
                <img
                  src={contractorProfile.avatarUrl}
                  alt={contractorProfile.businessName}
                  className="h-12 w-12 rounded-full object-cover border border-gray-200 shrink-0"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = "none";
                  }}
                />
              ) : (
                <div className="h-12 w-12 rounded-full bg-neutral-950 text-white flex items-center justify-center font-bold text-base shrink-0 border border-neutral-800 shadow-2xs">
                  {(contractorProfile?.businessName || "C").charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-sm text-gray-950 truncate">
                    {contractorProfile?.businessName}
                  </span>
                  {contractorProfile?.isVerified && (
                    <CheckCircle className="h-3.5 w-3.5 fill-black text-white shrink-0" />
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-[11px] text-gray-500 font-medium mt-0.5">
                  <MapPin className="h-3 w-3 text-gray-400 shrink-0" />
                  <span>{contractorProfile?.city || "India"}</span>
                  <span>·</span>
                  <span className="text-gray-800 font-semibold">{contractorTradeLabel}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Post Textarea */}
          <div className="px-5 py-2">
            <Textarea
              value={content}
              onChange={(e) => setContent(autoCapitalizeFirstLetter(e.target.value))}
              onBlur={() => setContent(toSentenceCase(content.trim()))}
              placeholder="What project are you working on? Share progress, materials used, transformations, or site updates..."
              className="w-full min-h-[130px] sm:min-h-[160px] text-sm text-gray-800 placeholder:text-gray-400 rounded-xl border border-gray-200 bg-gray-50/50 hover:bg-white focus:bg-white focus:border-gray-400 focus-visible:ring-1 focus-visible:ring-black/10 p-3.5 sm:p-4 resize-none leading-relaxed transition-all"
            />
          </div>

          {/* Before & After transformation inputs if enabled */}
          {isBeforeAfterMode && (
            <div className="px-5 pb-3">
              <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-amber-900">
                  <span className="flex items-center gap-1.5">
                    <ArrowLeftRight className="h-3.5 w-3.5 text-amber-700" />
                    <span>Before & After Transformation</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsBeforeAfterMode(false);
                      setBeforeImage(null);
                      setAfterImage(null);
                    }}
                    className="text-amber-700 hover:text-amber-950 text-[11px] font-semibold"
                  >
                    Cancel
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {/* Before Box */}
                  <div className="relative border-2 border-dashed border-amber-300 rounded-xl p-2.5 text-center bg-white">
                    {beforeImage ? (
                      <div className="relative h-28 rounded-lg overflow-hidden group">
                        <img src={beforeImage} alt="Before" className="w-full h-full object-cover" />
                        <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-black/70 text-[10px] font-bold text-white">
                          BEFORE
                        </span>
                        <button
                          type="button"
                          onClick={() => setBeforeImage(null)}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/60 text-white hover:bg-black"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => beforeInputRef.current?.click()}
                        className="h-28 w-full flex flex-col items-center justify-center gap-1.5 text-amber-800 hover:bg-amber-50/50 rounded-lg transition-colors"
                      >
                        <ImageIcon className="h-6 w-6 text-amber-600" />
                        <span className="text-[11px] font-bold">+ Before Photo</span>
                      </button>
                    )}
                  </div>

                  {/* After Box */}
                  <div className="relative border-2 border-dashed border-amber-300 rounded-xl p-2.5 text-center bg-white">
                    {afterImage ? (
                      <div className="relative h-28 rounded-lg overflow-hidden group">
                        <img src={afterImage} alt="After" className="w-full h-full object-cover" />
                        <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-black/70 text-[10px] font-bold text-white">
                          AFTER
                        </span>
                        <button
                          type="button"
                          onClick={() => setAfterImage(null)}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/60 text-white hover:bg-black"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => afterInputRef.current?.click()}
                        className="h-28 w-full flex flex-col items-center justify-center gap-1.5 text-amber-800 hover:bg-amber-50/50 rounded-lg transition-colors"
                      >
                        <ImageIcon className="h-6 w-6 text-amber-600" />
                        <span className="text-[11px] font-bold">+ After Photo</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Attached Media Previews */}
          {pendingMedia.length > 0 && (
            <div className="px-5 pb-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto p-1">
                {pendingMedia.map((m, idx) => (
                  <div key={idx} className="relative rounded-xl overflow-hidden border border-gray-200 bg-gray-50 h-28 group">
                    {m.type === "video" ? (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-black/90 text-white p-2 text-center">
                        <Film className="h-6 w-6 text-blue-400 mb-1" />
                        <span className="text-[10px] font-medium truncate max-w-full">{m.name || "Video"}</span>
                      </div>
                    ) : (
                      <img src={m.url} alt="Attached" className="w-full h-full object-cover" />
                    )}

                    <button
                      type="button"
                      onClick={() => removeMedia(idx)}
                      className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/70 text-white hover:bg-black transition-colors"
                      aria-label="Remove media"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Modal Footer (LinkedIn toolbar) */}
          <div className="px-5 py-3 border-t border-gray-100 flex items-center justify-between gap-3 bg-gray-50/50">
            {/* Quick Media Attach Buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="p-2 rounded-full text-gray-600 hover:text-emerald-600 hover:bg-emerald-50 transition-colors"
                title="Add photos"
              >
                <ImageIcon className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                className="p-2 rounded-full text-gray-600 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                title="Add video"
              >
                <Film className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => setIsBeforeAfterMode(!isBeforeAfterMode)}
                className={`p-2 rounded-full transition-colors ${
                  isBeforeAfterMode
                    ? "bg-amber-100 text-amber-700"
                    : "text-gray-600 hover:text-amber-600 hover:bg-amber-50"
                }`}
                title="Add before and after transformation"
              >
                <ArrowLeftRight className="h-5 w-5" />
              </button>
            </div>

            {/* Post Submit Button */}
            <Button
              type="button"
              disabled={isSubmitting || (!content.trim() && pendingMedia.length === 0 && (!beforeImage || !afterImage))}
              onClick={handlePublishPost}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold text-xs sm:text-sm px-6 h-9 rounded-full shadow-xs"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  <span>Posting...</span>
                </>
              ) : (
                <>
                  <span>Post</span>
                  <Send className="h-3.5 w-3.5 ml-1.5" />
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Hidden File Inputs */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={onPhotosSelected}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={onVideoSelected}
      />
      <input
        ref={beforeInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={onBeforeSelected}
      />
      <input
        ref={afterInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={onAfterSelected}
      />
    </>
  );
};

export default FeedPostComposer;
