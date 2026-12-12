import { supabase } from "@/integrations/supabase/client";

export interface LiveComment {
  id: string;
  authorName: string;
  text: string;
  timeAgo?: string;
  createdAt?: string;
}

export interface LiveFeedInteraction {
  postId: string;
  likesCount?: number;
  comments?: LiveComment[];
  newComment?: LiveComment;
  commentsCount?: number;
  senderId?: string;
  timestamp: number;
}

const LOCAL_CHANNEL_NAME = "screww_feed_live_interactions";
const SUPABASE_CHANNEL_NAME = "screww_live_feed_v1";

// Native browser BroadcastChannel for instantaneous cross-tab/cross-window sync
let broadcastChannel: BroadcastChannel | null = null;
try {
  if (typeof window !== "undefined" && typeof BroadcastChannel !== "undefined") {
    broadcastChannel = new BroadcastChannel(LOCAL_CHANNEL_NAME);
  }
} catch (e) {
  console.warn("BroadcastChannel not supported in this environment:", e);
}

// Global active listeners set for live feed interactions
const activeFeedListeners = new Set<(interaction: LiveFeedInteraction) => void>();

// Global Supabase Realtime channel instance
let liveSupabaseChannel: any = null;

const getSupabaseChannel = () => {
  if (!liveSupabaseChannel) {
    liveSupabaseChannel = supabase.channel(SUPABASE_CHANNEL_NAME, {
      config: {
        broadcast: {
          ack: false,
          self: false, // Don't echo broadcasts back to the sender
        },
      },
    });

    // Register broadcast listener BEFORE subscribing
    liveSupabaseChannel.on("broadcast", { event: "interaction" }, (msg: any) => {
      if (msg?.payload && msg.payload.postId) {
        activeFeedListeners.forEach((listener) => {
          try {
            listener(msg.payload);
          } catch (e) {
            console.warn("Error in feed live interaction listener:", e);
          }
        });
      }
    });

    liveSupabaseChannel.subscribe();
  }
  return liveSupabaseChannel;
};

/**
 * Broadcasts like or comment interaction to all connected clients & open tabs in real-time
 */
export function broadcastFeedInteraction(interaction: Omit<LiveFeedInteraction, "timestamp">) {
  const fullPayload: LiveFeedInteraction = {
    ...interaction,
    timestamp: Date.now(),
  };

  // 1. Instant local window event (current tab)
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("screww:feed_live_interaction", { detail: fullPayload })
      );
    }
  } catch (e) { /* ignore */ }

  // 2. Instant local BroadcastChannel (other open tabs on the same computer)
  try {
    if (broadcastChannel) {
      broadcastChannel.postMessage(fullPayload);
    }
  } catch (e) { /* ignore */ }

  // 3. Instant Supabase Realtime Broadcast (all online users/devices worldwide)
  try {
    const channel = getSupabaseChannel();
    channel
      .send({
        type: "broadcast",
        event: "interaction",
        payload: fullPayload,
      })
      .catch((err: any) => {
        console.warn("Supabase realtime broadcast fallback:", err);
      });
  } catch (e) {
    console.warn("Supabase channel broadcast error:", e);
  }

  // 4. Update local storage caches so newly opened tabs or refreshed cards see latest state
  try {
    if (fullPayload.likesCount !== undefined) {
      localStorage.setItem(`screww_feed_likes_count_${fullPayload.postId}`, String(fullPayload.likesCount));
    }
    if (fullPayload.comments !== undefined) {
      localStorage.setItem(`screww_feed_comments_${fullPayload.postId}`, JSON.stringify(fullPayload.comments));
      localStorage.setItem(`screww_feed_comments_count_${fullPayload.postId}`, String(fullPayload.comments.length));
    } else if (fullPayload.commentsCount !== undefined) {
      localStorage.setItem(`screww_feed_comments_count_${fullPayload.postId}`, String(fullPayload.commentsCount));
    }
  } catch (e) { /* ignore */ }
}

/**
 * Subscribes to real-time feed updates (Supabase Realtime Broadcast + Local BroadcastChannel + Window Events + Supabase DB Postgres Changes)
 */
export function subscribeToLiveFeedInteractions(
  onInteraction: (interaction: LiveFeedInteraction) => void
): () => void {
  // Add to active broadcast listeners set
  activeFeedListeners.add(onInteraction);

  // Ensure Supabase broadcast channel is initialized
  getSupabaseChannel();

  // 1. Listen for local window events in current tab
  const handleWindowEvent = (e: any) => {
    if (e?.detail && e.detail.postId) {
      onInteraction(e.detail);
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("screww:feed_live_interaction", handleWindowEvent);
  }

  // 2. Listen for BroadcastChannel events across tabs
  const handleBroadcastMessage = (event: MessageEvent) => {
    if (event?.data && event.data.postId) {
      onInteraction(event.data);
    }
  };
  if (broadcastChannel) {
    broadcastChannel.addEventListener("message", handleBroadcastMessage);
  }

  // Supabase Database postgres_changes listener on contractor_profiles
  const dbChannel = supabase
    .channel("feed_db_live_sync")
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "contractor_profiles",
      },
      (payload: any) => {
        try {
          const newDoc = payload?.new;
          const refs = newDoc?.reference_contacts as any;
          const socialPosts = Array.isArray(refs?.social_posts) ? refs.social_posts : [];

          socialPosts.forEach((sp: any) => {
            if (sp && sp.id) {
              const rawLikes = typeof sp.likesCount === "number" ? sp.likesCount : undefined;
              const rawComments = Array.isArray(sp.comments) ? sp.comments : undefined;
              const commentsCount = typeof sp.commentsCount === "number"
                ? sp.commentsCount
                : (rawComments ? rawComments.length : undefined);

              onInteraction({
                postId: sp.id,
                likesCount: rawLikes,
                comments: rawComments,
                commentsCount: commentsCount,
                timestamp: Date.now(),
              });
            }
          });
        } catch (e) {
          console.warn("Error processing db live sync:", e);
        }
      }
    )
    .subscribe();

  // Return comprehensive cleanup function
  return () => {
    activeFeedListeners.delete(onInteraction);
    if (typeof window !== "undefined") {
      window.removeEventListener("screww:feed_live_interaction", handleWindowEvent);
    }
    if (broadcastChannel) {
      broadcastChannel.removeEventListener("message", handleBroadcastMessage);
    }
    try {
      supabase.removeChannel(dbChannel);
    } catch (e) { /* ignore */ }

    // Teardown the global broadcast channel when all components unmount to prevent ghost listeners and memory leaks
    if (activeFeedListeners.size === 0 && liveSupabaseChannel) {
      try {
        supabase.removeChannel(liveSupabaseChannel);
      } catch (e) { /* ignore */ }
      liveSupabaseChannel = null;
    }
  };
}
