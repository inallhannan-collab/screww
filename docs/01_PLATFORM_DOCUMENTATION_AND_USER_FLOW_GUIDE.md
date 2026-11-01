# SCREWW — Platform Documentation & Complete User Flow Guide

> **Build Smart. Build Right.**  
> A comprehensive verified construction ecosystem connecting Indian homeowners with certified contractors, architects, interior designers, and building material suppliers.

---

## 1. Executive Summary & Platform Overview

**SCREWW** (formerly BuildWise Hub) is an end-to-end digital construction procurement and project orchestration platform built specifically for the Indian construction and home renovation industry. 

The traditional construction landscape in India is characterized by severe information asymmetry, lack of pricing transparency, unverified contractor credentials, frequent project abandonment, and unilateral completion claims. SCREWW bridges this trust deficit through:
- **Verified Contractor & Supplier Networks**: Multi-level verification including Aadhaar/Govt ID, business registration, site inspections, and reference verification.
- **Structured 4-Step Project Posting Wizard**: Clean, intuitive commissioning process capturing precise architectural scope, Indian standard budget ranges, timeline constraints, and blueprint documents.
- **Interactive In-App Negotiations**: Direct, real-time messaging with identity privacy ("Stay Anonymous" mode) to safely obtain estimates without spam calls.
- **Mutual Two-Party Approval Workflow**: Projects and milestone completions cannot be signed off unilaterally; both homeowner and contractor must inspect and verify deliverables before contracts close.
- **Dynamic Community Feed**: Real-time social engagement where contractors showcase on-site progress, craftsmanship, and before-and-after transformations with standardized thumbs-up appreciation.

---

## 2. Core Platform Navigation & Terminology Dictionary

This standardized dictionary defines navigation paths, exact UI element labels, and system behaviors across the platform.

| Context / Location | Official Label | URL / Route | Function & System Behavior |
| :--- | :--- | :--- | :--- |
| **Main Header Nav** | `Home` | `/` | Homeowner landing page featuring hero search, contractor categories, and featured project showcases. |
| **Main Header Nav** | `Feed` | `/feed` | Dynamic community stream where contractors publish job updates, photos, and project stories. |
| **Main Header Nav** | `Contractors` | `/contractors` | Verified contractor directory with smart category, city, and trust-score filters. |
| **Main Header Nav** | `My Projects & Requests` | `/projects` | Primary command center for posting construction requirements and reviewing incoming leads. |
| **Main Header Nav** | `About Us` | `/about` | Platform mission, verified quality guarantees, and escrow trust standards. |
| **User Menu** | `My Projects & Requests` | `/homeowner-dashboard` | Direct access to the homeowner dashboard to manage active contracts and briefs. |
| **User Menu** | `Contractor Dashboard` | `/contractor-dashboard` | Contractor hub for lead acquisition, quotation management, and profile metrics. |
| **User Menu** | `View Public Profile` | `/contractor/:id` | Public portfolio view displaying credentials, reviews, and client ratings. |
| **User Menu** | `Sign Out` | — | Clears authentication tokens and safely redirects to home. |
| **Project Wizard** | `Post a Project` | `/projects?tab=post` | Form view for commissioning new construction, architectural, or interior work. |
| **Project Wizard** | `My Project Posts` | `/projects?tab=my-projects` | Listing of homeowner's active/paused posts with live contractor response counts. |
| **Project Post Card**| `Contractor Interest` | Modal Trigger | Opens the response drawer listing all contractors who applied for the job. |
| **Contractor Drawer**| `Start Conversation` | Inline Chat | Expands the embedded conversation box for direct negotiation. |
| **Contractor Drawer**| `Accept Contractor` | Action | Formally awards the contract and moves the project into the active dashboard. |
| **Contractor Drawer**| `Decline` | Action | Rejects the contractor application and fires a polite update notification. |
| **Project Dashboard**| `Awaiting Approval` | `/homeowner-dashboard` | Staging tab for project briefs requiring mutual sign-off before kickoff. |
| **Project Dashboard**| `My Projects` | `/homeowner-dashboard` | Active construction projects currently underway on-site. |
| **Project Dashboard**| `Completed Projects` | `/homeowner-dashboard` | Finished contracts with review submission and handover records. |

---

## 3. Homeowner User Journey: "My Projects & Requests"

**Route:** `/projects`  
The homeowner portal features a 2-tab interface (`Post a Project` and `My Project Posts [N]`) allowing homeowners to create and track work seamlessly.

### 3.1 The 4-Segment Visual Progress Bar
Instead of confusing percentage figures, the wizard features a modern **4-segment horizontal bar**:
- **Step 1 (Form Start)**: `0 segments filled` (Milestone 1 is currently in progress).
- **Step 2 (Basic Info Saved)**: `1 segment filled (25%)`.
- **Step 3 (Location & Dimensions Saved)**: `2 segments filled (50%)`.
- **Step 4 (Budget & Schedule Saved)**: `3 segments filled (75%)`.
- **Submission Complete**: `All 4 segments filled (100%)`.
- *Interactive navigation*: Homeowners can click any previously completed bar segment to review or modify details without losing progress.

### 3.2 Step-by-Step Wizard Architecture

#### Step 1: Basic Project Information
- **Fields**:
  - `Project Title *`: Clear headline (e.g., *"Full 3BHK Interior Renovation & Modular Kitchen"*).
  - `Project Type *`: Category selection (*Residential Construction, Commercial, Renovation, Interior Design, Project Planning*).
  - `Contractor Trades Needed *`: Multi-select tags allowing multi-trade requirements (*General Contractor, Civil Contractor, Carpenter, Electrician, Plumber, Painter, Mason, Fabricator*).
  - `Project Description *`: Rich text requirements box with live character counter (up to 1,000 characters).
- **Validation**: Ensures required fields are populated. Invalid inputs scroll smoothly into view with descriptive alert prompts.

#### Step 2: Location & Site Dimensions
- **Fields**:
  - `Full Property Address *`: Street address, landmark, or plot identifier.
  - `City *`: Indian city and municipal autocomplete.
  - `State *`: State dropdown with auto-detection.
  - `Pincode *`: 6-digit Indian postal code with numeric validation and city auto-fill.
  - `Property Type`: *Independent Villa, Apartment/Flat, Commercial Building, Plot/Land*.
  - `Total Built-up Area (Sq Ft)`: Numeric area for material calculation.
  - `Structural Counts`: Floors, Bedrooms, and Bathrooms for residential scope.

#### Step 3: Budget & Timeline Estimation
- **Fields**:
  - `Estimated Budget Range *`: Pre-configured Indian construction tiers:
    - *Under ₹5 Lakhs*
    - *₹5 Lakhs – ₹15 Lakhs*
    - *₹15 Lakhs – ₹35 Lakhs*
    - *₹35 Lakhs – ₹75 Lakhs*
    - *Above ₹75 Lakhs*
  - `Preferred Start Date`: Site availability date.
  - `Expected Completion Date`: Target handover deadline.
- **Controls**: `Save Draft` stores inputs in local browser storage, allowing resumption across sessions.

#### Step 4: Documents, Verification & Submission
- **Fields**:
  - `Blueprint & Photo Uploader`: Drag-and-drop document upload supporting images (`PNG`, `JPG`, `WebP`) and architectural PDFs/DOCs.
  - `Mobile Phone Number *`: 10-digit Indian phone number.
  - `Account Email`: Read-only authenticated user address.
  - `WhatsApp / SMS Updates Checkbox`: Opt-in for instant communication updates.
- **Security**: Inline OTP verification guarantees client authenticity and protects contractors from spam listings.
- **Submission**: On submit, data is inserted into the Supabase `job_posts` table, matching local contractors are notified, and the animated confirmation screen loads.

---

## 4. Managing Project Posts & In-App Negotiations

### 4.1 Project Management Cards
Homeowners can inspect all active postings under `My Project Posts`:
- **Real-Time Badge**: Live status (`Live on Browse Open Projects` vs `Paused/Closed`).
- **Response Indicator**: Highlights response count (`e.g., 4 Contractors Interested`).
- **Actions**:
  - `Contractor Interest`: Displays interested professionals.
  - `View Detailed Brief`: Preview project specification as seen by contractors.
  - `Edit Project`: Update budget, timeline, or scope in real time.
  - `Remove Project`: Unpublishes posting after double confirmation.

### 4.2 Contractor Review & Negotiation Drawer
Clicking `Contractor Interest` reveals verified contractor cards:
- Contractor business name, badge, category, and verified years in business.
- Direct contact links: `Call` and `WhatsApp`.
- Profile link: `Check Profile` for full portfolio, customer ratings, and previous builds.

### 4.3 Embedded Persistent Conversation Box
Selecting `Start Conversation` opens an in-card messaging dialog:
- **Zero Disruptive Modals**: Persistent conversation stays mounted directly within the card context.
- **Identity Privacy (Stay Anonymous Toggle)**:
  - *Toggle ON (Default)*: Contractor sees *"Anonymous Homeowner"*, keeping client phone and email hidden during preliminary quote discovery.
  - *Toggle OFF*: Reveals full authenticated name once trust is established.
- **One-Tap Quick Inquiries**:
  - 💰 *"What would be your rough estimate for this project?"*
  - 📍 *"When would you be available for a site inspection?"*
  - 🧱 *"Does your quote include materials or only labour?"*
  - 📸 *"Can you share photos or references of recent similar projects?"*
- **Award Contract**: Homeowners can award the contract (`Give Contract` / `Accept`) directly inside the conversation box.

---

## 5. Homeowner Dashboard & Mutual Approval Engine

**Route:** `/homeowner-dashboard`  
The centralized contract hub enforces balanced protections between clients and builders.

```
       [ Proposal / Project Brief Created ]
                        │
                        ▼
       [ Stage 1: Awaiting Dual Approval ]
      ┌─────────────────┴─────────────────┐
      ▼                                   ▼
Contractor Signs Off               Homeowner Signs Off
      └─────────────────┬─────────────────┘
                        ▼
         [ Both Parties Approved (2/2) ]
                        │
                        ▼
       [ Stage 2: In-Progress Construction ]
                        │
                        ▼
         [ Contractor Finishes Work ]
           (Clicks "Mark as Complete")
                        │
                        ▼
     [ Stage 3: Completion Verification Alert ]
    (Work NOT completed unilaterally; status: completion_requested)
            ┌───────────┴───────────┐
            ▼                       ▼
    [ Confirm Completion ]      [ Raise a Snag / Concern ]
            │                       │
            ▼                       ▼
[ Stage 4: Closed & Rated ]   [ Issue Assigned to Contractor ]
                              (Auto-confirm window: 7-14 days)
```

### 5.1 Mutual Sign-Off Mechanism ("Awaiting Your Approval")
Contracts cannot proceed without mutual consent:
- `0 of 2 Approved`: Pending review by both parties.
- `1 of 2 (Contractor Approved • Ready for you)`: Contractor agreed to terms; pulsing action badge invites homeowner sign-off.
- `1 of 2 (You Approved • Waiting for Contractor)`: Homeowner initiated sign-off; awaiting contractor confirmation.
- `2 of 2 Approved`: Automatically triggers moving the project into **`My Projects` (Active Construction)**.

### 5.2 Completion Safeguard & Defect Snag Resolution
To protect homeowners against substandard finishes and protect contractors against withheld payments:
1. **No Unilateral Handover**: Contractor clicks `Mark as Complete`, which sets the state to `completion_requested`.
2. **Mandatory Client Inspection**: Homeowner inspects site and chooses:
   - `Confirm Completion`: Approves final deliverables, closes project, and unlocks contractor star review.
   - `Raise a Concern`: Submits a structured defect snag report (unfinished carpentry, paint touch-ups, plumbing leaks). Status changes to `concern_raised` with contractor remediation timeline.
   - `Escalate to Support`: Connects SCREWW dispute resolution mediation if parties reach an impasse.
3. **Grace Period Safeguard**: If an unresponsive homeowner neither confirms nor files a concern within 7–14 days, the project auto-closes to protect contractor payment schedules.

---

## 6. Contractor Experience & Open Project Discovery

Contractors manage business operations through dedicated tools:
- **Open Projects Board (`/projects/browse` / `/feed`)**: Filter opportunities by trade, budget, and distance.
- **One-Click "Express Interest"**: Sends contractor portfolio and introduction directly to the homeowner.
- **Contractor Dashboard (`/contractor-dashboard`)**:
  - Two-pane persistent messaging inbox for inbound homeowner inquiries.
  - Active contract milestone tracker.
  - Portfolio photo manager and verified document submission portal.
- **Public Profile (`/contractor/:id`)**:
  - Dedicated Share button beside `<h1>` business name copying canonical link with Web Share API and clipboard fallbacks.
  - Full portfolio gallery with before/after comparison chips.
  - Dedicated posts feed (`<ContractorPostsFeed />`) showing all feed posts published by that contractor.

---

## 7. Community Feed & Verified Interactions

The dynamic feed (`/feed`) bridges social discovery and construction commerce:
- **Standardized Thumbs-Up Standard**: All like actions utilize the `ThumbsUp` icon (heart/love icons are strictly disallowed).
- **Concise Live Timestamps**: Displayed using `<RealtimeTimeAgo />` formatted as `1s`, `2m`, `3h`, `4d`, `1w`, `2mo`, `1y` and updating automatically in the background.
- **Isolated Single-Post View**: When users access post links (`/feed?post=:postId` or `/post/:postId`), the feed renders **only that specific post** in focus with a "Shared Post" badge and "View Full Feed" button.
