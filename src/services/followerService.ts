import { supabase } from "@/integrations/supabase/client";

export interface FollowerUser {
  id: string;
  name: string;
  email?: string;
  avatarUrl?: string;
  role?: string;
  location?: string;
  followedAt: string;
}

const FOLLOWER_EVENT_NAME = "screww_contractor_follow_updated";

/**
 * Persists a new follower in real-time under contractor's followers list
 */
export function recordFollower(
  contractorId: string,
  contractorUserId: string | undefined,
  follower: FollowerUser
): void {
  try {
    const keys = [
      contractorId ? `screww_contractor_followers_${contractorId}` : null,
      contractorUserId ? `screww_contractor_followers_${contractorUserId}` : null,
    ].filter(Boolean) as string[];

    keys.forEach((key) => {
      let list: FollowerUser[] = [];
      const raw = localStorage.getItem(key);
      if (raw) {
        try {
          list = JSON.parse(raw);
          if (!Array.isArray(list)) list = [];
        } catch {
          list = [];
        }
      }

      // Check if already in list
      const existingIdx = list.findIndex(
        (f) => (follower.id && f.id === follower.id) || (f.name && f.name.toLowerCase() === follower.name.toLowerCase())
      );

      if (existingIdx >= 0) {
        list[existingIdx] = {
          ...list[existingIdx],
          ...follower,
          followedAt: list[existingIdx].followedAt || follower.followedAt,
        };
      } else {
        list.unshift(follower);
      }

      localStorage.setItem(key, JSON.stringify(list));
    });

    window.dispatchEvent(new Event(FOLLOWER_EVENT_NAME));
  } catch (err) {
    console.warn("Could not record follower:", err);
  }
}

/**
 * Removes a follower from contractor's followers list in real-time
 */
export function removeFollower(
  contractorId: string,
  contractorUserId: string | undefined,
  followerId: string
): void {
  try {
    const keys = [
      contractorId ? `screww_contractor_followers_${contractorId}` : null,
      contractorUserId ? `screww_contractor_followers_${contractorUserId}` : null,
    ].filter(Boolean) as string[];

    keys.forEach((key) => {
      const raw = localStorage.getItem(key);
      if (raw) {
        try {
          const list: FollowerUser[] = JSON.parse(raw);
          if (Array.isArray(list)) {
            const filtered = list.filter((f) => f.id !== followerId);
            localStorage.setItem(key, JSON.stringify(filtered));
          }
        } catch {}
      }
    });

    window.dispatchEvent(new Event(FOLLOWER_EVENT_NAME));
  } catch (err) {
    console.warn("Could not remove follower:", err);
  }
}

/**
 * Fetches the authentic real-time list of followers for a contractor, combining:
 * 1. Dedicated contractor followers localStorage registry
 * 2. Scanned localStorage followed contractors sets across accounts
 * 3. Supabase & Local Notifications (type='general', title='New Follower')
 * 4. Supabase profiles table for names and avatars
 */
export async function getContractorFollowers(
  contractorId: string,
  contractorUserId?: string
): Promise<FollowerUser[]> {
  const followersMap = new Map<string, FollowerUser>();

  // 1. Direct registry lookup
  const primaryKeys = [
    contractorId ? `screww_contractor_followers_${contractorId}` : null,
    contractorUserId ? `screww_contractor_followers_${contractorUserId}` : null,
  ].filter(Boolean) as string[];

  primaryKeys.forEach((key) => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach((f) => {
            if (f && (f.id || f.name)) {
              const id = f.id || `follower_${f.name.replace(/\s+/g, "_")}`;
              followersMap.set(id, {
                id,
                name: f.name || "Homeowner",
                email: f.email,
                avatarUrl: f.avatarUrl,
                role: f.role || "Homeowner",
                location: f.location,
                followedAt: f.followedAt || new Date().toISOString(),
              });
            }
          });
        }
      }
    } catch {}
  });

  // 2. Scan localStorage for any screww_followed_contractors_*
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith("screww_followed_contractors")) {
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (
            Array.isArray(parsed) &&
            ((contractorId && parsed.includes(contractorId)) ||
              (contractorUserId && parsed.includes(contractorUserId)))
          ) {
            const followerUserId = key.replace("screww_followed_contractors_", "");
            if (followerUserId && !followersMap.has(followerUserId) && followerUserId !== "screww_followed_contractors") {
              // Try to find profile information
              let followerName = "";
              let followerEmail = "";
              let followerAvatar = "";

              const homeProf = localStorage.getItem(`screww_homeowner_profile_${followerUserId}`);
              if (homeProf) {
                try {
                  const p = JSON.parse(homeProf);
                  followerName = p.full_name || p.name || "";
                  followerEmail = p.email || "";
                  followerAvatar = p.avatar_url || "";
                } catch {}
              }

              if (!followerName) {
                const userProf = localStorage.getItem(`screww_user_profile_${followerUserId}`);
                if (userProf) {
                  try {
                    const p = JSON.parse(userProf);
                    followerName = p.full_name || p.name || "";
                    followerEmail = p.email || "";
                  } catch {}
                }
              }

              followersMap.set(followerUserId, {
                id: followerUserId,
                name: followerName || "Homeowner",
                email: followerEmail,
                avatarUrl: followerAvatar,
                role: "Homeowner",
                followedAt: new Date().toISOString(),
              });
            }
          }
        }
      }
    }
  } catch {}

  // 3. Scan local notifications for follower notices
  try {
    const rawNotifs = localStorage.getItem("screww_app_notifications");
    if (rawNotifs) {
      const notifs = JSON.parse(rawNotifs);
      if (Array.isArray(notifs)) {
        notifs.forEach((n) => {
          const isTargetMatch =
            (contractorId && (n.user_id === contractorId || n.data?.contractorId === contractorId)) ||
            (contractorUserId && (n.user_id === contractorUserId || n.data?.contractorUserId === contractorUserId));

          if (isTargetMatch && (n.title?.toLowerCase().includes("follower") || n.message?.toLowerCase().includes("following"))) {
            const followerId = n.data?.followerId || n.data?.user_id;
            const followerName = n.data?.followerName || n.data?.name;
            const id = followerId || `notif_${n.id}`;

            if (!followersMap.has(id)) {
              followersMap.set(id, {
                id,
                name: followerName || (n.message.match(/^(.*?) started following/) ? n.message.match(/^(.*?) started following/)[1] : "Homeowner"),
                role: "Homeowner",
                followedAt: n.created_at || new Date().toISOString(),
              });
            }
          }
        });
      }
    }
  } catch {}

  // 4. Query Supabase notifications for any follower records
  if (contractorUserId || contractorId) {
    try {
      const queryTarget = contractorUserId || contractorId;
      const { data: dbNotifs } = await supabase
        .from("notifications" as any)
        .select("*")
        .eq("user_id", queryTarget)
        .ilike("title", "%Follower%");

      if (Array.isArray(dbNotifs)) {
        dbNotifs.forEach((n: any) => {
          const fId = n.data?.followerId;
          const fName = n.data?.followerName;
          const key = fId || `db_${n.id}`;
          if (!followersMap.has(key)) {
            followersMap.set(key, {
              id: key,
              name: fName || "Homeowner",
              role: "Homeowner",
              followedAt: n.created_at || new Date().toISOString(),
            });
          }
        });
      }
    } catch {}
  }

  // 5. Query Supabase profiles table for complete names and avatars if IDs are UUIDs
  const candidateIds = Array.from(followersMap.values())
    .map((f) => f.id)
    .filter((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

  if (candidateIds.length > 0) {
    try {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, avatar_url, email, location")
        .in("id", candidateIds);

      if (Array.isArray(profiles)) {
        profiles.forEach((p) => {
          const existing = followersMap.get(p.id);
          if (existing) {
            followersMap.set(p.id, {
              ...existing,
              name: p.full_name || existing.name,
              email: p.email || existing.email,
              avatarUrl: p.avatar_url || existing.avatarUrl,
              location: p.location || existing.location,
            });
          }
        });
      }
    } catch {}
  }

  // Sort by followedAt descending (latest followers first)
  const sorted = Array.from(followersMap.values()).sort((a, b) => {
    return new Date(b.followedAt).getTime() - new Date(a.followedAt).getTime();
  });

  // Sync to primary key to maintain consistent state
  if (contractorId) {
    try {
      localStorage.setItem(`screww_contractor_followers_${contractorId}`, JSON.stringify(sorted));
    } catch {}
  }

  return sorted;
}
