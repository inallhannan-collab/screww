# SCREWW — Platform Documentation & Complete User Flow Guide

> **Build Smart. Build Right.**  
> A comprehensive verified construction ecosystem connecting Indian homeowners with certified contractors, architects, interior designers, and building material suppliers.

---

## 📌 Table of Contents
1. [Core Platform Navigation & Wording Dictionary](#1-core-platform-navigation--wording-dictionary)
2. [Homeowner Experience: "My Projects & Requests"](#2-homeowner-experience-my-projects--requests)
   - [Top Sub-Navigation & Tab Switcher](#top-sub-navigation--tab-switcher)
   - [4-Segment Visual Progress Bar Mechanism](#4-segment-visual-progress-bar-mechanism)
   - [Step-by-Step Inputs, Actions & Technical Explanations](#step-by-step-inputs-actions--technical-explanations)
   - [Project Submission Success Screen & Post-Posting Automation](#project-submission-success-screen--post-posting-automation)
3. [Managing Project Posts & Contractor Responses](#3-managing-project-posts--contractor-responses)
   - [Project Post Cards & Real-Time Controls](#project-post-cards--real-time-controls)
   - [Contractor Interest Modal & Reviewing Leads](#contractor-interest-modal--reviewing-leads)
   - [Structured Brief & Negotiation Modal](#structured-brief--negotiation-modal)
4. [Homeowner Dashboard: Projects, Approvals & Milestones](#4-homeowner-dashboard-projects-approvals--milestones)
   - [Dashboard Tabs & Empty States](#dashboard-tabs--empty-states)
   - [Mutual Two-Party Approval Workflow](#mutual-two-party-approval-workflow)
5. [Contractor Experience & Open Project Discovery](#5-contractor-experience--open-project-discovery)
6. [Tech Stack & Architecture](#6-tech-stack--architecture)
7. [Local Setup & Development Commands](#7-local-setup--development-commands)

---

## 1. Core Platform Navigation & Wording Dictionary

This table defines all standard terminology and exact button labels used across the homeowner and contractor journeys.

| Context / Location | Official Label / Button Name | What It Does & System Behavior |
| :--- | :--- | :--- |
| **Main Header Nav** | `Home` | Navigates to the homeowner landing page (`/`), displaying hero search, contractor category highlights, and featured projects. |
| **Main Header Nav** | `Feed` | Navigates to the community feed (`/feed`), where contractors share photos, project updates, and construction progress stories. |
| **Main Header Nav** | `Contractors` | Opens the full verified directory (`/contractors`) with filters for category, city, rating, and verified badges. |
| **Main Header Nav** | `My Projects & Requests` | Primary hub (`/projects`) where homeowners post new construction/renovation work, track active postings, and review contractor interest. |
| **Main Header Nav** | `About Us` | Company story, mission, verified quality guarantees, and platform trust standards (`/about`). |
| **User Profile Dropdown** | `My Projects & Requests` | Quick-nav link directly to the homeowner dashboard (`/homeowner-dashboard`) to inspect running contracts and pending briefs. |
| **User Profile Dropdown** | `Contractor Dashboard` | Visible only for registered contractor accounts (`/dashboard`) to manage inbound leads, quotes, and profile metrics. |
| **User Profile Dropdown** | `View Public Profile` | Opens the contractor's public-facing portfolio page (`/contractor/:id`) as clients see it. |
| **User Profile Dropdown** | `Sign Out` | Triggers a clean modal dialog to confirm session termination, clearing local tokens and redirecting to the homepage. |
| **Project Sub-Tab 1** | `Post a Project` | Switches view to the 4-step wizard form for commissioning construction, interior, or architectural work. |
| **Project Sub-Tab 2** | `My Project Posts` | Switches view to homeowner's active and paused projects, complete with live contractor interest counters. |
| **Project Card Action** | `Contractor Interest` | Opens the response modal showing all verified professionals who expressed interest in taking up the job. |
| **Response Modal Action**| `Start Conversation` | Launches the proposal brief builder to initiate negotiations and share customized project requirements. |
| **Brief Submission** | `Share Project Details` | Formally transmits the structured brief to the selected contractor with a live in-app notification. |
| **Homeowner Dashboard** | `My Active Projects` | Empty state title & mutually approved running projects where construction is actively underway. |
| **Homeowner Dashboard** | `Awaiting Your Approval` | Tab holding briefs and contracts pending client or contractor mutual acceptance before commencement. |
| **Homeowner Dashboard** | `Completed Projects` | Tab holding finished projects ready for feedback, star ratings, and contractor reviews. |

---

## 2. Homeowner Experience: "My Projects & Requests"

**Route:** `/projects`  
This page serves as the homeowner's central command center for commissioning work. It automatically adapts depending on whether the authenticated user is a homeowner or a contractor.

### Top Sub-Navigation & Tab Switcher
Located directly below the hero banner, this clean text switcher keeps the workspace focused:
- **`Post a Project`** — The primary default tab for new postings. Clicking this button displays the 4-step wizard form and scrolls smoothly to the form top. It synchronizes the URL search parameter (`?tab=post`) so reloading preserves your place.
- **`My Project Posts`** — Displays a dynamic counter badge (`[N]`) indicating the total number of projects the homeowner has currently submitted. Clicking this button hides the form and renders the homeowner's project management feed, updating the URL to `?tab=my-projects`.

---

### 4-Segment Visual Progress Bar Mechanism

Instead of distracting percentage numbers (such as "25%" or "50%"), the form incorporates a sleek, modern **4-segment horizontal bar** positioned directly above the input fields. 

#### How the Progress Bar Operates:
The progress bar tracks **strictly completed milestones**, ensuring an honest representation of user progress:
- **Step 1 (Form Start)**: `0 bars filled`. Step 1 is in progress; the user has not yet completed a milestone.
- **Step 2 (After completing Step 1)**: `1 bar filled (25% loaded)`. Step 1 has passed validation and is finished.
- **Step 3 (After completing Step 2)**: `2 bars filled (50% loaded)`. Both Steps 1 & 2 have been completed.
- **Step 4 (After completing Step 3)**: `3 bars filled (75% loaded)`. Steps 1, 2, & 3 have all been completed.
- **Post Project (Submitted)**: `All 4 bars filled (100% loaded)`. The project has been validated, uploaded, and posted to the database.

Each bar segment acts as an interactive button. If a homeowner has reached Step 3 and wishes to adjust something in Step 1, they can simply click the first bar segment to jump back without losing any previously entered information.

---

### Step-by-Step Inputs, Actions & Technical Explanations

#### 🟦 Step 1: Basic Project Information
**What This Step Does:** Collects core high-level details so the platform can index the posting and identify the appropriate contractor trades across India.

- **Input Fields:**
  - `Project Title *` — Concise headline for the posting (e.g., "Full 3BHK Renovation & Modular Kitchen").
  - `Project Type *` — Selectable categorization (Residential Construction, Commercial, Renovation, Interior Design, Project Planning).
  - `Contractor Trades Needed *` — Multi-select pills (General Contractor, Civil Contractor, Carpenter, Electrician, Plumber, Painter, Mason, Fabricator). Allows homeowners to hire multiple specialized trades under one unified post.
  - `Project Description *` — Comprehensive requirements box (up to 1,000 characters) with real-time character count feedback.
- **Action Buttons & Behavior:**
  - **`Cancel`** — Discards the current wizard session and safely routes the homeowner back to the homepage (`/`).
  - **`Next: Location Details`** — Validates that all required fields are filled out. If any field is missing, it highlights the field in red, scrolls smoothly to it, and triggers an error alert toast. If valid, it saves the step state and advances the user to Step 2, loading the 1st segment of the progress bar.

---

#### 🟦 Step 2: Location Details
**What This Step Does:** Captures geographic coordinates, city information, and architectural dimensions so local contractors can assess site feasibility and logistics.

- **Input Fields:**
  - `Full Property Address *` — Street address, landmark, or plot number.
  - `City *` — Smart autocomplete field querying Indian cities and municipal districts with instant suggestions.
  - `State *` — Auto-filled or selectable state dropdown.
  - `Pincode *` — Standard 6-digit postal code input with numeric validation.
  - `Property Type` — Independent Villa, Apartment/Flat, Commercial Building, Plot/Land.
  - `Total Built-up Area (Sq Ft)` — Square footage for contractor material and labor estimations.
  - `Floors`, `Bedrooms`, `Bathrooms` — Structural count fields for residential builds.
- **Action Buttons & Behavior:**
  - **`Back: Basic Info`** — Smoothly transitions back to Step 1 while retaining all location inputs.
  - **`Next: Budget & Schedule`** — Validates city, address, and pincode integrity. Upon validation, it advances the form to Step 3 and loads the 2nd segment (50%) of the progress bar.

---

#### 🟦 Step 3: Budget & Timeline
**What This Step Does:** Establishes realistic financial boundaries and project scheduling expectations to attract serious contractors within the homeowner's budget.

- **Input Fields:**
  - `Estimated Budget Range *` — Preset budget brackets tailored to Indian market standards:
    - *Under ₹5 Lakhs*
    - *₹5 Lakhs – ₹15 Lakhs*
    - *₹15 Lakhs – ₹35 Lakhs*
    - *₹35 Lakhs – ₹75 Lakhs*
    - *Above ₹75 Lakhs*
  - `Preferred Start Date` — Date picker indicating when the site will be ready for ground-breaking or site preparation.
  - `Expected Completion Date` — Desired handover target date.
- **Action Buttons & Behavior:**
  - **`Back: Location Details`** — Returns to Step 2 without erasing budget selections.
  - **`Save Draft`** — Serializes the current form state to local browser storage, allowing homeowners to leave and resume their posting later.
  - **`Next: Photos & Contact`** — Validates budget selection and advances to Step 4, loading the 3rd segment (75%) of the progress bar.

---

#### 🟦 Step 4: Photos & Contact Details
**What This Step Does:** Uploads architectural blueprints, site photos, or reference renders, verifies the homeowner's contact phone number via OTP to prevent spam, and submits the project live.

- **Input Fields:**
  - `Add Photos & Documents (Optional)` — Drag-and-drop file uploader supporting images (`PNG`, `JPG`, `WebP`) and architectural documents (`PDF`, `DOC`). Displays file count badges and preview chips.
  - `Mobile Phone Number *` — 10-digit Indian mobile number input.
  - `Account Email` — Read-only locked badge tied directly to the authenticated Supabase account for security.
  - `Checkbox` — "Agree to receive quotes & updates via WhatsApp / SMS".
- **Action Buttons & Behavior:**
  - **`Verify with OTP`** — Generates a 6-digit verification code sent to the entered phone number. Opens an inline OTP verification box with auto-focus and instant validation.
  - **`Back: Budget & Schedule`** — Returns to Step 3.
  - **`Post Project`** — Submits the form payload to the Supabase `job_posts` table, uploads attached documents to storage, fires background notification webhooks to matching local contractors, loads the 4th segment (100%), and displays the Success Screen.

---

### Project Submission Success Screen & Post-Posting Automation

When a project is successfully posted, the wizard switches to an animated confirmation screen:
1. **Status Confirmation:** *"Project Posted Successfully! Verified contractors in [City] have been notified and will send quotes shortly."*
2. **"What happens next?" Roadmap:**
   - **`1`** — *We notify verified contractors*: Contractors matching your trade and city receive high-priority alerts.
   - **`2`** — *Contractors review & express interest*: Contractors review requirements and click "Express Interest".
   - **`3`** — *Compare quotes & reviews*: You review contractor credentials, past portfolios, and verified reviews.
   - **`4`** — *Finalize terms & build*: Mutually approve project brief and commence construction.
3. **Action Buttons:**
   - **`View My Project Posts`** — Navigates straight to the active projects tab to monitor incoming contractor responses.
   - **`Post Another Project`** — Clears state, resets step back to 1, and lets you post a second requirement.
   - **`Browse Contractors`** — Direct link to search and manually contact contractors.

---

## 3. Managing Project Posts & Contractor Responses

### Project Post Cards & Real-Time Controls

Under the **`My Project Posts`** tab, all submitted projects appear in chronological order. Each card provides real-time oversight:
- **Visual Status Badges:** `Live on Browse Open Projects` (in green) or `Paused/Closed` (in gray).
- **Photo Indicator:** Displays count of attached blueprints and images.
- **Card Action Buttons:**
  - **`Contractor Interest`** (e.g., `3 contractor(s) interested • View Contractor Interest`) — Highlighted button that opens the response drawer showing all interested contractors.
  - **`View Detailed Brief`** — Opens a full-screen modal showing the comprehensive project specification as seen by contractors.
  - **`Edit Project`** — Enables in-place editing of budget, description, and timeline.
  - **`Remove Project`** — Deletes the listing with a double-confirmation prompt, immediately unpublishing it from the open job board.
- **Empty State:** If no projects have been posted, the screen displays `No Project Posts Found` alongside a **`Post a Project Now`** button.

---

### Contractor Interest Modal & Reviewing Leads

Triggered when clicking the **`Contractor Interest`** button on any project card:
- **Header:** `Contractor Interest for "[Project Title]"` with a counter badge of total responses.
- **Contractor Profile Card:**
  - Business name, verified platform badge, trade category, and verified years in business.
  - Direct **`Call`** and **`WhatsApp`** quick-contact buttons.
  - **`Check Profile`** button to view portfolio and client ratings.
  - **Action Button: `Start Conversation`** — Opens an in-app interactive chat ("like a messaging app") where homeowners can negotiate estimates and scope.
  - **Action Button: `Give Contract` / `Accept`** — Formally awards the contract to the contractor. Instantly sends a contract award notification to the contractor (*"🎉 Congratulations! You Were Awarded the Contract!"*) and confirmation to the homeowner, automatically moving the project to **`My Projects`** on the **Homeowner Dashboard**.
  - **Action Button: `Decline`** — Enables the homeowner to decline an interest proposal. Immediately notifies the contractor (*"❌ Project Interest Update"*), updating local and platform status.
- **Empty State:** `No Contractor Interest Yet` with guidance explaining that verified contractors are reviewing the listing.

---

### In-App Negotiation & Embedded Conversation Box ("Like Messaging App")

Triggered by clicking **`Start Conversation`** on an interested contractor:
- **Persistent Embedded Conversation Box:**
  - In **Contractor Responses (`ContractorResponsesModal`)**: Clicking `Start Conversation` expands an **inline Conversation Box** directly inside that contractor's card. The box remains open and active while typing, picking quick replies, or accepting the contractor without modal popups closing.
  - In **Contractor Dashboard (`/contractor-dashboard?tab=messages`)**: Replaced card popups with a **persistent 2-pane messaging inbox**. Left pane lists all client inquiries with anonymous tags and message previews; right pane keeps the live **Conversation Box open and mounted** on the page.
  - In **Homeowner Dashboard (`/homeowner-dashboard`)**: Each active project card includes a **`Conversation Box`** button to maintain a live discussion channel with the assigned contractor.
- **Interactive Messaging Features:** Full chat bubble layout, sent/received message timestamps, auto-scroll, and real-time cross-tab synchronization.
- **Anonymous Identity Control:**
  - **Stay Anonymous Toggle (Default ON):** When activated, the contractor only sees **"Anonymous Homeowner"**, keeping the homeowner's real name, email, and phone number protected while discussing initial scope.
  - **Real Name Mode (Toggle OFF):** Revealing identity displays their full profile name to the contractor in chat bubbles.
- **Quick Inquiry Chips:** One-tap inquiry prompts:
  - 💰 *"What would be your rough estimate for this project?"*
  - 📍 *"When would you be available for a site inspection?"*
  - 🧱 *"Does your quote include materials or only labour?"*
  - 📸 *"Can you share photos or references of recent similar projects?"*
  - *(Contractor side: "🚀 Ready to start", "📍 Site visit timing", "📐 Need drawings/specs", "💰 Send rough estimate")*
- **In-Chat `Accept Contractor` Button:** Homeowners can click **`Accept`** directly inside the conversation box once terms are agreed upon, immediately transitioning the project to the Homeowner Dashboard.
- **Fullscreen Mode:** A quick shortcut to expand the conversation box to a larger view if desired.

---

## 4. Homeowner Dashboard: Projects, Approvals & Milestones

**Route:** `/homeowner-dashboard`  
The Homeowner Dashboard oversees active construction contracts, pending approvals, and completed milestones.

### Dashboard Tabs & Empty States

1. **`My Projects ([Count])`**
   - Contains all active, running construction contracts where terms have been mutually approved by both homeowner and contractor.
   - **Empty State Title:** `My Active Projects`
   - **Empty State Description:** *"When you and a contractor both approve a project brief, it will appear here in My Active Projects."*
   - **Mutual Completion Safeguard (No Unilateral Completions):**
     - When a contractor finishes work on site, they click **`Mark as Complete`**, which sets the status to `completion_requested` (it does **not** complete the project unilaterally).
     - An alert banner immediately appears on the homeowner's project card: *"Contractor Marked Work as Finished — Please inspect the site and verify completion."*
     - **Action Buttons for Homeowner:**
       - **`Confirm Completion`** — Homeowner verifies that all deliverables, finishes, and punch list items meet expectations. This formally transitions the project to `completed`, archives the contract, and unlocks review submission.
       - **`Raise a Concern`** — Opens a snag report dialog where the homeowner specifies unfulfilled deliverables, punch-list defects, or quality issues. Clicking **`Submit Concern to Contractor`** sets the status to `concern_raised` and notifies the contractor to resolve the issues.
       - **`Escalate to Support`** — Available on snagged projects if dispute resolution or third-party mediation is required.
     - **Auto-Confirm Safeguard Window:** If no concern or snag is raised within 7 to 14 days, the project automatically confirms to prevent contractors from being held in limbo by unresponsive homeowners.

2. **`Awaiting Your Approval ([Count])`**
   - Displays project proposals currently awaiting client or contractor sign-off.
   - A pulsing badge alerts the homeowner whenever a contractor has already signed off and is waiting for homeowner confirmation.
   - **Status Indicators:**
     - `1 of 2 (Contractor Approved! Ready for you)` — Contractor has signed off; awaiting homeowner approval.
     - `1 of 2 (You Approved • Waiting for Contractor)` — Homeowner signed off; awaiting contractor confirmation.
     - `0 of 2 Approved` — Fresh proposal awaiting review from both parties.
   - **Action Buttons:**
     - **`Project Approved`** — Confirms approval. Once both parties approve, the project automatically transitions into **My Active Projects**.
     - **`Rejected`** — Declines the proposal and archives the brief.
   - **Empty State Title:** `No pending briefs awaiting approval`.

3. **`Completed Projects ([Count])`**
   - Archives verified completed projects that reached finished status **strictly through mutual sign-off** or the auto-confirm period.
   - Displays the **`Mutually Verified Completion`** trust badge on every completed project card.
   - **Action Button: `Rate & Review Professional`** — Launches a 5-star review dialog with detailed feedback inputs.
   - **Verified Review Guarantee:** The system strictly gates review submissions (`contractor_reviews`). Homeowners can only review contractors for projects whose database status is `completed` through mutual confirmation, completely eliminating fake or premature completions.
   - **Empty State Title:** `No completed projects yet`.

---

### Mutual Two-Party Approval & Completion Workflow

```mermaid
flowchart TD
    A[Homeowner Submits Brief] --> B[Awaiting Your Approval]
    B -->|Contractor Approves| C{1 of 2 Approved}
    B -->|Homeowner Approves| D{1 of 2 Approved}
    C -->|Homeowner Clicks Project Approved| E[My Active Projects: In Progress]
    D -->|Contractor Clicks Project Approved| E

    E -->|Contractor Clicks Mark as Complete| F[Status: Completion Requested]
    F -->|Homeowner Clicks Confirm Completion| G[Completed Projects: Mutually Verified]
    F -->|7-14 Days Without Concern| G
    F -->|Homeowner Clicks Raise a Concern| H[Status: Concern Raised / Snag List]
    H -->|Contractor Fixes Issues & Re-requests| F
    H -->|Unresolved Dispute| I[Escalate to Support]

    G -->|Unlocks Verified Review Flow| J[Homeowner Submits Verified Review]
```


---

## 5. Contractor Experience & Open Project Discovery

**Route:** `/projects?tab=browse`

When a contractor logs in or accesses the platform, the projects hub displays the **Browse Open Projects** lead board:
- **Search & Filtering:**
  - Real-time search by keyword, trade, or title.
  - Trade specialization dropdown (Civil, Plumbing, Electrical, Interior, Architecture, etc.).
  - Date Filter Pills: **`All (Latest)`**, **`Past 24h`**, **`Past 1 Week`**, **`Past 1 Month`**.
- **Project Lead Cards:**
  - Project Title, Property Type, Built-up area, and City.
  - Client verified phone badge (`+91 XXXXXXXXXX`).
- **Contractor Action Buttons:**
  - **`Express Interest` / `✓ Interested`** — Registers the contractor's profile under the homeowner's project card and triggers an instant notification.
  - **`Call Client`** — Initiates a direct telephone dialer link with the homeowner.
  - **`View Detailed Brief`** — Displays full structural, architectural, and timeline requirements.

---

## 6. Tech Stack & Architecture

- **Frontend Core:** React 18, TypeScript, Vite
- **Styling:** Vanilla CSS, Tailwind CSS, shadcn/ui (Radix UI primitives)
- **Animations:** Framer Motion (steppers, tab indicators, modal transitions)
- **Database & Backend:** Supabase (PostgreSQL with Row Level Security)
- **Authentication:** Supabase Auth (Phone OTP, Email, synthetic role management)
- **Icons:** Lucide React

---

## 7. Local Setup & Development Commands

### Prerequisites
- Node.js 18.0 or higher
- npm 9.0 or higher

### Install Dependencies
```bash
npm install
```

### Start Development Server
```bash
npm run dev
```
Open `http://localhost:8080` in your web browser.

### Run TypeScript Typechecking
```bash
npx tsc -b --noEmit
```

### Build Production Bundle
```bash
npm run build
```

---

## 📄 License & Intellectual Property
All rights reserved © 2026 **SCREWW Platforms Pvt. Ltd.**
