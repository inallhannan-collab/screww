import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import Layout from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import {
  Bookmark,
  ArrowLeft,
  ArrowRight,
  ThumbsUp,
  MessageSquare,
  MapPin,
  CheckCircle,
  Trash2,
} from "lucide-react";
import {
  getSavedPosts,
  removeSavedPost,
  syncSavedPosts,
  SavedFeedPost,
  SAVED_POSTS_UPDATED_EVENT,
} from "@/services/savedPostsService";
import { toast } from "sonner";

export const SavedPosts: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [savedList, setSavedList] = useState<SavedFeedPost[]>(() =>
    getSavedPosts(user?.id)
  );

  useEffect(() => {
    const loadSaved = () => {
      setSavedList(getSavedPosts(user?.id));
    };
    loadSaved();

    window.addEventListener(SAVED_POSTS_UPDATED_EVENT, loadSaved);
    window.addEventListener("storage", loadSaved);
    return () => {
      window.removeEventListener(SAVED_POSTS_UPDATED_EVENT, loadSaved);
      window.removeEventListener("storage", loadSaved);
    };
  }, [user?.id]);

  useEffect(() => {
    if (user?.id) void syncSavedPosts(user.id);
  }, [user?.id]);

  const handleRemove = (e: React.MouseEvent, postId: string) => {
    e.preventDefault();
    e.stopPropagation();

    removeSavedPost(postId, user?.id);
    setSavedList((prev) => prev.filter((p) => p.id !== postId));
    toast.info("Removed from Saved Posts");
  };

  return (
    <Layout>
      <div className="flex-1 flex flex-col bg-white py-4 sm:py-6 px-4 pb-16">
        <div className="max-w-xl mx-auto w-full flex-1 flex flex-col gap-4">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 pb-2 border-b border-neutral-100">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate("/feed")}
                className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-neutral-100 text-neutral-700 transition cursor-pointer"
                aria-label="Back to Feed"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-neutral-900 tracking-tight flex items-center gap-2">
                  <span>Saved Posts</span>
                  {savedList.length > 0 && (
                    <span className="text-xs font-semibold text-neutral-500 bg-neutral-100 px-2 py-0.5 rounded-full">
                      {savedList.length}
                    </span>
                  )}
                </h1>
                <p className="text-xs text-neutral-500">
                  Posts and showcases you have bookmarked for future reference
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate("/feed")}
              className="text-xs font-semibold text-neutral-700 hover:text-black hover:underline cursor-pointer"
            >
              Browse Feed
            </button>
          </div>

          {/* Body */}
          {savedList.length > 0 ? (
            <div className="flex flex-col gap-4 animate-in fade-in duration-200">
              {savedList.map((post) => {
                const firstMedia = post.media && post.media.length > 0 ? post.media[0] : null;

                return (
                  <div
                    key={post.id}
                    className="bg-white rounded-2xl border border-neutral-200/90 p-4 shadow-xs hover:shadow-md transition-shadow flex flex-col gap-3 group"
                  >
                    {/* Contractor Row */}
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={`/contractor/${post.contractorId}`}
                        className="flex items-center gap-2.5 min-w-0 flex-1 group/author"
                      >
                        {post.contractorAvatar ? (
                          <img
                            src={post.contractorAvatar}
                            alt={post.contractorName}
                            className="h-10 w-10 rounded-full object-cover border border-neutral-200 shrink-0"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-full bg-neutral-100 flex items-center justify-center font-bold text-sm text-neutral-700 shrink-0">
                            {post.contractorName?.charAt(0) || "C"}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-sm text-neutral-900 group-hover/author:underline truncate">
                              {post.contractorName}
                            </span>
                            {post.isVerified && (
                              <CheckCircle className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-neutral-500">
                            {post.trade && <span>{post.trade}</span>}
                            {post.location && (
                              <>
                                <span>•</span>
                                <span className="flex items-center gap-0.5">
                                  <MapPin className="h-3 w-3" />
                                  {post.location}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </Link>

                      <button
                        type="button"
                        onClick={(e) => handleRemove(e, post.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-neutral-600 hover:text-red-600 bg-neutral-100 hover:bg-red-50 transition cursor-pointer"
                        title="Remove from saved"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Remove</span>
                      </button>
                    </div>

                    {/* Media Preview (if available) */}
                    {firstMedia && (
                      <div
                        onClick={() => navigate(`/feed?post=${post.id}`)}
                        className="relative w-full h-48 sm:h-56 bg-neutral-100 rounded-xl overflow-hidden cursor-pointer group/media"
                      >
                        {firstMedia.type === "video" ? (
                          <video
                            src={firstMedia.url}
                            className="w-full h-full object-cover"
                            muted
                            playsInline
                          />
                        ) : (
                          <img
                            src={firstMedia.url}
                            alt="Post media"
                            className="w-full h-full object-cover group-hover/media:scale-105 transition-transform duration-300"
                          />
                        )}
                        <div className="absolute inset-0 bg-black/10 group-hover/media:bg-black/0 transition-colors" />
                      </div>
                    )}

                    {/* Post Content */}
                    <p
                      onClick={() => navigate(`/feed?post=${post.id}`)}
                      className="text-xs sm:text-sm text-neutral-800 line-clamp-3 leading-relaxed cursor-pointer"
                    >
                      {post.content}
                    </p>

                    {/* Bottom Action Footer */}
                    <div className="flex items-center justify-between pt-2 border-t border-neutral-100">
                      <div className="flex items-center gap-3 text-xs text-neutral-500 font-medium">
                        <span className="flex items-center gap-1">
                          <ThumbsUp className="h-3.5 w-3.5 text-neutral-700" />
                          <span>{post.likesCount || 0}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <MessageSquare className="h-3.5 w-3.5 text-neutral-700" />
                          <span>{post.commentsCount || 0}</span>
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate(`/feed?post=${post.id}`)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black text-white text-xs font-bold hover:bg-neutral-800 transition cursor-pointer"
                      >
                        <span>View Post</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 px-6 bg-white rounded-2xl border border-neutral-200/90 shadow-xs max-w-md mx-auto w-full my-auto">
              <div className="h-12 w-12 mx-auto mb-3 rounded-2xl bg-neutral-100 flex items-center justify-center">
                <Bookmark className="h-6 w-6 text-neutral-600" />
              </div>
              <h2 className="font-bold text-base text-neutral-900 mb-1">
                No Saved Posts Yet
              </h2>
              <p className="text-xs text-neutral-500 max-w-xs mx-auto leading-relaxed mb-5">
                When you bookmark posts and showcases in the Feed, they will be saved here for quick access anytime.
              </p>
              <button
                type="button"
                onClick={() => navigate("/feed")}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition cursor-pointer"
              >
                <span>Explore Feed</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default SavedPosts;
