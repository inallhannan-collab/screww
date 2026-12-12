# SCREWW — System Architecture & Engineering Specification

> **Engineering Standards, Real-Time Subsystems & Architecture Blueprint**  
> Technical documentation for developers, system architects, and maintainers of the SCREWW platform.

---

## 1. System Technology Stack

| Layer | Technologies & Libraries | Architectural Role |
| :--- | :--- | :--- |
| **Frontend Framework** | React 18.3, TypeScript 5.5, Vite 5.x | High-performance SPA with client-side routing and typing safety. |
| **Styling & Design System** | Tailwind CSS 3.4, Tailwind Animate, Lucide React | Utility-first responsive design, curated color tokens, modern typography. |
| **State & Query Management**| React Context, TanStack React Query v5 | Server state caching, optimistic UI updates, and real-time subscription sync. |
| **Realtime & Messaging** | HTML5 `BroadcastChannel`, Supabase Realtime Channels | Instant cross-tab synchronization and WebSockets for live feed and alerts. |
| **Backend & Database** | Supabase (PostgreSQL 14.4), Row Level Security (RLS) | Relational persistence, transactional data integrity, and RBAC policies. |
| **Authentication & AuthZ** | Supabase Auth (JWT), Custom `app_role` RBAC | Homeowner, Contractor, Supplier, and Admin identity tiers. |
| **Object Storage** | Supabase Storage (`contractor-uploads`, blueprints) | File assets, project attachments, and KYC verification documents. |
| **Testing & Quality** | Vitest, Playwright fixtures | Unit testing, integration suites, and end-to-end user flow verification. |

---

## 2. Directory Structure & Architecture Boundaries

```
buildwise-hub-main/
├── docs/                               # Comprehensive project documentation
├── public/                             # Static public assets (favicons, manifest)
├── src/
│   ├── components/                     # Reusable UI component modules
│   │   ├── contractor/                 # Contractor cards, portfolio, reviews
│   │   ├── feed/                       # Feed post cards, comments, real-time likes
│   │   ├── home/                       # Landing page widgets, hero section
│   │   ├── navigation/                 # App navbar, mobile bottom bar, user menu
│   │   ├── project-wizard/             # 4-step project commissioning wizard
│   │   └── ui/                         # Base design system primitives (shadcn-based)
│   ├── context/                        # App context providers (AuthContext, ThemeContext)
│   ├── data/                           # Preset Indian city, trade, and category lists
│   ├── hooks/                          # Custom React hooks (useNotifications, useFeed)
│   ├── integrations/supabase/          # Auto-generated Supabase client and schema types
│   ├── lib/                            # Platform utilities (timeUtils, contractorUtils)
│   ├── pages/                          # Primary view routes (Index, Feed, Dashboard)
│   ├── services/                       # API and real-time services
│   │   ├── feedRealtimeService.ts      # Multi-channel feed broadcast dispatcher
│   │   ├── notificationService.ts      # Real-time notification publisher & listener
│   │   ├── otpService.ts               # Indian mobile SMS/OTP gateway integration
│   │   └── savedContractorsService.ts  # Bookmark and lead storage service
│   └── utils/                          # Common math, formatting, and string helpers
```

---

## 3. Mandatory Engineering Architecture Rules

To prevent code regressions, every engineer and agent working on the SCREWW codebase must adhere strictly to these architectural mandates:

### Rule 1: Notification Integrity & Anti-Deduplication
1. **Never Deduplicate by `postId`**: Notifications must **never** be deduplicated or collapsed using `postId` or `type_postId`. Every like, comment, quote submission, or lead interest is an independent event from a distinct person at a distinct timestamp.
2. **Strict Single-Notification Read Status**:
   - `markNotificationAsRead(id)` must **only** mark the specific notification `id` as read (`WHERE id = targetId`).
   - It must **never** update records by `postId` (e.g., `data->>postId.eq...`) and must **never** store `postId` into `readIdentifiers`.
3. **Instant Zero-Latency Dispatch**:
   - Every invocation of `createNotification` dispatches immediately via:
     - Local cross-tab `BroadcastChannel("screww_notifications_channel")`.
     - Supabase Realtime broadcast channel (`screww_live_notifications_v1`).
   - Fallback polling is throttled to 30 seconds and automatically suspends when `document.hidden === true` to preserve database connection pools.

### Rule 2: Real-Time Live Timestamps & Initial-Letter Notation
1. **Standard Initial-Letter Notation**: All timestamps across community feed posts, comments, notifications, and contractor activity feeds must use concise initial-letter notation:
   - Seconds: `s` (e.g. `12s`)
   - Minutes: `m` (e.g. `4m`)
   - Hours: `h` (e.g. `2h`)
   - Days: `d` (e.g. `5d`)
   - Weeks: `w` (e.g. `3w`)
   - Months: `mo` (e.g. `2mo`)
   - Years: `y` (e.g. `1y`)
2. **Auto-Updating Real-Time Component**:
   - Always render timestamps using `<RealtimeTimeAgo date={isoString} />` from `@/lib/timeUtils.tsx`.
   - The component updates automatically on internal timers without triggering whole-page refreshes.
3. **Mandatory Creation Date**:
   - Every comment or post object (`FeedComment`, `FeedPost`) must include an ISO creation timestamp: `createdAt: new Date().toISOString()`.

### Rule 3: Feed Comment Spontaneousness & Broadcasts
1. **Optimistic State Updates**: When a user comments or likes a post, the UI updates local state immediately before awaiting background HTTP or Supabase calls.
2. **Supabase Realtime Channel Registration**:
   - Always register broadcast handlers (`channel.on("broadcast", ...)`) **before** invoking `.subscribe()`. Registering handlers after calling `.subscribe()` causes missed events.
3. **Cross-Tab & Cloud Broadcasts**:
   - Broadcast interactions across all open tabs and devices via `broadcastFeedInteraction` from `@/services/feedRealtimeService.ts`.

### Rule 4: Contractor Name Integrity
1. **No Generic Placeholders**: Contractor names must **never** be replaced by generic labels like *"Professional Contractor"* or *"Verified Professional"*.
2. **Sanitization Helper**:
   - Always sanitize contractor data with `sanitizeContractorName(name, fallbackName)` and test validity with `isGenericContractorName(name)` from `@/lib/contractorUtils.ts` to preserve authentic business and individual names.

### Rule 5: Desktop Form Input Layouts
1. **Natural Width Constraints**: Avoid unbounded `flex-1` or `w-full` on inputs containing short data (such as 10-digit Indian mobile numbers or pincodes).
2. **Container Limits**: Constrain input containers with `max-w-md` and input elements to natural dimensions (e.g., `sm:w-64 max-w-[280px]`).

### Rule 6: Standardized Like Symbol (Thumbs Up Only)
1. **Strictly `ThumbsUp` for Likes**: Across all features (feed posts, contractor profile posts, double-tap photo animations, notifications, analytics dashboards, and project briefs), the like action and counter **must** use the `ThumbsUp` icon from `lucide-react`.
2. **No Heart / Love Symbols**: Heart or love icons (`Heart`) are strictly prohibited for like representations.

### Rule 7: Post Sharing & Isolated Single-Post View
1. **Dedicated Post Links**: When users click "Share" on a post, the generated URL must target that specific post: `${origin}/feed?post=${post.id}`.
2. **Single-Post View Resolution**:
   - When opened with `/feed?post=:postId` or `/post/:postId`, the feed renders **only that specific post** in focus with a *"Shared Post"* badge and a *"View Full Feed"* button.
   - It must not dump the user into an unfiltered feed stream.
3. **Contractor Profile Post Redirect**: If a user visits `/contractor/:id?post=:postId`, the page redirects smoothly to `/feed?post=:postId`.

### Rule 8: Contractor Profile Share & Posts Section
1. **Dedicated Profile Share Button**: Every contractor profile page must render a prominent Share button beside the contractor's business name (`<h1>`) in the header (and mobile bottom bar), sharing `${origin}/contractor/${contractor.id}` via Web Share API or clipboard fallback.
2. **Contractor Posts Feed**: Public contractor profiles must always include the `<ContractorPostsFeed />` component displaying all updates posted by that contractor.

---

## 4. Real-Time Data Flow & Notification Architecture

```
User Action (Like / Comment / Quote / Lead)
             │
             ├─────────────────────────────────────────────────┐
             ▼                                                 ▼
[ 1. Optimistic Local UI Update ]                 [ 2. Supabase Storage / DB Write ]
(Instantaneous visual feedback)                                │
             │                                                 ▼
             ├────────────────────────────────────── [ 3. Database Triggers / RLS ]
             ▼
[ 4. Local BroadcastChannel ]
(Dispatches instantly to sibling browser tabs)
             │
             ▼
[ 5. Supabase Realtime Broadcast ]
(Dispatches via WebSockets to remote connected clients)
             │
             ▼
[ 6. Target Client Receives Payload (0ms) ]
- Plays unobtrusive audio chime (if enabled)
- Increments unread counter badge
- Injects notification into notification tray
```

---

## 5. Security Model (updated 2026-12, see `docs/security/`)

### 5.1 Identity
- The **Supabase session is the only identity.** No client-built users. `localStorage` never holds identity or roles.
- Roles come from `user_roles` only. `handle_new_user()` accepts `homeowner | contractor | supplier` from signup
  metadata and never `admin`. Admins are granted by another admin (or SQL), and checked with
  `public.has_role(auth.uid(), 'admin')` / `rpc('is_admin')`.
- Phone sign-up, OTP login, password reset and phone-verification run in **Netlify functions**
  (`netlify/functions/auth-*`, service role): server-generated OTP stored as an HMAC, 10-minute TTL, 5 attempts,
  single use, rate-limited per phone and IP. The browser gets a one-time `token_hash` and exchanges it for a session.
  `docs/security/02-auth.md` has the full flow and env vars.

### 5.2 Database access (RLS)
- Every table has RLS. Writes are owner-only (`… = auth.uid()`) plus admins.
- Privileged columns (`is_verified`, `trust_score`, `verification_level`, `approval_status`, `is_blocked`,
  `is_suspicious`) can only be changed by admins or server code (`guard_privileged_columns` trigger).
- Personal data:
  - `profiles`: owner and admins only. Other users read `public_profiles` (id, name, avatar).
  - KYC: `contractor_kyc`, owner and admins only.
  - Column-protected: `job_posts.homeowner_phone`, `contractor_project_experiences.client_phone`,
    `supplier_profiles.verification_docs_url`. They are read through ownership-checked RPCs
    (`get_job_contact(s)`, `get_contractor_contact`, `get_my_*`).
- Notifications are created only through `create_notification()`, which checks that sender and recipient are related.
- `SECURITY DEFINER` functions use `SET search_path = ''`, are revoked from `PUBLIC`, and are granted only to
  the role that needs them.
- Proof: `npm run test:security` (86 attack tests against a local Supabase, run in CI).

### 5.3 Storage
- `contractor-uploads` (public media): writes only to `<auth.uid()>/…`, no anonymous writes, MIME and size limits.
- `kyc-docs` (**private**): identity and verification documents, owner and admins only, short-lived signed URLs.
  The DB stores paths.

### 5.4 Web
- Security headers and CSP in `netlify.toml` (no inline scripts). `?redirect=` targets are validated by
  `src/lib/safeRedirect.ts`.

### 5.5 Rules for new code
1. New table → `ENABLE ROW LEVEL SECURITY` and explicit policies in the same migration.
2. New function → `SET search_path = ''`, `REVOKE ALL … FROM PUBLIC, anon, authenticated`, then `GRANT EXECUTE`
   to the one role that needs it (the baseline's default privileges already withhold EXECUTE).
3. Never trust ids from the client: use `auth.uid()` in SQL and `requireUser()` in functions.
4. Never put secrets or fallbacks in code. Functions fail closed when env vars are missing.
5. Never deduplicate or bulk-mark notifications by `postId` (AGENTS.md §1).
