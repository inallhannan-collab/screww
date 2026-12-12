# SCREWW — Database Schema & SQL Migrations Reference

> **Supabase PostgreSQL Schema, Data Dictionaries, RLS Policies & Migration Catalog**  
> Complete technical reference for the SCREWW data persistence layer.

---

## 1. Custom Types & Enumerations

```sql
-- Application Roles
CREATE TYPE public.app_role AS ENUM (
  'homeowner',
  'contractor',
  'admin',
  'supplier'
);

-- Contractor Trade Categories
CREATE TYPE public.contractor_category AS ENUM (
  'mason',
  'carpenter',
  'painter',
  'electrician',
  'plumber',
  'interior_designer',
  'architect',
  'welder',
  'tiler',
  'roofer',
  'general'
);
```

---

## 2. Core Relational Data Dictionary

### 2.1 Identity & User Profiles

#### `user_roles`
Stores role bindings for authenticated Supabase users.
- `id` (UUID, PK, Default: `gen_random_uuid()`): Unique identifier.
- `user_id` (UUID, FK -> `auth.users(id)` ON DELETE CASCADE): Target user.
- `role` (`app_role`, NOT NULL): Assigned role (`homeowner`, `contractor`, `supplier`, `admin`).
- *Constraints*: `UNIQUE (user_id, role)`.

#### `profiles`
Central user profile record automatically created on registration via trigger. **Readable only by the owner and admins**. Everyone else uses the `public_profiles` view (`id, full_name, avatar_url, created_at`).
- `id` (UUID, PK, FK -> `auth.users(id)` ON DELETE CASCADE): User ID.
- `full_name` (TEXT, NOT NULL, Default: `''`): Display name.
- `phone` (TEXT, Default: `''`): Verified phone number.
- `email` (TEXT, Default: `''`): Verified user email.
- `location` (TEXT, Default: `''`): City or state of residence.
- `avatar_url` (TEXT, Default: `''`): User avatar photo URL.
- `budget_range` (TEXT, Default: `''`): Default preference for projects.
- `project_type` (TEXT, Default: `''`): Primary building interest.
- `is_blocked` (BOOLEAN, Default: `false`): Moderation ban flag.
- `is_suspicious` (BOOLEAN, Default: `false`): Flagged for suspicious activity review.
- `created_at` (TIMESTAMPTZ, Default: `now()`): Account creation time.
- `updated_at` (TIMESTAMPTZ, Default: `now()`): Last profile change.

---

### 2.2 Contractor Ecosystem

#### `contractor_profiles`
Specialized business details, accreditation, and metrics for contractors.
- `id` (UUID, PK, Default: `gen_random_uuid()`): Contractor profile ID.
- `user_id` (UUID, FK -> `auth.users(id)` ON DELETE CASCADE, UNIQUE): Linked account.
- `business_name` (TEXT, NOT NULL, Default: `''`): Authentic trading or business name.
- `approval_status` (TEXT, Default: `'pending'`): Admin approval state (`pending`, `approved`, `rejected`).
- `category` (`contractor_category`, Default: `'general'`): Primary trade.
- `years_experience` (INTEGER, Default: `0`): Years in trade.
- `areas_served` (TEXT[], Default: `'{}'`): Operating cities/districts.
- `pricing_min` / `pricing_max` (NUMERIC, Default: `0`): Indicative pricing bracket.
- `bio` (TEXT, Default: `''`): Professional overview and specializations.
- `banner_url` (TEXT, Default: `''`): Public profile hero image.
- `portfolio_images` (TEXT[], Default: `'{}'`): Showcase images.
- `reference_contacts` (JSONB): **Public** display data (feed posts `social_posts`, pricing, specialty). A trigger
  moves private keys (`phone`, `additional_phones`, `email`, Aadhaar, references) into `contractor_kyc`.
- *(Aadhaar, ID and registration documents and reference details moved to `contractor_kyc` in December 2026.)*
- `verification_level` (INTEGER, Default: `1`): Trust level (1 = Phone/Email, 2 = ID Verified, 3 = On-Site Inspected).
- `trust_score` (NUMERIC, Default: `0`): Aggregated algorithmic trust score (0–100).
- `is_verified` (BOOLEAN, Default: `false`): Verified badge display flag.
- `onboarding_completed` (BOOLEAN, Default: `false`): Onboarding wizard completion flag.

#### `contractor_portfolio`
High-resolution project samples published by contractors.
- `id` (UUID, PK, Default: `gen_random_uuid()`)
- `contractor_id` (UUID, FK -> `contractor_profiles(id)` ON DELETE CASCADE)
- `title` (TEXT, NOT NULL)
- `description` (TEXT)
- `image_url` (TEXT, NOT NULL)
- `is_before` (BOOLEAN, Default: `false`): Identifies "Before" renovation state.
- `created_at` (TIMESTAMPTZ, Default: `now()`)

#### `trust_score_components`
Detailed breakdown of contractor reputation score components.
- `contractor_id` (UUID, PK, FK -> `contractor_profiles(id)` ON DELETE CASCADE)
- `identity_verification` (NUMERIC): Points for Aadhaar/GSTIN validation.
- `portfolio_quality` (NUMERIC): Points for verified work samples.
- `customer_reviews` (NUMERIC): Average review ratings.
- `on_time_completion` (NUMERIC): On-time milestone delivery ratio.
- `response_time` (NUMERIC): Speed in answering client inquiries.
- `dispute_penalty` (NUMERIC): Deduction for unresolved client snags.
- `calculated_score` (NUMERIC): Composite trust score (0-100).

---

### 2.3 Project Postings & Commissioning

#### `job_posts`
Open construction and renovation requests created by homeowners.
- `id` (UUID, PK, Default: `gen_random_uuid()`)
- `homeowner_id` (UUID, FK -> `profiles(id)`): Post creator.
- `homeowner_name` (TEXT): display name shown on the post.
- `homeowner_phone` (TEXT, plain text, opt-in): **not selectable through the API** (column grant). Returned only by `get_job_contact(s)` to the owner, admins, and contractors who expressed interest.
- `title` (TEXT, NOT NULL): Headline requirements.
- `description` (TEXT): Full project brief.
- `trade_needed` (TEXT, NOT NULL): Multi-select trade tags.
- `city` (TEXT, NOT NULL): Project site location.
- `budget_range` (TEXT): Selected price tier (e.g., *₹15 Lakhs – ₹35 Lakhs*).
- `urgency` / `post_type` (TEXT): Timeline and project classification.
- `status` (TEXT, Default: `'open'`): Post lifecycle (`open`, `in_progress`, `closed`, `paused`).
- `interested_count` (INTEGER, Default: `0`): Total contractor responses.
- `created_at` / `updated_at` (TIMESTAMPTZ)

#### `job_interests`
Expressions of interest submitted by contractors on open job posts.
- `id` (UUID, PK, Default: `gen_random_uuid()`)
- `job_id` (UUID, FK -> `job_posts(id)` ON DELETE CASCADE)
- `contractor_id` (UUID, FK -> `contractor_profiles(id)`)
- `message` (TEXT): Introduction and preliminary estimate note.
- `created_at` (TIMESTAMPTZ, Default: `now()`)

#### `project_requests` / Contracts
Formalized contractual agreements with mutual milestones.
- `id` (UUID, PK, Default: `gen_random_uuid()`)
- `homeowner_id` (UUID, FK -> `profiles(id)`)
- `contractor_id` (UUID, FK -> `contractor_profiles(id)`)
- `title` (TEXT, NOT NULL): Contract title.
- `description` (TEXT): Agreed scope of work.
- `status` (TEXT): Current state:
  - `pending`: Awaiting dual approvals.
  - `accepted` / `in_progress`: Mutual sign-off achieved; work in progress.
  - `completion_requested`: Contractor marked work finished; awaiting client check.
  - `concern_raised`: Homeowner reported snags or defects to fix.
  - `completed`: Verified and closed by homeowner.
  - `rejected`: Proposal declined.
- `price_estimate` (NUMERIC): Agreed commercial contract value.
- `start_date` / `end_date` (TIMESTAMPTZ): Scheduled timeline.

#### `contractor_reviews`
Verified homeowner ratings submitted upon project completion.
- `id` (UUID, PK, Default: `gen_random_uuid()`)
- `contractor_id` (UUID, FK -> `contractor_profiles(id)`)
- `homeowner_id` (UUID, FK -> `profiles(id)`)
- `project_request_id` (UUID, FK -> `project_requests(id)`, UNIQUE): Prevents duplicate reviews.
- `rating` (NUMERIC, 1–5 stars)
- `feedback` (TEXT): Qualitative testimonial.

---

### 2.4 Supplier & Material Ecosystem

#### `supplier_profiles`
Verified building material and fixture suppliers.
- `id` (UUID, PK, Default: `gen_random_uuid()`)
- `user_id` (UUID, FK -> `auth.users(id)` ON DELETE CASCADE, UNIQUE)
- `business_name` (TEXT, NOT NULL)
- `approval_status` (TEXT, Default: `'pending'`)
- `phone` / `location` / `delivery_time` (TEXT)
- `logo_url` / `business_photo_url` / `portfolio_images` (TEXT / TEXT[])
- `is_verified` (BOOLEAN, Default: `false`)

#### `supplier_materials` / Products
Catalog of bulk building supplies (cement, TMT steel, bricks, tiles, electricals).
- `id` (UUID, PK, Default: `gen_random_uuid()`)
- `supplier_id` (UUID, FK -> `supplier_profiles(id)` ON DELETE CASCADE)
- `name` (TEXT, NOT NULL)
- `is_out_of_stock` (BOOLEAN, Default: `false`)

#### `supplier_requests` & `supplier_reviews`
Purchase inquiries, quote requests, and verified reviews for material vendors.

---

### 2.5 Real-Time Notifications

#### `notifications`
Dispatches real-time alerts across browser tabs and devices. Rows are created only by `create_notification(_target, _type, _title, _message, _link, _data)`, which checks the sender is related to the recipient. Users read, update and delete only their own.
- `id` (UUID, PK, Default: `gen_random_uuid()`)
- `user_id` (UUID, FK -> `auth.users(id)` ON DELETE CASCADE)
- `type` (TEXT): Notification category (`lead_received`, `contract_awarded`, `comment`, `like`, `approval_needed`).
- `title` (TEXT): Short headline.
- `message` (TEXT): Notification body.
- `link` (TEXT): In-app navigation destination.
- `data` (JSONB): Metadata payload.
- `is_read` (BOOLEAN, Default: `false`): Read status (strictly modified by record ID).
- `created_at` (TIMESTAMPTZ, Default: `now()`)

---

### 2.6 Security tables (December 2026)

| Table | Purpose | Access |
|---|---|---|
| `contractor_kyc` | Aadhaar, ID / registration document paths (`kyc-docs` bucket), reference details, private phones | owner + admins |
| `verified_phones` | phones proven by OTP (login lookup trusts only these and `<phone>@screww.in`) | owner reads; server writes |
| `auth_otp_challenges`, `auth_rate_events` | hashed OTPs, rate-limit counters | server only |
| `feed_post_likes`, `feed_post_comments` | one row per like / comment | public read, author writes |

## 3. Database Functions & Triggers

The definitions live in `supabase/migrations/20261202000000_baseline.sql`.

| Function | Kind | Callable by | Notes |
|---|---|---|---|
| `handle_new_user()` | trigger on `auth.users` | — | creates profile, role (never admin), contractor profile |
| `has_role(uuid, app_role)` | SECURITY DEFINER | anon, authenticated (used inside policies) | read-only |
| `is_admin()` | SECURITY DEFINER | authenticated | uses `auth.uid()` |
| `guard_privileged_columns()` | trigger (invoker) | — | admin-only columns |
| `contractor_profiles_extract_private()` | trigger | — | strips private keys from `reference_contacts` |
| `save_contractor_profile_direct(...)` | SECURITY DEFINER | authenticated | always the caller's own profile |
| `delete_user_account(uuid)` | SECURITY DEFINER | authenticated | self or admin |
| `create_notification(...)` | SECURITY DEFINER | authenticated | relationship-checked |
| `get_contractor_contact`, `get_job_contact(s)`, `get_my_experience_client_phones`, `get_my_supplier_docs_url` | SECURITY DEFINER | authenticated | ownership/relationship-checked |
| `feed_post_stats(text[])` | invoker | anon, authenticated | counts |
| `auth_otp_create`, `auth_otp_consume`, `auth_rate_limit_hit`, `auth_find_accounts_by_phone` | SECURITY DEFINER | **service_role only** | used by Netlify auth functions |

Removed for security: `purge_test_launch_data`, `reset_user_password_by_identifier`, `record_otp_verification`,
`verify_otp_code`, the `otp_verifications` table.

## 4. Migrations

- **Source of truth:** `supabase/migrations/`. A new environment runs `npx supabase start` / `supabase db push`,
  which applies `20261202000000_baseline.sql` and every later migration.
- **Every schema change is a new timestamped file** in that folder. Never paste SQL into the dashboard.
- Regenerate types after a change: `npx supabase gen types typescript --local --schema public > src/integrations/supabase/types.ts` (CI fails if they drift).
- Upgrading the existing production database once: `supabase/deploy/2026-12-security-hardening/README.md`.
- `supabase/archive/` holds the old migrations and root SQL scripts **for history only. Do not run them.**
  Several of them re-open critical holes (for example `fix_rls_security.sql` and
  `fix_contractor_persistence_and_profiles.sql` grant anonymous write access).
- `supabase/manual/` holds hand-run scripts (dangerous purge, emergency rollbacks).
