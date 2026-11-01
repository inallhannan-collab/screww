# Core Architecture & Anti-Regression Rules

## 1. Notifications
- Never merge or deduplicate notifications by `postId` or `type_postId`.
- `markNotificationAsRead(id)` must only mark the exact notification ID as read, never matching on `data->>postId`.
- Deliver notifications immediately across windows via `BroadcastChannel` and Supabase Realtime broadcast (`screww_live_notifications_v1`).
- Match recipients by both `user.id` and contractor `profile.id`.

## 2. Timestamps
- Use starting-letter notation: `s`, `m`, `h`, `d`, `w`, `mo`, `y`.
- Always render using `<RealtimeTimeAgo />` from `@/lib/timeUtils.tsx` so timestamps tick live without page reloads.
- Comments must always be created with an ISO string `createdAt: new Date().toISOString()`.

## 3. Feed & Contractor Profiles
- Instant optimistic UI on comments/likes before awaiting network calls.
- Attach Supabase Realtime broadcast listeners *before* calling `.subscribe()`.
- Contractor names must never be substituted with generic placeholders ("Professional Contractor"). Always sanitize with `sanitizeContractorName` from `@/lib/contractorUtils.ts`.
- Contractor public profiles must include a dedicated Posts section (`<ContractorPostsFeed contractorId={id} />`).

## 4. Like Symbol Standard
- Always use `ThumbsUp` from `lucide-react` for all likes, like counts, and double-tap animations across Feed, Profile, Notifications, Analytics, and Job Boards.
- Never use love/heart symbols (`Heart`) as the like icon.

## 5. Sharing & Single-Post Views
- Feed post shares must copy `${origin}/feed?post=${post.id}`.
- When opening a shared post link, show only that single post in focus with a "View Full Feed" button.
- Contractor profile pages must feature a Share button directly beside the contractor's name in the header and sticky bottom bar copying `${origin}/contractor/${contractor.id}`.

## 6. Desktop Form Inputs
- Constrain short inputs (phone numbers) to appropriate widths (`sm:w-64 max-w-[280px]`) rather than unbounded full width.
