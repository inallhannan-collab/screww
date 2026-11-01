export interface SavedContractor {
  id: string;
  userId?: string;
  name: string;
  trade: string;
  location: string;
  experience?: string;
  rating?: number | string;
  avatarImage?: string;
  verified?: boolean;
  savedAt: string;
}

const STORAGE_KEY_PREFIX = "screww_saved_contractors";
export const SAVED_CONTRACTORS_UPDATED_EVENT = "screww_saved_contractors_updated";

const resolveStorageKey = (userId?: string): string => {
  return userId ? `${STORAGE_KEY_PREFIX}_${userId}` : STORAGE_KEY_PREFIX;
};

/**
 * Retrieves all saved and followed contractors for the specified user (or guest).
 * Seamlessly combines explicitly saved contractors and contractors followed in the feed.
 */
export function getSavedContractors(userId?: string): SavedContractor[] {
  try {
    const key = resolveStorageKey(userId);
    const raw = localStorage.getItem(key);
    let list: SavedContractor[] = [];
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    }
    // Also check global key if userId is provided, and merge seamlessly
    const globalRaw = localStorage.getItem(STORAGE_KEY_PREFIX);
    if (globalRaw) {
      const parsedGlobal = JSON.parse(globalRaw);
      if (Array.isArray(parsedGlobal)) {
        parsedGlobal.forEach((item) => {
          if (!list.some((existing) => String(existing.id) === String(item.id))) {
            list.push(item);
          }
        });
      }
    }

    // Also check followed contractors from feed: screww_followed_contractors_*
    const followedKeys = [
      userId ? `screww_followed_contractors_${userId}` : null,
      "screww_followed_contractors",
    ].filter(Boolean) as string[];

    const followedIds = new Set<string>();
    followedKeys.forEach((fKey) => {
      const fRaw = localStorage.getItem(fKey);
      if (fRaw) {
        try {
          const ids = JSON.parse(fRaw);
          if (Array.isArray(ids)) {
            ids.forEach((id) => id && followedIds.add(String(id)));
          }
        } catch {}
      }
    });

    // For any followed contractor ID that isn't already in list, find their metadata:
    followedIds.forEach((fId) => {
      if (!list.some((item) => String(item.id) === fId || (item.userId && String(item.userId) === fId))) {
        // 1. Try to find in localStorage contractor profiles
        let profName = "";
        let profTrade = "Verified Professional";
        let profLocation = "India";
        let profAvatar = "";
        let profExp = "Experienced";
        let profVerified = true;

        const rawProf =
          localStorage.getItem(`screww_contractor_profile_${fId}`) ||
          localStorage.getItem(`screww_user_profile_${fId}`);
        if (rawProf) {
          try {
            const p = JSON.parse(rawProf);
            profName = p.business_name || p.full_name || p.name || "";
            profTrade = p.trade || p.category || profTrade;
            profLocation = p.city || p.location || profLocation;
            profAvatar = p.avatar_url || p.logo_url || "";
            profExp = p.experience || profExp;
          } catch {}
        }

        // 2. Try to find in contractor posts
        if (!profName) {
          for (let i = 0; i < localStorage.length; i++) {
            const storageKey = localStorage.key(i);
            if (storageKey && storageKey.startsWith("screww_contractor_posts_")) {
              const postsRaw = localStorage.getItem(storageKey);
              if (postsRaw) {
                try {
                  const posts = JSON.parse(postsRaw);
                  if (Array.isArray(posts)) {
                    const match = posts.find(
                      (p) => String(p.contractorId) === fId || String(p.contractorUserId) === fId
                    );
                    if (match) {
                      profName = match.contractorName || profName;
                      profTrade = match.trade || profTrade;
                      profLocation = match.location || match.contractorCity || profLocation;
                      profAvatar = match.contractorAvatar || profAvatar;
                      profExp = match.experience || profExp;
                      profVerified = match.isVerified ?? profVerified;
                      break;
                    }
                  }
                } catch {}
              }
            }
          }
        }

        if (profName) {
          list.push({
            id: fId,
            name: profName,
            trade: profTrade,
            location: profLocation,
            experience: profExp,
            rating: 4.8,
            avatarImage: profAvatar,
            verified: profVerified,
            savedAt: new Date().toISOString(),
          });
        }
      }
    });

    return list;
  } catch (err) {
    console.warn("Could not read saved contractors:", err);
    return [];
  }
}

/**
 * Checks whether a contractor is currently saved or followed
 */
export function isContractorSaved(contractorId: string, userId?: string): boolean {
  if (!contractorId) return false;
  const list = getSavedContractors(userId);
  const target = String(contractorId);
  return list.some(
    (item) => String(item.id) === target || (item.userId && String(item.userId) === target)
  );
}

/**
 * Directly saves or updates a contractor entry
 */
export function saveContractor(
  contractor: {
    id: string;
    userId?: string;
    name: string;
    trade?: string;
    location?: string;
    experience?: string;
    rating?: number | string;
    avatarImage?: string;
    verified?: boolean;
  },
  userId?: string
): void {
  try {
    const key = resolveStorageKey(userId);
    const list = getSavedContractors(userId);
    const targetId = String(contractor.id);
    const targetUserId = contractor.userId ? String(contractor.userId) : null;

    const existingIndex = list.findIndex(
      (item) =>
        String(item.id) === targetId ||
        (targetUserId && item.userId === targetUserId) ||
        (item.userId && String(item.userId) === targetId)
    );

    if (existingIndex >= 0) {
      list[existingIndex] = {
        ...list[existingIndex],
        userId: contractor.userId || list[existingIndex].userId,
        name: contractor.name || list[existingIndex].name,
        trade: contractor.trade || list[existingIndex].trade,
        location: contractor.location || list[existingIndex].location,
        avatarImage: contractor.avatarImage || list[existingIndex].avatarImage,
        verified: contractor.verified ?? list[existingIndex].verified,
      };
      localStorage.setItem(key, JSON.stringify(list));
      if (userId) localStorage.setItem(STORAGE_KEY_PREFIX, JSON.stringify(list));
      window.dispatchEvent(
        new CustomEvent(SAVED_CONTRACTORS_UPDATED_EVENT, { detail: { contractorId: contractor.id, isSaved: true } })
      );
      return;
    }

    const newEntry: SavedContractor = {
      id: targetId,
      userId: targetUserId || undefined,
      name: contractor.name || "Contractor",
      trade: contractor.trade || "General Construction",
      location: contractor.location || "India",
      experience: contractor.experience || "Verified",
      rating: contractor.rating ?? 4.8,
      avatarImage: contractor.avatarImage || "",
      verified: Boolean(contractor.verified),
      savedAt: new Date().toISOString(),
    };
    const nextList = [newEntry, ...list];
    localStorage.setItem(key, JSON.stringify(nextList));
    if (userId) localStorage.setItem(STORAGE_KEY_PREFIX, JSON.stringify(nextList));
    window.dispatchEvent(
      new CustomEvent(SAVED_CONTRACTORS_UPDATED_EVENT, { detail: { contractorId: contractor.id, isSaved: true } })
    );
  } catch (err) {
    console.warn("Could not save contractor:", err);
  }
}

/**
 * Toggles the saved status of a contractor.
 * Returns true if the contractor was saved, false if unsaved.
 */
export function toggleSaveContractor(
  contractor: {
    id: string;
    userId?: string;
    name: string;
    trade?: string;
    location?: string;
    experience?: string;
    rating?: number | string;
    avatarImage?: string;
    verified?: boolean;
  },
  userId?: string
): boolean {
  try {
    const key = resolveStorageKey(userId);
    const list = getSavedContractors(userId);
    const targetId = String(contractor.id);
    const targetUserId = contractor.userId ? String(contractor.userId) : null;

    const existingIndex = list.findIndex(
      (item) =>
        String(item.id) === targetId ||
        (targetUserId && item.userId === targetUserId) ||
        (item.userId && String(item.userId) === targetId)
    );

    let isNowSaved = false;
    let nextList: SavedContractor[] = [];

    if (existingIndex >= 0) {
      // Unsave
      nextList = list.filter(
        (item) =>
          String(item.id) !== targetId &&
          (!targetUserId || item.userId !== targetUserId) &&
          (!item.userId || String(item.userId) !== targetId)
      );
      isNowSaved = false;

      // Also clean up from followed set if present
      const followedKeys = [
        userId ? `screww_followed_contractors_${userId}` : null,
        "screww_followed_contractors",
      ].filter(Boolean) as string[];

      followedKeys.forEach((fKey) => {
        const fRaw = localStorage.getItem(fKey);
        if (fRaw) {
          try {
            const ids = JSON.parse(fRaw);
            if (Array.isArray(ids)) {
              const filtered = ids.filter(
                (id) => String(id) !== targetId && (!targetUserId || String(id) !== targetUserId)
              );
              localStorage.setItem(fKey, JSON.stringify(filtered));
            }
          } catch {}
        }
      });
    } else {
      // Save
      const newEntry: SavedContractor = {
        id: targetId,
        userId: targetUserId || undefined,
        name: contractor.name || "Contractor",
        trade: contractor.trade || "General Construction",
        location: contractor.location || "India",
        experience: contractor.experience || "Verified",
        rating: contractor.rating ?? 4.8,
        avatarImage: contractor.avatarImage || "",
        verified: Boolean(contractor.verified),
        savedAt: new Date().toISOString(),
      };
      nextList = [newEntry, ...list];
      isNowSaved = true;
    }

    localStorage.setItem(key, JSON.stringify(nextList));
    if (userId) {
      localStorage.setItem(STORAGE_KEY_PREFIX, JSON.stringify(nextList));
    }

    window.dispatchEvent(
      new CustomEvent(SAVED_CONTRACTORS_UPDATED_EVENT, { detail: { contractorId: contractor.id, isSaved: isNowSaved } })
    );
    return isNowSaved;
  } catch (err) {
    console.warn("Could not toggle saved contractor:", err);
    return false;
  }
}

/**
 * Explicitly removes a saved/followed contractor
 */
export function removeSavedContractor(contractorId: string, userId?: string): void {
  try {
    const key = resolveStorageKey(userId);
    const list = getSavedContractors(userId);
    const target = String(contractorId);
    const nextList = list.filter((item) => String(item.id) !== target && item.userId !== target);

    localStorage.setItem(key, JSON.stringify(nextList));
    if (userId) {
      localStorage.setItem(STORAGE_KEY_PREFIX, JSON.stringify(nextList));
    }

    // Also remove from followed set if present
    const followedKeys = [
      userId ? `screww_followed_contractors_${userId}` : null,
      "screww_followed_contractors",
    ].filter(Boolean) as string[];

    followedKeys.forEach((fKey) => {
      const fRaw = localStorage.getItem(fKey);
      if (fRaw) {
        try {
          const ids = JSON.parse(fRaw);
          if (Array.isArray(ids)) {
            const filtered = ids.filter((id) => String(id) !== String(contractorId));
            localStorage.setItem(fKey, JSON.stringify(filtered));
          }
        } catch {}
      }
    });

    window.dispatchEvent(
      new CustomEvent(SAVED_CONTRACTORS_UPDATED_EVENT, { detail: { contractorId, isSaved: false } })
    );
  } catch (err) {
    console.warn("Could not remove saved contractor:", err);
  }
}
