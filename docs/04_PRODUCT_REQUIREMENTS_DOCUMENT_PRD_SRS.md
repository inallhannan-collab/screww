# SCREWW — Product Requirements Document (PRD) & Software Requirements Specification (SRS)

> **Document Version:** 2.4.0  
> **Status:** Approved Architecture Specification  
> **Target Audience:** Product Managers, Software Engineers, UI/UX Designers, QA Engineers

---

## 1. Product Vision & Problem Statement

### 1.1 The Industry Challenge
The residential construction and renovation market in India is largely unorganized, representing over $120 Billion in annual transaction volume with a severe trust deficit:
- **Homeowner Pain Points**: Opaque pricing, hidden cost escalations, unverified worker backgrounds, lack of contractual milestones, and unilateral completion claims where contractors walk away leaving unfinished or defective work.
- **Contractor Pain Points**: Unqualified leads, delayed milestone payments from clients, unstandardized project briefs, and high commission gouging from generic directories.

### 1.2 The SCREWW Solution
SCREWW provides a verified, structured digital construction ecosystem that safeguards both parties throughout the project lifecycle:
1. **Verified Credentials**: Multi-point background checks, Aadhaar/Govt ID verification, and algorithmic trust scores.
2. **Standardized Commissioning**: Structured 4-step wizard capturing verified dimensions, Indian market price tiers, and architectural attachments.
3. **Protected Negotiation**: Persistent in-app conversation with "Stay Anonymous" identity protection.
4. **Mutual Dual Sign-Off**: Mandatory two-party agreement on scope, price, and deliverables before work begins.
5. **Completion Safeguard**: Prohibits unilateral project sign-offs; requires client site inspection and provides formal snag/concern reporting with an auto-confirm safeguard window.

---

## 2. Target User Personas

| Persona | Demographics & Context | Primary Needs & Goals |
| :--- | :--- | :--- |
| **Homeowner ("Amit & Priya")** | 28–50 yrs, urban homeowners, commissioning a 2BHK/3BHK interior renovation or independent villa construction. | Transparent quotes, verified trade contractors, secure milestone agreements, and zero spam calls. |
| **Verified Contractor ("Rajesh")** | 30–55 yrs, civil contractor, carpenter, or interior firm founder managing 5–15 site workers. | Steady pipeline of qualified local leads, clear architectural briefs, timely milestone approvals. |
| **Material Supplier ("Vikram")** | 35–60 yrs, distributor of cement, TMT steel, sanitaryware, or electrical fittings. | Direct bulk inquiries from active contractors and homeowners in their delivery radius. |
| **Platform Admin ("SCREWW Ops")** | SCREWW verification and dispute moderation team. | KYC validation, trust score auditing, scam detection, and snag mediation. |

---

## 3. Functional Requirements (FR)

### FR-1: Role-Based Authentication & Onboarding
- **FR-1.1**: Support email/password and phone OTP sign-up via Supabase Auth.
- **FR-1.2**: Users select an `app_role` (`homeowner`, `contractor`, `supplier`) upon initial onboarding.
- **FR-1.3**: Contractors must submit business name, trade category, years of experience, and optional registration/Aadhaar documents to obtain verified status.
- **FR-1.4**: Name integrity must be preserved: generic labels (*"Professional Contractor"*) are prohibited.

### FR-2: 4-Step Project Commissioning Wizard
- **FR-2.1**: Wizard broken into 4 logical steps:
  1. *Basic Information*: Title, Category, Multi-Trade Selection, Description.
  2. *Location & Dimensions*: Address, City Autocomplete, State, Pincode, Built-up Sq Ft, Rooms.
  3. *Budget & Schedule*: Indian standard budget tiers, start date, target handover date.
  4. *Photos & Verification*: Blueprint/photo uploader, 10-digit mobile number, inline OTP confirmation.
- **FR-2.2**: Visual progress tracked via an interactive **4-segment horizontal bar** representing completed milestones (0%, 25%, 50%, 75%, 100%).
- **FR-2.3**: Support `Save Draft` to persist partially filled forms in local browser storage.

### FR-3: Open Project Discovery & Contractor Lead Expressions
- **FR-3.1**: Verified contractors can browse open postings matching their trade category and city.
- **FR-3.2**: Contractors submit an "Express Interest" application with an introductory proposal.
- **FR-3.3**: Submitting interest increments the job post's `interested_count` and triggers an instant notification to the homeowner.

### FR-4: Persistent In-App Negotiations & Privacy Controls
- **FR-4.1**: Clicking `Start Conversation` mounts a persistent embedded chat box directly within the contractor card or 2-pane dashboard inbox.
- **FR-4.2**: **"Stay Anonymous" Mode**: Homeowner phone and email remain concealed by default, displaying *"Anonymous Homeowner"* until they choose to reveal contact details.
- **FR-4.3**: Provide one-tap quick inquiry chips (estimates, site inspections, material inclusion).
- **FR-4.4**: Support awarding the contract (`Accept Contractor`) directly from the chat interface.

### FR-5: Mutual Two-Party Approval Engine
- **FR-5.1**: Once scope is agreed upon, a formal proposal brief is generated in `Awaiting Your Approval`.
- **FR-5.2**: Dual sign-off requirement: both the contractor and homeowner must click `Project Approved` before the project transitions to active construction status (`in_progress`).
- **FR-5.3**: Real-time counter states (`0 of 2`, `1 of 2 (Waiting for Contractor)`, `1 of 2 (Ready for you)`, `2 of 2 Approved`).

### FR-6: Mutual Completion Safeguard & Defect Snag Reporting
- **FR-6.1**: Contractors **cannot** unilaterally complete a project. Clicking `Mark as Complete` transitions the project into `completion_requested`.
- **FR-6.2**: Homeowner receives a completion inspection alert with two distinct actions:
  - `Confirm Completion`: Approves final deliverables, archives contract, and unlocks review submission.
  - `Raise a Concern`: Opens snag report modal to log punch-list defects, shifting status to `concern_raised`.
- **FR-6.3**: **Auto-Confirm Safeguard**: If a homeowner takes no action within 7–14 days after completion request, the contract auto-completes to protect contractor cash flow.

### FR-7: Real-Time Community Feed & Social Interactions
- **FR-7.1**: Standardized **`ThumbsUp`** icon for all post likes (heart/love icons strictly prohibited).
- **FR-7.2**: Concise live timestamps (`s`, `m`, `h`, `d`, `w`, `mo`, `y`) auto-updated via `<RealtimeTimeAgo />`.
- **FR-7.3**: **Isolated Single-Post View**: Navigating to `/feed?post=:id` renders strictly that focused post with a "View Full Feed" return button.

### FR-8: Verified Directory & Contractor Profiles
- **FR-8.1**: Directory searchable by trade, city, minimum rating, and verification tier.
- **FR-8.2**: Contractor profile contains a prominent Share button beside the `<h1>` business name.
- **FR-8.3**: Profile includes dedicated `<ContractorPostsFeed />` displaying portfolio updates.

### FR-9: Building Material Marketplace
- **FR-9.1**: Material catalog categorized by cement, steel, bricks, fixtures, and interior finishes.
- **FR-9.2**: Direct RFQ (Request for Quote) routing to verified local suppliers.

### FR-10: Real-Time Multi-Channel Notifications
- **FR-10.1**: Real-time dispatch via HTML5 `BroadcastChannel` and Supabase Realtime WebSockets.
- **FR-10.2**: Never deduplicate or collapse notifications by `postId`.
- **FR-10.3**: Mark read status strictly on individual notification ID.

---

## 4. Non-Functional Requirements (NFR)

### NFR-1: Performance & Responsiveness
- **Page Load Time**: Initial load < 1.8 seconds on 4G networks; First Contentful Paint < 1.0 second.
- **Real-Time Latency**: In-app message and notification delivery < 100ms over active WebSockets.
- **Background Resource Management**: Fallback polling throttled to 30s and paused when `document.hidden === true`.

### NFR-2: Security & Data Privacy
- **Row Level Security (RLS)**: Enforced across all Supabase tables.
- **PII Protection**: Homeowner phone numbers and specific plot addresses masked until mutual brief approval.
- **Input Sanitization**: All HTML and text inputs sanitized against XSS attacks.

### NFR-3: Form Usability & Layout Standards
- **Bounded Form Inputs**: Desktop inputs constrained to `max-w-md` (e.g., `sm:w-64` for phone inputs) to avoid stretched UI on ultra-wide monitors.
- **Mobile Friendly**: Touch targets minimum 44px × 44px; bottom navigation bar on mobile viewports (< 768px).

---

## 5. State Machine: Project Commissioning Lifecycle

```
[ DRAFT ] 
    │ (Homeowner submits 4-step wizard + OTP)
    ▼
[ OPEN ON JOB BOARD ]
    │ (Contractor submits "Express Interest")
    ▼
[ NEGOTIATION / CONVERSATION ]
    │ (Homeowner clicks "Give Contract")
    ▼
[ AWAITING DUAL APPROVAL ]
    │ (Both Homeowner and Contractor sign off - 2/2)
    ▼
[ IN PROGRESS / ACTIVE CONSTRUCTION ]
    │ (Contractor clicks "Mark as Complete")
    ▼
[ COMPLETION REQUESTED ]
    ├──► [ Homeowner Confirms ] ────────────► [ COMPLETED & RATED ]
    │
    ├──► [ Homeowner Raises Concern ] ──────► [ CONCERN RAISED / REWORK ]
    │                                                │
    │                                                ▼
    │                                         [ Fixes Made ] ──► [ Back to COMPLETION REQUESTED ]
    │
    └──► [ 7-14 Day Inactivity Window ] ────► [ AUTO-COMPLETED ]
```
