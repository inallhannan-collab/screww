/**
 * Personalized Feed Ranking Service for SCREWW Feed
 * 
 * Implements the personalized ranking formula:
 * FINAL_SCORE = 100 * (
 *   0.25 * LOCATION_SCORE +
 *   0.20 * INTEREST_SCORE +
 *   0.20 * ENGAGEMENT_SCORE +
 *   0.15 * FRESHNESS_SCORE +
 *   0.10 * QUALITY_SCORE +
 *   0.10 * RELATIONSHIP_SCORE
 * )
 * 
 * Features:
 * - Candidate selection with ~40% followed, ~40% personalized discovery, ~20% exploration
 * - Max 2 consecutive posts from same contractor constraint
 * - Deduplication and recent impression damping
 * - Format diversity (videos, carousels, photos, text)
 * - Graceful fallback on missing signals (neutral scores, never breaking)
 */

import { supabase } from "@/integrations/supabase/client";
import { getCookie } from "@/lib/cookies";
import { getSavedContractors } from "@/services/savedContractorsService";

export interface FeedRankingWeights {
  location: number;     // 0.25
  interest: number;     // 0.20
  engagement: number;   // 0.20
  freshness: number;    // 0.15
  quality: number;      // 0.10
  relationship: number; // 0.10
}

export const DEFAULT_RANKING_WEIGHTS: FeedRankingWeights = {
  location: 0.25,
  interest: 0.20,
  engagement: 0.20,
  freshness: 0.15,
  quality: 0.10,
  relationship: 0.10,
};

export interface HomeownerRankingSignals {
  userId?: string | null;
  location?: string | null;
  projectCategories: string[];
  searchedTrades: string[];
  interactedTrades: string[];
  followedContractorIds: Set<string>;
  requestedContractorIds: Set<string>;
  reviewedContractorIds: Set<string>;
  interactedContractorIds: Set<string>;
  seenPostIds: Set<string>;
}

export interface PostCandidate {
  id: string;
  contractorId: string;
  contractorUserId?: string;
  contractorName: string;
  isVerified: boolean;
  trade: string;
  location: string;
  contractorCity?: string;
  contractorAreasServed?: string[];
  createdAt?: string;
  content: string;
  media?: Array<{ type: string; url: string }>;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  [key: string]: any;
}

export interface ComponentScores {
  locationScore: number;
  interestScore: number;
  engagementScore: number;
  freshnessScore: number;
  qualityScore: number;
  relationshipScore: number;
  finalScore: number;
}

export interface ScoredPost<T extends PostCandidate = PostCandidate> {
  post: T;
  scores: ComponentScores;
  pool: "followed" | "personalizedDiscovery" | "exploration";
}

/**
 * Normalizes city names for fuzzy/alias comparison (e.g. Bangalore vs Bengaluru)
 */
export const normalizeCity = (city?: string | null): string => {
  if (!city) return "";
  let c = city.toLowerCase().trim().replace(/[^a-z0-9]/g, "");
  if (c === "bangalore" || c === "bengaluru") return "bengaluru";
  if (c === "bombay" || c === "mumbai") return "mumbai";
  if (c === "calcutta" || c === "kolkata") return "kolkata";
  if (c === "madras" || c === "chennai") return "chennai";
  if (c === "gurugram" || c === "gurgaon") return "gurugram";
  return c;
};

/**
 * Normalizes trade/category strings for comparison
 */
export const normalizeTrade = (trade?: string | null): string => {
  if (!trade) return "";
  const t = trade.toLowerCase().trim().replace(/[-_]/g, " ");
  if (t.includes("interior")) return "interior_designer";
  if (t.includes("electric")) return "electrician";
  if (t.includes("plumb")) return "plumber";
  if (t.includes("carpent")) return "carpenter";
  if (t.includes("paint")) return "painter";
  if (t.includes("mason")) return "mason";
  if (t.includes("tile") || t.includes("floor")) return "tiler";
  if (t.includes("architect") || t.includes("plan")) return "architect";
  if (t.includes("build") || t.includes("construct")) return "builder";
  return t;
};

/**
 * Calculate Location Score (0.0 to 1.0)
 * 25% weight: Prioritizes contractors serving homeowner's city or service area.
 * Exact match = 1.0, regional/partial = 0.7, different = 0.2, missing = 0.5 (neutral).
 */
export const calculateLocationScore = (
  homeownerLocation?: string | null,
  contractorCity?: string | null,
  contractorAreasServed?: string[] | null,
  postLocation?: string | null
): number => {
  const normHome = normalizeCity(homeownerLocation);
  if (!normHome) return 0.5; // Neutral score when homeowner location is unknown

  const normContractorCity = normalizeCity(contractorCity);
  const normPostLocation = normalizeCity(postLocation);
  const normAreas = (contractorAreasServed || []).map(normalizeCity).filter(Boolean);

  if (!normContractorCity && !normPostLocation && normAreas.length === 0) {
    return 0.5; // Neutral when contractor location data is missing
  }

  // Exact city match
  if (
    (normContractorCity && normContractorCity === normHome) ||
    normAreas.includes(normHome) ||
    (normPostLocation && normPostLocation === normHome)
  ) {
    return 1.0;
  }

  // Regional or partial substring match (e.g. "South Delhi" vs "Delhi")
  if (
    (normContractorCity && (normContractorCity.includes(normHome) || normHome.includes(normContractorCity))) ||
    normAreas.some((a) => a.includes(normHome) || normHome.includes(a)) ||
    (normPostLocation && (normPostLocation.includes(normHome) || normHome.includes(normPostLocation)))
  ) {
    return 0.7;
  }

  // Known different location
  return 0.2;
};

/**
 * Calculate Interest Score (0.0 to 1.0)
 * 20% weight: Matches homeowner's project categories, trade preferences, searches, and interactions.
 * If no interaction or profile history exists, returns 0.5 for balanced discovery.
 */
export const calculateInterestScore = (
  postTrade: string,
  postContent: string,
  signals: HomeownerRankingSignals
): number => {
  const normPostTrade = normalizeTrade(postTrade);
  const normContent = (postContent || "").toLowerCase();

  const allInterests = [
    ...signals.projectCategories.map(normalizeTrade),
    ...signals.searchedTrades.map(normalizeTrade),
    ...signals.interactedTrades.map(normalizeTrade),
  ].filter(Boolean);

  // If no interest signals exist anywhere, return neutral score for balanced discovery
  if (allInterests.length === 0) {
    return 0.5;
  }

  // 1. Direct match with homeowner's primary active project category
  const primaryProjectTrade = signals.projectCategories[0] ? normalizeTrade(signals.projectCategories[0]) : null;
  if (primaryProjectTrade && (normPostTrade === primaryProjectTrade || normContent.includes(primaryProjectTrade))) {
    return 1.0;
  }

  // 2. Match with any other active project category
  if (signals.projectCategories.some((c) => normalizeTrade(c) === normPostTrade || normContent.includes(normalizeTrade(c)))) {
    return 0.9;
  }

  // 3. Match with recent searches or trade filter preferences
  if (signals.searchedTrades.some((s) => normalizeTrade(s) === normPostTrade || normContent.includes(normalizeTrade(s)))) {
    return 0.8;
  }

  // 4. Match with interacted trades (posts liked/commented)
  if (signals.interactedTrades.some((i) => normalizeTrade(i) === normPostTrade || normContent.includes(normalizeTrade(i)))) {
    return 0.7;
  }

  // 5. Related construction trade (general baseline)
  return 0.4;
};

/**
 * Calculate Engagement Score (0.0 to 1.0)
 * 20% weight: Normalized likes, comments, shares, views.
 * Uses logarithmic scaling so huge counts do not dominate.
 * Accounts for post age (velocity) to give newer posts a fair chance. Never invents engagement data.
 */
export const calculateEngagementScore = (
  likesCount: number,
  commentsCount: number,
  sharesCount: number,
  createdAt?: string,
  nowMs: number = Date.now()
): number => {
  const likes = Math.max(0, Number(likesCount) || 0);
  const comments = Math.max(0, Number(commentsCount) || 0);
  const shares = Math.max(0, Number(sharesCount) || 0);

  const rawEngagement = likes * 1.0 + comments * 2.0 + shares * 2.5;

  if (rawEngagement <= 0) {
    // Non-penalizing baseline for brand new or unengaged posts; never invent data
    return 0.15;
  }

  // Sub-linear / logarithmic scaling for raw count (capped around 40 engagement points)
  const normRaw = Math.min(1.0, Math.log1p(rawEngagement) / Math.log1p(40));

  // Age-adjusted velocity: engagement rate relative to post age in hours
  let ageHours = 1;
  if (createdAt) {
    const postTime = new Date(createdAt).getTime();
    if (!isNaN(postTime) && postTime > 0) {
      ageHours = Math.max(0.5, (nowMs - postTime) / (1000 * 3600));
    }
  }

  const velocity = rawEngagement / Math.pow(ageHours + 2, 0.65);
  const normVelocity = Math.min(1.0, Math.log1p(velocity * 4) / Math.log1p(20));

  // Balanced combination of total normalized engagement and recent velocity
  const score = 0.5 * normRaw + 0.5 * normVelocity;
  return Math.min(1.0, Math.max(0.15, score));
};

/**
 * Calculate Freshness Score (0.0 to 1.0)
 * 15% weight: Exponential decay formula strictly as requested:
 * FRESHNESS_SCORE = 2 ^ (-AGE_IN_HOURS / 72)
 */
export const calculateFreshnessScore = (
  createdAt?: string,
  nowMs: number = Date.now()
): number => {
  if (!createdAt) return 0.5; // Neutral if creation time unknown

  const postTime = new Date(createdAt).getTime();
  if (isNaN(postTime) || postTime <= 0) return 0.5;

  const ageInHours = Math.max(0, (nowMs - postTime) / (1000 * 60 * 60));
  const freshnessScore = Math.pow(2, -ageInHours / 72);

  return Math.min(1.0, Math.max(0.001, freshnessScore));
};

/**
 * Calculate Content Quality Score (0.0 to 1.0)
 * 10% weight: Checks verification, meaningful captions, valid media, and construction specificity.
 * Does NOT penalize new contractors for low followers or low engagement.
 */
export const calculateQualityScore = (
  isVerified: boolean,
  content: string,
  media?: Array<{ type: string; url: string }>,
  trade?: string
): number => {
  let score = 0;

  // 1. Verification status (0.30 max)
  score += isVerified ? 0.30 : 0.12;

  // 2. Meaningful caption / project description (0.30 max)
  const text = (content || "").trim();
  if (text.length >= 75) {
    score += 0.30;
  } else if (text.length >= 25) {
    score += 0.20;
  } else if (text.length > 0) {
    score += 0.10;
  }

  // 3. Valid media richness (0.30 max)
  const mediaItems = media || [];
  const validMedia = mediaItems.filter((m) => Boolean(m?.url));
  const hasVideo = validMedia.some((m) => m.type === "video");

  if (hasVideo || validMedia.length >= 2) {
    score += 0.30;
  } else if (validMedia.length === 1) {
    score += 0.20;
  } else {
    score += 0.05;
  }

  // 4. Trade / construction category clarity (0.10 max)
  if (trade && trade !== "Contractor" && trade !== "Work Update") {
    score += 0.10;
  } else {
    score += 0.05;
  }

  return Math.min(1.0, Math.max(0.1, score));
};

/**
 * Calculate Relationship Score (0.0 to 1.0)
 * 10% weight: Boost to posts from contractors the homeowner follows or interacts with.
 * Non-followed contractors still receive a viable score (0.10) to prevent exclusivity.
 */
export const calculateRelationshipScore = (
  contractorId: string,
  contractorUserId: string | undefined,
  signals: HomeownerRankingSignals
): number => {
  const ids = [contractorId, contractorUserId].filter(Boolean) as string[];

  // 1. Followed contractor
  if (ids.some((id) => signals.followedContractorIds.has(id))) {
    return 1.0;
  }

  // 2. Direct project/quote request exists
  if (ids.some((id) => signals.requestedContractorIds.has(id))) {
    return 0.85;
  }

  // 3. Homeowner reviewed this contractor
  if (ids.some((id) => signals.reviewedContractorIds.has(id))) {
    return 0.75;
  }

  // 4. Previously interacted with contractor (liked/commented or profile views)
  if (ids.some((id) => signals.interactedContractorIds.has(id))) {
    return 0.50;
  }

  // Baseline for non-followed contractors (open discovery)
  return 0.10;
};

/**
 * Calculates the composite component scores and FINAL_SCORE:
 * FINAL_SCORE = 100 * (
 *   0.25 * LOCATION_SCORE +
 *   0.20 * INTEREST_SCORE +
 *   0.20 * ENGAGEMENT_SCORE +
 *   0.15 * FRESHNESS_SCORE +
 *   0.10 * QUALITY_SCORE +
 *   0.10 * RELATIONSHIP_SCORE
 * )
 */
export const calculateFeedPostScore = (
  post: PostCandidate,
  signals: HomeownerRankingSignals,
  weights: FeedRankingWeights = DEFAULT_RANKING_WEIGHTS,
  nowMs: number = Date.now()
): ComponentScores => {
  const locationScore = calculateLocationScore(
    signals.location,
    post.contractorCity,
    post.contractorAreasServed,
    post.location
  );

  const interestScore = calculateInterestScore(
    post.trade,
    post.content,
    signals
  );

  const engagementScore = calculateEngagementScore(
    post.likesCount,
    post.commentsCount,
    post.sharesCount,
    post.createdAt,
    nowMs
  );

  const freshnessScore = calculateFreshnessScore(post.createdAt, nowMs);

  const qualityScore = calculateQualityScore(
    post.isVerified,
    post.content,
    post.media,
    post.trade
  );

  const relationshipScore = calculateRelationshipScore(
    post.contractorId,
    post.contractorUserId,
    signals
  );

  let rawFinalScore = 100 * (
    weights.location * locationScore +
    weights.interest * interestScore +
    weights.engagement * engagementScore +
    weights.freshness * freshnessScore +
    weights.quality * qualityScore +
    weights.relationship * relationshipScore
  );

  // Soft damping for recently seen posts to prevent fatigue while keeping them eligible
  if (post.id && signals.seenPostIds.has(post.id)) {
    rawFinalScore *= 0.85;
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(rawFinalScore * 100) / 100));

  return {
    locationScore,
    interestScore,
    engagementScore,
    freshnessScore,
    qualityScore,
    relationshipScore,
    finalScore,
  };
};

/**
 * Determines which candidate pool a post belongs to:
 * - Followed contractors
 * - Personalized discovery (relevant non-followed)
 * - Exploration (new contractors / other categories)
 */
export const categorizeCandidatePool = (
  scores: ComponentScores,
  post: PostCandidate,
  signals: HomeownerRankingSignals
): "followed" | "personalizedDiscovery" | "exploration" => {
  const ids = [post.contractorId, post.contractorUserId].filter(Boolean) as string[];
  const isFollowed = ids.some((id) => signals.followedContractorIds.has(id));
  const hasRequest = ids.some((id) => signals.requestedContractorIds.has(id));

  if (isFollowed || hasRequest) {
    return "followed";
  }

  // If high relevance in location or interest, put in Personalized Discovery
  if (scores.locationScore >= 0.7 || scores.interestScore >= 0.7) {
    return "personalizedDiscovery";
  }

  // Otherwise into Exploration pool
  return "exploration";
};

export interface RankFeedOptions {
  refreshCycle?: number;
  dampedPostIds?: Set<string>;
}

/**
 * Main personalized ranking and diversity algorithm.
 * 
 * Takes all eligible posts, scores each with the formula, buckets into candidate pools,
 * and interleaves according to target distribution (~40% followed, ~40% discovery, ~20% exploration)
 * while enforcing diversity constraints:
 * - Avoid > 2 consecutive posts from the same contractor
 * - Avoid duplicates
 * - Format mixing (videos, multi-images, single images)
 */
export function rankFeedPosts<T extends PostCandidate>(
  posts: T[],
  signals: HomeownerRankingSignals,
  weights: FeedRankingWeights = DEFAULT_RANKING_WEIGHTS,
  nowMs: number = Date.now(),
  options?: RankFeedOptions
): T[] {
  if (!posts || posts.length <= 1) return posts;

  // 1. Deduplicate input candidates
  const uniquePostsMap = new Map<string, T>();
  for (const post of posts) {
    if (post && post.id && !uniquePostsMap.has(post.id)) {
      uniquePostsMap.set(post.id, post);
    }
  }

  // 2. Score every candidate
  const scoredList: ScoredPost<T>[] = [];
  for (const post of uniquePostsMap.values()) {
    const scores = calculateFeedPostScore(post, signals, weights, nowMs);
    
    // When a user requests a dynamic feed refresh, damp previously top-viewed posts
    // so other posts from contractors cleanly rotate to the top of the feed
    if (options?.dampedPostIds && options.dampedPostIds.has(post.id)) {
      scores.finalScore = Math.max(0, Math.round(scores.finalScore * 0.65 * 100) / 100);
    }

    const pool = categorizeCandidatePool(scores, post, signals);
    scoredList.push({ post, scores, pool });
  }

  // Helper to sort candidate pool and apply dynamic refresh rotation if requested
  const sortAndRotatePool = (pool: ScoredPost<T>[]): ScoredPost<T>[] => {
    const sorted = [...pool].sort((a, b) => b.scores.finalScore - a.scores.finalScore);
    if (!options?.refreshCycle || sorted.length <= 1) return sorted;

    const cycle = options.refreshCycle;
    const maxScore = sorted[0]?.scores.finalScore || 0;
    // Rotate among eligible top candidates so other contractor posts rotate into prime view
    const eligibleTop = sorted.filter((p) => p.scores.finalScore >= maxScore - 15);
    const rest = sorted.filter((p) => p.scores.finalScore < maxScore - 15);

    if (eligibleTop.length > 1) {
      const topOffset = cycle % eligibleTop.length;
      const rotatedTop = [...eligibleTop.slice(topOffset), ...eligibleTop.slice(0, topOffset)];
      return [...rotatedTop, ...rest];
    }

    return sorted;
  };

  // 3. Partition into 3 candidate pools and sort each by finalScore descending (with dynamic rotation)
  const followedPool = sortAndRotatePool(scoredList.filter((p) => p.pool === "followed"));
  const discoveryPool = sortAndRotatePool(scoredList.filter((p) => p.pool === "personalizedDiscovery"));
  const explorationPool = sortAndRotatePool(scoredList.filter((p) => p.pool === "exploration"));

  // 4. Interleave using 40% Followed, 40% Discovery, 20% Exploration pattern
  // Sequence of 5: [Followed, Discovery, Followed, Discovery, Exploration]
  const pattern: Array<"followed" | "personalizedDiscovery" | "exploration"> = [
    "followed",
    "personalizedDiscovery",
    "followed",
    "personalizedDiscovery",
    "exploration",
  ];

  const interleavedQueue: ScoredPost<T>[] = [];
  const usedPostIds = new Set<string>();
  const totalPostsCount = scoredList.length;

  let patternIndex = 0;
  while (interleavedQueue.length < totalPostsCount) {
    const targetPoolType = pattern[patternIndex % pattern.length];
    patternIndex++;

    let nextCandidate: ScoredPost<T> | undefined;

    // Pick from target pool first
    if (targetPoolType === "followed") {
      nextCandidate = followedPool.find((p) => !usedPostIds.has(p.post.id));
    } else if (targetPoolType === "personalizedDiscovery") {
      nextCandidate = discoveryPool.find((p) => !usedPostIds.has(p.post.id));
    } else {
      nextCandidate = explorationPool.find((p) => !usedPostIds.has(p.post.id));
    }

    // If target pool exhausted, smoothly fall back to highest remaining score from ANY pool
    if (!nextCandidate) {
      const remainingCandidates = [
        ...followedPool.filter((p) => !usedPostIds.has(p.post.id)),
        ...discoveryPool.filter((p) => !usedPostIds.has(p.post.id)),
        ...explorationPool.filter((p) => !usedPostIds.has(p.post.id)),
      ].sort((a, b) => b.scores.finalScore - a.scores.finalScore);

      nextCandidate = remainingCandidates[0];
    }

    if (nextCandidate) {
      usedPostIds.add(nextCandidate.post.id);
      interleavedQueue.push(nextCandidate);
    } else {
      break;
    }
  }

  // 5. Post-process Diversity Constraints:
  // - Avoid showing more than two consecutive posts from the same contractor
  // - Balance format diversity when scores are comparable
  const result: T[] = [];
  const contractorCounts: { [contractorId: string]: number } = {};
  let consecutiveContractorId: string | null = null;
  let consecutiveCount = 0;

  const pending = [...interleavedQueue];

  while (pending.length > 0) {
    let candidateIndex = 0;

    // Check if top candidate violates > 2 consecutive posts from same contractor
    if (
      consecutiveContractorId &&
      consecutiveCount >= 2 &&
      pending[0].post.contractorId === consecutiveContractorId
    ) {
      // Look ahead for the next highest candidate from a DIFFERENT contractor
      const alternativeIndex = pending.findIndex(
        (c) => c.post.contractorId !== consecutiveContractorId
      );

      if (alternativeIndex !== -1) {
        candidateIndex = alternativeIndex;
      }
    }

    // Optional format balance: if candidate has same format as previous 2 and an alternative has near-identical score
    if (result.length >= 2 && candidateIndex === 0 && pending.length > 1) {
      const prevFormat1 = getMediaFormatType(result[result.length - 1]);
      const prevFormat2 = getMediaFormatType(result[result.length - 2]);
      const currFormat = getMediaFormatType(pending[0].post);

      if (prevFormat1 === currFormat && prevFormat2 === currFormat) {
        const nextDiffFormatIdx = pending.findIndex(
          (c, idx) =>
            idx > 0 &&
            idx <= 3 &&
            getMediaFormatType(c.post) !== currFormat &&
            Math.abs(c.scores.finalScore - pending[0].scores.finalScore) <= 5.0
        );
        if (nextDiffFormatIdx !== -1) {
          candidateIndex = nextDiffFormatIdx;
        }
      }
    }

    const selected = pending.splice(candidateIndex, 1)[0];

    // Update consecutive tracker
    if (selected.post.contractorId === consecutiveContractorId) {
      consecutiveCount++;
    } else {
      consecutiveContractorId = selected.post.contractorId;
      consecutiveCount = 1;
    }

    // Attach ranking score to the post object for transparency
    const enrichedPost = {
      ...selected.post,
      rankingScore: selected.scores.finalScore,
    };

    result.push(enrichedPost as T);
  }

  return result;
}

/**
 * Helper to identify media format for diversity mixing
 */
function getMediaFormatType(post: PostCandidate): "video" | "multi_image" | "single_image" | "text" {
  const media = post.media || [];
  if (media.some((m) => m.type === "video")) return "video";
  if (media.length > 1) return "multi_image";
  if (media.length === 1) return "single_image";
  return "text";
}

/**
 * Safely fetches homeowner signals from Supabase and browser preferences.
 * Gracefully defaults if user is unauthenticated or queries fail.
 */
export async function fetchHomeownerRankingSignals(
  user: { id?: string | null; email?: string | null; user_metadata?: any } | null
): Promise<HomeownerRankingSignals> {
  const signals: HomeownerRankingSignals = {
    userId: user?.id || null,
    location: null,
    projectCategories: [],
    searchedTrades: [],
    interactedTrades: [],
    followedContractorIds: new Set<string>(),
    requestedContractorIds: new Set<string>(),
    reviewedContractorIds: new Set<string>(),
    interactedContractorIds: new Set<string>(),
    seenPostIds: new Set<string>(),
  };

  // 1. Gather browser/cookie signals
  try {
    const cookieLoc = getCookie("screww_user_location");
    if (cookieLoc && cookieLoc !== "All Cities") {
      signals.location = cookieLoc;
    }

    const cookieSearches = getCookie("screww_recent_searches");
    if (cookieSearches) {
      try {
        const parsed = JSON.parse(cookieSearches);
        if (Array.isArray(parsed)) {
          signals.searchedTrades.push(...parsed.filter((s) => typeof s === "string"));
        }
      } catch {}
    }

    const storedTrade = localStorage.getItem("screww_contractor_trade");
    if (storedTrade && storedTrade !== "All Trades") {
      signals.searchedTrades.push(storedTrade);
    }

    // Saved & Followed contractors from localStorage
    try {
      const savedList = getSavedContractors(user?.id);
      savedList.forEach((s) => {
        if (s.id) signals.followedContractorIds.add(String(s.id));
        if (s.userId) signals.followedContractorIds.add(String(s.userId));
      });
    } catch {}

    const followedKey = user?.id
      ? `screww_followed_contractors_${user.id}`
      : "screww_followed_contractors";
    const followedRaw = localStorage.getItem(followedKey) || localStorage.getItem("screww_followed_contractors");
    if (followedRaw) {
      try {
        const parsedFollows = JSON.parse(followedRaw);
        if (Array.isArray(parsedFollows)) {
          parsedFollows.forEach((id) => signals.followedContractorIds.add(String(id)));
        }
      } catch {}
    }

    // Recently seen posts
    const seenKey = user?.id ? `screww_feed_impressions_${user.id}` : "screww_feed_impressions";
    const seenRaw = localStorage.getItem(seenKey);
    if (seenRaw) {
      try {
        const parsedSeen = JSON.parse(seenRaw);
        if (Array.isArray(parsedSeen)) {
          parsedSeen.forEach((id) => signals.seenPostIds.add(String(id)));
        }
      } catch {}
    }

    // Liked posts & comments interaction history
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("screww_profile_viewed_")) {
        const parts = k.replace("screww_profile_viewed_", "").split("_");
        if (parts[0]) signals.interactedContractorIds.add(parts[0]);
      }
    }
  } catch (err) {
    console.warn("Could not read local feed preference signals:", err);
  }

  // 2. Fetch authenticated homeowner profile & projects from Supabase if logged in
  if (user?.id) {
    try {
      // Profile location & project_type
      const { data: profile } = await supabase
        .from("profiles")
        .select("location, project_type")
        .eq("id", user.id)
        .maybeSingle();

      if (profile) {
        if (profile.location && !signals.location) {
          signals.location = profile.location;
        }
        if (profile.project_type) {
          signals.projectCategories.push(profile.project_type);
        }
      }

      // Homeowner's active posted jobs (trade_needed & city)
      const { data: jobs } = await supabase
        .from("job_posts")
        .select("trade_needed, city")
        .eq("homeowner_id", user.id)
        .limit(10);

      if (jobs && Array.isArray(jobs)) {
        for (const j of jobs) {
          if (j.trade_needed) signals.projectCategories.push(j.trade_needed);
          if (j.city && !signals.location) signals.location = j.city;
        }
      }

      // Homeowner's quote requests with contractors
      const { data: requests } = await supabase
        .from("project_requests")
        .select("contractor_id")
        .eq("homeowner_id", user.id)
        .limit(25);

      if (requests && Array.isArray(requests)) {
        for (const r of requests) {
          if (r.contractor_id) {
            signals.requestedContractorIds.add(r.contractor_id);
            signals.interactedContractorIds.add(r.contractor_id);
          }
        }
      }

      // Homeowner's reviews for contractors
      const { data: reviews } = await supabase
        .from("contractor_reviews")
        .select("contractor_id")
        .eq("homeowner_id", user.id)
        .limit(25);

      if (reviews && Array.isArray(reviews)) {
        for (const rev of reviews) {
          if (rev.contractor_id) {
            signals.reviewedContractorIds.add(rev.contractor_id);
            signals.interactedContractorIds.add(rev.contractor_id);
          }
        }
      }
    } catch (dbErr) {
      console.warn("Could not fetch remote homeowner ranking signals:", dbErr);
    }
  }

  // Deduplicate projectCategories and searchedTrades
  signals.projectCategories = Array.from(new Set(signals.projectCategories));
  signals.searchedTrades = Array.from(new Set(signals.searchedTrades));

  return signals;
}

/**
 * Records a seen post impression so it gets softly damped in future ranking
 */
export function recordFeedImpression(postId: string, userId?: string | null): void {
  try {
    const key = userId ? `screww_feed_impressions_${userId}` : "screww_feed_impressions";
    const existingRaw = localStorage.getItem(key);
    let seenList: string[] = [];
    if (existingRaw) {
      try {
        seenList = JSON.parse(existingRaw);
      } catch {}
    }
    if (!seenList.includes(postId)) {
      seenList.push(postId);
      // Keep last 150 seen posts max
      if (seenList.length > 150) seenList = seenList.slice(-150);
      localStorage.setItem(key, JSON.stringify(seenList));
    }
  } catch {}
}
