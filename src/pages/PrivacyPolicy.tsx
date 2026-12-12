import { useState, useMemo } from "react";
import Layout from "@/components/Layout";
import { useNavigate } from "react-router-dom";
import { 
  ArrowLeft, 
  Shield, 
  Search, 
  Lock, 
  Printer, 
  CheckCircle2, 
  AlertTriangle, 
  Scale, 
  Clock, 
  UserCheck, 
  Mail, 
  Phone, 
  MapPin, 
  FileText, 
  Trash2, 
  Eye, 
  Database,
  KeyRound,
  ExternalLink
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import SupportModal from "@/components/SupportModal";

interface PolicySection {
  id: number;
  title: string;
  category: "Data We Collect" | "How We Use Data" | "DPDP Rights & Erasure" | "Data Isolation & Security" | "Legal & Grievance";
  highlight?: string;
  items?: { label: string; desc: string }[];
  content: string[];
}

const policySections: PolicySection[] = [
  {
    id: 1,
    title: "Introduction & DPDP Act, 2023 Commitment",
    category: "Legal & Grievance",
    highlight: "SCREWW is committed to transparent, lawful, and secure personal data processing.",
    content: [
      "Welcome to SCREWW (screww.in), India's premier digital construction network connecting homeowners, property builders, contractors, and material suppliers.",
      "This Privacy Policy is formulated in strict compliance with the Digital Personal Data Protection Act, 2023 (DPDP Act, 2023), the Information Technology Act, 2000, and associated IT (Reasonable Security Practices and Procedures and Sensitive Personal Data or Information) Rules.",
      "As a Data Fiduciary under Indian law, SCREWW is committed to processing your digital personal data with lawful purpose, strict consent, data minimization, end-to-end security, and complete self-serve control over your data lifecycle.",
      "By signing up, accessing, or using SCREWW via our website or mobile application, you acknowledge that you have read, understood, and consented to the data collection and processing practices described herein."
    ]
  },
  {
    id: 2,
    title: "Explicit Personal Details We Collect from Users",
    category: "Data We Collect",
    highlight: "We collect only the personal information strictly required to verify accounts and connect building stakeholders.",
    items: [
      {
        label: "Full Name (Personal & Business Identity)",
        desc: "Collected upon registration or profile setup. Used to establish your identity, personalize your dashboard, display verified names on contractor profiles, and identify you on project briefs and reviews."
      },
      {
        label: "Contact Mobile Number (Phone)",
        desc: "Optional at signup and on project briefs. Used to sign in with your mobile number and password (only for numbers verified on older accounts), and shared with a professional only after you accept their interest in your project."
      },
      {
        label: "Email Address",
        desc: "Collected during registration (or from Google if you choose Sign in with Google). Used to confirm your account with a 6-digit code, sign-in codes, password reset, service announcements, and support correspondence."
      },
      {
        label: "City, Locality, and Pincode (Service Area)",
        desc: "Collected to match homeowners with contractors active in their specific municipal jurisdiction (e.g., Hyderabad, Bengaluru, Delhi NCR, Mumbai, etc.). We do NOT track persistent background GPS locations."
      },
      {
        label: "Profile Photographs & Work Avatars",
        desc: "Optional or verified photo portraits uploaded by homeowners or contractors to foster authenticity and community trust."
      }
    ],
    content: [
      "When you interact with SCREWW, we collect specific personal identifiers necessary to operate a secure, trusted construction network. Every data item collected corresponds to a genuine operational necessity."
    ]
  },
  {
    id: 3,
    title: "Contractor, Builder & Trade Information",
    category: "Data We Collect",
    highlight: "Specialized professional information collected to authenticate contractors and showcase their work.",
    items: [
      {
        label: "Trade & Occupational Specialization",
        desc: "E.g., Civil Contractor, Mason, Electrician, Carpenter, Plumber, Tiler, Painter, Interior Designer, Architectural Planner, or Material Supplier."
      },
      {
        label: "Business Credentials & Years of Experience",
        desc: "Years active in construction, team capacity, and optional business verification documents such as GSTIN certificates, trade registrations, or credentials."
      },
      {
        label: "Portfolio Showcase Media & Project Experience",
        desc: "Photographs of completed projects, square footage, project descriptions, completion duration, and milestone dates uploaded by contractors to document past site workmanship."
      }
    ],
    content: [
      "For contractors, builders, and suppliers, we collect specialized trade profile information to allow homeowners to evaluate craftsmanship, compare experience, and make well-informed hiring decisions."
    ]
  },
  {
    id: 4,
    title: "Project Briefs, Inquiries & Quote Data",
    category: "Data We Collect",
    highlight: "Information submitted to request quotes and manage construction scopes.",
    items: [
      {
        label: "Project Scope & Architectural Details",
        desc: "Property type, construction category (turnkey, renovation, interior, civil works), approximate square footage, site dimensions, and indicative budget range."
      },
      {
        label: "Quotes, Estimates & Milestone Schedules",
        desc: "Itemized material estimates, labor rates, payment milestones, and timeline proposals exchanged between clients and contractors."
      },
      {
        label: "Customer Reviews & Testimonials",
        desc: "Feedback, ratings, and site satisfaction reviews submitted by homeowners following project completion."
      }
    ],
    content: [
      "When homeowners post a project requirement or request quotes, the project scope details are shared only with relevant contractors to facilitate accurate estimation and proposals."
    ]
  },
  {
    id: 5,
    title: "Device, Security & Technical Data",
    category: "Data We Collect",
    highlight: "Automated technical logs collected solely for platform security, fraud prevention, and performance.",
    items: [
      {
        label: "Log Information",
        desc: "IP address, browser type, operating system, network connection status, and interaction timestamps."
      },
      {
        label: "Session Tokens & Local Storage",
        desc: "Cryptographic session tokens and client preferences (such as dark/light mode toggle and cached notifications) stored securely in your browser's local storage."
      }
    ],
    content: [
      "Whenever you visit screww.in or access our mobile app, our servers log technical diagnostic data. This data is utilized exclusively to guard against distributed denial-of-service (DDoS) attacks, detect bot scraping, prevent account takeover, and maintain platform uptime."
    ]
  },
  {
    id: 6,
    title: "Lawful Purpose of Data Collection",
    category: "How We Use Data",
    highlight: "We collect data strictly to deliver, secure, and improve construction networking services.",
    content: [
      "Under Section 4 and Section 6 of the DPDP Act, 2023, SCREWW processes personal data strictly for specified, legitimate purposes:",
      "1. Account Verification & Authentication: To confirm your email address with a one-time code, protect sign-in with passwords, Google sign-in and an automated bot check, and keep your session secure.",
      "2. Matchmaking & Quote Delivery: To enable homeowners to discover nearby licensed trades and allow contractors to submit tailored proposals.",
      "3. Direct Communication: To enable direct coordination between hiring clients and verified trade specialists with zero intermediary markups.",
      "4. Quality Assurance & Trust Scores: To compute platform trust scores, authenticate portfolio entries, and maintain verified reviews.",
      "5. Customer Support & Dispute Resolution: To address user inquiries, investigate technical issues, and resolve platform complaints.",
      "6. Legal Compliance & Fraud Prevention: To comply with Indian statutory requirements, enforce platform terms, and investigate suspicious activity."
    ]
  },
  {
    id: 7,
    title: "Strict User Data Isolation (No Cross-User Access)",
    category: "Data Isolation & Security",
    highlight: "A user can only access, view, and manage their own data — never other users' data.",
    content: [
      "SCREWW enforces strict architectural data isolation at both the application and database tiers:",
      "Database Row-Level Security (RLS): All PostgreSQL tables containing personal data (including notifications, support tickets, project requests, and private drafts) enforce strict Row-Level Security policies. Non-admin users are cryptographically prohibited from querying rows where the authenticated user ID (auth.uid()) does not match their own.",
      "Dedicated Endpoint Scoping: All network requests for user support inquiries, alerts, and drafts execute server-side parameterized queries filtered strictly to the caller's verified session.",
      "Zero Data Leaks: A user logged into SCREWW can never inspect, retrieve, or alter another user's personal communications, private contact logs, or support tickets."
    ]
  },
  {
    id: 8,
    title: "We Never Sell Personal Data",
    category: "How We Use Data",
    highlight: "SCREWW does not sell, rent, or trade your personal information to third-party advertisers.",
    content: [
      "We maintain a strict zero-monetization policy on personal data. We NEVER sell, monetize, rent, or trade your personal names, mobile numbers, email addresses, or project data to external telemarketing firms, data brokers, or advertisement networks.",
      "Your contact information is only shared when you explicitly initiate an inquiry, quote request, or profile contact with an independent contractor on the platform."
    ]
  },
  {
    id: 9,
    title: "Your DPDP Act Statutory Rights (Data Principal Rights)",
    category: "DPDP Rights & Erasure",
    highlight: "Comprehensive statutory rights under India's Digital Personal Data Protection Act, 2023.",
    items: [
      {
        label: "Right to Access Information (Section 11)",
        desc: "You have the right to obtain a summary of your personal data processed by SCREWW, the processing purposes, and identities of any data fiduciaries with whom it was shared."
      },
      {
        label: "Right to Correction & Updating (Section 12)",
        desc: "You can correct, modify, or update your personal identity, contact details, trade specialization, and profile description at any time directly through Settings (/settings)."
      },
      {
        label: "Right to Erasure / Permanent Deletion (Section 12)",
        desc: "You have the absolute right to have your personal data permanently erased from our systems when it is no longer required for the purpose for which it was collected."
      },
      {
        label: "Right of Grievance Redressal (Section 13)",
        desc: "You have the right to readily access grievance redressal mechanisms provided by SCREWW in respect of any act or omission regarding your personal data."
      },
      {
        label: "Right to Nominate (Section 14)",
        desc: "You have the right to nominate any other individual to exercise your data rights in the event of death or incapacity."
      }
    ],
    content: [
      "The DPDP Act, 2023 vests every Data Principal with enforceable legal rights. SCREWW provides built-in self-service tools and an accessible Grievance Officer to guarantee frictionless exercise of these rights."
    ]
  },
  {
    id: 10,
    title: "Right to Erasure: Permanent Account & Data Deletion",
    category: "DPDP Rights & Erasure",
    highlight: "Self-serve, permanent account deletion located directly in Settings under Account & Sign Out.",
    content: [
      "Under Section 12(3) of the DPDP Act, 2023, you have the right to request the complete erasure of your personal data.",
      "How to Delete Your Account on SCREWW:",
      "1. Dedicated Deletion Webpage: You can request immediate account & data deletion at any time by visiting https://screww.in/delete-account.",
      "2. In-App Navigation: Go to Settings (/settings), select 'Account & Sign Out', and click 'Delete Account & Erase Personal Data'.",
      "3. Direct Email Request: You can also email our Grievance Officer directly at info@screww.in with the subject 'Account Deletion Request'.",
      "What Happens Upon Deletion:",
      "• Your profile, full name, phone number, and email are permanently purged from auth and database stores.",
      "• All contractor/supplier public listings, portfolio showcase photos, and experience timelines are erased.",
      "• Project briefs, quote requests, notification logs, and support inquiries are deleted.",
      "• Your likes, comments, saved items, follows, supplier orders and push notification registrations are deleted, and your uploaded photos and documents are removed from storage.",
      "• All client-side cookies, authentication tokens, and cached records in your browser are completely cleared.",
      "• Encrypted backups made before the deletion are kept for at most 14 days and then deleted.",
      "• This action is final and irrecoverable, fulfilling your statutory Right to Erasure.",
      "Right to Access: on the same page (https://screww.in/delete-account) you can download a copy of all the data we hold about you, as a JSON file, at any time."
    ]
  },
  {
    id: 11,
    title: "Data Security, Encryption & Storage Standards",
    category: "Data Isolation & Security",
    highlight: "Enterprise-grade TLS 1.3 encryption, SOC-2 compliant hosting, and strict access controls.",
    content: [
      "We implement comprehensive organizational and technical security measures to safeguard your personal data from unauthorized access, accidental alteration, disclosure, or destruction:",
      "• In-Transit Encryption: All traffic between your browser/device and our servers is encrypted using Transport Layer Security (TLS 1.3 / HTTPS) with modern cipher suites.",
      "• At-Rest Encryption: Database records and media assets are stored on encrypted volumes utilizing AES-256 standard encryption.",
      "• Role-Based Access Controls (RBAC): Only authorized engineering personnel with audited credentials and multi-factor authentication can access infrastructure backends.",
      "• Automated Security Logging: Real-time monitoring detects rate-limit abuses, repeated failed sign-in attempts, and suspicious account behaviors."
    ]
  },
  {
    id: 12,
    title: "Third-Party Service Providers (Data Processors)",
    category: "How We Use Data",
    highlight: "We partner only with vetted cloud infrastructure and email delivery providers.",
    items: [
      {
        label: "Email Delivery (Brevo)",
        desc: "Delivers account emails such as sign-up confirmation codes, sign-in codes and password reset codes. Only your email address and the message are shared."
      },
      {
        label: "Bot Protection (Cloudflare Turnstile)",
        desc: "Checks that sign-in and sign-up requests come from a person, not an automated script. It does not use advertising cookies."
      },
      {
        label: "Google Sign-In (Google)",
        desc: "Only if you choose Sign in with Google: Google shares your name, email address and profile photo with us."
      },
      {
        label: "Push Notifications (Firebase Cloud Messaging, Google)",
        desc: "Android app only, if you allow notifications: a device token and the text of the notification (for example, a new lead) are sent to Google to deliver it to your phone."
      },
      {
        label: "Error Reports (our own database)",
        desc: "If the app crashes, the error message, the page path, the app version and your account ID are saved so we can fix it. Kept for 30 days. No third party receives them."
      },
      {
        label: "Database & Cloud Infrastructure (Supabase / AWS)",
        desc: "Provides managed PostgreSQL database hosting, authentication token verification, and secure object storage in SOC-2 Type II certified data centers."
      }
    ],
    content: [
      "We engage reputable third-party Data Processors strictly to execute operational tasks on our behalf under written contractual agreements ensuring equivalent DPDP Act protections."
    ]
  },
  {
    id: 13,
    title: "Cookies & Local Storage Policy",
    category: "Data We Collect",
    highlight: "We use essential cookies and local storage solely for functionality and security.",
    content: [
      "SCREWW uses essential browser cookies and LocalStorage items strictly for platform operations:",
      "• Authentication Sessions: Stores cryptographically signed JWT tokens to keep you logged in securely.",
      "• User Preferences: Remembers your selected theme (Dark Mode / Light Mode) and recent search filters.",
      "• We do NOT deploy invasive cross-site tracking cookies, third-party advertising cookies, or behavioral surveillance trackers."
    ]
  },
  {
    id: 14,
    title: "Children's Privacy Protection",
    category: "Legal & Grievance",
    highlight: "SCREWW is strictly intended for individuals aged 18 and older.",
    content: [
      "SCREWW does not knowingly collect personal data from individuals under the age of 18 years. Construction contracting and property agreements require adult legal capacity under the Indian Contract Act, 1872.",
      "If we discover that personal data of a minor has been collected without verifiable parental consent, we will immediately initiate permanent erasure of such data."
    ]
  },
  {
    id: 15,
    title: "Updates to this Privacy Policy",
    category: "Legal & Grievance",
    highlight: "Material revisions are communicated transparently with updated version timestamps.",
    content: [
      "We may update this Privacy Policy periodically to reflect evolving platform features, technological improvements, or statutory updates issued by the Data Protection Board of India.",
      "When revisions occur, we will update the 'Effective Date' at the top of this document. Continued usage of the SCREWW platform following notification constitutes your acknowledgment of the revised Privacy Policy."
    ]
  },
  {
    id: 16,
    title: "Grievance Officer & DPDP Redressal Contact",
    category: "Legal & Grievance",
    highlight: "Dedicated Grievance Redressal mechanism under Section 13 of the DPDP Act, 2023.",
    content: [
      "In compliance with Section 13 of the Digital Personal Data Protection Act, 2023, and Rule 5(9) of the IT Rules, 2011, SCREWW has designated an official Data Grievance Redressal Officer.",
      "If you have questions regarding this Privacy Policy, wish to exercise your Data Principal rights (Access, Correction, Erasure), or wish to register a data concern, please reach out directly:",
      "Designation: Data Protection & Grievance Redressal Officer",
      "Organization: SCREWW Technologies (screww.in)",
      "Official Contact Email: info@screww.in",
      "Website: https://screww.in",
      "Response Timeframe: In accordance with statutory guidelines, all verified data inquiries and erasure requests are acknowledged promptly and resolved within 30 days."
    ]
  }
];

export const PrivacyPolicy = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  const categories = [
    "All",
    "Data We Collect",
    "How We Use Data",
    "DPDP Rights & Erasure",
    "Data Isolation & Security",
    "Legal & Grievance",
  ];

  const handleBack = () => {
    if (window.history.length > 2) {
      navigate(-1);
    } else {
      navigate("/");
    }
  };

  const filteredSections = useMemo(() => {
    return policySections.filter((sec) => {
      const matchesCategory = selectedCategory === "All" || sec.category === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        sec.title.toLowerCase().includes(q) ||
        sec.content.some((c) => c.toLowerCase().includes(q)) ||
        (sec.highlight && sec.highlight.toLowerCase().includes(q)) ||
        sec.items?.some((item) => item.label.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q)) ||
        sec.id.toString() === q;
      return matchesCategory && matchesSearch;
    });
  }, [searchQuery, selectedCategory]);

  const scrollToSection = (id: number) => {
    const el = document.getElementById(`section-${id}`);
    if (el) {
      const yOffset = -90;
      const y = el.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior: "smooth" });
    }
  };

  return (
    <Layout>
      <div className="bg-[#f8f9fa] dark:bg-black min-h-screen text-[#1a1a1a] dark:text-white w-full transition-colors duration-200">
        {/* =========================================
            HERO HEADER (Charcoal / Pure Black in Dark Mode)
        ========================================= */}
        <section className="bg-gradient-to-br from-[#14171c] via-[#1a1d24] to-[#121417] dark:from-black dark:via-black dark:to-black text-white py-14 md:py-20 border-b border-gray-800">
          <div className="w-full max-w-[1500px] mx-auto px-6 sm:px-10 lg:px-14">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex items-center gap-2 text-xs font-semibold text-gray-300 hover:text-white transition-colors py-1.5 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 w-fit"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                <span>Return to Previous Page</span>
              </button>

              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-200 bg-[#2b2b2b] dark:bg-neutral-900 border border-gray-700 px-3.5 py-1 rounded-full shadow-xs">
                  <Shield className="h-3.5 w-3.5 text-primary" /> DPDP Act, 2023 Compliant
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => window.print()}
                  className="hidden sm:inline-flex items-center gap-1.5 text-xs border-gray-700 bg-transparent text-gray-200 hover:bg-gray-800 hover:text-white font-bold h-8 rounded-lg"
                >
                  <Printer className="h-3.5 w-3.5" /> Print
                </Button>
              </div>
            </div>

            <div className="max-w-4xl space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-primary">
                <Lock className="h-4 w-4" /> PRIVACY & DATA PROTECTION
              </div>
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-white tracking-tight leading-tight">
                SCREWW Privacy Policy
              </h1>
              <p className="text-gray-300 dark:text-gray-300 text-sm sm:text-base leading-relaxed max-w-3xl font-normal">
                Comprehensive statutory notice detailing the exact personal data we collect (Name, Contact Number, Email, Location, Business Credentials), how it is protected, our strict single-user data isolation, and your Right to Erasure under India&apos;s Digital Personal Data Protection Act, 2023.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-gray-400">
                <span className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-gray-500" /> Effective: November 2026
                </span>
                <span>•</span>
                <span className="flex items-center gap-1.5">
                  <Scale className="h-3.5 w-3.5 text-gray-500" /> Jurisdiction: Republic of India
                </span>
                <span>•</span>
                <span className="flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-gray-500" /> Zero 3rd-Party Data Selling
                </span>
              </div>
            </div>

            {/* Live Search Bar */}
            <div className="mt-8 max-w-2xl">
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-white/70" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search policy (e.g., contact number, name, delete account, cookies, erasure)..."
                  className="pl-10 pr-4 h-12 bg-[#22262f]/90 dark:bg-neutral-900 border border-white/20 focus-visible:border-white focus-visible:ring-1 focus-visible:ring-white text-white placeholder:text-gray-300 rounded-xl text-sm backdrop-blur-md"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-white/80 hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* =========================================
            CATEGORY PILLS (Sticky Filter Bar with Inset Margins)
        ========================================= */}
        <div className="sticky top-16 z-30 bg-white/95 dark:bg-black/95 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 shadow-xs py-2.5 sm:py-3">
          <div className="w-full max-w-[1500px] mx-auto px-4 sm:px-8 lg:px-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto py-1 px-1 sm:px-0 no-scrollbar scrollbar-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 ${
                    selectedCategory === cat
                      ? "bg-[#2b2b2b] dark:bg-white text-white dark:text-black shadow-xs"
                      : "text-gray-600 dark:text-gray-300 bg-gray-100/90 dark:bg-neutral-900 hover:text-black dark:hover:text-white hover:bg-gray-200 dark:hover:bg-neutral-800 border border-gray-200/60 dark:border-gray-800"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <span className="text-xs text-gray-500 dark:text-gray-400 font-medium whitespace-nowrap hidden md:inline shrink-0 pr-1">
              Showing {filteredSections.length} of {policySections.length} sections
            </span>
          </div>
        </div>

        {/* =========================================
            MAIN CONTENT AREA: 2-COLUMN LAYOUT
        ========================================= */}
        <div className="w-full max-w-[1500px] mx-auto px-4 sm:px-8 lg:px-14 py-8 sm:py-10 md:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            {/* Left Column: Quick Table of Contents (Sticky) */}
            <aside className="hidden lg:block lg:col-span-4 xl:col-span-3">
              <div className="sticky top-32 space-y-4 bg-white dark:bg-black border border-gray-200/90 dark:border-gray-800 rounded-2xl p-5 shadow-xs">
                <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
                  <h3 className="font-bold text-xs uppercase tracking-wider text-gray-900 dark:text-white flex items-center gap-2">
                    <Database className="h-4 w-4 text-primary" /> Table of Contents
                  </h3>
                  <span className="text-[11px] font-bold text-gray-400">16 Sections</span>
                </div>

                <div className="max-h-[65vh] overflow-y-auto space-y-1 pr-1 custom-scrollbar text-xs">
                  {policySections.map((sec) => (
                    <button
                      key={sec.id}
                      onClick={() => scrollToSection(sec.id)}
                      className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-gray-100 dark:hover:bg-neutral-900 text-gray-600 dark:text-gray-300 hover:text-black dark:hover:text-white transition-colors truncate font-medium flex items-center gap-2"
                    >
                      <span className="text-[10px] font-bold text-gray-400 w-5 shrink-0">
                        {sec.id.toString().padStart(2, "0")}
                      </span>
                      <span className="truncate">{sec.title}</span>
                    </button>
                  ))}
                </div>

                {/* Quick Help Card */}
                <div className="pt-3 border-t border-gray-100 dark:border-gray-800">
                  <div className="p-3 bg-gray-50 dark:bg-neutral-900 rounded-xl space-y-2 border border-gray-200/60 dark:border-gray-800">
                    <p className="text-[11px] font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                      <Trash2 className="h-3.5 w-3.5 text-red-600" /> Right to Erasure
                    </p>
                    <p className="text-[11px] text-gray-600 dark:text-gray-300 leading-relaxed">
                      You can delete your account &amp; erase all personal records anytime from{" "}
                      <a href="/settings?tab=account" className="font-bold text-primary underline">
                        Settings &gt; Account
                      </a>.
                    </p>
                  </div>
                </div>
              </div>
            </aside>

            {/* Right Column: Policy Clauses */}
            <main className="lg:col-span-8 xl:col-span-9 space-y-8">
              {filteredSections.length === 0 ? (
                <div className="text-center py-20 bg-white dark:bg-black rounded-2xl border border-gray-200 dark:border-gray-800 p-8">
                  <Search className="h-10 w-10 text-gray-400 mx-auto mb-3" />
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white">No matching policy clauses found</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-sm mx-auto">
                    Try searching with broader terms like &quot;contact number&quot;, &quot;name&quot;, &quot;delete account&quot;, or &quot;erasure&quot;.
                  </p>
                  <Button
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedCategory("All");
                    }}
                    variant="outline"
                    size="sm"
                    className="mt-4 text-xs font-bold"
                  >
                    Reset Filter
                  </Button>
                </div>
              ) : (
                filteredSections.map((sec) => (
                  <article
                    key={sec.id}
                    id={`section-${sec.id}`}
                    className="bg-white dark:bg-black border border-gray-200/90 dark:border-gray-800 rounded-2xl sm:rounded-3xl p-5 sm:p-7 md:p-8 shadow-xs transition-shadow hover:shadow-md space-y-4"
                  >
                    {/* Clause Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100 dark:border-gray-800">
                      <div className="flex items-center gap-2.5">
                        <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-[#2b2b2b] dark:bg-white text-white dark:text-black font-black text-xs shrink-0">
                          {sec.id}
                        </span>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                          {sec.category}
                        </span>
                      </div>
                      <span className="text-[11px] text-gray-400 font-medium">DPDP Act Section Ref</span>
                    </div>

                    {/* Clause Title */}
                    <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white tracking-tight leading-snug">
                      {sec.title}
                    </h2>

                    {/* Highlighting Card */}
                    {sec.highlight && (
                      <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-neutral-900 border border-gray-200/80 dark:border-gray-800 flex items-start gap-3">
                        <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                        <p className="text-xs font-semibold text-gray-800 dark:text-gray-200 leading-relaxed">
                          {sec.highlight}
                        </p>
                      </div>
                    )}

                    {/* Itemized Details List (If Section has specific data items like Name, Contact Number, etc.) */}
                    {sec.items && sec.items.length > 0 && (
                      <div className="space-y-3 pt-2">
                        {sec.items.map((item, idx) => (
                          <div
                            key={idx}
                            className="p-4 rounded-xl bg-gray-50/70 dark:bg-neutral-900/60 border border-gray-200/60 dark:border-gray-800 space-y-1"
                          >
                            <h4 className="text-xs sm:text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                              {item.label}
                            </h4>
                            <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed pl-3.5">
                              {item.desc}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Paragraph Content */}
                    <div className="space-y-3 pt-1 text-xs sm:text-sm text-gray-700 dark:text-gray-300 leading-relaxed font-normal">
                      {sec.content.map((p, idx) => (
                        <p key={idx}>{p}</p>
                      ))}
                    </div>
                  </article>
                ))
              )}

              {/* Bottom Support & Grievance Banner */}
              <div className="bg-gradient-to-r from-gray-900 to-black text-white rounded-2xl p-6 sm:p-8 space-y-4 border border-gray-800 mt-12">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold">Have Questions or Need Data Clarifications?</h3>
                    <p className="text-xs text-gray-300 max-w-xl">
                      Contact our designated Grievance Officer at <a href="mailto:info@screww.in" className="underline font-semibold text-white">info@screww.in</a> or submit a support inquiry through our dedicated support modal.
                    </p>
                  </div>
                  <Button
                    onClick={() => setIsSupportOpen(true)}
                    className="bg-white text-black hover:bg-gray-100 font-bold text-xs h-9 px-4 shrink-0"
                  >
                    Open Support Desk
                  </Button>
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>

      <SupportModal
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
        defaultCategory="Data Privacy & Policy"
      />
    </Layout>
  );
};

export default PrivacyPolicy;

