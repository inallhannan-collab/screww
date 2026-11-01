import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import Layout from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import {
  ThumbsUp,
  MessageSquare,
  Users,
  Eye,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle,
  PlusCircle,
  ExternalLink,
  RefreshCw,
  Layers,
  Radio,
  Clock,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { subscribeToLiveFeedInteractions } from "@/services/feedRealtimeService";
import { getContractorFollowers } from "@/services/followerService";

interface RealContractorPost {
  id: string;
  content: string;
  trade: string;
  createdAt: string;
  likesCount: number;
  commentsCount: number;
  comments: Array<{ id: string; authorName: string; text: string; timeAgo?: string }>;
  thumbnailUrl?: string;
  isVerified?: boolean;
}

export const FeedAnalytics: React.FC = () => {
  const { user, role, openAuthModal } = useAuth();
  const navigate = useNavigate();

  const [posts, setPosts] = useState<RealContractorPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedSort, setSelectedSort] = useState<"recent" | "likes" | "comments">("recent");
  const [currentTime, setCurrentTime] = useState<Date>(new Date());

  const [contractorInfo, setContractorInfo] = useState<{
    id: string;
    userId: string;
    businessName: string;
    trade: string;
    city: string;
    avatarUrl: string;
    isVerified: boolean;
    followersCount: number;
  }>({
    id: "",
    userId: "",
    businessName: "",
    trade: "",
    city: "",
    avatarUrl: "",
    isVerified: false,
    followersCount: 0,
  });

  // Ticking live clock accurate to the second
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Strict Access Guard: Homeowners and non-contractors cannot access analytics
  useEffect(() => {
    const userMetaRole = user?.user_metadata?.role;
    const isContractor = Boolean(
      user && (
        role === "contractor" ||
        userMetaRole === "contractor" ||
        Boolean(localStorage.getItem(`screww_contractor_profile_${user.id}`))
      )
    );

    if (!user || !isContractor) {
      navigate("/feed", { replace: true });
    }
  }, [user, role, navigate]);

  // Strict Real-Time Data Loader (zero fake or mock data)
  const loadStrictRealTimeData = useCallback(async () => {
    // 1. Resolve contractor identifiers
    let contractorId = user?.id || "";
    let contractorUserId = user?.id || "";
    let businessName = "";
    let trade = "";
    let city = "";
    let avatarUrl = "";
    let isVerified = false;

    // Check localStorage profile backup
    if (user?.id) {
      try {
        const rawLocal =
          localStorage.getItem(`screww_contractor_profile_${user.id}`) ||
          localStorage.getItem("screww_contractor_profile");
        if (rawLocal) {
          const parsed = JSON.parse(rawLocal);
          if (parsed.business_name && parsed.business_name !== "My Business" && parsed.business_name !== "Contractor") {
            businessName = parsed.business_name;
          }
          if (parsed.category) trade = parsed.category;
          if (parsed.city) city = parsed.city;
          if (parsed.avatar_url && !parsed.avatar_url.includes("contr_1") && !parsed.avatar_url.includes("placeholder")) {
            avatarUrl = parsed.avatar_url;
          }
          if (parsed.id) contractorId = parsed.id;
          isVerified = Boolean(parsed.is_verified);
        }
      } catch {}
    }

    // Query Supabase contractor_profiles for genuine live data
    let dbPosts: any[] = [];
    if (user?.id) {
      try {
        const { data: dbProf } = await (supabase
          .from("contractor_profiles") as any)
          .select("id, user_id, business_name, category, city, is_verified, posts, portfolio_posts, reference_contacts, profiles(full_name, avatar_url)")
          .or(`user_id.eq.${user.id},id.eq.${user.id}`)
          .maybeSingle();

        if (dbProf) {
          contractorId = dbProf.id || user.id;
          contractorUserId = dbProf.user_id || user.id;
          if (dbProf.business_name && dbProf.business_name !== "My Business" && dbProf.business_name !== "Contractor") {
            businessName = dbProf.business_name;
          }
          if (dbProf.category) trade = dbProf.category;
          if (dbProf.city) city = dbProf.city;
          isVerified = Boolean(dbProf.is_verified);

          const profAvatar =
            (typeof dbProf.reference_contacts === "object" ? (dbProf.reference_contacts as any)?.avatar_url : null) ||
            (Array.isArray(dbProf.profiles) ? dbProf.profiles[0]?.avatar_url : (dbProf.profiles as any)?.avatar_url);
          if (profAvatar && !profAvatar.includes("contr_1") && !profAvatar.includes("placeholder")) {
            avatarUrl = profAvatar;
          }

          if (Array.isArray(dbProf.posts)) {
            dbPosts = dbProf.posts;
          } else if (Array.isArray(dbProf.portfolio_posts)) {
            dbPosts = dbProf.portfolio_posts;
          }
        }
      } catch (err) {
        console.warn("Analytics: DB query error:", err);
      }
    }

    // Fallback display name from user metadata if still empty
    if (!businessName) {
      businessName =
        user?.user_metadata?.business_name ||
        user?.user_metadata?.full_name ||
        (user?.email ? user.email.split("@")[0] : "Contractor");
    }

    // 2. Resolve EXACT followers in real-time
    let exactFollowersCount = 0;
    try {
      const followersList = await getContractorFollowers(contractorId, contractorUserId);
      exactFollowersCount = followersList.length;
    } catch {
      const fallbackKeys = [
        "screww_followed_contractors",
        user?.id ? `screww_followed_contractors_${user.id}` : null,
      ].filter(Boolean) as string[];

      for (const key of fallbackKeys) {
        const raw = localStorage.getItem(key);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (
              Array.isArray(parsed) &&
              ((contractorId && parsed.includes(contractorId)) ||
                (contractorUserId && parsed.includes(contractorUserId)))
            ) {
              exactFollowersCount++;
            }
          } catch {}
        }
      }
    }

    // 3. Collect strictly authentic posts belonging to this contractor
    const collectedPosts: RealContractorPost[] = [];
    const postIdsSeen = new Set<string>();

    const processRawPost = (p: any) => {
      if (!p || !p.id || postIdsSeen.has(p.id)) return;
      // Filter out seed/mock posts
      if (typeof p.id === "string" && (p.id.startsWith("seed_post_") || p.id.startsWith("feed-") || p.id.startsWith("post_sample_"))) {
        return;
      }

      // Check author ownership
      const isOwner =
        (contractorId && (p.contractorId === contractorId || p.contractorUserId === contractorId)) ||
        (contractorUserId && (p.contractorUserId === contractorUserId || p.contractorId === contractorUserId)) ||
        (user?.id && (p.contractorUserId === user.id || p.contractorId === user.id));

      if (user?.id && !isOwner) return;

      postIdsSeen.add(p.id);

      // Read real-time likes count accurate to this second
      const storedLikes = localStorage.getItem(`screww_feed_likes_count_${p.id}`);
      const likesCount = storedLikes !== null ? parseInt(storedLikes, 10) : Number(p.likesCount) || 0;

      // Read real-time comments accurate to this second
      const storedComments = localStorage.getItem(`screww_feed_comments_${p.id}`);
      let parsedComments: Array<{ id: string; authorName: string; text: string; timeAgo?: string }> = [];
      if (storedComments) {
        try {
          const c = JSON.parse(storedComments);
          if (Array.isArray(c)) parsedComments = c;
        } catch {}
      } else if (Array.isArray(p.comments)) {
        parsedComments = p.comments;
      }

      const commentsCount = parsedComments.length || Number(p.commentsCount) || 0;

      let thumb: string | undefined = undefined;
      if (Array.isArray(p.media) && p.media.length > 0) {
        thumb = p.media[0]?.url || p.media[0]?.afterUrl;
      }

      collectedPosts.push({
        id: p.id,
        content: p.content || "",
        trade: p.trade || trade || "General Construction",
        createdAt: p.createdAt || new Date().toISOString(),
        likesCount: Math.max(0, likesCount),
        commentsCount: Math.max(0, commentsCount),
        comments: parsedComments,
        thumbnailUrl: thumb,
        isVerified: p.isVerified ?? isVerified,
      });
    };

    // First process DB posts
    for (const p of dbPosts) {
      processRawPost(p);
    }

    // Next process localStorage posts for this contractor
    const localKeys = [
      `screww_contractor_posts_${contractorId}`,
      contractorUserId ? `screww_contractor_posts_${contractorUserId}` : null,
      user?.id ? `screww_contractor_posts_${user.id}` : null,
    ].filter(Boolean) as string[];

    for (const k of localKeys) {
      try {
        const raw = localStorage.getItem(k);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            for (const p of parsed) {
              processRawPost(p);
            }
          }
        }
      } catch {}
    }

    // Also check global contractor post cache without UI thread blocking loops
    const globalCachedRaw = localStorage.getItem("screww_feed_contractor_posts");
    if (globalCachedRaw) {
      try {
        const parsed = JSON.parse(globalCachedRaw);
        if (Array.isArray(parsed)) {
          for (const p of parsed) {
            processRawPost(p);
          }
        }
      } catch {}
    }

    setContractorInfo({
      id: contractorId,
      userId: contractorUserId,
      businessName,
      trade: trade || "Contractor",
      city: city || "India",
      avatarUrl,
      isVerified,
      followersCount: exactFollowersCount,
    });
    setPosts(collectedPosts);
    setIsLoading(false);
  }, [user?.id]);

  // Load on mount and subscribe to real-time events
  useEffect(() => {
    loadStrictRealTimeData();

    // 1. Subscribe to instant cross-tab / cross-device live feed interactions
    const unsubscribeFeedRealtime = subscribeToLiveFeedInteractions((interaction) => {
      // If an interaction matches any of our posts, update state immediately with 0ms delay
      setPosts((prevPosts) => {
        let hasMatch = false;
        const next = prevPosts.map((p) => {
          if (p.id === interaction.postId) {
            hasMatch = true;
            return {
              ...p,
              likesCount:
                typeof interaction.likesCount === "number" ? interaction.likesCount : p.likesCount,
              commentsCount:
                typeof interaction.commentsCount === "number"
                  ? interaction.commentsCount
                  : interaction.comments
                  ? interaction.comments.length
                  : p.commentsCount,
              comments: interaction.comments || p.comments,
            };
          }
          return p;
        });

        return hasMatch ? next : prevPosts;
      });
    });

    // 2. Native window events
    const onPostsUpdated = () => loadStrictRealTimeData();
    const onFollowsUpdated = () => loadStrictRealTimeData();
    const onStorageChange = (e: StorageEvent) => {
      if (
        e.key?.startsWith("screww_feed_likes_count_") ||
        e.key?.startsWith("screww_feed_comments_") ||
        e.key?.startsWith("screww_contractor_posts_") ||
        e.key?.startsWith("screww_followed_contractors")
      ) {
        loadStrictRealTimeData();
      }
    };

    window.addEventListener("screww_contractor_posts_updated", onPostsUpdated);
    window.addEventListener("screww_contractor_follow_updated", onFollowsUpdated);
    window.addEventListener("storage", onStorageChange);

    return () => {
      unsubscribeFeedRealtime();
      window.removeEventListener("screww_contractor_posts_updated", onPostsUpdated);
      window.removeEventListener("screww_contractor_follow_updated", onFollowsUpdated);
      window.removeEventListener("storage", onStorageChange);
    };
  }, [loadStrictRealTimeData]);

  // Exact real-time metrics strictly aggregated
  const metrics = useMemo(() => {
    const totalPosts = posts.length;
    const totalLikes = posts.reduce((acc, p) => acc + p.likesCount, 0);
    const totalComments = posts.reduce((acc, p) => acc + p.commentsCount, 0);
    const totalInteractions = totalLikes + totalComments;

    return {
      totalPosts,
      totalLikes,
      totalComments,
      totalInteractions,
      followersCount: contractorInfo.followersCount,
    };
  }, [posts, contractorInfo.followersCount]);

  // Sorted real posts
  const sortedPosts = useMemo(() => {
    return [...posts].sort((a, b) => {
      if (selectedSort === "likes") return b.likesCount - a.likesCount;
      if (selectedSort === "comments") return b.commentsCount - a.commentsCount;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [posts, selectedSort]);

  return (
    <Layout>
      <div className="w-full bg-[#fafafa] flex-1 flex flex-col pb-4">
        {/* Top Sticky Navigation Bar */}
        <section className="bg-white border-b border-neutral-200/90 py-3.5 px-4 sticky top-16 z-30 backdrop-blur-md bg-white/95">
          <div className="container max-w-4xl mx-auto flex items-center justify-between gap-4">
            

            {/* Live accurate-to-the-second badge */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#242424] text-white border border-white text-xs font-mono font-bold shadow-xs">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                <span>Live · {currentTime.toLocaleTimeString()}</span>
              </div>

              <Button
                size="sm"
                variant="outline"
                onClick={() => loadStrictRealTimeData()}
                className="h-8 text-xs font-semibold px-2.5 rounded-md border-neutral-300 hover:bg-neutral-100 cursor-pointer hidden sm:inline-flex items-center gap-1"
                title="Refresh real-time data now"
              >
                <RefreshCw className="h-3.5 w-3.5 text-neutral-700" />
                <span>Sync</span>
              </Button>
            </div>
          </div>
        </section>

        {/* Contractor Identity Header */}
        <section className="bg-white border-b border-neutral-200/80 py-7 px-4">
          <div className="container max-w-4xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex items-center gap-4">
                {contractorInfo.avatarUrl ? (
                  <img
                    src={contractorInfo.avatarUrl}
                    alt={contractorInfo.businessName}
                    className="h-16 w-16 rounded-xl object-cover border-2 border-neutral-200 shadow-xs shrink-0"
                  />
                ) : (
                  <div className="h-16 w-16 rounded-xl bg-[#242424] text-white flex items-center justify-center font-display font-black text-2xl border-2 border-white shadow-xs shrink-0">
                    {(contractorInfo.businessName || "C").charAt(0).toUpperCase()}
                  </div>
                )}

                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="font-display text-2xl sm:text-3xl font-black text-neutral-950 tracking-tight">
                      {contractorInfo.businessName || "Contractor Analytics"}
                    </h1>
                    {contractorInfo.isVerified && (
                      <span className="inline-flex items-center justify-center text-black" title="Verified Contractor">
                        <CheckCircle className="h-4 w-4 fill-black text-white" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-neutral-600 font-medium mt-0.5">
                    {contractorInfo.trade} {contractorInfo.city ? `· ${contractorInfo.city}` : ""}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  onClick={() => navigate("/feed")}
                  className="bg-[#242424] text-white hover:bg-black rounded-lg text-xs font-bold px-4 py-2 border-2 border-white shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PlusCircle className="h-4 w-4" />
                  <span>Create New Post</span>
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* Main Content: Strictly Real-Time Metrics Only */}
        <main className="container max-w-4xl mx-auto px-4 pt-8 space-y-7">
          {/* Strict Real-Time Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            {/* Total Posts */}
            <div className="bg-white rounded-xl p-5 border border-neutral-200/90 shadow-2xs">
              <div className="flex items-center justify-between text-neutral-500 mb-2">
                <span className="text-2xs font-bold uppercase tracking-wider text-neutral-600">Total Posts</span>
                <Layers className="h-4 w-4 text-neutral-800" />
              </div>
              <div className="font-display font-black text-3xl text-neutral-950">
                {metrics.totalPosts}
              </div>
              <p className="text-2xs font-semibold text-neutral-500 mt-1">
                Real published posts
              </p>
            </div>

            {/* Total Likes */}
            <div className="bg-white rounded-xl p-5 border border-neutral-200/90 shadow-2xs">
              <div className="flex items-center justify-between text-neutral-500 mb-2">
                <span className="text-2xs font-bold uppercase tracking-wider text-neutral-600">Total Likes</span>
                <ThumbsUp className="h-4 w-4 text-neutral-950 fill-neutral-950" />
              </div>
              <div className="font-display font-black text-3xl text-neutral-950">
                {metrics.totalLikes}
              </div>
              <p className="text-2xs font-semibold text-neutral-500 mt-1">
                Real post likes
              </p>
            </div>

            {/* Total Comments */}
            <div className="bg-white rounded-xl p-5 border border-neutral-200/90 shadow-2xs">
              <div className="flex items-center justify-between text-neutral-500 mb-2">
                <span className="text-2xs font-bold uppercase tracking-wider text-neutral-600">Total Comments</span>
                <MessageSquare className="h-4 w-4 text-neutral-800" />
              </div>
              <div className="font-display font-black text-3xl text-neutral-950">
                {metrics.totalComments}
              </div>
              <p className="text-2xs font-semibold text-neutral-500 mt-1">
                Real client comments
              </p>
            </div>

            {/* Total Followers - Clickable to open followers list page */}
            <div
              onClick={() => navigate("/feed/analytics/followers")}
              className="bg-white rounded-xl p-5 border border-neutral-200/90 shadow-2xs hover:border-black hover:shadow-md cursor-pointer transition-all group relative"
              title="Click to view list of followers"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  navigate("/feed/analytics/followers");
                }
              }}
            >
              <div className="flex items-center justify-between text-neutral-500 mb-2">
                <span className="text-2xs font-bold uppercase tracking-wider text-neutral-600 group-hover:text-black transition-colors">
                  Total Followers
                </span>
                <div className="flex items-center gap-1">
                  <Users className="h-4 w-4 text-neutral-800 group-hover:text-black transition-colors" />
                  <ArrowUpRight className="h-3.5 w-3.5 text-neutral-400 group-hover:text-black group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                </div>
              </div>
              <div className="font-display font-black text-3xl text-neutral-950">
                {metrics.followersCount}
              </div>
              <div className="flex items-center justify-between mt-1">
                <p className="text-2xs font-semibold text-neutral-500">
                  Subscribed users
                </p>
                <span className="text-2xs font-bold text-black underline underline-offset-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  View list &rarr;
                </span>
              </div>
            </div>
          </div>

          {/* Real Posts Breakdown Table */}
          <div className="bg-white rounded-xl border border-neutral-200/90 shadow-2xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-neutral-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-base text-neutral-950 flex items-center gap-2">
                  <span>Your Published Posts</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-800 font-bold border border-neutral-200">
                    {posts.length}
                  </span>
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Real-time likes and comments for each post you have uploaded.
                </p>
              </div>

              {posts.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-neutral-500">Sort:</span>
                  <select
                    value={selectedSort}
                    onChange={(e) => setSelectedSort(e.target.value as any)}
                    className="text-xs font-semibold bg-neutral-50 border border-neutral-200 rounded-lg px-2.5 py-1.5 text-neutral-800 focus:outline-none focus:ring-1 focus:ring-black"
                  >
                    <option value="recent">Most Recent</option>
                    <option value="likes">Most Likes</option>
                    <option value="comments">Most Comments</option>
                  </select>
                </div>
              )}
            </div>

            {isLoading ? (
              <div className="py-16 text-center text-xs text-neutral-500 font-medium">
                Loading...
              </div>
            ) : posts.length === 0 ? (
              <div className="py-16 px-4 text-center max-w-md mx-auto space-y-3">
                <div className="h-12 w-12 rounded-full bg-neutral-100 text-neutral-600 flex items-center justify-center mx-auto">
                  <Layers className="h-6 w-6" />
                </div>
                <h3 className="font-display font-bold text-base text-neutral-950">
                  No Posts Published Yet
                </h3>
                <p className="text-xs text-neutral-500 leading-relaxed">
                  You have not published any posts on the feed yet. As soon as you publish a project update, your real likes, comments, and engagement will appear here live to the exact second.
                </p>
                <div className="pt-2">
                  <Button
                    onClick={() => navigate("/feed")}
                    className="bg-[#242424] text-white hover:bg-black rounded-lg text-xs font-bold px-5 py-2 border-2 border-white shadow-xs cursor-pointer"
                  >
                    Publish Your First Post
                  </Button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {sortedPosts.map((p, idx) => (
                  <div
                    key={p.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-neutral-50/70 transition-colors"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      {p.thumbnailUrl ? (
                        <img
                          src={p.thumbnailUrl}
                          alt="Post thumbnail"
                          className="h-14 w-14 rounded-lg object-cover border border-neutral-200 shrink-0 bg-neutral-100"
                        />
                      ) : (
                        <div className="h-14 w-14 rounded-lg bg-[#242424] text-white flex items-center justify-center font-bold text-sm shrink-0 border border-neutral-800">
                          #{idx + 1}
                        </div>
                      )}

                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-neutral-900 line-clamp-2">
                          {p.content || "Project update"}
                        </p>
                        <div className="flex items-center gap-2 text-2xs text-neutral-500 font-medium mt-1">
                          <span className="font-bold text-neutral-700">{p.trade}</span>
                          <span>·</span>
                          <span>{new Date(p.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>

                    {/* Stats */}
                    <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                      <div className="text-center px-3.5 py-1.5 rounded-lg bg-neutral-50 border border-neutral-200/80 min-w-[70px]">
                        <div className="text-2xs font-bold text-neutral-500 uppercase">Likes</div>
                        <div className="text-sm font-black text-neutral-950 flex items-center justify-center gap-1 mt-0.5">
                          <ThumbsUp className="h-3.5 w-3.5 fill-neutral-950 text-neutral-950" />
                          <span>{p.likesCount}</span>
                        </div>
                      </div>

                      <div className="text-center px-3.5 py-1.5 rounded-lg bg-neutral-50 border border-neutral-200/80 min-w-[70px]">
                        <div className="text-2xs font-bold text-neutral-500 uppercase">Comments</div>
                        <div className="text-sm font-black text-neutral-950 flex items-center justify-center gap-1 mt-0.5">
                          <MessageSquare className="h-3.5 w-3.5 text-neutral-800" />
                          <span>{p.commentsCount}</span>
                        </div>
                      </div>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate("/feed")}
                        className="rounded-lg text-xs font-bold px-3 py-1.5 border-neutral-300 hover:bg-neutral-100 cursor-pointer"
                        title="View post on feed"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>
    </Layout>
  );
};

export default FeedAnalytics;
