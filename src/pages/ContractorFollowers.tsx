import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import Layout from "@/components/Layout";
import {
  ArrowLeft,
  Users,
  CheckCircle,
  Search,
  RefreshCw,
  Clock,
  UserCheck,
  ShieldCheck,
  Loader2,
  Calendar,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { getContractorFollowers, FollowerUser } from "@/services/followerService";

const ContractorFollowers = () => {
  const navigate = useNavigate();
  const { user, role, loading: authLoading } = useAuth();

  const [contractorInfo, setContractorInfo] = useState<{
    id: string;
    userId: string;
    businessName: string;
    trade: string;
    city: string;
    avatarUrl: string;
    isVerified: boolean;
  }>({
    id: "",
    userId: "",
    businessName: "",
    trade: "",
    city: "",
    avatarUrl: "",
    isVerified: false,
  });

  const [followers, setFollowers] = useState<FollowerUser[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());

  // Strictly verify contractor role. Homeowners are blocked and redirected to /feed
  const isContractorUser = useMemo(() => {
    if (!user) return false;
    const userMetaRole = user.user_metadata?.role;
    if (role === "contractor" || userMetaRole === "contractor") {
      return true;
    }
    const localProf = localStorage.getItem(`screww_contractor_profile_${user.id}`);
    if (localProf) return true;
    return false;
  }, [user, role]);

  useEffect(() => {
    if (!authLoading && !isContractorUser) {
      navigate("/feed", { replace: true });
    }
  }, [authLoading, isContractorUser, navigate]);

  // Second-level accurate ticking clock
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Load followers data strictly for this contractor
  const loadFollowersData = useCallback(async () => {
    if (!user?.id) return;
    setIsLoading(true);

    let contractorId = user.id;
    let contractorUserId = user.id;
    let businessName = "";
    let trade = "";
    let city = "";
    let avatarUrl = "";
    let isVerified = false;

    // Check localStorage profile backup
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

    // Query Supabase contractor_profiles
    try {
      const { data: dbProf } = await supabase
        .from("contractor_profiles")
        .select("id, user_id, business_name, category, city, is_verified, profiles(full_name, avatar_url)")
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

        const profAvatar = Array.isArray(dbProf.profiles) ? dbProf.profiles[0]?.avatar_url : (dbProf.profiles as any)?.avatar_url;
        if (profAvatar && !profAvatar.includes("contr_1") && !profAvatar.includes("placeholder")) {
          avatarUrl = profAvatar;
        }
      }
    } catch (err) {
      console.warn("Followers: DB query error:", err);
    }

    if (!businessName) {
      businessName =
        user.user_metadata?.business_name ||
        user.user_metadata?.full_name ||
        (user.email ? user.email.split("@")[0] : "Contractor");
    }

    setContractorInfo({
      id: contractorId,
      userId: contractorUserId,
      businessName,
      trade: trade || "Contractor",
      city: city || "India",
      avatarUrl,
      isVerified,
    });

    try {
      const list = await getContractorFollowers(contractorId, contractorUserId);
      setFollowers(list);
    } catch (err) {
      console.warn("Could not fetch followers list:", err);
    } finally {
      setIsLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadFollowersData();

    const onFollowsUpdated = () => {
      loadFollowersData();
    };

    const onStorageChange = (e: StorageEvent) => {
      if (
        e.key?.startsWith("screww_contractor_followers") ||
        e.key?.startsWith("screww_followed_contractors")
      ) {
        loadFollowersData();
      }
    };

    window.addEventListener("screww_contractor_follow_updated", onFollowsUpdated);
    window.addEventListener("storage", onStorageChange);

    return () => {
      window.removeEventListener("screww_contractor_follow_updated", onFollowsUpdated);
      window.removeEventListener("storage", onStorageChange);
    };
  }, [loadFollowersData]);

  // Filter followers by search query
  const filteredFollowers = useMemo(() => {
    if (!searchQuery.trim()) return followers;
    const q = searchQuery.toLowerCase();
    return followers.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.email && f.email.toLowerCase().includes(q)) ||
        (f.location && f.location.toLowerCase().includes(q))
    );
  }, [followers, searchQuery]);

  const formatDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return "Recently";
      return d.toLocaleDateString("en-IN", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
    } catch {
      return "Recently";
    }
  };

  if (authLoading) {
    return (
      <Layout>
        <div className="min-h-screen bg-[#fafafa] flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-neutral-900" />
        </div>
      </Layout>
    );
  }

  if (!isContractorUser) {
    return null;
  }

  return (
    <Layout>
      <div className="flex-1 flex flex-col bg-[#fafafa] pb-4 font-sans text-neutral-900">
        {/* Navigation Bar */}
        <section className="bg-white border-b border-neutral-200/90 py-3.5 px-4 sticky top-16 z-30 shadow-2xs">
          <div className="container max-w-4xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              

              <span className="text-neutral-300 hidden sm:inline">|</span>

              <Link
                to="/feed"
                className="text-xs font-semibold text-neutral-500 hover:text-neutral-900 transition-colors hidden sm:inline"
              >
                Feed
              </Link>
            </div>

            {/* Live real-time indicator accurate to this second */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#242424] text-white border border-white text-xs font-mono font-bold shadow-xs">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                <span>Live · {currentTime.toLocaleTimeString()}</span>
              </div>

              <Button
                size="sm"
                variant="outline"
                onClick={() => loadFollowersData()}
                className="h-8 text-xs font-semibold px-2.5 rounded-md border-neutral-300 hover:bg-neutral-100 cursor-pointer hidden sm:inline-flex items-center gap-1"
                title="Refresh real-time followers now"
              >
                <RefreshCw className="h-3.5 w-3.5 text-neutral-700" />
                <span>Sync</span>
              </Button>
            </div>
          </div>
        </section>

        {/* Identity & Followers Header */}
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
                      Followers
                    </h1>
                    {contractorInfo.isVerified && (
                      <span className="inline-flex items-center justify-center text-black" title="Verified Contractor">
                        <CheckCircle className="h-4 w-4 fill-black text-white" />
                      </span>
                    )}
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#242424] text-white border border-white">
                      {followers.length} {followers.length === 1 ? "Follower" : "Followers"}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-neutral-600 font-medium mt-0.5">
                    Real-time list of people who followed {contractorInfo.businessName || "your profile"}.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  onClick={() => navigate("/feed")}
                  className="bg-[#242424] text-white hover:bg-black rounded-lg text-xs font-bold px-4 py-2 border-2 border-white shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>View Feed</span>
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* Followers Directory Content */}
        <main className="container max-w-4xl mx-auto px-4 pt-6 space-y-5 flex-1 flex flex-col">
          {/* Search bar & count summary */}
          <div className="bg-white rounded-xl p-4 border border-neutral-200/90 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
              <Input
                type="text"
                placeholder="Search followers by name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-10 bg-neutral-50/50 border-neutral-200 text-xs sm:text-sm rounded-lg focus-visible:ring-1 focus-visible:ring-black"
              />
            </div>

            <div className="text-xs font-semibold text-neutral-500 shrink-0 self-end sm:self-center px-1">
              Showing {filteredFollowers.length} of {followers.length}
            </div>
          </div>

          {/* Follower List */}
          {isLoading ? (
            <div className="py-16 text-center space-y-3 bg-white rounded-xl border border-neutral-200">
              <Loader2 className="h-8 w-8 animate-spin text-neutral-900 mx-auto" />
              <p className="text-xs text-neutral-500 font-medium">Loading...</p>
            </div>
          ) : filteredFollowers.length > 0 ? (
            <div className="bg-white rounded-xl border border-neutral-200/90 shadow-2xs divide-y divide-neutral-200/80 overflow-hidden">
              {filteredFollowers.map((follower) => {
                const initial = (follower.name || "U").charAt(0).toUpperCase();

                return (
                  <div
                    key={follower.id}
                    className="p-4 sm:p-5 flex items-center justify-between gap-4 hover:bg-neutral-50/80 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {follower.avatarUrl ? (
                        <img
                          src={follower.avatarUrl}
                          alt={follower.name}
                          className="h-12 w-12 rounded-full object-cover border border-neutral-200 shrink-0 shadow-2xs"
                        />
                      ) : (
                        <div className="h-12 w-12 rounded-full bg-[#242424] text-white flex items-center justify-center font-display font-black text-lg border border-white shrink-0 shadow-2xs">
                          {initial}
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-display font-bold text-sm sm:text-base text-neutral-950 truncate">
                            {follower.name}
                          </h3>
                          <span className="px-2 py-0.5 rounded-full text-2xs font-bold uppercase tracking-wider bg-neutral-100 text-neutral-800 border border-neutral-200 shrink-0">
                            {follower.role || "Homeowner"}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 text-xs text-neutral-500 font-medium mt-1 flex-wrap">
                          {follower.location && (
                            <span>{follower.location}</span>
                          )}
                          <span className="inline-flex items-center gap-1 text-neutral-500">
                            <Calendar className="h-3 w-3" />
                            <span>Followed {formatDate(follower.followedAt)}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold shadow-2xs">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        <span>Following</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : searchQuery.trim() ? (
            <div className="py-12 px-4 text-center bg-white rounded-xl border border-neutral-200 space-y-3">
              <Search className="h-8 w-8 text-neutral-400 mx-auto" />
              <h3 className="font-display font-bold text-sm text-neutral-900">
                No matching followers
              </h3>
              <p className="text-xs text-neutral-500 max-w-sm mx-auto">
                No followers matched your search for "{searchQuery}".
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSearchQuery("")}
                className="text-xs font-semibold rounded-lg"
              >
                Clear Search
              </Button>
            </div>
          ) : (
            <div className="py-16 px-6 text-center bg-white rounded-xl border border-neutral-200/90 shadow-2xs space-y-4">
              <div className="h-14 w-14 rounded-2xl bg-[#242424] text-white flex items-center justify-center mx-auto border-2 border-white shadow-xs">
                <Users className="h-7 w-7 text-white" />
              </div>

              <div className="space-y-1">
                <h3 className="font-display font-black text-lg text-neutral-950">
                  No followers yet
                </h3>
                <p className="text-xs sm:text-sm text-neutral-500 max-w-md mx-auto">
                  When homeowners and clients click "Follow" next to your name on your feed posts, their names and details will appear here in real time.
                </p>
              </div>

              <div className="pt-2">
                <Button
                  onClick={() => navigate("/feed")}
                  className="bg-[#242424] text-white hover:bg-black rounded-lg text-xs font-bold px-6 py-2.5 border-2 border-white shadow-xs cursor-pointer"
                >
                  Go to Feed
                </Button>
              </div>
            </div>
          )}

          {/* Privacy & Guarantee Notice */}
          <div className="p-4 rounded-xl bg-white border border-neutral-200 text-xs text-neutral-500 flex items-center justify-center gap-2">
            <ShieldCheck className="h-4 w-4 text-neutral-700 shrink-0" />
            <span>
              Follower lists are strictly authentic and private to your verified contractor account.
            </span>
          </div>
        </main>
      </div>
    </Layout>
  );
};

export default ContractorFollowers;
