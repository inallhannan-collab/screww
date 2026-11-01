import { describe, it, expect } from "vitest";
import {
  calculateLocationScore,
  calculateInterestScore,
  calculateEngagementScore,
  calculateFreshnessScore,
  calculateQualityScore,
  calculateRelationshipScore,
  calculateFeedPostScore,
  rankFeedPosts,
  DEFAULT_RANKING_WEIGHTS,
  HomeownerRankingSignals,
  PostCandidate,
} from "../services/feedRankingService";

describe("Feed Ranking Algorithm - Scoring Components", () => {
  const baseSignals: HomeownerRankingSignals = {
    userId: "user-123",
    location: "Bengaluru",
    projectCategories: ["carpenter", "interior_designer"],
    searchedTrades: ["electrician"],
    interactedTrades: ["painter"],
    followedContractorIds: new Set(["contractor-followed"]),
    requestedContractorIds: new Set(["contractor-requested"]),
    reviewedContractorIds: new Set(["contractor-reviewed"]),
    interactedContractorIds: new Set(),
    seenPostIds: new Set(),
  };

  it("1. Location Score (25% weight) gives 1.0 for exact match, 0.7 for regional, 0.5 for missing, 0.2 for different", () => {
    // Exact match in contractor city
    expect(calculateLocationScore("Bengaluru", "Bengaluru", [], "Bengaluru")).toBe(1.0);
    // Exact match via alias (Bangalore vs Bengaluru)
    expect(calculateLocationScore("Bangalore", "Bengaluru", [], null)).toBe(1.0);
    // Match in areas served
    expect(calculateLocationScore("Bengaluru", "Mysore", ["Bengaluru", "Tumkur"], null)).toBe(1.0);
    // Regional/partial match
    expect(calculateLocationScore("South Bengaluru", "Bengaluru", [], null)).toBe(0.7);
    // Different known city
    expect(calculateLocationScore("Bengaluru", "Mumbai", ["Pune"], "Mumbai")).toBe(0.2);
    // Missing homeowner location -> 0.5 neutral fallback
    expect(calculateLocationScore(null, "Bengaluru", [], null)).toBe(0.5);
    // Missing contractor location -> 0.5 neutral fallback
    expect(calculateLocationScore("Bengaluru", null, null, null)).toBe(0.5);
  });

  it("2. Interest Score (20% weight) prioritizes homeowner project categories and searches, with balanced fallback", () => {
    // Primary project category match -> 1.0
    expect(calculateInterestScore("carpenter", "Custom kitchen cabinets", baseSignals)).toBe(1.0);
    // Secondary project category match -> 0.9
    expect(calculateInterestScore("interior_designer", "Living room plan", baseSignals)).toBe(0.9);
    // Searched trade match -> 0.8
    expect(calculateInterestScore("electrician", "House wiring update", baseSignals)).toBe(0.8);
    // Interacted trade match -> 0.7
    expect(calculateInterestScore("painter", "Exterior wall paint", baseSignals)).toBe(0.7);

    // Empty signals -> balanced category discovery (0.5)
    const emptySignals: HomeownerRankingSignals = {
      userId: null,
      location: null,
      projectCategories: [],
      searchedTrades: [],
      interactedTrades: [],
      followedContractorIds: new Set(),
      requestedContractorIds: new Set(),
      reviewedContractorIds: new Set(),
      interactedContractorIds: new Set(),
      seenPostIds: new Set(),
    };
    expect(calculateInterestScore("mason", "Brickwork foundation", emptySignals)).toBe(0.5);
  });

  it("3. Engagement Score (20% weight) sub-linearly normalizes counts and accounts for age velocity", () => {
    const now = 1700000000000;
    const postTimeRecent = new Date(now - 2 * 3600 * 1000).toISOString(); // 2 hours old
    const postTimeOld = new Date(now - 720 * 3600 * 1000).toISOString(); // 30 days old

    // Post with 0 engagement gets neutral non-zero baseline without inventing counts
    const zeroScore = calculateEngagementScore(0, 0, 0, postTimeRecent, now);
    expect(zeroScore).toBeGreaterThanOrEqual(0.1);
    expect(zeroScore).toBeLessThanOrEqual(0.2);

    // Moderate engagement
    const recentScore = calculateEngagementScore(15, 3, 2, postTimeRecent, now);
    const oldScore = calculateEngagementScore(15, 3, 2, postTimeOld, now);

    expect(recentScore).toBeGreaterThan(zeroScore);
    // Same engagement on fresh post yields higher velocity engagement score than old post
    expect(recentScore).toBeGreaterThan(oldScore);

    // Huge counts do NOT blow past 1.0
    const hugeScore = calculateEngagementScore(10000, 5000, 2000, postTimeRecent, now);
    expect(hugeScore).toBeLessThanOrEqual(1.0);
  });

  it("4. Freshness Score (15% weight) adheres strictly to exponential decay 2^(-AGE_IN_HOURS / 72)", () => {
    const now = 1700000000000;

    // Age 0 hours -> 2^0 = 1.0
    const score0h = calculateFreshnessScore(new Date(now).toISOString(), now);
    expect(score0h).toBeCloseTo(1.0, 2);

    // Age 72 hours -> 2^(-1) = 0.5
    const score72h = calculateFreshnessScore(new Date(now - 72 * 3600 * 1000).toISOString(), now);
    expect(score72h).toBeCloseTo(0.5, 2);

    // Age 144 hours -> 2^(-2) = 0.25
    const score144h = calculateFreshnessScore(new Date(now - 144 * 3600 * 1000).toISOString(), now);
    expect(score144h).toBeCloseTo(0.25, 2);

    // Missing createdAt returns 0.5 neutral
    expect(calculateFreshnessScore(undefined, now)).toBe(0.5);
  });

  it("5. Content Quality Score (10% weight) rewards verified contractors, captions, and media without follower bias", () => {
    // Verified contractor with rich caption and multiple media
    const highQuality = calculateQualityScore(
      true,
      "Complete 3BHK interior renovation with teak wood joinery and false ceiling lighting installed.",
      [{ type: "image", url: "https://example.com/1.jpg" }, { type: "image", url: "https://example.com/2.jpg" }],
      "interior_designer"
    );

    // Unverified contractor with short caption and 1 image
    const basicQuality = calculateQualityScore(
      false,
      "Finished work",
      [{ type: "image", url: "https://example.com/1.jpg" }],
      "Contractor"
    );

    expect(highQuality).toBeGreaterThan(basicQuality);
    expect(highQuality).toBeGreaterThan(0.8);
    expect(basicQuality).toBeGreaterThan(0.2);
  });

  it("6. Relationship Score (10% weight) boosts followed and direct project contractors without excluding non-followed", () => {
    // Followed contractor -> 1.0
    expect(calculateRelationshipScore("contractor-followed", undefined, baseSignals)).toBe(1.0);
    // Active project request -> 0.85
    expect(calculateRelationshipScore("contractor-requested", undefined, baseSignals)).toBe(0.85);
    // Homeowner reviewed -> 0.75
    expect(calculateRelationshipScore("contractor-reviewed", undefined, baseSignals)).toBe(0.75);
    // Non-followed unknown contractor gets non-zero baseline (0.10) for discovery
    expect(calculateRelationshipScore("unknown-contractor", undefined, baseSignals)).toBe(0.10);
  });

  it("7. Final Score composite calculation strictly sums 100 * (sum of weights * component scores)", () => {
    const post: PostCandidate = {
      id: "p1",
      contractorId: "contractor-followed",
      contractorName: "Quality Builders",
      isVerified: true,
      trade: "carpenter",
      location: "Bengaluru",
      contractorCity: "Bengaluru",
      content: "Complete wooden wardrobe setup with premium matte finish and soft-close hardware.",
      media: [{ type: "image", url: "img1.png" }, { type: "image", url: "img2.png" }],
      likesCount: 10,
      commentsCount: 2,
      sharesCount: 1,
      createdAt: new Date().toISOString(),
    };

    const scores = calculateFeedPostScore(post, baseSignals, DEFAULT_RANKING_WEIGHTS);

    // Verify all component scores between 0 and 1
    expect(scores.locationScore).toBeGreaterThanOrEqual(0);
    expect(scores.locationScore).toBeLessThanOrEqual(1);
    expect(scores.interestScore).toBeGreaterThanOrEqual(0);
    expect(scores.interestScore).toBeLessThanOrEqual(1);
    expect(scores.engagementScore).toBeGreaterThanOrEqual(0);
    expect(scores.engagementScore).toBeLessThanOrEqual(1);
    expect(scores.freshnessScore).toBeGreaterThanOrEqual(0);
    expect(scores.freshnessScore).toBeLessThanOrEqual(1);
    expect(scores.qualityScore).toBeGreaterThanOrEqual(0);
    expect(scores.qualityScore).toBeLessThanOrEqual(1);
    expect(scores.relationshipScore).toBeGreaterThanOrEqual(0);
    expect(scores.relationshipScore).toBeLessThanOrEqual(1);

    // Verify mathematical composite
    const expectedRaw = 100 * (
      DEFAULT_RANKING_WEIGHTS.location * scores.locationScore +
      DEFAULT_RANKING_WEIGHTS.interest * scores.interestScore +
      DEFAULT_RANKING_WEIGHTS.engagement * scores.engagementScore +
      DEFAULT_RANKING_WEIGHTS.freshness * scores.freshnessScore +
      DEFAULT_RANKING_WEIGHTS.quality * scores.qualityScore +
      DEFAULT_RANKING_WEIGHTS.relationship * scores.relationshipScore
    );

    expect(scores.finalScore).toBeCloseTo(expectedRaw, 1);
  });
});

describe("Candidate Selection & Diversity Constraints", () => {
  const baseSignals: HomeownerRankingSignals = {
    userId: "user-1",
    location: "Bengaluru",
    projectCategories: ["interior_designer"],
    searchedTrades: [],
    interactedTrades: [],
    followedContractorIds: new Set(["contractor-A"]),
    requestedContractorIds: new Set(),
    reviewedContractorIds: new Set(),
    interactedContractorIds: new Set(),
    seenPostIds: new Set(),
  };

  it("Ensures maximum 2 consecutive posts from the same contractor when alternatives exist", () => {
    // 4 posts from contractor-A, and 2 from contractor-B
    const posts: PostCandidate[] = [
      {
        id: "p1",
        contractorId: "contractor-A",
        contractorName: "Contractor A",
        isVerified: true,
        trade: "interior_designer",
        location: "Bengaluru",
        content: "Post 1 with detailed renovation specifications and drawings.",
        media: [{ type: "image", url: "1.jpg" }],
        likesCount: 20,
        commentsCount: 5,
        sharesCount: 1,
        createdAt: new Date().toISOString(),
      },
      {
        id: "p2",
        contractorId: "contractor-A",
        contractorName: "Contractor A",
        isVerified: true,
        trade: "interior_designer",
        location: "Bengaluru",
        content: "Post 2 with detailed renovation specifications and drawings.",
        media: [{ type: "image", url: "2.jpg" }],
        likesCount: 18,
        commentsCount: 4,
        sharesCount: 1,
        createdAt: new Date().toISOString(),
      },
      {
        id: "p3",
        contractorId: "contractor-A",
        contractorName: "Contractor A",
        isVerified: true,
        trade: "interior_designer",
        location: "Bengaluru",
        content: "Post 3 with detailed renovation specifications and drawings.",
        media: [{ type: "image", url: "3.jpg" }],
        likesCount: 15,
        commentsCount: 3,
        sharesCount: 1,
        createdAt: new Date().toISOString(),
      },
      {
        id: "p4",
        contractorId: "contractor-B",
        contractorName: "Contractor B",
        isVerified: true,
        trade: "interior_designer",
        location: "Bengaluru",
        content: "Post 4 from contractor B with detailed renovation specifications.",
        media: [{ type: "image", url: "4.jpg" }],
        likesCount: 10,
        commentsCount: 2,
        sharesCount: 1,
        createdAt: new Date().toISOString(),
      },
    ];

    const ranked = rankFeedPosts(posts, baseSignals);

    // Check no 3 consecutive from contractor-A
    for (let i = 0; i < ranked.length - 2; i++) {
      const c1 = ranked[i].contractorId;
      const c2 = ranked[i + 1].contractorId;
      const c3 = ranked[i + 2].contractorId;
      const allThreeSame = c1 === c2 && c2 === c3;
      expect(allThreeSame).toBe(false);
    }
  });

  it("Ensures new contractors with 0 likes/followers can appear alongside high-engagement posts", () => {
    const posts: PostCandidate[] = [
      {
        id: "old-popular",
        contractorId: "popular-c",
        contractorName: "Popular Contractor",
        isVerified: true,
        trade: "carpenter",
        location: "Delhi",
        content: "Our team finished another corporate project.",
        media: [{ type: "image", url: "1.jpg" }],
        likesCount: 500,
        commentsCount: 50,
        sharesCount: 20,
        createdAt: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString(), // 30 days old
      },
      {
        id: "new-local-contractor",
        contractorId: "new-c",
        contractorName: "New Local Contractor",
        isVerified: true,
        trade: "interior_designer", // matches homeowner interest!
        location: "Bengaluru",     // matches homeowner location!
        content: "Just started on Screww! Here is our fresh contemporary home interior in Whitefield.",
        media: [{ type: "image", url: "2.jpg" }, { type: "image", url: "3.jpg" }],
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        createdAt: new Date().toISOString(), // fresh today!
      },
    ];

    const ranked = rankFeedPosts(posts, baseSignals);

    // The fresh, local, matching new contractor should rank higher than the 30-day old distant post
    expect(ranked[0].id).toBe("new-local-contractor");
  });

  it("Handles missing signals gracefully without crashing and maintains post deduplication", () => {
    const emptySignals: HomeownerRankingSignals = {
      userId: null,
      location: null,
      projectCategories: [],
      searchedTrades: [],
      interactedTrades: [],
      followedContractorIds: new Set(),
      requestedContractorIds: new Set(),
      reviewedContractorIds: new Set(),
      interactedContractorIds: new Set(),
      seenPostIds: new Set(),
    };

    const duplicatePosts: PostCandidate[] = [
      {
        id: "p1",
        contractorId: "c1",
        contractorName: "Contractor 1",
        isVerified: false,
        trade: "mason",
        location: "",
        content: "Simple update",
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
      },
      {
        id: "p1", // Duplicate ID
        contractorId: "c1",
        contractorName: "Contractor 1",
        isVerified: false,
        trade: "mason",
        location: "",
        content: "Simple update duplicate",
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
      },
      {
        id: "p2",
        contractorId: "c2",
        contractorName: "Contractor 2",
        isVerified: true,
        trade: "painter",
        location: "Pune",
        content: "Painting update",
        likesCount: 2,
        commentsCount: 1,
        sharesCount: 0,
      },
    ];

    const ranked = rankFeedPosts(duplicatePosts, emptySignals);
    expect(ranked.length).toBe(2);
    expect(new Set(ranked.map((p) => p.id)).size).toBe(2);
  });
});
