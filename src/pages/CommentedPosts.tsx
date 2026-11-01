import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import Layout from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import {
  MessageSquare,
  ArrowLeft,
  ArrowRight,
  ThumbsUp,
  MapPin,
  CheckCircle,
  Loader2,
} from "lucide-react";
import { FeedPost } from "@/pages/Feed";
import { getCommentedPosts } from "@/services/feedInteractionService";
import { RealtimeTimeAgo } from "@/lib/timeUtils";

export const CommentedPosts: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [commentedList, setCommentedList] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);

  const userName = user?.user_metadata?.full_name || (user?.email ? user.email.split("@")[0] : null);
  const userEmail = user?.email || null;

  useEffect(() => {
    let isMounted = true;
    getCommentedPosts(user?.id, userName, userEmail)
      .then((posts) => {
        if (isMounted) {
          setCommentedList(posts);
          setLoading(false);
        }
      })
      .catch(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [user?.id, userName, userEmail]);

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
                  <span>Commented Posts</span>
                  {!loading && commentedList.length > 0 && (
                    <span className="text-xs font-semibold text-neutral-500 bg-neutral-100 px-2 py-0.5 rounded-full">
                      {commentedList.length}
                    </span>
                  )}
                </h1>
                <p className="text-xs text-neutral-500">
                  Posts where you have shared thoughts or asked questions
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
          {loading ? (
            <div className="h-64 flex flex-col items-center justify-center space-y-3">
              <Loader2 className="h-7 w-7 animate-spin text-black" />
              <p className="text-xs text-neutral-500 font-medium">Loading commented posts...</p>
            </div>
          ) : commentedList.length > 0 ? (
            <div className="flex flex-col gap-4 animate-in fade-in duration-200">
              {commentedList.map((post) => {
                const firstMedia = post.media && post.media.length > 0 ? post.media[0] : null;
                const relevantComments = (post.comments || []).filter((c) => {
                  return (
                    (userName && c.authorName?.toLowerCase() === userName.toLowerCase()) ||
                    (userEmail && c.authorName?.toLowerCase() === userEmail.split("@")[0].toLowerCase())
                  );
                });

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
                            <span>{post.trade}</span>
                            <span>•</span>
                            <span className="flex items-center gap-0.5">
                              <MapPin className="h-3 w-3" />
                              {post.location}
                            </span>
                            {post.createdAt && (
                              <>
                                <span>•</span>
                                <RealtimeTimeAgo date={post.createdAt} />
                              </>
                            )}
                          </div>
                        </div>
                      </Link>

                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-neutral-700 bg-neutral-100">
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>{(post.comments || []).length}</span>
                      </span>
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
                        <span className="absolute bottom-2 right-2 text-[11px] font-bold bg-black/70 text-white px-2 py-0.5 rounded-md backdrop-blur-xs">
                          {post.projectTag || "Showcase"}
                        </span>
                      </div>
                    )}

                    {/* Post Content */}
                    <p
                      onClick={() => navigate(`/feed?post=${post.id}`)}
                      className="text-xs sm:text-sm text-neutral-800 line-clamp-2 leading-relaxed cursor-pointer"
                    >
                      {post.content}
                    </p>

                    {/* Your Comment Preview */}
                    {relevantComments.length > 0 && (
                      <div className="bg-neutral-50 rounded-xl p-3 border border-neutral-100 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-bold text-neutral-700">
                          <span>Your Comment</span>
                          {relevantComments[0].createdAt && (
                            <RealtimeTimeAgo date={relevantComments[0].createdAt} />
                          )}
                        </div>
                        <p className="text-xs text-neutral-900 font-medium italic">
                          "{relevantComments[0].text}"
                        </p>
                      </div>
                    )}

                    {/* Bottom Action Footer */}
                    <div className="flex items-center justify-between pt-2 border-t border-neutral-100">
                      <div className="flex items-center gap-3 text-xs text-neutral-500 font-medium">
                        <span className="flex items-center gap-1">
                          <ThumbsUp className="h-3.5 w-3.5 text-neutral-700" />
                          <span>{post.likesCount || 0}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <MessageSquare className="h-3.5 w-3.5 text-neutral-700" />
                          <span>{(post.comments || []).length}</span>
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate(`/feed?post=${post.id}`)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black text-white text-xs font-bold hover:bg-neutral-800 transition cursor-pointer"
                      >
                        <span>View Conversation</span>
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
                <MessageSquare className="h-6 w-6 text-neutral-600" />
              </div>
              <h2 className="font-bold text-base text-neutral-900 mb-1">
                No Commented Posts Yet
              </h2>
              <p className="text-xs text-neutral-500 max-w-xs mx-auto leading-relaxed mb-5">
                When you participate in conversations or comment on contractor posts, they will be archived here.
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

export default CommentedPosts;
