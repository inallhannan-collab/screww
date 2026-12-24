import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { Link, useParams, useSearchParams, useNavigate } from "react-router-dom";
import Layout from "@/components/Layout";
import FeedPostComposer from "@/components/FeedPostComposer";
import {
  ThumbsUp,
  MessageSquare,
  Share2,
  CheckCircle,
  MapPin,
  ArrowRight,
  ArrowLeft,
  X,
  ChevronLeft,
  ChevronRight,
  Send,
  ShieldCheck,
  Loader2,
  ArrowUpRight,
  BarChart3,
  Bookmark,
  Play,
  Lock,
  Trash2,
} from "lucide-react";
import ScrewwIcon from "@/components/ScrewwIcon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogSrOnly,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { isContractorAccount } from "@/lib/roles";
import { supabase } from "@/integrations/supabase/client";
import { addPostComment, fetchPostInteractions, setPostLiked } from "@/services/feedInteractionsDb";
import { createNotification } from "@/services/notificationService";
import {
  broadcastFeedInteraction,
  subscribeToLiveFeedInteractions,
} from "@/services/feedRealtimeService";
import {
  rankFeedPosts,
  fetchHomeownerRankingSignals,
  recordFeedImpression,
  RankFeedOptions,
} from "@/services/feedRankingService";
import {
  isContractorSaved,
  toggleSaveContractor,
  removeSavedContractor,
  SAVED_CONTRACTORS_UPDATED_EVENT,
} from "@/services/savedContractorsService";
import {
  isPostSaved,
  toggleSavePost,
  getSavedPosts,
  SAVED_POSTS_UPDATED_EVENT,
} from "@/services/savedPostsService";
import { isGenericContractorName, sanitizeContractorName } from "@/lib/contractorUtils";
import { RealtimeTimeAgo, formatRealtimeTimeAgo, getNowIST } from "@/lib/timeUtils";
import { fallbackToOriginal, thumbnailUrl } from "@/lib/mediaUpload";
import { deleteContractorPost } from "@/services/contractorPostService";
import { publicOrigin } from "@/lib/siteUrl";

export interface FeedMediaItem {
  type: "image" | "video";
  url: string;
  caption?: string;
}

export interface FeedComment {
  id: string;
  authorName: string;
  text: string;
  timeAgo?: string;
  createdAt?: string;
}

export interface FeedPost {
  id: string;
  contractorId: string;
  contractorUserId?: string;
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
  /**
   * Likes stored in the post itself on the server, from before feed_post_likes existed. The
   * database count is added to this, never to likesCount: likesCount already includes this
   * browser's own like, which is also a feed_post_likes row (it was counted twice).
   */
  legacyLikesCount?: number;
  commentsCount: number;
  sharesCount: number;
  comments: FeedComment[];
  /** From feed_post_likes (database). undefined until loaded. */
  likedByMe?: boolean;
  contractorCity?: string;
  contractorAreasServed?: string[];
  rankingScore?: number;
}

const formatTimeAgo = (dateStr?: string): string => {
  return formatRealtimeTimeAgo(dateStr);
};

export const isVideoUrl = (url?: string): boolean => {
  if (!url) return false;
  const clean = url.split("?")[0].toLowerCase();
  return (
    clean.endsWith(".mp4") ||
    clean.endsWith(".webm") ||
    clean.endsWith(".mov") ||
    clean.endsWith(".ogg") ||
    clean.endsWith(".m4v") ||
    clean.startsWith("data:video/") ||
    clean.startsWith("blob:")
  );
};

export const isVideoItem = (item?: FeedMediaItem): boolean => {
  if (!item) return false;
  return item.type === "video" || isVideoUrl(item.url);
};

// Full-screen / Modal Lightbox for viewing photos and videos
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
        aria-label="Close media viewer"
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
            aria-label="Previous media"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onNext();
            }}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-white/80 hover:text-white p-2.5 rounded-full bg-white/10 hover:bg-white/20 transition-all z-10"
            aria-label="Next media"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </>
      )}

      <div
        className="max-w-4xl max-h-[85vh] w-full flex flex-col items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {isVideoItem(current) ? (
          <video
            key={current.url}
            src={current.url}
            controls
            autoPlay
            playsInline
            className="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl bg-black"
          />
        ) : (
          <img
            src={current.url}
            alt="Project photo"
            className="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl"
          />
        )}
        {images.length > 1 && (
          <div className="mt-3 text-xs text-white/70 font-semibold tracking-wider">
            {currentIndex + 1} / {images.length}
          </div>
        )}
      </div>
    </div>
  );
};

/** Where a professional works: their city, else the first area served (onboarding saves the city there). */
const placeOf = (prof: { city?: string | null; areas_served?: string[] | null } | null | undefined): string =>
  prof?.city || (Array.isArray(prof?.areas_served) ? prof.areas_served[0] : "") || "India";

// Helper to sync likes and comments to localStorage contractor posts
// Helper to sync likes and comments to localStorage contractor posts without UI thread blocking
const syncPostInteractionToStorage = (
  postId: string,
  contractorId: string,
  update: { likesCount?: number; comments?: FeedComment[] }
) => {
  try {
    const candidateKeys = [
      contractorId ? `screww_contractor_posts_${contractorId}` : null,
      "screww_feed_contractor_posts",
      "screww_feed_posts_cache",
    ].filter(Boolean) as string[];

    for (const key of candidateKeys) {
      const raw = localStorage.getItem(key);
      if (raw) {
        let parsed: any[] = [];
        try {
          parsed = JSON.parse(raw);
        } catch {
          continue;
        }
        if (Array.isArray(parsed)) {
          let modified = false;
          const updated = parsed.map((p) => {
            if (p.id === postId) {
              modified = true;
              return {
                ...p,
                ...(update.likesCount !== undefined ? { likesCount: update.likesCount } : {}),
                ...(update.comments !== undefined ? { comments: update.comments, commentsCount: update.comments.length } : {}),
              };
            }
            return p;
          });
          if (modified) {
            localStorage.setItem(key, JSON.stringify(updated));
          }
        }
      }
    }
  } catch (e) {
    console.warn("Could not sync post interaction to localStorage:", e);
  }
};

// Single Contractor Feed Card Component
export const FeedPostCard: React.FC<{
  post: FeedPost;
  onOpenLightbox: (images: FeedMediaItem[], index: number) => void;
  onUpdatePost?: (postId: string, update: Partial<FeedPost>) => void;
  isSaved?: boolean;
  onToggleSave?: (post: FeedPost) => void;
  onDeletePost: (postId: string) => void;
}> = ({ post, onOpenLightbox, onUpdatePost, isSaved, onToggleSave, onDeletePost }) => {
  const { user, openAuthModal } = useAuth();
  const cardRef = useRef<HTMLElement>(null);
  const [isInViewport, setIsInViewport] = useState(false);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInViewport(entry.isIntersecting);
      },
      { rootMargin: "600px 0px" } // +/- 1.5 screens buffer
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const [liked, setLiked] = useState(() => {
    return localStorage.getItem(`screww_feed_like_${post.id}`) === "true";
  });
  const [likesCount, setLikesCount] = useState(post.likesCount);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<FeedComment[]>(() => post.comments || []);
  const [newCommentText, setNewCommentText] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [currentMediaIdx, setCurrentMediaIdx] = useState(0);
  const [showFullCaption, setShowFullCaption] = useState(false);
  const [likeAnimation, setLikeAnimation] = useState(false);

  const handleMediaDoubleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!liked) {
      handleToggleLike(e);
    }
    setLikeAnimation(true);
    setTimeout(() => setLikeAnimation(false), 800);
  };

  const isSelf = Boolean(
    user?.id && (user.id === post.contractorId || user.id === post.contractorUserId)
  );

  const targetContractorId =
    (post.contractorId && post.contractorId !== "contractor" && post.contractorId !== "undefined"
      ? post.contractorId
      : null) ||
    (post.contractorUserId && post.contractorUserId !== "contractor" && post.contractorUserId !== "undefined"
      ? post.contractorUserId
      : null) ||
    post.contractorId ||
    "contractor";

  const handleDeletePost = async () => {
    if (!user?.id) return;
    setIsDeleting(true);
    try {
      const saved = await deleteContractorPost(user.id, targetContractorId, post.id);
      try {
        localStorage.setItem(`screww_contractor_posts_${saved.contractorId}`, JSON.stringify(saved.posts));
        localStorage.setItem(`screww_contractor_posts_${user.id}`, JSON.stringify(saved.posts));
        for (const key of ["screww_feed_contractor_posts", "screww_feed_posts_cache"]) {
          const cached = localStorage.getItem(key);
          if (!cached) continue;
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            localStorage.setItem(key, JSON.stringify(parsed.filter((item) => item?.id !== post.id)));
          }
        }
      } catch (cacheError) {
        console.warn("Post deleted, but could not update the local cache:", cacheError);
      }
      setConfirmDelete(false);
      onDeletePost(post.id);
      window.dispatchEvent(new Event("screww_contractor_posts_updated"));
      toast.success("Post removed.");
    } catch (error) {
      console.error("Error deleting post:", error);
      toast.error(error instanceof Error ? error.message : "Failed to delete post. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  };

  // Use parent isSaved prop if provided to eliminate duplicate global listeners
  const [localSavedFallback, setLocalSavedFallback] = useState<boolean>(() => isPostSaved(post.id, user?.id));
  const isPostSavedState = isSaved !== undefined ? isSaved : localSavedFallback;

  const handleToggleSavePost = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      openAuthModal({
        initialMode: "signup",
        title: "Join SCREWW to Save Posts",
        description: "Sign in or create an account to bookmark posts and contractors to your profile.",
        roleHint: "homeowner",
      });
      return;
    }

    if (onToggleSave) {
      onToggleSave(post);
    } else {
      const nextSaved = toggleSavePost(post, user?.id);
      setLocalSavedFallback(nextSaved);
      if (nextSaved) {
        toast.success("Post saved to your profile!");
      } else {
        toast.info("Post removed from saved");
      }
    }
  };


  // Keep local state in sync when parent post updates
  useEffect(() => {
    setLikesCount(post.likesCount);
  }, [post.likesCount]);

  useEffect(() => {
    setLiked(
      post.likedByMe !== undefined ? post.likedByMe : localStorage.getItem(`screww_feed_like_${post.id}`) === "true"
    );
  }, [post.id, post.likedByMe]);

  useEffect(() => {
    setLikesCount(post.likesCount);
  }, [post.likesCount]);

  useEffect(() => {
    setComments(post.comments || []);
  }, [post.comments]);

  const handleToggleLike = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      openAuthModal({
        initialMode: "signup",
        title: "Join SCREWW to Like Posts",
        description: "Sign in or create an account to like contractor projects and save them to your profile.",
        roleHint: "homeowner",
      });
      return;
    }

    const nextLiked = !liked;
    setLiked(nextLiked);
    const nextLikesCount = nextLiked ? likesCount + 1 : Math.max(0, likesCount - 1);
    setLikesCount(nextLikesCount);

    if (nextLiked) {
      localStorage.setItem(`screww_feed_like_${post.id}`, "true");
    } else {
      localStorage.removeItem(`screww_feed_like_${post.id}`);
    }
    localStorage.setItem(`screww_feed_likes_count_${post.id}`, String(nextLikesCount));

    // Update parent state immediately so UI updates without reload
    onUpdatePost?.(post.id, { likesCount: nextLikesCount });

    // Broadcast instant real-time live update to all tabs and connected devices
    broadcastFeedInteraction({
      postId: post.id,
      likesCount: nextLikesCount,
      senderId: user?.id,
    });

    // Sync to localStorage contractor posts (instant-render cache)
    syncPostInteractionToStorage(post.id, post.contractorId, { likesCount: nextLikesCount });

    // Persist: one row per like in feed_post_likes (the database is the source of truth)
    setPostLiked(post.id, post.contractorId, nextLiked).then((ok) => {
      if (!ok) {
        setLiked(!nextLiked);
        setLikesCount(likesCount);
        onUpdatePost?.(post.id, { likesCount });
        toast.error("Could not save your like. Please try again.");
      }
    });

    if (nextLiked) {
      // Notify post author only if it's someone else (never notify self)
      const targetUserId = post.contractorUserId || post.contractorId;
      const isSelf = Boolean(
        user?.id && (user.id === targetUserId || user.id === post.contractorId || user.id === post.contractorUserId)
      );

      if (targetUserId && !isSelf) {
        const notifDedupeKey = `screww_like_notif_${user?.id || "anon"}_${post.id}`;
        if (!sessionStorage.getItem(notifDedupeKey)) {
          sessionStorage.setItem(notifDedupeKey, "true");
          createNotification({
            userId: targetUserId,
            type: "post_like",
            title: "Someone liked your post",
            message: `Someone liked your post "${(post.content || "project update").slice(0, 45)}..."`,
            link: "/feed",
            data: {
              postId: post.id,
              likerId: user?.id,
              contractorId: post.contractorId,
              contractorUserId: post.contractorUserId,
            },
          }).catch(() => {});
        }
      }
    }
  };

  const handleShare = async () => {
    const shareUrl = `${publicOrigin()}/feed?post=${encodeURIComponent(post.id)}`;
    const shareTitle = `${post.contractorName || "Contractor"} on SCREWW Feed`;
    const shareText = post.content
      ? `Check out this project by ${post.contractorName}: "${post.content.slice(0, 90)}..."`
      : `Check out this project update by ${post.contractorName} on SCREWW`;

    let shared = false;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        shared = true;
        toast.success("Post shared successfully!");
      } catch (err: any) {
        if (err?.name === "AbortError") {
          return;
        }
      }
    }

    if (!shared) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(shareUrl);
        } else {
          const input = document.createElement("input");
          input.value = shareUrl;
          document.body.appendChild(input);
          input.select();
          document.execCommand("copy");
          document.body.removeChild(input);
        }
        toast.success("Post link copied to clipboard!");
      } catch {
        toast.error("Could not copy link to clipboard");
      }
    }

    const nextSharesCount = (post.sharesCount || 0) + 1;
    onUpdatePost?.(post.id, { sharesCount: nextSharesCount });
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal({
        initialMode: "signup",
        title: "Join SCREWW to Comment",
        description: "Sign in or create an account to leave a comment on this project.",
        roleHint: "homeowner",
      });
      return;
    }
    if (!newCommentText.trim()) return;

    const author =
      user?.user_metadata?.full_name ||
      (user?.email ? user.email.split("@")[0] : "User");

    const nowIso = getNowIST();
    const newComment: FeedComment = {
      id: "c-" + Date.now() + "-" + Math.random().toString(36).substring(7),
      authorName: author,
      text: newCommentText.trim(),
      createdAt: nowIso,
      timeAgo: "1s",
    };

    const updated = [newComment, ...comments];
    setComments(updated);
    setNewCommentText("");

    localStorage.setItem(`screww_feed_comments_${post.id}`, JSON.stringify(updated));
    localStorage.setItem(`screww_feed_comments_count_${post.id}`, String(updated.length));
    localStorage.setItem(`screww_user_commented_${post.id}`, "true");
    try {
      const existing = JSON.parse(localStorage.getItem("screww_commented_post_ids") || "[]");
      if (!existing.includes(post.id)) {
        existing.push(post.id);
        localStorage.setItem("screww_commented_post_ids", JSON.stringify(existing));
      }
    } catch { /* ignore */ }

    // Update parent state immediately
    onUpdatePost?.(post.id, { comments: updated, commentsCount: updated.length });

    // Broadcast instant real-time live update to all tabs and connected devices
    broadcastFeedInteraction({
      postId: post.id,
      comments: updated,
      newComment,
      commentsCount: updated.length,
      senderId: user?.id,
    });

    // Sync to localStorage contractor posts (instant-render cache)
    syncPostInteractionToStorage(post.id, post.contractorId, { comments: updated });

    // Persist: one row per comment in feed_post_comments
    addPostComment(post.id, post.contractorId, newComment.text, author).then((saved) => {
      if (!saved) {
        toast.error("Your comment could not be saved. Please try again.");
        return;
      }
      // The saved row's id replaces the temporary one, so the comment is never listed twice.
      setComments((prev) => {
        const next = prev.map((c) => (c.id === newComment.id ? { ...c, id: saved.id } : c));
        try {
          localStorage.setItem(`screww_feed_comments_${post.id}`, JSON.stringify(next));
        } catch { /* ignore */ }
        return next;
      });
    });

    toast.success("Comment added!");

    // Notify author only if it's someone else (never notify self)
    const targetUserId = post.contractorUserId || post.contractorId;
    const isSelf = Boolean(
      user?.id && (user.id === targetUserId || user.id === post.contractorId || user.id === post.contractorUserId)
    );
    if (targetUserId && !isSelf) {
      createNotification({
        userId: targetUserId,
        type: "post_comment",
        title: "New comment on your post",
        message: `${author} commented: "${newComment.text.slice(0, 45)}..."`,
        link: "/feed",
        data: {
          postId: post.id,
          commenterName: author,
          commenterId: user?.id,
          contractorId: post.contractorId,
          contractorUserId: post.contractorUserId,
        },
      }).catch(() => {});
    }
  };

  const media = post.media || [];
  const hasMultipleMedia = media.length > 1;
  const currentMedia = media[currentMediaIdx] || media[0];

  return (
    <article ref={cardRef} className="w-full bg-white dark:bg-[#161618] rounded-2xl border border-gray-200/90 dark:border-[#27272a] shadow-md hover:shadow-lg transition-shadow flex flex-col overflow-hidden select-none">
      {/* Header */}
      <div className="p-3 sm:px-4 sm:py-3 pb-2.5 flex items-center justify-between gap-2.5 border-b border-gray-100 dark:border-[#27272a] shrink-0 bg-white dark:bg-[#161618]">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <Link
            to={`/contractor/${targetContractorId}`}
            className="group shrink-0 relative"
            title={`View ${post.contractorName}'s profile`}
          >
            {post.contractorAvatar ? (
              <img
                src={post.contractorAvatar}
                alt={post.contractorName}
                className="h-10 w-10 rounded-full object-cover border border-gray-200 group-hover:ring-2 group-hover:ring-black/20 transition-all shrink-0"
                onError={(e) => {
                  const img = e.currentTarget;
                  img.style.display = "none";
                  const fallback = img.nextElementSibling as HTMLElement;
                  if (fallback) fallback.style.display = "flex";
                }}
              />
            ) : null}
            <div
              className={`h-10 w-10 rounded-full bg-[#242424] text-white items-center justify-center font-display font-black text-sm shrink-0 border border-white shadow-2xs group-hover:ring-2 group-hover:ring-black/20 transition-all ${
                post.contractorAvatar ? "hidden" : "flex"
              }`}
            >
              {(post.contractorName || "C").charAt(0).toUpperCase()}
            </div>
          </Link>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Link
                to={`/contractor/${targetContractorId}`}
                className="font-display font-bold text-sm text-gray-950 dark:text-white hover:text-neutral-700 dark:hover:text-gray-300 transition-colors truncate"
              >
                {post.contractorName}
              </Link>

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
            <p className="text-[11px] text-gray-500 font-medium flex items-center flex-wrap gap-1 leading-tight">
              <span className="font-semibold text-gray-800 truncate max-w-[130px]">{post.trade}</span>
              <span>·</span>
              <RealtimeTimeAgo date={post.createdAt} fallback={post.timeAgo} className="text-gray-400 font-medium" />
            </p>
          </div>
        </div>
        {isSelf && (
          <>
            <button type="button" aria-label="Delete post" onClick={() => setConfirmDelete(true)} className="p-2 text-gray-500 hover:text-red-600">
              <Trash2 className="h-4 w-4" />
            </button>
            <Dialog open={confirmDelete} onOpenChange={(open) => { if (!isDeleting) setConfirmDelete(open); }}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Delete post?</DialogTitle>
                  <DialogDescription>This action cannot be undone.</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button variant="outline" disabled={isDeleting} onClick={() => setConfirmDelete(false)}>Cancel</Button>
                  <Button variant="destructive" disabled={isDeleting} onClick={handleDeletePost}>Confirm Delete</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}
      </div>

      {/* Media Viewport with Instagram-style single frame & photo navigation (only if photos/videos exist) */}
      {media.length > 0 && (
        <div className="relative w-full h-[380px] sm:h-[460px] max-h-[58vh] min-h-[260px] bg-neutral-950 shrink-0 overflow-hidden flex items-center justify-center select-none group">
          {isVideoItem(currentMedia) ? (
            isInViewport ? (
              <video
                key={currentMedia.url}
                src={currentMedia.url}
                controls
                playsInline
                preload="metadata"
                className="w-full h-full object-contain bg-black"
              />
            ) : (
              <div className="w-full h-full bg-neutral-950 flex flex-col items-center justify-center text-neutral-400 gap-2">
                <Play className="h-8 w-8 text-white/50" />
                <span className="text-[11px] font-medium text-neutral-400">Scroll into view to play video</span>
              </div>
            )
          ) : (
            <img
              src={currentMedia.url}
              // Small screens get the 480px thumbnail made at upload time (falls back for older photos).
              srcSet={thumbnailUrl(currentMedia.url) !== currentMedia.url ? `${thumbnailUrl(currentMedia.url)} 480w, ${currentMedia.url} 1600w` : undefined}
              sizes="(max-width: 640px) 100vw, 640px"
              onError={fallbackToOriginal(currentMedia.url)}
              decoding="async"
              alt="Project Showcase"
              className="w-full h-full object-contain sm:object-cover bg-neutral-900 cursor-pointer transition-transform duration-300"
              onDoubleClick={handleMediaDoubleClick}
              onClick={() => onOpenLightbox(media, currentMediaIdx)}
              loading="lazy"
            />
          )}

          {/* Double tap thumbs up animation */}
          {likeAnimation && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20 animate-in zoom-in-50 fade-in duration-200">
              <ThumbsUp className="h-20 w-20 fill-white text-white drop-shadow-2xl animate-pulse" />
            </div>
          )}

          {/* Multiple photo controls */}
          {hasMultipleMedia && (
            <>
              {currentMediaIdx > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentMediaIdx((idx) => Math.max(0, idx - 1));
                  }}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/60 hover:bg-black/85 text-white flex items-center justify-center shadow-lg transition-all z-10 cursor-pointer active:scale-95"
                  aria-label="Previous photo"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}

              {currentMediaIdx < media.length - 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentMediaIdx((idx) => Math.min(media.length - 1, idx + 1));
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/60 hover:bg-black/85 text-white flex items-center justify-center shadow-lg transition-all z-10 cursor-pointer active:scale-95"
                  aria-label="Next photo"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}

              {/* Photo index badge */}
              <div className="absolute top-2.5 right-2.5 bg-black/70 backdrop-blur-xs text-white text-[11px] font-bold px-2 py-0.5 rounded-full z-10">
                {currentMediaIdx + 1}/{media.length}
              </div>

              {/* Dots indicator */}
              <div
                className={`absolute ${
                  isVideoItem(currentMedia) ? "bottom-14" : "bottom-2.5"
                } left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10 pointer-events-none`}
              >
                {media.map((_, i) => (
                  <span
                    key={i}
                    className={`transition-all rounded-full ${
                      i === currentMediaIdx
                        ? "h-1.5 w-3.5 bg-white shadow-xs"
                        : "h-1.5 w-1.5 bg-white/50"
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Clean text-only post content (when contractor posts without photos/videos) */}
      {media.length === 0 && post.content && (
        <div className="px-4 py-3.5 bg-white dark:bg-[#161618] text-sm text-gray-900 dark:text-white leading-relaxed break-words">
          <p className="whitespace-pre-line">
            {post.content.length > 280 && !showFullCaption ? (
              <>
                {post.content.slice(0, 280)}
                <button
                  type="button"
                  onClick={() => setShowFullCaption(true)}
                  className="text-neutral-500 font-bold hover:underline ml-1 cursor-pointer"
                >
                  ...more
                </button>
              </>
            ) : (
              <>
                {post.content}
                {post.content.length > 280 && (
                  <button
                    type="button"
                    onClick={() => setShowFullCaption(false)}
                    className="text-neutral-500 font-bold hover:underline ml-1 cursor-pointer"
                  >
                    less
                  </button>
                )}
              </>
            )}
          </p>
        </div>
      )}

      {/* Actions Bar: Like, Comment, Share */}
      <div className="pl-2 pr-4 py-0 border-t border-gray-100 dark:border-[#27272a] flex items-center justify-between shrink-0 bg-white dark:bg-[#161618]">
        <div className="flex items-center gap-1">
          {/* Like */}
          <button
            type="button"
            onClick={handleToggleLike}
            className={`flex min-h-[44px] items-center gap-1.5 px-2 text-xs font-semibold transition-colors cursor-pointer ${
              liked ? "text-neutral-950 dark:text-white font-bold" : "text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white"
            }`}
            aria-label="Like post"
          >
            <ThumbsUp
              className={`h-4 w-4 transition-transform active:scale-125 ${
                liked ? "fill-neutral-950 dark:fill-white stroke-neutral-950 dark:stroke-white text-neutral-950 dark:text-white" : "text-neutral-600 dark:text-neutral-300"
              }`}
            />
            <span>{likesCount}</span>
          </button>

          {/* Comment */}
          <button
            type="button"
            onClick={() => setShowComments(!showComments)}
            className="flex min-h-[44px] items-center gap-1.5 px-2 text-xs font-semibold text-gray-600 hover:text-primary transition-colors cursor-pointer"
            aria-label="Comment on post"
          >
            <MessageSquare className="h-4 w-4" />
            <span>{comments.length}</span>
          </button>

          {/* Share */}
          <button
            type="button"
            onClick={handleShare}
            className="flex min-h-[44px] items-center gap-1.5 px-2 text-xs font-semibold text-gray-600 hover:text-gray-950 transition-colors cursor-pointer"
            aria-label="Share post"
          >
            <Share2 className="h-4 w-4" />
            <span>{post.sharesCount && post.sharesCount > 0 ? post.sharesCount : "Share"}</span>
          </button>

          {/* Save Post - beside Share option */}
          <button
            type="button"
            onClick={handleToggleSavePost}
            className={`flex min-h-[44px] items-center gap-1.5 px-2 text-xs font-semibold transition-colors cursor-pointer ${
              isPostSavedState
                ? "text-black dark:text-white font-bold"
                : "text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white"
            }`}
            aria-label={isPostSavedState ? "Unsave post" : "Save post"}
            title={isPostSavedState ? "Saved to Profile" : "Save Post"}
          >
            <Bookmark
              className={`h-4 w-4 transition-transform active:scale-125 ${
                isPostSavedState
                  ? "fill-black dark:fill-white stroke-black dark:stroke-white text-black dark:text-white"
                  : "text-neutral-600"
              }`}
            />
            <span>{isPostSavedState ? "Saved" : "Save"}</span>
          </button>
        </div>

        {/* Location tag */}
        <div className="flex items-center gap-1 text-[11px] font-medium text-gray-500">
          <MapPin className="h-3 w-3 text-gray-400 shrink-0" />
          <span className="truncate max-w-[160px]">{post.location}</span>
        </div>
      </div>

      {/* Caption Preview with expandable toggle (only for posts with media attached) */}
      {media.length > 0 && post.content && (
        <div className="px-4 py-2 shrink-0 bg-white dark:bg-[#161618] text-xs text-gray-800 dark:text-gray-200 border-t border-gray-100 dark:border-[#27272a]">
          <p className="leading-relaxed">
            <span className="font-bold text-gray-950 dark:text-white mr-1.5">{post.contractorName}</span>
            {post.content.length > 110 && !showFullCaption ? (
              <>
                {post.content.slice(0, 110)}
                <button
                  type="button"
                  onClick={() => setShowFullCaption(true)}
                  className="text-neutral-500 font-bold hover:underline ml-1 cursor-pointer"
                >
                  ...more
                </button>
              </>
            ) : (
              <>
                {post.content}
                {post.content.length > 110 && (
                  <button
                    type="button"
                    onClick={() => setShowFullCaption(false)}
                    className="text-neutral-500 font-bold hover:underline ml-1 cursor-pointer"
                  >
                    less
                  </button>
                )}
              </>
            )}
          </p>
        </div>
      )}

      {/* Expandable Comments Drawer inside card */}
      {showComments && (
        <div className="border-t border-gray-100 dark:border-[#27272a] bg-gray-50/90 dark:bg-[#141416] p-3 space-y-2.5 shrink-0 max-h-44 overflow-y-auto animate-in fade-in duration-150">
          <form onSubmit={handleAddComment} className="flex items-center gap-2">
            <Input
              type="text"
              placeholder="Write a comment..."
              value={newCommentText}
              onChange={(e) => setNewCommentText(e.target.value)}
              className="h-8 text-xs bg-white dark:bg-[#18181b] border-gray-300 dark:border-[#2e2e32] dark:text-white"
            />
            <Button
              type="submit"
              size="sm"
              disabled={!newCommentText.trim()}
              className="h-8 px-2.5 bg-black text-white hover:bg-neutral-800 text-xs font-bold"
            >
              <Send className="h-3 w-3" />
            </Button>
          </form>

          {comments.length > 0 ? (
            <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
              {comments.map((comment) => (
                <div
                  key={comment.id}
                  className="p-2 rounded-lg bg-white dark:bg-[#18181b] border border-gray-200/70 dark:border-[#27272a] text-xs text-gray-800 dark:text-gray-200 space-y-0.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-gray-900 dark:text-white text-[11px]">{comment.authorName}</span>
                    <RealtimeTimeAgo date={comment.createdAt} fallback={comment.timeAgo} className="text-[9px] text-gray-400 font-medium" />
                  </div>
                  <p className="text-gray-700 dark:text-gray-300 text-xs leading-tight">{comment.text}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-gray-400 text-center py-1">
              No comments yet. Start the conversation!
            </p>
          )}
        </div>
      )}
    </article>
  );
};

// Main Feed Page
const Feed = () => {
  const navigate = useNavigate();
  const { postId: routePostId } = useParams<{ postId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const targetPostId = routePostId || searchParams.get("post") || null;

  const { user, role, loading, openAuthModal } = useAuth();
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activePostIndex, setActivePostIndex] = useState(0);

  // Single shared post lookup if targetPostId is present in URL
  const targetPost = useMemo(() => {
    if (!targetPostId) return null;
    return posts.find((p) => p.id === targetPostId) || null;
  }, [targetPostId, posts]);
  const [showComposerModal, setShowComposerModal] = useState(false);
  const feedContainerRef = useRef<HTMLDivElement>(null);
  const isInitialLoadRef = useRef(true);
  const [lightboxState, setLightboxState] = useState<{
    isOpen: boolean;
    images: FeedMediaItem[];
    index: number;
  }>({
    isOpen: false,
    images: [],
    index: 0,
  });

  const refreshCycleRef = useRef(0);
  const previousTopPostIdsRef = useRef<Set<string>>(new Set());

  const [isContractorInDb, setIsContractorInDb] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    supabase
      .from("contractor_profiles")
      .select("id")
      .or(`user_id.eq.${user.id},id.eq.${user.id}`)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.id) setIsContractorInDb(true);
      });
  }, [user]);

  // Centralized saved posts tracking for all cards to avoid 40+ global event listeners
  const [savedPostIds, setSavedPostIds] = useState<Set<string>>(() => {
    return new Set(getSavedPosts(user?.id).map((p) => p.id));
  });

  useEffect(() => {
    const syncSaved = () => {
      setSavedPostIds(new Set(getSavedPosts(user?.id).map((p) => p.id)));
    };
    syncSaved();
    window.addEventListener(SAVED_POSTS_UPDATED_EVENT, syncSaved);
    window.addEventListener("storage", syncSaved);
    return () => {
      window.removeEventListener(SAVED_POSTS_UPDATED_EVENT, syncSaved);
      window.removeEventListener("storage", syncSaved);
    };
  }, [user?.id]);

  const handleToggleSavePost = (postToSave: FeedPost) => {
    if (!user) {
      openAuthModal({
        initialMode: "signup",
        title: "Join SCREWW to Save Posts",
        description: "Sign in or create an account to bookmark posts and contractors to your profile.",
        roleHint: "homeowner",
      });
      return;
    }
    const isNowSaved = toggleSavePost(postToSave, user?.id);
    setSavedPostIds((prev) => {
      const next = new Set(prev);
      if (isNowSaved) {
        next.add(postToSave.id);
        toast.success("Post saved to your profile!");
      } else {
        next.delete(postToSave.id);
        toast.info("Post removed from saved");
      }
      return next;
    });
  };

  // Strictly check if current logged in user is a contractor (homeowners never see analytics or composer)
  const isContractorUser = useMemo(() => {
    if (!user) return false;
    if (isContractorInDb) return true;
    return isContractorAccount(user, role);
  }, [user, role, isContractorInDb]);

  // Fetch only REAL contractor posts from Supabase and verified localStorage posts
  const loadRealPosts = useCallback(async (isSilent = false, isRefresh = false) => {
    if (isRefresh) {
      setIsLoading(true);
      refreshCycleRef.current += 1;
    } else if (!isSilent && isInitialLoadRef.current) {
      setIsLoading(true);
    }
    try {
      const postsMap = new Map<string, FeedPost>();

      // Helper to merge local cached likes and comments with remote/stored posts
      const resolvePostEngagement = (postId: string, rawLikesCount: any, rawComments: any) => {
        const normalizeComment = (c: any): FeedComment => {
          const createdAt =
            c.createdAt ||
            c.created_at ||
            (typeof c.id === "string" && c.id.startsWith("c-")
              ? getNowIST(parseInt(c.id.split("-")[1], 10))
              : undefined);

          return {
            id: String(c.id || `c-${Math.random().toString(36).substring(7)}`),
            authorName: c.authorName || c.author_name || "User",
            text: c.text || c.content || "",
            createdAt,
            timeAgo: formatRealtimeTimeAgo(createdAt || c.timeAgo),
          };
        };

        let mergedComments: FeedComment[] = Array.isArray(rawComments)
          ? rawComments.map(normalizeComment)
          : [];

        try {
          const localCommentsRaw = localStorage.getItem(`screww_feed_comments_${postId}`);
          if (localCommentsRaw) {
            const localComments = JSON.parse(localCommentsRaw);
            if (Array.isArray(localComments)) {
              const commentMap = new Map<string, FeedComment>();
              mergedComments.forEach((c) => commentMap.set(c.id, c));
              localComments.forEach((c) => {
                const norm = normalizeComment(c);
                if (!commentMap.has(norm.id)) {
                  commentMap.set(norm.id, norm);
                }
              });
              mergedComments = Array.from(commentMap.values());
            }
          }
        } catch { /* ignore */ }

        let resolvedLikes = typeof rawLikesCount === "number" ? Math.max(0, rawLikesCount) : 0;
        try {
          const isUserLiked = localStorage.getItem(`screww_feed_like_${postId}`) === "true";
          if (isUserLiked && resolvedLikes === 0) {
            resolvedLikes = 1;
          }
        } catch { /* ignore */ }

        return {
          comments: mergedComments,
          commentsCount: mergedComments.length,
          likesCount: resolvedLikes,
        };
      };

      // 1. Fetch remote posts from Supabase contractor_profiles
      const verifiedContractorsMap = new Map<string, boolean>();
      const validContractorIds = new Set<string>();
      let dbContractorsLoaded = false;

      // Populate local contractor profile data for active user session without scanning all keys
      const localContractorMap = new Map<string, any>();
      try {
        if (user?.id) {
          const userProf = localStorage.getItem(`screww_contractor_profile_${user.id}`);
          if (userProf) {
            try {
              const parsed = JSON.parse(userProf);
              if (parsed?.id) localContractorMap.set(parsed.id, parsed);
              if (parsed?.user_id) localContractorMap.set(parsed.user_id, parsed);
              localContractorMap.set(user.id, parsed);
            } catch { /* ignore */ }
          }
        }
      } catch { /* ignore */ }

      let userProfilesMap: Record<string, any> = {};
      const contractorProfilesMap = new Map<string, any>();

      try {
        const { data: contractorProfiles, error } = await supabase
          .from("contractor_profiles")
          .select("id, user_id, business_name, category, city, areas_served, years_experience, is_verified, approval_status, banner_url, portfolio_images, reference_contacts, created_at")
          .order("created_at", { ascending: false })
          .limit(60);

        if (!error && Array.isArray(contractorProfiles)) {
          dbContractorsLoaded = true;

          // Fetch profiles table directly for all contractor user_ids to guarantee real DP is fetched
          const userIds = contractorProfiles.map((c: any) => c.user_id).filter(Boolean);
          if (userIds.length > 0) {
            try {
              const { data: pData } = await supabase
                .from("public_profiles")
                .select("id, avatar_url, full_name")
                .in("id", userIds);
              if (pData) {
                userProfilesMap = Object.fromEntries(pData.map((p: any) => [p.id, p]));
              }
            } catch (e) {
              console.warn("Could not fetch supplementary profiles map in Feed:", e);
            }
          }

          for (const profile of contractorProfiles) {
            validContractorIds.add(profile.id);
            if (profile.user_id) validContractorIds.add(profile.user_id);
            contractorProfilesMap.set(profile.id, profile);
            if (profile.user_id) contractorProfilesMap.set(profile.user_id, profile);

            const isTrulyVerified = Boolean(profile.is_verified);
            verifiedContractorsMap.set(profile.id, isTrulyVerified);
            if (profile.user_id) verifiedContractorsMap.set(profile.user_id, isTrulyVerified);
          }
        }
      } catch (remoteErr) {
        console.warn("Could not load contractors from Supabase:", remoteErr);
      }

      // Helper function to resolve the contractor's authoritative profile DP:
      // If contractor has DP -> keep that DP. Else -> keep empty so first letter is shown.
      const resolveContractorAvatar = (
        contractorId?: string,
        contractorUserId?: string,
        profileRecord?: any
      ): string => {
        const pUserId = contractorUserId || profileRecord?.user_id;

        // 1. Authoritative Supabase profiles table (where real uploaded profile DP lives)
        const profileAvatar = pUserId ? userProfilesMap[pUserId]?.avatar_url : null;
        if (profileAvatar && !profileAvatar.includes("placeholder") && !profileAvatar.includes("contr_1") && !profileAvatar.startsWith("/screww/")) {
          return profileAvatar;
        }

        // 2. Current logged-in user if this is their post/profile
        if (user && (user.id === contractorUserId || user.id === contractorId)) {
          const uAvatar = user.user_metadata?.avatar_url;
          if (uAvatar && !uAvatar.includes("placeholder") && !uAvatar.includes("contr_1") && !uAvatar.startsWith("/screww/")) {
            return uAvatar;
          }
        }

        // 3. Local storage contractor profile (latest saved DP in browser)
        const localProf = (contractorId ? localContractorMap.get(contractorId) : null) ||
                          (contractorUserId ? localContractorMap.get(contractorUserId) : null);
        if (localProf?.avatar_url && !localProf.avatar_url.includes("placeholder") && !localProf.avatar_url.includes("contr_1") && !localProf.avatar_url.startsWith("/screww/")) {
          return localProf.avatar_url;
        }

        // 4. contractor_profiles reference_contacts JSON
        const dbRec = profileRecord || (contractorId ? contractorProfilesMap.get(contractorId) : null) || (contractorUserId ? contractorProfilesMap.get(contractorUserId) : null);
        const refAvatar = (dbRec?.reference_contacts as any)?.avatar_url;
        if (refAvatar && !refAvatar.includes("placeholder") && !refAvatar.includes("contr_1") && !refAvatar.startsWith("/screww/")) {
          return refAvatar;
        }

        // 5. Direct contractor_profiles column if present
        if (dbRec?.avatar_url && !dbRec.avatar_url.includes("placeholder") && !dbRec.avatar_url.includes("contr_1") && !dbRec.avatar_url.startsWith("/screww/")) {
          return dbRec.avatar_url;
        }

        // Contractor did not keep a DP -> return empty string to show first letter!
        return "";
      };

      // Helper function to resolve the contractor's authoritative, real name
      const resolveContractorName = (
        contractorId?: string,
        contractorUserId?: string,
        profileRecord?: any,
        postName?: string
      ): string => {
        const dbRec = profileRecord || (contractorId ? contractorProfilesMap.get(contractorId) : null) || (contractorUserId ? contractorProfilesMap.get(contractorUserId) : null);
        const pUserId = contractorUserId || profileRecord?.user_id || dbRec?.user_id;

        // 1. If currently logged in user is this contractor
        if (user && (user.id === contractorUserId || user.id === contractorId || (pUserId && user.id === pUserId))) {
          const uBiz = user.user_metadata?.business_name;
          if (uBiz && !isGenericContractorName(uBiz)) return uBiz.trim();
          const uName = user.user_metadata?.full_name;
          if (uName && !isGenericContractorName(uName)) return uName.trim();
        }

        // 2. Supabase profiles table full_name (the real user's actual registered personal or business name)
        if (pUserId && userProfilesMap[pUserId]?.full_name) {
          const fn = userProfilesMap[pUserId].full_name;
          if (fn && !isGenericContractorName(fn)) {
            return fn.trim();
          }
        }

        // 3. Local storage contractor profile (latest edited name)
        const localProf = (contractorId ? localContractorMap.get(contractorId) : null) ||
                          (contractorUserId ? localContractorMap.get(contractorUserId) : null) ||
                          (pUserId ? localContractorMap.get(pUserId) : null);
        if (localProf) {
          if (localProf.business_name && !isGenericContractorName(localProf.business_name)) {
            return localProf.business_name.trim();
          }
          if (localProf.full_name && !isGenericContractorName(localProf.full_name)) {
            return localProf.full_name.trim();
          }
          if (localProf.name && !isGenericContractorName(localProf.name)) {
            return localProf.name.trim();
          }
        }

        // 4. Contractor database business_name (if customized and not the generic default)
        if (dbRec?.business_name && !isGenericContractorName(dbRec.business_name)) {
          return dbRec.business_name.trim();
        }

        // 5. Reference contacts JSON
        const refs = dbRec?.reference_contacts as any;
        if (typeof refs === "object") {
          if (refs?.business_name && !isGenericContractorName(refs.business_name)) return refs.business_name.trim();
          if (refs?.full_name && !isGenericContractorName(refs.full_name)) return refs.full_name.trim();
          if (refs?.contractor_name && !isGenericContractorName(refs.contractor_name)) return refs.contractor_name.trim();
          if (refs?.name && !isGenericContractorName(refs.name)) return refs.name.trim();
        }

        // 6. Post snapshot name (if not generic)
        if (postName && !isGenericContractorName(postName)) {
          return postName.trim();
        }

        // 7. If postName is present, preserve it
        if (postName && postName.trim() && !isGenericContractorName(postName)) {
          return postName.trim();
        }

        // 8. If dbRec has any business_name at all, use it
        if (dbRec?.business_name && dbRec.business_name.trim()) {
          return dbRec.business_name.trim();
        }

        return "Contractor";
      };

      // Helper: always resolve the contractor's current trade from their profile (never from post snapshot)
      // This prevents the same contractor appearing with different trade names across posts.
      const resolveContractorTrade = (
        profileRecord?: any,
        contractorId?: string,
        contractorUserId?: string,
        postTradeFallback?: string
      ): string => {
        // 1. Authoritative DB profile category
        const dbRec =
          profileRecord ||
          (contractorId ? contractorProfilesMap.get(contractorId) : null) ||
          (contractorUserId ? contractorProfilesMap.get(contractorUserId) : null);
        if (dbRec?.category && dbRec.category !== "general") {
          const cat = String(dbRec.category);
          // Map raw DB value to a friendly label
          const match = [
            { value: "builder", label: "Builder" },
            { value: "interior_designer", label: "Interior Designer" },
            { value: "carpenter", label: "Carpenter" },
            { value: "electrician", label: "Electrician" },
            { value: "plumber", label: "Plumber" },
            { value: "mason", label: "Mason" },
            { value: "painter", label: "Painter" },
            { value: "tiler", label: "Tiler & Flooring" },
            { value: "architect", label: "Architect" },
            { value: "general", label: "General Contractor" },
          ].find((t) => t.value === cat);
          return match ? match.label : cat.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
        }
        // 2. Local storage profile category
        const localRec =
          (contractorId ? localContractorMap.get(contractorId) : null) ||
          (contractorUserId ? localContractorMap.get(contractorUserId) : null);
        if (localRec?.category && localRec.category !== "general") {
          return localRec.category.replace(/_/g, " ").replace(/\b\w/g, (l: string) => l.toUpperCase());
        }
        // 3. Post snapshot trade (last resort — avoids stale mismatch but acceptable if profile has no category)
        if (postTradeFallback && postTradeFallback !== "Contractor") return postTradeFallback;
        return "Contractor";
      };

      // 1b. Process posts from database contractor profiles
      for (const [profId, profile] of contractorProfilesMap.entries()) {
        if (profId !== profile.id) continue; // avoid processing same profile twice

        const refs = profile.reference_contacts as any;
        const remotePosts =
          (Array.isArray(refs?.social_posts) && refs.social_posts.length > 0 ? refs.social_posts : null) ||
          (Array.isArray((profile as any).posts) && (profile as any).posts.length > 0 ? (profile as any).posts : null) ||
          (Array.isArray((profile as any).portfolio_posts) ? (profile as any).portfolio_posts : []);

        if (Array.isArray(remotePosts)) {
          for (const p of remotePosts) {
            if (!p || !p.content) continue;
            if (typeof p.id === "string" && (p.id.startsWith("seed_post_") || p.id.startsWith("feed-") || p.id.startsWith("post_builder_boyina") || p.id.startsWith("post_sample_"))) continue;

            const mediaItems: FeedMediaItem[] = [];
            if (Array.isArray(p.media)) {
              for (const m of p.media) {
                if (typeof m === "string" && m.trim()) {
                  mediaItems.push({
                    type: isVideoUrl(m) ? "video" : "image",
                    url: m.trim(),
                  });
                } else if (m && typeof m === "object") {
                  const url = m.url || m.afterUrl;
                  if (url) {
                    mediaItems.push({
                      type: m.type === "video" || isVideoUrl(url) ? "video" : "image",
                      url,
                    });
                  }
                }
              }
            }

            const vidUrl = p.videoUrl || p.video_url || p.video;
            if (typeof vidUrl === "string" && vidUrl.trim() && !mediaItems.some((mi) => mi.url === vidUrl.trim())) {
              mediaItems.unshift({
                type: "video",
                url: vidUrl.trim(),
              });
            }

            const postId = p.id || `post-${profile.id}-${Math.random()}`;
            const engagement = resolvePostEngagement(postId, p.likesCount, p.comments);
            const rawAvatar = resolveContractorAvatar(profile.id, profile.user_id, profile);
            const resolvedName = resolveContractorName(profile.id, profile.user_id, profile, p.contractorName);

            const isTrulyVerified = Boolean(profile.is_verified);

            const feedPost: FeedPost = {
              id: postId,
              contractorId: profile.id,
              contractorUserId: profile.user_id || profile.id,
              contractorName: resolvedName,
              contractorAvatar: rawAvatar,
              isVerified: isTrulyVerified,
              trade: resolveContractorTrade(profile, profile.id, profile.user_id, p.trade),
              experience: profile.years_experience ? `${profile.years_experience}+ years` : "Professional",
              location: placeOf(profile),
              contractorCity: profile.city || undefined,
              contractorAreasServed: Array.isArray(profile.areas_served) ? profile.areas_served : undefined,
              timeAgo: formatTimeAgo(p.createdAt),
              createdAt: p.createdAt || profile.created_at,
              content: p.content,
              projectTag: `${resolveContractorTrade(profile, profile.id, profile.user_id, p.trade)} · ${placeOf(profile)}`,
              media: mediaItems,
              likesCount: engagement.likesCount,
              legacyLikesCount: typeof p.likesCount === "number" ? Math.max(0, p.likesCount) : 0,
              commentsCount: engagement.commentsCount,
              sharesCount: typeof p.sharesCount === "number" ? p.sharesCount : 0,
              comments: engagement.comments,
            };

            postsMap.set(feedPost.id, feedPost);
          }
        }

        // 1c. If contractor has portfolio_images, allow multiple showcase posts to sit in feed
        const portfolioImgs = Array.isArray((profile as any).portfolio_images) ? (profile as any).portfolio_images : [];
        if (portfolioImgs.length > 0) {
          const chunkSize = 3;
          for (let cIdx = 0; cIdx < portfolioImgs.length; cIdx += chunkSize) {
            const chunk = portfolioImgs.slice(cIdx, cIdx + chunkSize);
            const chunkNum = Math.floor(cIdx / chunkSize);
            const postId = `portfolio-${profile.id}-${chunkNum}`;
            if (!postsMap.has(postId)) {
              const rawAvatar = resolveContractorAvatar(profile.id, profile.user_id, profile);
              const resolvedName = resolveContractorName(profile.id, profile.user_id, profile);
              const isTrulyVerified = Boolean(profile.is_verified);
              const engagement = resolvePostEngagement(postId, 0, []);

              const mediaItems: FeedMediaItem[] = chunk
                .filter((img: any) => typeof img === "string" && img.trim())
                .map((img: string) => ({
                  type: isVideoUrl(img) ? "video" : "image",
                  url: img.trim(),
                }));

              if (mediaItems.length > 0) {
                postsMap.set(postId, {
                  id: postId,
                  contractorId: profile.id,
                  contractorUserId: profile.user_id || profile.id,
                  contractorName: resolvedName,
                  contractorAvatar: rawAvatar,
                  isVerified: isTrulyVerified,
                  trade: resolveContractorTrade(profile, profile.id, profile.user_id),
                  experience: profile.years_experience ? `${profile.years_experience}+ years` : "Professional",
                  location: placeOf(profile),
                  contractorCity: profile.city || undefined,
                  contractorAreasServed: Array.isArray(profile.areas_served) ? profile.areas_served : undefined,
                  timeAgo: formatTimeAgo(profile.created_at),
                  createdAt: profile.created_at,
                  content: chunkNum === 0 
                    ? `Showcase project and portfolio work by ${resolvedName}.`
                    : `Completed project craft and workmanship by ${resolvedName}.`,
                  projectTag: `${resolveContractorTrade(profile, profile.id, profile.user_id)} · ${placeOf(profile)}`,
                  media: mediaItems,
                  likesCount: engagement.likesCount,
                  commentsCount: engagement.commentsCount,
                  sharesCount: 0,
                  comments: engagement.comments,
                });
              }
            }
          }
        }
      }

      // 2. Fetch real contractor posts saved in localStorage from current contractor session
      try {
        const candidatePostKeys = [
          user?.id ? `screww_contractor_posts_${user.id}` : null,
          "screww_feed_contractor_posts",
        ].filter(Boolean) as string[];

        for (const key of candidatePostKeys) {
          const raw = localStorage.getItem(key);
          if (raw) {
            let parsed: any[] = [];
            try {
              parsed = JSON.parse(raw);
            } catch {
              continue;
            }

            if (Array.isArray(parsed)) {
              const contractorKeyId = key.replace("screww_contractor_posts_", "");

                for (const p of parsed) {
                  if (!p || !p.content) continue;
                  // Filter out any mock/seed posts
                  if (typeof p.id === "string" && (p.id.startsWith("seed_post_") || p.id.startsWith("feed-") || p.id.startsWith("post_builder_boyina") || p.id.startsWith("post_sample_"))) continue;

                  const postContractorId = p.contractorId || contractorKeyId;

                  // If this post was ALREADY loaded from Supabase database, DO NOT overwrite it!
                  if (postsMap.has(p.id)) {
                    continue;
                  }

                  const mediaItems: FeedMediaItem[] = [];
                  if (Array.isArray(p.media)) {
                    for (const m of p.media) {
                      if (typeof m === "string" && m.trim()) {
                        mediaItems.push({
                          type: isVideoUrl(m) ? "video" : "image",
                          url: m.trim(),
                        });
                      } else if (m && typeof m === "object") {
                        const url = m.url || m.afterUrl;
                        if (url) {
                          mediaItems.push({
                            type: m.type === "video" || isVideoUrl(url) ? "video" : "image",
                            url,
                          });
                        }
                      }
                    }
                  }

                  const vidUrl = p.videoUrl || p.video_url || p.video;
                  if (typeof vidUrl === "string" && vidUrl.trim() && !mediaItems.some((mi) => mi.url === vidUrl.trim())) {
                    mediaItems.unshift({
                      type: "video",
                      url: vidUrl.trim(),
                    });
                  }

                  const engagement = resolvePostEngagement(p.id, p.likesCount, p.comments);
                  const localProf = localContractorMap.get(postContractorId) || (p.contractorUserId ? localContractorMap.get(p.contractorUserId) : null);
                  const dbProf = contractorProfilesMap.get(postContractorId) || (p.contractorUserId ? contractorProfilesMap.get(p.contractorUserId) : null);

                  let isContractorVerified = false;
                  if (postContractorId && verifiedContractorsMap.has(postContractorId)) {
                    isContractorVerified = Boolean(verifiedContractorsMap.get(postContractorId));
                  } else if (dbProf) {
                    isContractorVerified = Boolean(dbProf.is_verified);
                  } else if (localProf) {
                    isContractorVerified = Boolean(localProf.is_verified);
                  }

                  const rawAvatar = resolveContractorAvatar(postContractorId, p.contractorUserId, dbProf);

                  const resolvedName = resolveContractorName(postContractorId, p.contractorUserId, dbProf, p.contractorName);

                  const validPostContractorId =
                    (postContractorId && postContractorId !== "contractor" && postContractorId !== "undefined"
                      ? postContractorId
                      : null) ||
                    (p.contractorUserId && p.contractorUserId !== "contractor" && p.contractorUserId !== "undefined"
                      ? p.contractorUserId
                      : null) ||
                    dbProf?.id ||
                    dbProf?.user_id ||
                    localProf?.id ||
                    localProf?.user_id ||
                    (contractorProfilesMap.size > 0 ? contractorProfilesMap.keys().next().value : "contractor");

                  const feedPost: FeedPost = {
                    id: p.id,
                    contractorId: validPostContractorId,
                    contractorUserId: p.contractorUserId || validPostContractorId,
                    contractorName: resolvedName,
                    contractorAvatar: rawAvatar,
                    isVerified: isContractorVerified,
                    trade: resolveContractorTrade(dbProf, postContractorId, p.contractorUserId, p.trade),
                    experience: dbProf?.years_experience ? `${dbProf.years_experience}+ years` : "Professional",
                    location: placeOf(dbProf),
                    contractorCity: dbProf?.city || undefined,
                    contractorAreasServed: Array.isArray(dbProf?.areas_served) ? dbProf.areas_served : undefined,
                    timeAgo: formatTimeAgo(p.createdAt),
                    createdAt: p.createdAt,
                    content: p.content,
                    projectTag: `${resolveContractorTrade(dbProf, postContractorId, p.contractorUserId, p.trade)} · Recent`,
                    media: mediaItems,
                    likesCount: engagement.likesCount,
                    commentsCount: engagement.commentsCount,
                    sharesCount: typeof p.sharesCount === "number" ? p.sharesCount : 0,
                    comments: engagement.comments,
                  };

                  postsMap.set(feedPost.id, feedPost);
                }
              }
            }
          }
        } catch (localErr) {
        console.warn("Could not load posts from localStorage:", localErr);
      }

      // Guarantee shared target post is included if requested via URL
      if (targetPostId && !postsMap.has(targetPostId)) {
        try {
          const { data: allProf } = await supabase
            .from("contractor_profiles")
            .select("id, user_id, business_name, category, city, areas_served, years_experience, is_verified, approval_status, banner_url, portfolio_images, reference_contacts, created_at");

          if (Array.isArray(allProf)) {
            for (const prof of allProf) {
              const refs = prof.reference_contacts as any;
              const spList = Array.isArray(refs?.social_posts) ? refs.social_posts : [];
              const match = spList.find((sp: any) => sp && sp.id === targetPostId);
              if (match) {
                const mediaItems: FeedMediaItem[] = [];
                if (Array.isArray(match.media)) {
                  for (const m of match.media) {
                    if (typeof m === "string" && m.trim()) {
                      mediaItems.push({ type: isVideoUrl(m) ? "video" : "image", url: m.trim() });
                    } else if (m && typeof m === "object") {
                      const u = m.url || m.afterUrl;
                      if (u) mediaItems.push({ type: m.type === "video" || isVideoUrl(u) ? "video" : "image", url: u });
                    }
                  }
                }
                const vid = match.videoUrl || match.video_url || match.video;
                if (typeof vid === "string" && vid.trim() && !mediaItems.some((mi) => mi.url === vid.trim())) {
                  mediaItems.unshift({ type: "video", url: vid.trim() });
                }
                const engagement = resolvePostEngagement(targetPostId, match.likesCount, match.comments);
                const rawAvatar = resolveContractorAvatar(prof.id, prof.user_id, prof);
                const resolvedName = resolveContractorName(prof.id, prof.user_id, prof, match.contractorName);

                postsMap.set(targetPostId, {
                  id: targetPostId,
                  contractorId: prof.id,
                  contractorUserId: prof.user_id || prof.id,
                  contractorName: resolvedName,
                  contractorAvatar: rawAvatar,
                  isVerified: Boolean(prof.is_verified),
                  trade: resolveContractorTrade(prof, prof.id, prof.user_id, match.trade),
                  experience: prof.years_experience ? `${prof.years_experience}+ years` : "Professional",
                  location: placeOf(prof),
                  contractorCity: prof.city || undefined,
                  timeAgo: formatTimeAgo(match.createdAt),
                  createdAt: match.createdAt || prof.created_at,
                  content: match.content,
                  projectTag: `${resolveContractorTrade(prof, prof.id, prof.user_id, match.trade)} · ${placeOf(prof)}`,
                  media: mediaItems,
                  likesCount: engagement.likesCount,
                  commentsCount: engagement.commentsCount,
                  sharesCount: typeof match.sharesCount === "number" ? match.sharesCount : 0,
                  comments: engagement.comments,
                });
                break;
              }
            }
          }
        } catch (e) {
          console.warn("Could not load target shared post from Supabase:", e);
        }
      }

      // Fetch authenticated homeowner ranking signals
      const signals = await fetchHomeownerRankingSignals(user);

      const rankOptions: RankFeedOptions = isRefresh
        ? {
            refreshCycle: refreshCycleRef.current,
            dampedPostIds: previousTopPostIdsRef.current,
          }
        : {};

      // Calculate personalized ranking scores and apply candidate diversity algorithm
      const ranked = rankFeedPosts(
        Array.from(postsMap.values()),
        signals,
        undefined,
        undefined,
        rankOptions
      );

      // Remember current top post IDs so subsequent refresh can rotate other posts to top
      previousTopPostIdsRef.current = new Set(
        ranked.slice(0, Math.min(8, ranked.length)).map((p) => p.id)
      );

      // Record seen impressions for top ranked posts
      ranked.slice(0, 10).forEach((p) => {
        recordFeedImpression(p.id, user?.id);
      });

      if (isRefresh) {
        // Natural brief delay for smooth loading UX
        await new Promise((resolve) => setTimeout(resolve, 250));
      }

      setPosts(ranked);
      try {
        localStorage.setItem("screww_feed_cached_posts_v1", JSON.stringify(ranked));
      } catch { /* ignore */ }

      // Merge likes / comments stored in the database (feed_post_likes / feed_post_comments).
      fetchPostInteractions(ranked.map((p) => p.id))
        .then(({ stats, comments }) => {
          if (stats.size === 0 && comments.size === 0) return;
          setPosts((prev) =>
            prev.map((p) => {
              const st = stats.get(p.id);
              const dbComments = comments.get(p.id) || [];
              const dbIds = new Set(dbComments.map((c) => c.id));
              // A comment typed in a browser has a temporary "c-..." id there (and in the live
              // broadcast to other viewers) until the saved row replaces it. Same author and text
              // as a saved comment = the same comment.
              const isSavedCopy = (c: FeedComment) =>
                String(c.id).startsWith("c-") &&
                dbComments.some((d) => d.authorName === c.authorName && d.text.trim() === (c.text || "").trim());
              const merged: FeedComment[] = [
                ...dbComments.map((c) => ({ id: c.id, authorName: c.authorName, text: c.text, createdAt: c.createdAt })),
                ...(p.comments || []).filter((c) => !dbIds.has(c.id) && !isSavedCopy(c)),
              ];
              return {
                ...p,
                // likes kept in the post JSON before the migration + rows in feed_post_likes
                likesCount: st ? (p.legacyLikesCount || 0) + st.likesCount : p.likesCount,
                likedByMe: st ? st.likedByMe : p.likedByMe,
                comments: merged,
                commentsCount: merged.length,
              };
            })
          );
        })
        .catch(() => {});

      if (isRefresh) {
        window.scrollTo({ top: 0, behavior: "smooth" });
        if (feedContainerRef.current) {
          feedContainerRef.current.scrollTo({ top: 0, behavior: "smooth" });
        }
        setActivePostIndex(0);
      }
    } finally {
      setIsLoading(false);
      isInitialLoadRef.current = false;
    }
  }, [user, targetPostId]);

  // Real-time parent post updater for instant likes and comments
  const handleUpdatePost = useCallback((postId: string, update: Partial<FeedPost>) => {
    setPosts((prevPosts) =>
      prevPosts.map((p) => {
        if (p.id === postId) {
          return {
            ...p,
            ...update,
          };
        }
        return p;
      })
    );
  }, []);

  useEffect(() => {
    loadRealPosts();

    // Subscribe to real-time live interactions across all users and tabs
    const unsubscribeLiveInteractions = subscribeToLiveFeedInteractions((interaction) => {
      setPosts((prevPosts) =>
        prevPosts.map((p) => {
          if (p.id === interaction.postId) {
            const updatedLikes =
              interaction.likesCount !== undefined ? interaction.likesCount : p.likesCount;

            let updatedComments = p.comments;
            if (Array.isArray(interaction.comments)) {
              const cMap = new Map<string, FeedComment>();
              p.comments.forEach((c) => cMap.set(c.id, c));
              interaction.comments.forEach((c: any) => {
                const createdAt =
                  c.createdAt ||
                  c.created_at ||
                  (typeof c.id === "string" && c.id.startsWith("c-")
                    ? getNowIST(parseInt(c.id.split("-")[1], 10))
                    : undefined);

                cMap.set(c.id, {
                  id: String(c.id),
                  authorName: c.authorName || c.author_name || "User",
                  text: c.text || c.content || "",
                  createdAt,
                  timeAgo: formatRealtimeTimeAgo(createdAt || c.timeAgo),
                });
              });
              updatedComments = Array.from(cMap.values());
            } else if (interaction.newComment) {
              const nc = interaction.newComment;
              const createdAt = nc.createdAt || getNowIST();
              const normalized: FeedComment = {
                id: String(nc.id),
                authorName: nc.authorName || "User",
                text: nc.text,
                createdAt,
                timeAgo: formatRealtimeTimeAgo(createdAt),
              };
              if (!p.comments.some((c) => c.id === normalized.id)) {
                updatedComments = [normalized, ...p.comments];
              }
            }

            const updatedCommentsCount =
              interaction.commentsCount !== undefined
                ? interaction.commentsCount
                : updatedComments.length;

            return {
              ...p,
              likesCount: updatedLikes,
              comments: updatedComments,
              commentsCount: updatedCommentsCount,
            };
          }
          return p;
        })
      );
    });

    const onPostsUpdated = () => {
      loadRealPosts(true);
    };

    const handleFeedRefreshEvent = () => {
      // Clear single shared post parameter if user was in single post view
      if (searchParams.get("post") || routePostId) {
        setSearchParams({});
        navigate("/feed", { replace: true });
      }

      window.scrollTo({ top: 0, behavior: "smooth" });
      if (feedContainerRef.current) {
        feedContainerRef.current.scrollTo({ top: 0, behavior: "smooth" });
      }
      setActivePostIndex(0);

      loadRealPosts(false, true);
    };

    window.addEventListener("screww_refresh_feed", handleFeedRefreshEvent);
    window.addEventListener("screww_data_purged", onPostsUpdated);
    window.addEventListener("screww_contractor_posts_updated", onPostsUpdated);
    window.addEventListener("screww_contractor_profile_updated", onPostsUpdated);
    window.addEventListener("storage", onPostsUpdated);

    return () => {
      unsubscribeLiveInteractions();
      window.removeEventListener("screww_refresh_feed", handleFeedRefreshEvent);
      window.removeEventListener("screww_data_purged", onPostsUpdated);
      window.removeEventListener("screww_contractor_posts_updated", onPostsUpdated);
      window.removeEventListener("screww_contractor_profile_updated", onPostsUpdated);
      window.removeEventListener("storage", onPostsUpdated);
    };
  }, [loadRealPosts, searchParams, routePostId, navigate, setSearchParams]);

  // Prompt authentication modal when an unauthenticated visitor enters /feed directly (skip if viewing a shared post link)
  useEffect(() => {
    if (!loading && !user && !targetPostId) {
      openAuthModal({
        initialMode: "signup",
        title: "Join SCREWW to View Feed",
        description: "Sign in or create an account to view live contractor projects, photos, and updates.",
        roleHint: "homeowner",
        onSuccess: () => {
          loadRealPosts();
        },
      });
    }
  }, [loading, user, targetPostId, loadRealPosts]);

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

  // Scroll smoothly to a post by its ranking algorithm index
  const scrollToPost = useCallback((index: number) => {
    if (index < 0 || index >= posts.length) return;
    const target = document.getElementById(`feed-post-${index}`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [posts.length]);

  // Track active visible post in viewport using IntersectionObserver
  useEffect(() => {
    const container = feedContainerRef.current;
    if (!container || posts.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const indexAttr = entry.target.getAttribute("data-post-index");
            if (indexAttr !== null) {
              const idx = parseInt(indexAttr, 10);
              if (!isNaN(idx)) {
                setActivePostIndex(idx);
                const post = posts[idx];
                if (post) {
                  recordFeedImpression(post.id, user?.id);
                }
              }
            }
          }
        });
      },
      {
        root: container,
        threshold: 0.35,
      }
    );

    const postElements = container.querySelectorAll("[data-post-index]");
    postElements.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, [posts, user?.id]);

  // Keyboard navigation for Instagram Web experience (ArrowDown / ArrowUp)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (["INPUT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }
      if (e.key === "ArrowDown" || e.key === "PageDown") {
        e.preventDefault();
        scrollToPost(activePostIndex + 1);
      } else if (e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault();
        scrollToPost(activePostIndex - 1);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activePostIndex]);

  if (loading) {
    return (
      <Layout hideFooter={true}>
        <div className="flex h-[80vh] flex-col items-center justify-center gap-4 bg-[#fafafa]">
          <Loader2 className="h-10 w-10 animate-spin text-gray-900" />
          <p className="text-gray-500 font-medium text-sm">Loading...</p>
        </div>
      </Layout>
    );
  }

  if (!user && !targetPostId) {
    return (
      <Layout hideFooter={true}>
        <div className="container max-w-xl mx-auto px-4 py-16 sm:py-24 flex flex-col items-center justify-center min-h-[75vh]">
          <div className="w-full bg-white rounded-2xl border border-gray-200 p-8 sm:p-10 text-center shadow-xs">
            <div className="w-16 h-16 rounded-2xl bg-black text-white flex items-center justify-center mx-auto mb-5 shadow-xs">
              <Lock className="w-7 h-7 text-white" />
            </div>
            <h1 className="font-display text-2xl font-bold text-gray-950 mb-2">
              Sign in to View Feed
            </h1>
            <p className="text-sm text-gray-600 mb-8 max-w-md mx-auto leading-relaxed">
              Explore live project showcases, construction progress photos, and updates from verified contractors across SCREWW.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button
                type="button"
                onClick={() => {
                  openAuthModal({
                    initialMode: "signup",
                    title: "Join SCREWW to View Feed",
                    description: "Sign in or create an account to view contractor posts, photos, and updates.",
                    roleHint: "homeowner",
                    onSuccess: () => {
                      loadRealPosts();
                    },
                  });
                }}
                className="bg-black hover:bg-neutral-800 text-white font-bold h-11 px-6 rounded-xl shadow-xs"
              >
                Sign In / Join SCREWW
              </Button>
              <Link to="/">
                <Button
                  variant="outline"
                  type="button"
                  className="w-full sm:w-auto border-gray-300 font-semibold h-11 px-6 rounded-xl"
                >
                  Return to Home
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout hideFooter={true}>
      <div className="relative w-full h-[calc(100dvh-7.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] lg:h-[calc(100dvh-4rem-env(safe-area-inset-top,0px))] bg-[#fafafa] dark:bg-[#121212] overflow-hidden select-none">
        {/* Fixed Contractor Post Button strictly for contractor accounts (hidden on single post view) */}
        {!targetPostId && isContractorUser && (
          <div className="absolute top-0 left-0 right-0 z-30 flex items-center justify-end px-4 sm:px-8 py-3 bg-gradient-to-b from-[#fafafa] dark:from-[#121212] via-[#fafafa]/90 dark:via-[#121212]/90 to-transparent pointer-events-none">
            <button
              type="button"
              onClick={() => setShowComposerModal(true)}
              className="pointer-events-auto inline-flex items-center justify-center px-6 py-2 rounded-lg bg-[#242424] text-white border-2 border-white shadow-md hover:bg-[#141414] active:scale-95 transition-all cursor-pointer"
              title="Create a project showcase post"
            >
              <span className="font-display font-black text-xs sm:text-sm tracking-wider uppercase text-white">
                Post
              </span>
            </button>
          </div>
        )}

        {/* Posts Scroll Container - Seamless One After Another, Smooth Scrolling */}
        <div
          ref={feedContainerRef}
          tabIndex={0}
          className={`w-full h-full overflow-y-auto overscroll-y-contain no-scrollbar focus:outline-none flex flex-col items-center px-2 sm:px-4 ${
            targetPostId ? "pt-4 pb-16" : isContractorUser ? "pt-16 pb-12" : "pt-4 pb-12"
          }`}
        >
          {targetPostId ? (
            <div className="w-full max-w-[480px] sm:max-w-[500px] flex flex-col items-center">
              {/* Top Navigation for Single Shared Post */}
              <div className="w-full mb-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSearchParams({});
                    navigate("/feed", { replace: true });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#161618] border border-gray-200 dark:border-[#27272a] text-xs font-bold text-gray-800 dark:text-white hover:bg-gray-50 dark:hover:bg-[#202023] transition shadow-xs cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>View Full Feed</span>
                </button>
                <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-300 bg-gray-100 dark:bg-[#1e1e22] px-2.5 py-1 rounded-full border border-gray-200 dark:border-[#27272a]">
                  Shared Post
                </span>
              </div>

              {isLoading ? (
                <div className="h-64 flex flex-col items-center justify-center space-y-3 my-auto">
                  <Loader2 className="h-8 w-8 animate-spin text-black mx-auto" />
                  <p className="text-xs text-gray-500 font-medium">Loading...</p>
                </div>
              ) : targetPost ? (
                <div className="w-full space-y-4">
                  <FeedPostCard
                    post={targetPost}
                    onOpenLightbox={openLightbox}
                    onUpdatePost={handleUpdatePost}
                    isSaved={savedPostIds.has(targetPost.id)}
                    onToggleSave={handleToggleSavePost}
                    onDeletePost={(id) => setPosts((previous) => previous.filter((item) => item.id !== id))}
                  />

                  <div className="w-full flex items-center justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSearchParams({});
                        navigate("/feed", { replace: true });
                      }}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-black text-white text-xs font-bold shadow-xs hover:bg-neutral-800 transition cursor-pointer"
                    >
                      <span>Explore More Posts in Feed</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 px-6 bg-white rounded-2xl border border-gray-200/90 shadow-md w-full my-6">
                  <div className="h-12 w-12 mx-auto mb-3 rounded-2xl bg-gray-50 border border-gray-200 flex items-center justify-center p-2">
                    <ScrewwIcon className="h-7 w-7" />
                  </div>
                  <h2 className="font-display text-base font-bold text-gray-900 mb-1">
                    Post Not Found
                  </h2>
                  <p className="text-xs text-gray-500 max-w-xs mx-auto leading-relaxed mb-5">
                    This post may have been removed or the link is invalid.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchParams({});
                      navigate("/feed", { replace: true });
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition cursor-pointer"
                  >
                    <span>Browse All Feed Posts</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          ) : isLoading ? (
            <div className="h-full w-full flex flex-col items-center justify-center space-y-3 my-auto">
              <Loader2 className="h-8 w-8 animate-spin text-black mx-auto" />
              <p className="text-xs text-gray-500 font-medium">Loading...</p>
            </div>
          ) : posts.length > 0 ? (
            posts.map((post, index) => (
              <div
                key={post.id}
                id={`feed-post-${index}`}
                data-post-index={index}
                className="w-full max-w-[480px] sm:max-w-[500px] shrink-0 mb-4 sm:mb-6 scroll-mt-4 sm:scroll-mt-6"
              >
                <FeedPostCard
                  post={post}
                  onOpenLightbox={openLightbox}
                  onUpdatePost={handleUpdatePost}
                  isSaved={savedPostIds.has(post.id)}
                  onToggleSave={handleToggleSavePost}
                  onDeletePost={(id) => setPosts((previous) => previous.filter((item) => item.id !== id))}
                />
              </div>
            ))
          ) : (
            <div className="h-full w-full flex items-center justify-center p-4">
              <div className="text-center py-10 px-6 bg-white rounded-2xl border border-gray-200/90 shadow-md max-w-md w-full">
                <div className="h-12 w-12 mx-auto mb-3 rounded-2xl bg-gray-50 border border-gray-200 flex items-center justify-center p-2">
                  <ScrewwIcon className="h-7 w-7" />
                </div>
                <h2 className="font-display text-base sm:text-lg font-bold text-gray-900 mb-1">
                  No Contractor Posts Yet
                </h2>
                <p className="text-xs text-gray-500 max-w-xs mx-auto leading-relaxed mb-5">
                  When verified contractors publish updates, project photos, or work showcases, their work will appear here in the live feed.
                </p>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
                  {isContractorUser ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowComposerModal(true)}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-black text-white text-xs font-bold shadow-xs hover:bg-neutral-800 transition-all cursor-pointer"
                      >
                        <span>Create a Post</span>
                      </button>
                      <Link
                        to="/contractors"
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-800 text-xs font-semibold transition-all"
                      >
                        <span>Browse Contractors</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </>
                  ) : (
                    <Link
                      to="/contractors"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-black text-white text-xs font-bold shadow-xs hover:bg-neutral-800 transition-all"
                    >
                      <span>Browse Contractors</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Contractor Post Composer Modal */}
      {isContractorUser && (
        <Dialog open={showComposerModal} onOpenChange={setShowComposerModal}>
          <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogSrOnly description="Write a post and add photos to share your work." />
            <DialogHeader>
              <DialogTitle className="font-display font-bold text-lg text-gray-900">
                Publish Project Showcase
              </DialogTitle>
            </DialogHeader>
            <FeedPostComposer
              onPostCreated={() => {
                setShowComposerModal(false);
                loadRealPosts(true);
              }}
            />
          </DialogContent>
        </Dialog>
      )}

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
