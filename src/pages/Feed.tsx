import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Layout from "@/components/Layout";
import {
  Heart,
  MessageSquare,
  Share2,
  CheckCircle,
  MapPin,
  ArrowRight,
  X,
  ChevronLeft,
  ChevronRight,
  Send,
  ShieldCheck,
  HardHat,
  Loader2,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

export interface FeedMediaItem {
  type: "image" | "video";
  url: string;
  caption?: string;
}

export interface FeedComment {
  id: string;
  authorName: string;
  text: string;
  timeAgo: string;
}

export interface FeedPost {
  id: string;
  contractorId: string;
  contractorName: string;
  contractorAvatar: string;
  isVerified: boolean;
  trade: string;
  experience: string;
  location: string;
  timeAgo: string;
  createdAt?: string;
  content: string;
  projectTag: string;
  media: FeedMediaItem[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  comments: FeedComment[];
}

const formatTimeAgo = (dateStr?: string): string => {
  if (!dateStr) return "Recently";
  try {
    const diffMs = Date.now() - new Date(dateStr).getTime();
    if (isNaN(diffMs) || diffMs < 0) return "Recently";
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return `${Math.floor(diffDays / 7)}w ago`;
  } catch {
    return "Recently";
  }
};

// Full-screen / Modal Lightbox for viewing photos
const Lightbox: React.FC<{
  images: FeedMediaItem[];
  currentIndex: number;
  isOpen: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}> = ({ images, currentIndex, isOpen, onClose, onPrev, onNext }) => {
  if (!isOpen || images.length === 0) return null;
  const current = images[currentIndex];

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 select-none animate-in fade-in duration-200"
      onClick={onClose}
    >
      <button
        onClick={onClose}
        className="absolute top-5 right-5 text-white/80 hover:text-white p-2 rounded-full bg-white/10 hover:bg-white/20 transition-all z-10"
        aria-label="Close image viewer"
      >
        <X className="h-6 w-6" />
      </button>

      {images.length > 1 && (
        <>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onPrev();
            }}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-white/80 hover:text-white p-2.5 rounded-full bg-white/10 hover:bg-white/20 transition-all z-10"
            aria-label="Previous image"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onNext();
            }}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-white/80 hover:text-white p-2.5 rounded-full bg-white/10 hover:bg-white/20 transition-all z-10"
            aria-label="Next image"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </>
      )}

      <div
        className="max-w-4xl max-h-[85vh] flex flex-col items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={current.url}
          alt="Project photo"
          className="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl"
        />
        {images.length > 1 && (
          <div className="mt-3 text-xs text-white/70 font-semibold tracking-wider">
            {currentIndex + 1} / {images.length}
          </div>
        )}
      </div>
    </div>
  );
};

// Single Contractor Feed Card Component
const FeedPostCard: React.FC<{
  post: FeedPost;
  onOpenLightbox: (images: FeedMediaItem[], index: number) => void;
}> = ({ post, onOpenLightbox }) => {
  const { user } = useAuth();
  const [liked, setLiked] = useState(() => {
    return localStorage.getItem(`screww_feed_like_${post.id}`) === "true";
  });
  const [likesCount, setLikesCount] = useState(post.likesCount);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<FeedComment[]>(() => {
    const saved = localStorage.getItem(`screww_feed_comments_${post.id}`);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return post.comments;
      }
    }
    return post.comments || [];
  });
  const [newCommentText, setNewCommentText] = useState("");

  const handleToggleLike = () => {
    if (liked) {
      setLiked(false);
      setLikesCount((prev) => Math.max(0, prev - 1));
      localStorage.removeItem(`screww_feed_like_${post.id}`);
    } else {
      setLiked(true);
      setLikesCount((prev) => prev + 1);
      localStorage.setItem(`screww_feed_like_${post.id}`, "true");
    }
  };

  const handleShare = () => {
    const postUrl = `${window.location.origin}/contractor/${post.contractorId}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(postUrl);
      toast.success("Contractor profile link copied to clipboard!");
    } else {
      toast.success("Profile link ready to share!");
    }
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;

    const author =
      user?.user_metadata?.full_name ||
      (user?.email ? user.email.split("@")[0] : "Verified Client");

    const newComment: FeedComment = {
      id: "c-" + Date.now(),
      authorName: author,
      text: newCommentText.trim(),
      timeAgo: "Just now",
    };

    const updated = [newComment, ...comments];
    setComments(updated);
    localStorage.setItem(`screww_feed_comments_${post.id}`, JSON.stringify(updated));
    setNewCommentText("");
    toast.success("Comment added!");
  };

  const media = post.media || [];

  return (
    <article className="bg-white rounded-2xl border border-gray-200/90 shadow-xs hover:shadow-md transition-shadow duration-200 overflow-hidden">
      {/* Header */}
      <div className="p-4 sm:p-5 pb-3 flex items-start justify-between gap-3">
        <Link
          to={`/contractor/${post.contractorId}`}
          className="flex items-center gap-3 group min-w-0"
        >
          <img
            src={post.contractorAvatar || "/placeholder.svg"}
            alt={post.contractorName}
            className="h-12 w-12 rounded-full object-cover border border-gray-200 group-hover:ring-2 group-hover:ring-primary/40 transition-all shrink-0"
            onError={(e) => {
              (e.target as HTMLImageElement).src = "/placeholder.svg";
            }}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="font-display font-bold text-base text-gray-950 group-hover:text-primary transition-colors truncate">
                {post.contractorName}
              </h2>
              {/* Black Verified Badge */}
              {post.isVerified && (
                <span
                  className="inline-flex items-center justify-center text-black shrink-0"
                  title="Verified Contractor"
                >
                  <CheckCircle className="h-3.5 w-3.5 fill-black text-white" />
                </span>
              )}
            </div>
            {/* Meta string: Trade · Experience · Location · Time */}
            <p className="text-xs text-gray-500 font-medium flex items-center flex-wrap gap-1 mt-0.5">
              <span className="font-semibold text-gray-700">{post.trade}</span>
              <span>·</span>
              <span>{post.experience}</span>
              <span>·</span>
              <span>{post.location}</span>
              <span>·</span>
              <span>{post.timeAgo}</span>
            </p>
          </div>
        </Link>

        {/* View Profile Action */}
        <Link
          to={`/contractor/${post.contractorId}`}
          className="inline-flex items-center gap-1 text-xs font-bold text-gray-900 hover:text-primary hover:bg-gray-100 px-3 py-1.5 rounded-lg border border-gray-200 transition-colors shrink-0"
        >
          <span>View Profile</span>
          <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      {/* Description */}
      <div className="px-4 sm:px-5 pb-3.5">
        <p className="text-sm text-gray-800 leading-relaxed font-normal whitespace-pre-line">
          {post.content}
        </p>
      </div>

      {/* Media Gallery */}
      {media.length > 0 && (
        <div className="px-4 sm:px-5 pb-3">
          {/* 1 Image */}
          {media.length === 1 && (
            <div
              className="relative rounded-xl overflow-hidden cursor-pointer group bg-gray-100"
              onClick={() => onOpenLightbox(media, 0)}
            >
              <img
                src={media[0].url}
                alt="Project media"
                className="w-full h-80 sm:h-96 object-cover group-hover:scale-[1.01] transition-transform duration-300"
                loading="lazy"
              />
            </div>
          )}

          {/* 2 Images */}
          {media.length === 2 && (
            <div className="grid grid-cols-2 gap-2 h-64 sm:h-72">
              {media.map((item, idx) => (
                <div
                  key={idx}
                  className="relative rounded-xl overflow-hidden cursor-pointer group bg-gray-100"
                  onClick={() => onOpenLightbox(media, idx)}
                >
                  <img
                    src={item.url}
                    alt={`Project media ${idx + 1}`}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    loading="lazy"
                  />
                </div>
              ))}
            </div>
          )}

          {/* 3 Images: 1 large on left, 2 stacked on right */}
          {media.length === 3 && (
            <div className="grid grid-cols-2 gap-2 h-72 sm:h-80">
              <div
                className="relative rounded-xl overflow-hidden cursor-pointer group bg-gray-100 h-full"
                onClick={() => onOpenLightbox(media, 0)}
              >
                <img
                  src={media[0].url}
                  alt="Project media 1"
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  loading="lazy"
                />
              </div>
              <div className="grid grid-rows-2 gap-2 h-full">
                {media.slice(1).map((item, idx) => (
                  <div
                    key={idx}
                    className="relative rounded-xl overflow-hidden cursor-pointer group bg-gray-100"
                    onClick={() => onOpenLightbox(media, idx + 1)}
                  >
                    <img
                      src={item.url}
                      alt={`Project media ${idx + 2}`}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      loading="lazy"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4 or More Images: 2x2 Grid with +N overlay on 4th image */}
          {media.length >= 4 && (
            <div className="grid grid-cols-2 gap-2 h-72 sm:h-80">
              {media.slice(0, 3).map((item, idx) => (
                <div
                  key={idx}
                  className="relative rounded-xl overflow-hidden cursor-pointer group bg-gray-100"
                  onClick={() => onOpenLightbox(media, idx)}
                >
                  <img
                    src={item.url}
                    alt={`Project media ${idx + 1}`}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    loading="lazy"
                  />
                </div>
              ))}

              {/* 4th cell with overlay if more than 4 */}
              <div
                className="relative rounded-xl overflow-hidden cursor-pointer group bg-gray-100"
                onClick={() => onOpenLightbox(media, 3)}
              >
                <img
                  src={media[3].url}
                  alt="Project media 4"
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  loading="lazy"
                />
                {media.length > 4 && (
                  <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex flex-col items-center justify-center text-white font-extrabold text-xl tracking-wider hover:bg-black/70 transition-colors">
                    <span>+{media.length - 3}</span>
                    <span className="text-[11px] font-semibold text-white/90 uppercase tracking-widest mt-0.5">
                      Photos
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Actions Bar: Like, Comment, Share */}
      <div className="px-4 sm:px-5 py-2.5 border-t border-gray-100 flex items-center justify-between">
        <div className="flex items-center gap-5">
          {/* Like */}
          <button
            type="button"
            onClick={handleToggleLike}
            className={`flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              liked ? "text-red-600" : "text-gray-600 hover:text-red-600"
            }`}
            aria-label="Like post"
          >
            <Heart
              className={`h-4 w-4 transition-transform active:scale-125 ${
                liked ? "fill-red-600 stroke-red-600" : ""
              }`}
            />
            <span>{likesCount}</span>
          </button>

          {/* Comment */}
          <button
            type="button"
            onClick={() => setShowComments(!showComments)}
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-primary transition-colors cursor-pointer"
            aria-label="Comment on post"
          >
            <MessageSquare className="h-4 w-4" />
            <span>{comments.length}</span>
          </button>

          {/* Share */}
          <button
            type="button"
            onClick={handleShare}
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-gray-950 transition-colors cursor-pointer"
            aria-label="Share post"
          >
            <Share2 className="h-4 w-4" />
            <span>Share</span>
          </button>
        </div>

        {/* Small project/trade tag & location */}
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500">
          <MapPin className="h-3 w-3 text-gray-400 shrink-0" />
          <span className="truncate max-w-[200px]">{post.projectTag}</span>
        </div>
      </div>

      {/* Expandable Comments Drawer */}
      {showComments && (
        <div className="border-t border-gray-100 bg-gray-50/70 p-4 space-y-3 animate-in fade-in duration-150">
          {/* Input */}
          <form onSubmit={handleAddComment} className="flex items-center gap-2">
            <Input
              type="text"
              placeholder="Write a comment or project inquiry..."
              value={newCommentText}
              onChange={(e) => setNewCommentText(e.target.value)}
              className="h-9 text-xs bg-white border-gray-300"
            />
            <Button
              type="submit"
              size="sm"
              disabled={!newCommentText.trim()}
              className="h-9 px-3 bg-primary text-primary-foreground text-xs font-bold"
            >
              <Send className="h-3.5 w-3.5" />
            </Button>
          </form>

          {/* Comment list */}
          {comments.length > 0 ? (
            <div className="space-y-2 pt-1 max-h-56 overflow-y-auto">
              {comments.map((comment) => (
                <div
                  key={comment.id}
                  className="p-2.5 rounded-xl bg-white border border-gray-200/80 text-xs text-gray-800 space-y-0.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-gray-900">{comment.authorName}</span>
                    <span className="text-[10px] text-gray-400">{comment.timeAgo}</span>
                  </div>
                  <p className="text-gray-700 leading-relaxed">{comment.text}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-gray-500 text-center py-2">
              No comments yet. Be the first to inquire about this project!
            </p>
          )}
        </div>
      )}
    </article>
  );
};

// Main Feed Page
const Feed = () => {
  const { user } = useAuth();
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [lightboxState, setLightboxState] = useState<{
    isOpen: boolean;
    images: FeedMediaItem[];
    index: number;
  }>({
    isOpen: false,
    images: [],
    index: 0,
  });

  // Fetch only REAL contractor posts from Supabase and verified localStorage posts
  useEffect(() => {
    let isMounted = true;

    const loadRealPosts = async () => {
      setIsLoading(true);
      try {
        const postsMap = new Map<string, FeedPost>();

        // 1. Fetch remote posts from Supabase contractor_profiles
        const verifiedContractorsMap = new Map<string, boolean>();
        const validContractorIds = new Set<string>();
        let dbContractorsLoaded = false;

        try {
          const { data: contractorProfiles, error } = await supabase
            .from("contractor_profiles")
            .select("id, user_id, business_name, category, city, years_experience, is_verified, approval_status, banner_url, reference_contacts, created_at");

          if (!error && Array.isArray(contractorProfiles)) {
            dbContractorsLoaded = true;
            for (const profile of contractorProfiles) {
              validContractorIds.add(profile.id);
              if (profile.user_id) validContractorIds.add(profile.user_id);

              const isTrulyVerified = Boolean(profile.is_verified) && profile.approval_status === "approved";
              verifiedContractorsMap.set(profile.id, isTrulyVerified);
              if (profile.user_id) verifiedContractorsMap.set(profile.user_id, isTrulyVerified);

              const refs = profile.reference_contacts as any;
              const remotePosts = refs?.social_posts;

              if (Array.isArray(remotePosts)) {
                for (const p of remotePosts) {
                  // Filter out any mock/seed posts
                  if (!p || !p.content) continue;
                  if (typeof p.id === "string" && (p.id.startsWith("seed_post_") || p.id.startsWith("feed-"))) continue;

                  const mediaItems: FeedMediaItem[] = [];
                  if (Array.isArray(p.media)) {
                    for (const m of p.media) {
                      if (m?.url) {
                        mediaItems.push({
                          type: m.type === "video" ? "video" : "image",
                          url: m.url,
                        });
                      } else if (m?.afterUrl) {
                        mediaItems.push({
                          type: "image",
                          url: m.afterUrl,
                        });
                      }
                    }
                  }

                  const feedPost: FeedPost = {
                    id: p.id || `post-${profile.id}-${Math.random()}`,
                    contractorId: profile.id,
                    contractorName: p.contractorName || profile.business_name || "Contractor",
                    contractorAvatar: p.contractorAvatar || profile.banner_url || "/screww/contr_1.png",
                    isVerified: isTrulyVerified,
                    trade: p.trade || profile.category || "Contractor",
                    experience: profile.years_experience ? `${profile.years_experience}+ years` : "Professional",
                    location: profile.city || "India",
                    timeAgo: formatTimeAgo(p.createdAt),
                    createdAt: p.createdAt || profile.created_at,
                    content: p.content,
                    projectTag: `${p.trade || profile.category || "Work Update"} · ${profile.city || "India"}`,
                    media: mediaItems,
                    likesCount: typeof p.likesCount === "number" ? p.likesCount : 0,
                    commentsCount: Array.isArray(p.comments) ? p.comments.length : 0,
                    sharesCount: typeof p.sharesCount === "number" ? p.sharesCount : 0,
                    comments: Array.isArray(p.comments) ? p.comments : [],
                  };

                  postsMap.set(feedPost.id, feedPost);
                }
              }
            }
          }
        } catch (remoteErr) {
          console.warn("Could not load posts from Supabase:", remoteErr);
        }

        // 2. Fetch real contractor posts saved in localStorage from contractor sessions
        try {
          const lastPurgeStr = localStorage.getItem("screww_last_purge_at");
          const lastPurgeTime = lastPurgeStr ? new Date(lastPurgeStr).getTime() : 0;
          const deadKeysToRemove: string[] = [];

          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith("screww_contractor_posts_")) {
              const raw = localStorage.getItem(key);
              if (raw) {
                let parsed: any[] = [];
                try {
                  parsed = JSON.parse(raw);
                } catch {
                  deadKeysToRemove.push(key);
                  continue;
                }

                if (Array.isArray(parsed)) {
                  const contractorKeyId = key.replace("screww_contractor_posts_", "");

                  // If database was queried and this contractor is not in database
                  // and is not the current logged in user, this is an orphaned test profile from before the purge!
                  const isContractorInDb = validContractorIds.has(contractorKeyId);
                  const isCurrentAuthUser = Boolean(user?.id && contractorKeyId === user.id);

                  if (dbContractorsLoaded && !isContractorInDb && !isCurrentAuthUser) {
                    deadKeysToRemove.push(key);
                    continue;
                  }

                  const retainedPostsInKey: any[] = [];

                  for (const p of parsed) {
                    if (!p || !p.content) continue;
                    // Filter out any mock/seed posts
                    if (typeof p.id === "string" && (p.id.startsWith("seed_post_") || p.id.startsWith("feed-"))) continue;

                    // If a purge occurred, ignore any post created prior to the purge
                    const postTime = p.createdAt ? new Date(p.createdAt).getTime() : 0;
                    if (lastPurgeTime > 0 && postTime > 0 && postTime < lastPurgeTime) {
                      continue;
                    }

                    // Check post contractor id against database
                    const postContractorId = p.contractorId || contractorKeyId;
                    if (dbContractorsLoaded && !validContractorIds.has(postContractorId) && !(user?.id && postContractorId === user.id)) {
                      continue;
                    }

                    retainedPostsInKey.push(p);

                    const mediaItems: FeedMediaItem[] = [];
                    if (Array.isArray(p.media)) {
                      for (const m of p.media) {
                        if (m?.url) {
                          mediaItems.push({
                            type: m.type === "video" ? "video" : "image",
                            url: m.url,
                          });
                        } else if (m?.afterUrl) {
                          mediaItems.push({
                            type: "image",
                            url: m.afterUrl,
                          });
                        }
                      }
                    }

                    let isContractorVerified = false;
                    if (postContractorId && verifiedContractorsMap.has(postContractorId)) {
                      isContractorVerified = verifiedContractorsMap.get(postContractorId)!;
                    } else if (postContractorId) {
                      try {
                        const profKey = `screww_contractor_profile_${postContractorId}`;
                        const profRaw = localStorage.getItem(profKey);
                        if (profRaw) {
                          const parsedProf = JSON.parse(profRaw);
                          isContractorVerified = Boolean(parsedProf.is_verified) && parsedProf.approval_status === "approved";
                        } else if (typeof p.isVerified === "boolean") {
                          isContractorVerified = p.isVerified;
                        }
                      } catch { }
                    } else if (typeof p.isVerified === "boolean") {
                      isContractorVerified = p.isVerified;
                    }

                    const feedPost: FeedPost = {
                      id: p.id,
                      contractorId: postContractorId || "contractor",
                      contractorName: p.contractorName || "Contractor",
                      contractorAvatar: p.contractorAvatar || "/screww/contr_1.png",
                      isVerified: isContractorVerified,
                      trade: p.trade || "Contractor",
                      experience: "Professional",
                      location: "India",
                      timeAgo: formatTimeAgo(p.createdAt),
                      createdAt: p.createdAt,
                      content: p.content,
                      projectTag: `${p.trade || "Work Showcase"} · Recent`,
                      media: mediaItems,
                      likesCount: typeof p.likesCount === "number" ? p.likesCount : 0,
                      commentsCount: Array.isArray(p.comments) ? p.comments.length : 0,
                      sharesCount: typeof p.sharesCount === "number" ? p.sharesCount : 0,
                      comments: Array.isArray(p.comments) ? p.comments : [],
                    };

                    postsMap.set(feedPost.id, feedPost);
                  }

                  if (retainedPostsInKey.length === 0) {
                    deadKeysToRemove.push(key);
                  } else if (retainedPostsInKey.length !== parsed.length) {
                    localStorage.setItem(key, JSON.stringify(retainedPostsInKey));
                  }
                }
              }
            }
          }

          deadKeysToRemove.forEach((k) => localStorage.removeItem(k));
        } catch (localErr) {
          console.warn("Could not load posts from localStorage:", localErr);
        }

        if (isMounted) {
          // Sort by creation time (newest first)
          const sorted = Array.from(postsMap.values()).sort((a, b) => {
            const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            return timeB - timeA;
          });
          setPosts(sorted);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    loadRealPosts();

    const onPurgeEvent = () => {
      loadRealPosts();
    };
    window.addEventListener("screww_data_purged", onPurgeEvent);
    window.addEventListener("storage", onPurgeEvent);

    return () => {
      isMounted = false;
      window.removeEventListener("screww_data_purged", onPurgeEvent);
      window.removeEventListener("storage", onPurgeEvent);
    };
  }, []);

  const openLightbox = (images: FeedMediaItem[], index: number) => {
    setLightboxState({
      isOpen: true,
      images,
      index,
    });
  };

  const closeLightbox = () => {
    setLightboxState((prev) => ({ ...prev, isOpen: false }));
  };

  const handlePrevImage = () => {
    setLightboxState((prev) => ({
      ...prev,
      index: prev.index === 0 ? prev.images.length - 1 : prev.index - 1,
    }));
  };

  const handleNextImage = () => {
    setLightboxState((prev) => ({
      ...prev,
      index: prev.index === prev.images.length - 1 ? 0 : prev.index + 1,
    }));
  };

  return (
    <Layout>
      <div className="min-h-screen bg-[#fafafa]">
        {/* Clean, premium, minimalist header */}
        <section className="py-10 sm:py-14 bg-white border-b border-gray-200/80">
          <div className="container max-w-2xl text-center px-4">
            <h1 className="font-display text-3xl sm:text-4xl font-black text-gray-950 tracking-tight">
              Contractor Feed
            </h1>
            <p className="mt-2 text-sm sm:text-base text-gray-600 font-medium">
              See real work from verified contractors.
            </p>
          </div>
        </section>

        {/* Vertical Feed Content */}
        <main className="container max-w-2xl px-4 py-8 sm:py-10">
          {isLoading ? (
            <div className="py-16 text-center space-y-3">
              <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto" />
              <p className="text-xs text-gray-500 font-medium">Loading contractor feed...</p>
            </div>
          ) : posts.length > 0 ? (
            <div className="space-y-6 sm:space-y-8">
              {posts.map((post) => (
                <FeedPostCard
                  key={post.id}
                  post={post}
                  onOpenLightbox={openLightbox}
                />
              ))}

              {/* End of Feed indicator */}
              <div className="pt-8 pb-4 text-center text-xs text-gray-400 font-medium flex items-center justify-center gap-2">
                <ShieldCheck className="h-4 w-4 text-gray-400" />
                <span>You've seen all latest verified contractor updates</span>
              </div>
            </div>
          ) : (
            /* Clean Empty State when no real contractor has posted yet */
            <div className="text-center py-16 px-6 bg-white rounded-2xl border border-gray-200/90 shadow-xs max-w-md mx-auto my-6">
              <div className="h-14 w-14 mx-auto mb-4 rounded-2xl bg-gray-50 border border-gray-200 flex items-center justify-center text-gray-400">
                <HardHat className="h-7 w-7 text-gray-600" />
              </div>
              <h2 className="font-display text-lg font-bold text-gray-900 mb-1">
                No Contractor Posts Yet
              </h2>
              <p className="text-xs text-gray-500 max-w-xs mx-auto leading-relaxed mb-6">
                When verified contractors publish updates, project photos, or work showcases from their dashboards, their work will appear here in the live feed.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
                <Link
                  to="/contractors"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold shadow-xs hover:bg-primary/90 transition-all"
                >
                  <span>Browse Contractors</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  to="/projects?tab=post"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-800 text-xs font-semibold transition-all"
                >
                  <span>Post a Project</span>
                </Link>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Full screen Lightbox */}
      <Lightbox
        images={lightboxState.images}
        currentIndex={lightboxState.index}
        isOpen={lightboxState.isOpen}
        onClose={closeLightbox}
        onPrev={handlePrevImage}
        onNext={handleNextImage}
      />
    </Layout>
  );
};

export default Feed;
