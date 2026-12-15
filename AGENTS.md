# SCREWW Engineering Architecture & Quality Rules

These architectural rules prevent recurring bugs and regressions across the SCREWW codebase:

---

## 1. Notification Integrity & Deduplication Rules
- **Never Deduplicate by `postId`**: Notifications must NEVER be deduplicated or collapsed using `postId` or `type_postId`. Every like, comment, and lead is an independent event from a distinct person at a distinct time.
- **Strict Single-Notification Read Status**: `markNotificationAsRead(id)` must ONLY mark the specific notification `id` as read. It must NEVER update by `postId` (e.g. `data->>postId.eq...`) and must NEVER store `postId` into `readIdentifiers`.
- **Instant Real-Time Notification Delivery**:
  - Whenever `createNotification` is called, dispatch immediately via local `BroadcastChannel("screww_notifications_channel")` and Supabase Realtime broadcast channel (`screww_live_notifications_v1`).
  - Notification delivery is instant (0ms) via WebSockets, BroadcastChannel, and Postgres changes; fallback polling is throttled (30s) and pauses when the tab is hidden to protect database connection pools.
- **Content-Free Network Broadcasts (privacy)**: Anyone holding the public key can listen on `screww_live_notifications_v1`. Send it only `{ ping: true, id, targets }` (`NotificationPing`), never a title, message, link or data: those carried names and phone numbers to strangers. The recipient fetches the notification from the database (row-level security) and shows it. Full notification objects may travel only inside the browser (CustomEvent, BroadcastChannel).
- **One Row Per Notification**: `createNotification` saves exactly one row. A professional's account id and profile id are the same person (`create_notification()` resolves a profile id to its owner), so never insert once per id. The row's `data.client_id` is the id of the copy cached in the browser; lists merge on it.
- **One Toast Per Notification**: Toasts go through `claimNotificationToast()` (keyed by `data.client_id` or `id`), because the bell is mounted twice (desktop and mobile) and a notification can arrive by several paths. Only the recipient (`user_id` or `data.target_user_id`) gets a toast, never a person merely named in `data` (for example the professional who showed interest).

---

## 2. Real-Time Live Timestamps
- **Standard Initial-Letter Notation**: All timestamps across Feed posts, comments, contractor profile feeds, and notifications must use the concise format with starting letters:
  - Seconds: `s` (e.g. `5s`)
  - Minutes: `m` (e.g. `2m`)
  - Hours: `h` (e.g. `1h`)
  - Days: `d` (e.g. `3d`)
  - Weeks: `w` (e.g. `1w`)
  - Months: `mo` (e.g. `2mo`)
  - Years: `y` (e.g. `1y`)
- **Auto-Updating Components**: Always use `<RealtimeTimeAgo date={isoString} />` from `@/lib/timeUtils.tsx` so timestamps update automatically in real time without requiring page refreshes.
- **Mandatory Creation Date**: Every comment object (`FeedComment`, `PostComment`) MUST include an ISO creation timestamp `createdAt: new Date().toISOString()`.

---

## 3. Feed Comment Spontaneousness & Broadcasts
- **Optimistic State Updates**: When a user submits a comment or like, update the UI state immediately before awaiting background network or storage calls.
- **Supabase Realtime Channel Registration**: When setting up Supabase Realtime channels, always register broadcast handlers (`channel.on("broadcast", ...)`) *before* invoking `.subscribe()`.
- **Cross-Tab & Cloud Broadcasts**: Always broadcast interactions via `broadcastFeedInteraction` from `@/services/feedRealtimeService.ts`.

---

## 4. Contractor Name Integrity
- **No Generic Placeholders**: Contractor names must NEVER be replaced by generic labels ("Professional Contractor", "Verified Professional").
- **Sanitization Helper**: Always use `sanitizeContractorName(name, fallbackName)` and `isGenericContractorName(name)` from `@/lib/contractorUtils.ts` to preserve authentic business and trade names everywhere.

---

## 5. Desktop Form Input Layouts
- **Appropriate Input Widths**: Avoid unbounded `flex-1` or full-width styling on inputs designed for short data (e.g., 10-digit mobile numbers). Constrain containers with `max-w-md` and input elements to natural widths (e.g., `sm:w-64 max-w-[280px]`).

---

## 6. Like Symbol Standard (Thumbs Up, No Heart / Love Symbol)
- **Always Use `ThumbsUp` for Likes**: Across the entire application (Feed posts, contractor profile posts, double-tap photo animations, notifications, analytics dashboards, and project briefs), the like action and counter MUST use the `ThumbsUp` icon from `lucide-react`.
- **Never Use Love/Heart Symbols for Likes**: Do NOT use `Heart` or heart icons to represent likes or like counts.

---

## 7. Post Sharing & Isolated Single-Post View
- **Dedicated Post Links**: When a user clicks Share on a feed post, the copied link must target the specific post: `${origin}/feed?post=${post.id}`.
- **Single-Post View Resolution**: When a user opens a link to a specific post (`/feed?post=:postId` or `/post/:postId`), the feed MUST render **only that specific post** in focus (with a "Shared Post" badge and "View Full Feed" button), rather than showing the entire feed or redirecting to a contractor profile.
- **Contractor Profile Post Query Redirect**: If an incoming link visits `/contractor/:id?post=:postId`, the contractor profile page must smoothly redirect to `/feed?post=:postId`.

---

## 8. Contractor Profile Share & Dedicated Posts Section
- **Dedicated Profile Share Button**: Every contractor profile page MUST display a prominent Share button directly beside the contractor's business name (`<h1>`) in the header (and bottom bar), copying the canonical contractor URL `${origin}/contractor/${contractor.id}` with Web Share API and clipboard fallback.
- **Contractor Posts Section**: Public contractor profiles must always include a dedicated Posts section (`<ContractorPostsFeed />`) to display all feed posts published by that contractor.
