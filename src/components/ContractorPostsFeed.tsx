import React, { useState, useEffect, useRef } from "react";
import {
  Image as ImageIcon,
  FileText,
  Sparkles,
  ArrowLeftRight,
  Send,
  Heart,
  MessageSquare,
  Share2,
  Trash2,
  Clock,
  CheckCircle,
  Download,
  X,
  Loader2,
  Paperclip,
  MoreVertical,
  Check,
  Eye,
  Film
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export type PostMediaType = "image" | "video" | "document" | "before_after";

export interface PostMediaItem {
  type: PostMediaType;
  url: string;
  name?: string;
  size?: string;
  beforeUrl?: string;
  afterUrl?: string;
}

export interface PostComment {
  id: string;
  authorName: string;
  authorAvatar?: string;
  text: string;
  createdAt: string;
}

export interface ContractorPost {
  id: string;
  contractorId: string;
  contractorName: string;
  contractorAvatar?: string | null;
  isVerified?: boolean;
  trade: string;
  content: string;
  media?: PostMediaItem[];
  createdAt: string;
  likesCount: number;
  likedByMe?: boolean;
  comments: PostComment[];
  sharesCount?: number;
}

interface ContractorPostsFeedProps {
  contractorId: string;
  contractorName: string;
  contractorAvatar?: string | null;
  trade: string;
  isVerified?: boolean;
  isOwnProfile?: boolean;
  portfolioImages?: string[];
  initialBio?: string;
  currentUserName?: string;
  currentUserAvatar?: string;
}

export const ContractorPostsFeed: React.FC<ContractorPostsFeedProps> = ({
  contractorId,
  contractorName,
  contractorAvatar,
  trade,
  isVerified = false,
  isOwnProfile = false,
  portfolioImages = [],
  initialBio = "",
  currentUserName = "Visitor",
  currentUserAvatar,
}) => {
  const storageKey = `screww_contractor_posts_${contractorId}`;

  // Posts state
  const [posts, setPosts] = useState<ContractorPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Composer state
  const [content, setContent] = useState("");
  const [activeUploadType, setActiveUploadType] = useState<"none" | "media" | "document" | "before_after">("none");
  const [pendingMedia, setPendingMedia] = useState<PostMediaItem[]>([]);
  const [beforeImage, setBeforeImage] = useState<string | null>(null);
  const [afterImage, setAfterImage] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);

  // Hidden file input refs
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const beforeInputRef = useRef<HTMLInputElement>(null);
  const afterInputRef = useRef<HTMLInputElement>(null);

  // Active expanded comments
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});

  // Lightbox preview for photos
  const [previewMediaUrl, setPreviewMediaUrl] = useState<string | null>(null);

  // Post to delete confirmation modal state
  const [postToDelete, setPostToDelete] = useState<string | null>(null);

  // ── Load & Seed Posts ──
  useEffect(() => {
    const loadPosts = async () => {
      setIsLoading(true);
      try {
        let savedPosts: ContractorPost[] = [];

        // 1. Try local storage first
        const local = localStorage.getItem(storageKey);
        if (local) {
          try {
            savedPosts = JSON.parse(local);
          } catch (e) {
            savedPosts = [];
          }
        }

        // Clean out any seed / placeholder posts and pre-purge posts
        const lastPurgeStr = localStorage.getItem("screww_last_purge_at");
        const lastPurgeTime = lastPurgeStr ? new Date(lastPurgeStr).getTime() : 0;

        savedPosts = savedPosts.filter((p) => {
          if (!p || !p.id || p.id.startsWith("seed_post_")) return false;
          if (lastPurgeTime > 0 && p.createdAt) {
            const t = new Date(p.createdAt).getTime();
            if (t > 0 && t < lastPurgeTime) return false;
          }
          return true;
        });

        // 2. Try fetching from Supabase reference_contacts
        if (savedPosts.length === 0 && contractorId) {
          try {
            const { data } = await supabase
              .from("contractor_profiles")
              .select("reference_contacts")
              .eq("id", contractorId)
              .maybeSingle();

            if (data?.reference_contacts && typeof data.reference_contacts === "object") {
              const remotePosts = (data.reference_contacts as any)?.social_posts;
              if (Array.isArray(remotePosts) && remotePosts.length > 0) {
                savedPosts = remotePosts.filter((p: ContractorPost) => {
                  if (!p || !p.id || p.id.startsWith("seed_post_")) return false;
                  if (lastPurgeTime > 0 && p.createdAt) {
                    const t = new Date(p.createdAt).getTime();
                    if (t > 0 && t < lastPurgeTime) return false;
                  }
                  return true;
                });
              }
            }
          } catch (err) {
            console.warn("Could not load posts from remote database:", err);
          }
        }

        // Update local storage to ensure purged posts are permanently removed
        if (savedPosts.length === 0) {
          localStorage.removeItem(storageKey);
        } else {
          localStorage.setItem(storageKey, JSON.stringify(savedPosts));
        }
        setPosts(savedPosts);
      } catch (err) {
        console.error("Error loading contractor posts:", err);
      } finally {
        setIsLoading(false);
      }
    };

    loadPosts();

    const onPurgeEvent = () => {
      setPosts([]);
      localStorage.removeItem(storageKey);
    };
    window.addEventListener("screww_data_purged", onPurgeEvent);

    return () => {
      window.removeEventListener("screww_data_purged", onPurgeEvent);
    };
  }, [contractorId, storageKey]);

  // Persist posts
  const persistPosts = async (updatedPosts: ContractorPost[]) => {
    setPosts(updatedPosts);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updatedPosts));

      // Sync to Supabase in background
      const { data: currentDoc } = await supabase
        .from("contractor_profiles")
        .select("reference_contacts")
        .eq("id", contractorId)
        .maybeSingle();

      const existingRef = (currentDoc?.reference_contacts && typeof currentDoc.reference_contacts === "object")
        ? currentDoc.reference_contacts
        : {};

      await supabase
        .from("contractor_profiles")
        .update({
          reference_contacts: {
            ...(existingRef as any),
            social_posts: updatedPosts as any,
          } as any,
        })
        .eq("id", contractorId);
    } catch (e) {
      console.warn("Failed syncing posts to cloud, persisted locally:", e);
    }
  };

  // ── File Upload Helper ──
  const handleUploadFile = async (file: File): Promise<string> => {
    // Try uploading to supabase storage
    try {
      const ext = file.name.split(".").pop();
      const path = `posts/${contractorId}/${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
      const { data, error } = await supabase.storage.from("contractor-uploads").upload(path, file, { upsert: true });

      if (!error && data?.path) {
        const { data: urlData } = supabase.storage.from("contractor-uploads").getPublicUrl(data.path);
        if (urlData?.publicUrl) return urlData.publicUrl;
      }
    } catch (err) {
      console.warn("Supabase storage upload failed, converting to local base64:", err);
    }

    // Fallback: Read as base64 Data URL
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target?.result as string);
      reader.readAsDataURL(file);
    });
  };

  // Media (Photo/Video) picker
  const onMediaSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const newMediaItems: PostMediaItem[] = [];
    for (const f of files) {
      const isVid = f.type.startsWith("video/");
      const url = await handleUploadFile(f);
      newMediaItems.push({
        type: isVid ? "video" : "image",
        url,
        name: f.name,
        size: `${(f.size / (1024 * 1024)).toFixed(1)} MB`,
      });
    }

    setPendingMedia((prev) => [...prev, ...newMediaItems]);
    setActiveUploadType("media");
    e.target.value = "";
  };

  // Document picker
  const onDocSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const newDocs: PostMediaItem[] = [];
    for (const f of files) {
      const url = await handleUploadFile(f);
      newDocs.push({
        type: "document",
        url,
        name: f.name,
        size: `${(f.size / 1024).toFixed(0)} KB`,
      });
    }

    setPendingMedia((prev) => [...prev, ...newDocs]);
    setActiveUploadType("document");
    e.target.value = "";
  };

  // Before image picker
  const onBeforeSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await handleUploadFile(file);
    setBeforeImage(url);
    e.target.value = "";
  };

  // After image picker
  const onAfterSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await handleUploadFile(file);
    setAfterImage(url);
    e.target.value = "";
  };

  // ── Create Post Handler ──
  const handleCreatePost = async () => {
    const trimmed = content.trim();

    // Collect all media items
    const finalMedia: PostMediaItem[] = [...pendingMedia];
    if (activeUploadType === "before_after" && (beforeImage || afterImage)) {
      if (!beforeImage || !afterImage) {
        toast.error("Please provide both Before and After images for comparison.");
        return;
      }
      finalMedia.push({
        type: "before_after",
        url: afterImage,
        beforeUrl: beforeImage,
        afterUrl: afterImage,
        name: "Before & After Transformation",
      });
    }

    if (!trimmed && finalMedia.length === 0) {
      toast.error("Please write something or attach media to publish a post.");
      return;
    }

    setIsPublishing(true);
    try {
      const newPost: ContractorPost = {
        id: `post_${Date.now()}_${Math.random().toString(36).substring(7)}`,
        contractorId,
        contractorName,
        contractorAvatar,
        trade,
        isVerified: Boolean(isVerified),
        content: trimmed,
        media: finalMedia,
        createdAt: new Date().toISOString(),
        likesCount: 0,
        likedByMe: false,
        comments: [],
        sharesCount: 0,
      };

      const updated = [newPost, ...posts];
      await persistPosts(updated);

      // Reset composer
      setContent("");
      setPendingMedia([]);
      setBeforeImage(null);
      setAfterImage(null);
      setActiveUploadType("none");

      toast.success("Post published to your feed!");
    } catch (err) {
      console.error("Error creating post:", err);
      toast.error("Failed to publish post. Please try again.");
    } finally {
      setIsPublishing(false);
    }
  };

  // ── Post Interactions ──
  const handleToggleLike = (postId: string) => {
    const updated = posts.map((p) => {
      if (p.id === postId) {
        const liked = !p.likedByMe;
        return {
          ...p,
          likedByMe: liked,
          likesCount: Math.max(0, p.likesCount + (liked ? 1 : -1)),
        };
      }
      return p;
    });
    persistPosts(updated);
  };

  const handleAddComment = (postId: string) => {
    const text = (commentInputs[postId] || "").trim();
    if (!text) return;

    const newComment: PostComment = {
      id: `comment_${Date.now()}`,
      authorName: currentUserName || "Client",
      authorAvatar: currentUserAvatar,
      text,
      createdAt: new Date().toISOString(),
    };

    const updated = posts.map((p) => {
      if (p.id === postId) {
        return {
          ...p,
          comments: [...p.comments, newComment],
        };
      }
      return p;
    });

    persistPosts(updated);
    setCommentInputs((prev) => ({ ...prev, [postId]: "" }));
    toast.success("Comment added!");
  };

  const handleShare = async (post: ContractorPost) => {
    const shareUrl = `${window.location.origin}/contractor/${contractorId}?tab=posts&post=${post.id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${contractorName} on SCREWW`,
          text: post.content ? post.content.substring(0, 100) : `Check out this project update from ${contractorName}!`,
          url: shareUrl,
        });
      } catch (err) {
        // User cancelled or share failed, fallback to copy
        copyLink(shareUrl);
      }
    } else {
      copyLink(shareUrl);
    }

    // Increment share counter
    const updated = posts.map((p) => {
      if (p.id === post.id) {
        return { ...p, sharesCount: (p.sharesCount || 0) + 1 };
      }
      return p;
    });
    persistPosts(updated);
  };

  const copyLink = (url: string) => {
    navigator.clipboard.writeText(url);
    toast.success("Post link copied to clipboard!");
  };

  const handleDeletePostClick = (postId: string) => {
    setPostToDelete(postId);
  };

  const handleConfirmDeletePost = () => {
    if (!postToDelete) return;
    const updated = posts.filter((p) => p.id !== postToDelete);
    persistPosts(updated);
    toast.success("Post removed.");
    setPostToDelete(null);
  };

  return (
    <div className="space-y-6">
      {/* ── CREATE POST COMPOSER (Exclusive for the Contractor) ── */}
      {isOwnProfile && (
        <div className="bg-white rounded-2xl border border-gray-200/90 p-5 shadow-xs transition-all hover:border-gray-300">
          <div className="flex items-center gap-3 pb-3 border-b border-gray-100">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-base shrink-0 overflow-hidden shadow-2xs">
              {contractorAvatar ? (
                <img src={contractorAvatar} alt={contractorName} className="w-full h-full object-cover" />
              ) : (
                <span>{(contractorName || "C").charAt(0).toUpperCase()}</span>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="text-xs font-bold text-gray-900 truncate">
                {contractorName}
              </h4>
              <p className="text-[11px] text-gray-500 font-medium truncate">
                {isVerified ? "Posting as Verified Pro" : "Posting as Professional"} • {trade}
              </p>
            </div>
            <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold hidden sm:inline-flex">
              Pro Feed
            </Badge>
          </div>

          {/* Text input */}
          <div className="pt-3">
            <textarea
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Share an update, showcase your work, or post project media..."
              className="w-full text-sm placeholder:text-gray-400 border-0 focus:ring-0 resize-none outline-none leading-relaxed text-gray-900 p-1"
            />
          </div>

          {/* Pending Upload Previews */}
          {pendingMedia.length > 0 && (
            <div className="pt-2 pb-3">
              <div className="flex flex-wrap gap-2.5">
                {pendingMedia.map((m, idx) => (
                  <div key={idx} className="relative group rounded-xl overflow-hidden border border-gray-200 bg-gray-50 max-w-[160px]">
                    {m.type === "image" ? (
                      <img src={m.url} alt="Upload preview" className="w-28 h-24 object-cover" />
                    ) : m.type === "video" ? (
                      <div className="w-28 h-24 bg-black/90 flex flex-col items-center justify-center text-white p-2 text-center">
                        <Film className="h-6 w-6 text-gray-300 mb-1" />
                        <span className="text-[9px] font-medium truncate w-full text-gray-300">{m.name || "Video"}</span>
                      </div>
                    ) : (
                      <div className="w-32 h-24 p-2.5 flex flex-col justify-between">
                        <FileText className="h-6 w-6 text-blue-600" />
                        <div>
                          <p className="text-[10px] font-bold text-gray-800 truncate">{m.name}</p>
                          <p className="text-[9px] text-gray-400">{m.size}</p>
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingMedia((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-1 right-1 p-1 bg-black/70 hover:bg-black text-white rounded-full transition-colors"
                      title="Remove media"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Before & After Composer View */}
          {activeUploadType === "before_after" && (
            <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-200/80 mb-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                  <ArrowLeftRight className="h-3.5 w-3.5 text-amber-600" /> Before & After Transformation
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveUploadType("none");
                    setBeforeImage(null);
                    setAfterImage(null);
                  }}
                  className="text-xs text-gray-400 hover:text-gray-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Before Slot */}
                <div
                  onClick={() => beforeInputRef.current?.click()}
                  className="border-2 border-dashed border-amber-300 rounded-xl p-3 text-center cursor-pointer hover:bg-amber-100/50 transition-colors relative min-h-[120px] flex flex-col items-center justify-center"
                >
                  {beforeImage ? (
                    <img src={beforeImage} alt="Before preview" className="w-full h-28 object-cover rounded-lg" />
                  ) : (
                    <>
                      <ImageIcon className="h-6 w-6 text-amber-600 mb-1" />
                      <span className="text-xs font-bold text-amber-900">Upload "Before" Photo</span>
                      <span className="text-[10px] text-amber-700">Click to choose image</span>
                    </>
                  )}
                  <span className="absolute top-2 left-2 bg-black/70 text-white text-[9px] font-black uppercase px-2 py-0.5 rounded">
                    Before
                  </span>
                </div>

                {/* After Slot */}
                <div
                  onClick={() => afterInputRef.current?.click()}
                  className="border-2 border-dashed border-emerald-300 rounded-xl p-3 text-center cursor-pointer hover:bg-emerald-50 transition-colors relative min-h-[120px] flex flex-col items-center justify-center"
                >
                  {afterImage ? (
                    <img src={afterImage} alt="After preview" className="w-full h-28 object-cover rounded-lg" />
                  ) : (
                    <>
                      <CheckCircle className="h-6 w-6 text-emerald-600 mb-1" />
                      <span className="text-xs font-bold text-emerald-900">Upload "After" Photo</span>
                      <span className="text-[10px] text-emerald-700">Click to choose image</span>
                    </>
                  )}
                  <span className="absolute top-2 left-2 bg-emerald-600 text-white text-[9px] font-black uppercase px-2 py-0.5 rounded">
                    After
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Hidden inputs */}
          <input
            ref={mediaInputRef}
            type="file"
            multiple
            accept="image/*,video/*"
            className="hidden"
            onChange={onMediaSelected}
          />
          <input
            ref={docInputRef}
            type="file"
            accept=".pdf,.doc,.docx,.xls,.xlsx"
            className="hidden"
            onChange={onDocSelected}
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

          {/* Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-100">
            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Photo/Video */}
              <button
                type="button"
                onClick={() => mediaInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <ImageIcon className="h-4 w-4 text-emerald-600" />
                <span>Photo/Video</span>
              </button>

              {/* Document */}
              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <FileText className="h-4 w-4 text-blue-600" />
                <span>Document</span>
              </button>

              {/* Before & After */}
              <button
                type="button"
                onClick={() => setActiveUploadType("before_after")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeUploadType === "before_after"
                    ? "bg-amber-100 text-amber-900 border border-amber-300"
                    : "text-gray-700 hover:bg-gray-100"
                }`}
              >
                <ArrowLeftRight className="h-4 w-4 text-amber-600" />
                <span>Before & After</span>
              </button>
            </div>

            <Button
              type="button"
              disabled={isPublishing || (!content.trim() && pendingMedia.length === 0 && !beforeImage)}
              onClick={handleCreatePost}
              className="bg-black hover:bg-neutral-800 text-white font-bold text-xs h-9 px-5 rounded-xl shadow-xs transition-colors"
            >
              {isPublishing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> Publishing...
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5 mr-1.5" /> Create Post
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {/* ── CARD-BASED SOCIAL POSTS FEED ── */}
      {isLoading ? (
        <div className="py-12 flex flex-col items-center justify-center text-gray-400 gap-2">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
          <span className="text-xs font-medium">Loading posts feed...</span>
        </div>
      ) : posts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-gray-200 p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mx-auto text-gray-400">
            <ImageIcon className="h-6 w-6" />
          </div>
          <h4 className="text-sm font-bold text-gray-900">No Posts Yet</h4>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            {isOwnProfile
              ? "Your posts feed is currently empty. Use the Create Post composer above to share an update, showcase your work, or post project media."
              : "This contractor has not published any posts yet."}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {posts.map((post) => {
            const isCommentsOpen = Boolean(expandedComments[post.id]);
            const formattedTime = formatTimeAgo(post.createdAt);

            return (
              <article
                key={post.id}
                className="bg-white rounded-2xl border border-gray-200/80 p-5 sm:p-6 shadow-xs hover:shadow-sm transition-all space-y-4"
              >
                {/* 1. Header: Author, Profession, Timestamp & Delete */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-base shrink-0 overflow-hidden shadow-2xs">
                      {post.contractorAvatar ? (
                        <img src={post.contractorAvatar} alt={post.contractorName} className="w-full h-full object-cover" />
                      ) : (
                        <span>{(post.contractorName || "C").charAt(0).toUpperCase()}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold text-gray-900 hover:text-gray-700 transition-colors">
                          {post.contractorName}
                        </span>
                        {Boolean(isVerified && (post.isVerified ?? true)) && (
                          <span className="inline-flex items-center justify-center shrink-0" title="Verified Contractor">
                            <CheckCircle className="h-3.5 w-3.5 fill-black text-white" />
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-gray-500 font-medium">
                        <span className="text-gray-700 font-semibold">{post.trade}</span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3 text-gray-400" />
                          {formattedTime}
                        </span>
                      </div>
                    </div>
                  </div>

                  {isOwnProfile && (
                    <button
                      type="button"
                      onClick={() => handleDeletePostClick(post.id)}
                      className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg transition-colors"
                      title="Delete post"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* 2. Post Content Text */}
                {post.content && (
                  <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-line font-normal">
                    {post.content}
                  </p>
                )}

                {/* 3. Uploaded Media Section */}
                {post.media && post.media.length > 0 && (
                  <div className="space-y-3 pt-1">
                    {post.media.map((item, mIdx) => {
                      if (item.type === "before_after" && item.beforeUrl && item.afterUrl) {
                        return (
                          <div
                            key={mIdx}
                            className="rounded-2xl overflow-hidden border border-gray-200 bg-gray-50 p-2 sm:p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between px-1">
                              <span className="text-[11px] font-bold text-gray-900 flex items-center gap-1.5 uppercase tracking-wider">
                                <ArrowLeftRight className="h-3.5 w-3.5 text-amber-500" /> Project Transformation
                              </span>
                              <Badge variant="outline" className="text-[10px] font-semibold bg-white flex items-center gap-1">
                                <ArrowLeftRight className="h-3 w-3 text-amber-600" /> Before vs After
                              </Badge>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {/* Before Image */}
                              <div
                                onClick={() => setPreviewMediaUrl(item.beforeUrl || null)}
                                className="relative rounded-xl overflow-hidden aspect-4/3 cursor-pointer group bg-black/5"
                              >
                                <img
                                  src={item.beforeUrl}
                                  alt="Before work"
                                  className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                                />
                                <span className="absolute top-2.5 left-2.5 bg-black/80 backdrop-blur-xs text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-md shadow-xs">
                                  Before
                                </span>
                              </div>
                              {/* After Image */}
                              <div
                                onClick={() => setPreviewMediaUrl(item.afterUrl || null)}
                                className="relative rounded-xl overflow-hidden aspect-4/3 cursor-pointer group bg-black/5"
                              >
                                <img
                                  src={item.afterUrl}
                                  alt="After work"
                                  className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                                />
                                <span className="absolute top-2.5 left-2.5 bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-md shadow-xs">
                                  After (Completed)
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      }

                      if (item.type === "video") {
                        return (
                          <div key={mIdx} className="rounded-2xl overflow-hidden border border-gray-200 bg-black aspect-video max-h-[460px]">
                            <video
                              src={item.url}
                              controls
                              playsInline
                              className="w-full h-full object-contain"
                            />
                          </div>
                        );
                      }

                      if (item.type === "document") {
                        return (
                          <div
                            key={mIdx}
                            className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-gray-200 bg-gray-50/70 hover:bg-gray-100 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                                <FileText className="h-5 w-5" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-gray-900 truncate">
                                  {item.name || "Project Specification Document"}
                                </p>
                                <p className="text-[10px] text-gray-500 font-medium">
                                  {item.size || "PDF Document"}
                                </p>
                              </div>
                            </div>
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs font-semibold shrink-0 gap-1.5"
                            >
                              <a href={item.url} target="_blank" rel="noopener noreferrer" download>
                                <Download className="h-3.5 w-3.5" /> Download
                              </a>
                            </Button>
                          </div>
                        );
                      }

                      return null;
                    })}

                    {/* Standard Image Grid */}
                    {(() => {
                      const imageItems = post.media.filter((m) => m.type === "image");
                      if (imageItems.length === 0) return null;

                      if (imageItems.length === 1) {
                        return (
                          <div
                            onClick={() => setPreviewMediaUrl(imageItems[0].url)}
                            className="rounded-2xl overflow-hidden border border-gray-100 cursor-pointer group bg-black/5 max-h-[500px]"
                          >
                            <img
                              src={imageItems[0].url}
                              alt="Post media"
                              className="w-full h-full object-cover group-hover:scale-101 transition-transform duration-300"
                            />
                          </div>
                        );
                      }

                      return (
                        <div className={`grid gap-2.5 rounded-2xl overflow-hidden ${
                          imageItems.length === 2 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3"
                        }`}>
                          {imageItems.map((img, i) => (
                            <div
                              key={i}
                              onClick={() => setPreviewMediaUrl(img.url)}
                              className="aspect-square rounded-xl overflow-hidden border border-gray-100 cursor-pointer group bg-black/5"
                            >
                              <img
                                src={img.url}
                                alt={`Media ${i + 1}`}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* 4. Social Engagement Footer: Like, Comment, Share */}
                <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-xs text-gray-600">
                  <div className="flex items-center gap-1 sm:gap-2">
                    {/* Like button */}
                    <button
                      type="button"
                      onClick={() => handleToggleLike(post.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                        post.likedByMe
                          ? "text-red-600 bg-red-50 hover:bg-red-100"
                          : "text-gray-600 hover:bg-gray-100"
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${post.likedByMe ? "fill-red-600 text-red-600" : ""}`} />
                      <span>{post.likesCount > 0 ? `${post.likesCount} Like${post.likesCount > 1 ? "s" : ""}` : "Like"}</span>
                    </button>

                    {/* Comment toggle button */}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedComments((prev) => ({
                          ...prev,
                          [post.id]: !prev[post.id],
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-gray-600 hover:bg-gray-100 transition-colors"
                    >
                      <MessageSquare className="h-4 w-4 text-gray-500" />
                      <span>
                        {post.comments.length > 0
                          ? `${post.comments.length} Comment${post.comments.length > 1 ? "s" : ""}`
                          : "Comment"}
                      </span>
                    </button>

                    {/* Share button */}
                    <button
                      type="button"
                      onClick={() => handleShare(post)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-gray-600 hover:bg-gray-100 transition-colors"
                    >
                      <Share2 className="h-4 w-4 text-gray-500" />
                      <span>{post.sharesCount && post.sharesCount > 0 ? `${post.sharesCount} Shares` : "Share"}</span>
                    </button>
                  </div>
                </div>

                {/* 5. Comments Section (Expandable) */}
                {isCommentsOpen && (
                  <div className="pt-3 border-t border-gray-100 space-y-3">
                    {/* Existing Comments */}
                    {post.comments.length > 0 ? (
                      <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                        {post.comments.map((c) => (
                          <div key={c.id} className="p-3 rounded-xl bg-gray-50 border border-gray-100 text-xs space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-gray-900">{c.authorName}</span>
                              <span className="text-[10px] text-gray-400">{formatTimeAgo(c.createdAt)}</span>
                            </div>
                            <p className="text-gray-700 leading-relaxed">{c.text}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-gray-400 italic">No comments yet. Start the conversation!</p>
                    )}

                    {/* Add Comment Input */}
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Write a comment..."
                        value={commentInputs[post.id] || ""}
                        onChange={(e) =>
                          setCommentInputs((prev) => ({
                            ...prev,
                            [post.id]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddComment(post.id);
                          }
                        }}
                        className="flex-1 text-xs px-3.5 py-2 rounded-xl border border-gray-200 focus:outline-none focus:border-black bg-white"
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleAddComment(post.id)}
                        disabled={!(commentInputs[post.id] || "").trim()}
                        className="bg-black hover:bg-neutral-800 text-white font-bold text-xs h-8 px-3.5 rounded-xl shadow-xs"
                      >
                        Reply
                      </Button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* ── Lightbox Modal for Full Image View ── */}
      {previewMediaUrl && (
        <div
          onClick={() => setPreviewMediaUrl(null)}
          className="fixed inset-0 z-[200] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
        >
          <div className="relative max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl bg-black">
            <button
              onClick={() => setPreviewMediaUrl(null)}
              className="absolute top-3 right-3 p-2 bg-black/60 hover:bg-black text-white rounded-full transition-colors z-10"
            >
              <X className="h-5 w-5" />
            </button>
            <img src={previewMediaUrl} alt="Enlarged preview" className="max-w-full max-h-[85vh] object-contain" />
          </div>
        </div>
      )}

      {/* ── Delete Post Confirmation Modal (matching Sign Out modal) ── */}
      <Dialog open={Boolean(postToDelete)} onOpenChange={(open) => !open && setPostToDelete(null)}>
        <DialogContent className="max-w-sm rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-gray-900">Delete Post Confirmation</DialogTitle>
            <DialogDescription className="text-xs text-gray-500 pt-1">
              Are you sure you want to delete this post? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2 sm:justify-end mt-4">
            <Button
              variant="outline"
              size="sm"
              className="text-xs font-semibold"
              onClick={() => setPostToDelete(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              className="text-xs font-semibold bg-red-600 hover:bg-red-700 text-white"
              onClick={handleConfirmDeletePost}
            >
              Confirm Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};



// ── Helper: Format Relative Time ──
function formatTimeAgo(isoString: string): string {
  try {
    const diff = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
    if (diff < 60) return "Just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
    return new Date(isoString).toLocaleDateString("en-IN", {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "Recently";
  }
}

export default ContractorPostsFeed;
