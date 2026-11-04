import { useState, useMemo } from "react";
import Layout from "@/components/Layout";
import { useNavigate } from "react-router-dom";
import { 
  ArrowLeft, 
  Shield, 
  Search, 
  FileText, 
  Printer, 
  CheckCircle2, 
  AlertTriangle, 
  Scale, 
  Clock, 
  Building2, 
  ChevronRight,
  ExternalLink
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import SupportModal from "@/components/SupportModal";

interface TermSection {
  id: number;
  title: string;
  category: "Platform" | "Hiring & Permits" | "Payments & Safety" | "Disputes & Conduct" | "Legal & Governance";
  highlight?: string;
  content: string[];
}

const termsData: TermSection[] = [
  {
    id: 1,
    title: "About SCREWW",
    category: "Platform",
    highlight: "SCREWW is a technology platform and marketplace.",
    content: [
      "SCREWW is a digital platform that helps Users discover, compare, communicate with and potentially hire construction professionals.",
      "SCREWW may provide: Contractor profiles, portfolios, ratings and reviews, project listings, search and discovery tools, in-app communication, quotations, verification badges, digital agreements, payment-related services, and other construction-related services.",
      "SCREWW is a technology platform and marketplace facilitating direct connections between clients and independent construction specialists."
    ]
  },
  {
    id: 2,
    title: "SCREWW Is Not the Contractor",
    category: "Platform",
    highlight: "Contractors are independent service providers unless expressly stated otherwise.",
    content: [
      "SCREWW is not automatically: the builder, contractor, architect, engineer, labour provider, supplier, construction manager, or site supervisor for a project merely because the Contractor was discovered through SCREWW.",
      "Contractors listed on the platform operate as independent businesses and service providers. Unless specifically agreed under an official turnkey project management contract signed directly with SCREWW, contracts for civil works are between the User and the Contractor."
    ]
  },
  {
    id: 3,
    title: "User Eligibility",
    category: "Platform",
    content: [
      "You must provide accurate information when using SCREWW. You represent and warrant that: you have legal capacity to enter into binding agreements under applicable law; all information provided by you is truthful and accurate; you have authority to request the relevant construction or renovation work; and you will use SCREWW lawfully."
    ]
  },
  {
    id: 4,
    title: "Your Account & Security",
    category: "Platform",
    content: [
      "You are responsible for maintaining account security and keeping your login credentials confidential.",
      "You agree to provide accurate and current contact details, and promptly notify SCREWW customer support in the event of any suspected unauthorised access or account compromise."
    ]
  },
  {
    id: 5,
    title: "Project Information",
    category: "Hiring & Permits",
    content: [
      "You must provide accurate and reasonably complete information about your project when posting or requesting quotes.",
      "This may include property location, type of construction, renovation requirements, approximate square footage, drawings, architectural specifications, indicative budget, site access constraints, known site conditions, and desired timelines. You must not intentionally provide materially false or misleading project specifications."
    ]
  },
  {
    id: 6,
    title: "Property Authority",
    category: "Hiring & Permits",
    content: [
      "You represent that you have the lawful right and necessary authority to request and commission work at the subject property.",
      "Where applicable, you are solely responsible for obtaining requisite consents from co-owners, landlords, housing societies, residential welfare associations (RWAs), mortgage lenders, or municipal authorities. SCREWW does not automatically verify title deeds, property ownership, or landlord approvals."
    ]
  },
  {
    id: 7,
    title: "Permissions and Approvals",
    category: "Hiring & Permits",
    content: [
      "You are responsible for obtaining all statutory permissions and approvals that are your responsibility as property/project owner (including building plan sanctions, municipal permits, society NOCs, utility connection approvals, and neighbour notices).",
      "SCREWW does not guarantee that your project has obtained all required municipal clearances or complies with regional town-planning bylaws."
    ]
  },
  {
    id: 8,
    title: "Finding and Selecting a Contractor",
    category: "Hiring & Permits",
    content: [
      "SCREWW provides Contractor profiles, portfolios, reviews, ratings, and verification badges to assist in discovery.",
      "You are responsible for conducting appropriate due diligence before hiring, including interviewing candidates, reviewing previous project sites, verifying professional licences, inspecting insurance coverage, and agreeing upon detailed written specifications."
    ]
  },
  {
    id: 9,
    title: "Contractor Verification Status",
    category: "Hiring & Permits",
    highlight: "Verification indicates procedural auditing; it does not replace independent client due diligence.",
    content: [
      "A Contractor marked 'Verified', 'Trusted Pro', or similar has undergone SCREWW's procedural review process (such as identity audit, reference calls, or historical portfolio scrutiny).",
      "Verification confirms that the professional submitted verifiable background documentation; it does not constitute an absolute guarantee of workmanship, character, financial solvency, or project timeline adherence. Users should evaluate quotations and references independently."
    ]
  },
  {
    id: 10,
    title: "Quotations & Estimates",
    category: "Hiring & Permits",
    content: [
      "You should carefully review every quotation before accepting it.",
      "Ensure itemized transparency regarding scope of work, bill of quantities (BOQ), unit rates (per sq.ft or lump sum), material brands/grades, statutory taxes, exclusions, payment milestones, defect liability periods, and charges for unforeseen variations."
    ]
  },
  {
    id: 11,
    title: "Written Construction Agreement",
    category: "Hiring & Permits",
    content: [
      "Before substantial construction or civil work commences, you should enter into a formal written agreement with the Contractor.",
      "The agreement should detail scope, payment schedule, material specifications, engineering drawings, project milestones, completion timeline, safety precautions, defect rectification periods, and dispute resolution mechanisms."
    ]
  },
  {
    id: 12,
    title: "Payments & Financial Transactions",
    category: "Payments & Safety",
    content: [
      "You are responsible for making payments strictly according to the agreed milestone schedule with your Contractor.",
      "Always obtain official written receipts or digital invoices for milestone payments. Avoid large upfront cash payments before work begins, and inspect completed milestone deliverables prior to releasing staged disbursements."
    ]
  },
  {
    id: 13,
    title: "Construction Site Responsibility",
    category: "Payments & Safety",
    content: [
      "Active construction sites carry inherent hazards and physical risks.",
      "To the extent within your control, you are responsible for ensuring lawful and safe site access, disclosing known environmental or structural hazards to the workforce, and securing all personal belongings and valuables."
    ]
  },
  {
    id: 14,
    title: "Site Hazards & Disclosures",
    category: "Payments & Safety",
    content: [
      "You should proactively inform the Contractor of known site hazards prior to commencing civil operations.",
      "Known hazards include unstable neighbouring walls, live high-voltage wiring, concealed gas or water mains, hazardous materials (e.g. asbestos), and known subsoil or structural weaknesses."
    ]
  },
  {
    id: 15,
    title: "Accidents, Workplace Injury and Emergencies",
    category: "Payments & Safety",
    content: [
      "Construction activities involve heavy machinery, heights, and physical labor. The Contractor is responsible for site safety compliance, protective equipment (PPE), and workers' safety under their direct operational control.",
      "In the event of an accident or emergency, immediately contact medical emergency services and local civic authorities."
    ]
  },
  {
    id: 16,
    title: "SCREWW Not Responsible for Construction Site Losses",
    category: "Payments & Safety",
    highlight: "SCREWW does not own, operate, supervise, or physically direct job site activities.",
    content: [
      "SCREWW is a technology platform connecting independent parties. To the maximum extent permitted by applicable law, SCREWW shall not be liable for losses, claims, damages, expenses, injuries, or liabilities arising from on-site construction activities, contractor acts or omissions, accidents, defective workmanship, project delays, theft, or site negligence."
    ]
  },
  {
    id: 17,
    title: "Protection of Personal Property & Valuables",
    category: "Payments & Safety",
    content: [
      "You should remove, lock away, or adequately protect valuable personal belongings, jewelry, electronics, and cash before opening premises to construction crews.",
      "SCREWW is not responsible for property loss or damage caused by independent third-party workers or visitors on the job site."
    ]
  },
  {
    id: 18,
    title: "Changes to Project Scope (Variations)",
    category: "Payments & Safety",
    content: [
      "Material changes to a project — including alterations in layout, material upgrades, quantity variations, structural revisions, or timeline extensions — must always be agreed upon and documented in writing with revised cost estimates."
    ]
  },
  {
    id: 19,
    title: "Additional Work Approval",
    category: "Payments & Safety",
    content: [
      "Before authorizing substantial additional work not included in the original estimate, obtain a written Change Order specifying additional costs, materials, revised drawings, and impact on completion dates."
    ]
  },
  {
    id: 20,
    title: "Project Timelines & Delays",
    category: "Payments & Safety",
    content: [
      "Construction timelines can be affected by weather conditions (monsoons), material shortages, transport strikes, labor availability, municipal inspections, or unforeseen structural discoveries.",
      "Timeline issues should be addressed directly between the client and Contractor pursuant to their written contract."
    ]
  },
  {
    id: 21,
    title: "Defective or Incomplete Work",
    category: "Disputes & Conduct",
    content: [
      "If you discover defective, substandard, or incomplete workmanship, notify the Contractor in writing promptly.",
      "Document the issue thoroughly with high-resolution photos and videos, retain all project records, and afford the Contractor a reasonable contractual cure period to inspect and rectify defects."
    ]
  },
  {
    id: 22,
    title: "Contractor Disputes & Resolution",
    category: "Disputes & Conduct",
    content: [
      "Disputes regarding payments, workmanship quality, timeline deviations, material grades, or contract termination are legal matters between the client and the independent Contractor.",
      "While SCREWW may offer informal facilitation or review platform ratings, SCREWW is not an arbitration court, insurer, or judicial tribunal."
    ]
  },
  {
    id: 23,
    title: "Honest Reviews and Ratings",
    category: "Disputes & Conduct",
    content: [
      "Reviews and testimonials must reflect authentic, firsthand project experiences.",
      "You must not publish fabricated reviews, manipulate rating systems, solicit paid testimonials, or submit reviews for contractors with whom you had no genuine commercial engagement. SCREWW reserves the right to remove fraudulent reviews."
    ]
  },
  {
    id: 24,
    title: "User Conduct & Respectful Engagement",
    category: "Disputes & Conduct",
    content: [
      "All platform participants must interact lawfully, professionally, and respectfully. SCREWW strictly prohibits harassment, threats, abusive language, discriminatory remarks, or unlawful intimidation directed at contractors, workers, or SCREWW support staff."
    ]
  },
  {
    id: 25,
    title: "Prohibition of Fraudulent Projects",
    category: "Disputes & Conduct",
    content: [
      "Users must not post fictitious, deceptive, or speculative project listings intended to gather competitor intelligence, harvest contractor contact lists, or conduct fraudulent activities."
    ]
  },
  {
    id: 26,
    title: "Contractor Information & Privacy",
    category: "Disputes & Conduct",
    content: [
      "Contact information, proprietary drawings, and rate sheets obtained through SCREWW must be utilized solely for the legitimate evaluation and commissioning of construction services, and must not be resold, spammed, or scraped."
    ]
  },
  {
    id: 27,
    title: "Off-Platform Circumvention",
    category: "Disputes & Conduct",
    content: [
      "Users and contractors must not deliberately circumvent platform safeguards, transparent booking systems, or applicable platform service fees by restructuring contracts into undisclosed off-platform kickbacks."
    ]
  },
  {
    id: 28,
    title: "SCREWW Fees & Premium Services",
    category: "Disputes & Conduct",
    content: [
      "Browsing verified contractor profiles and posting basic project requirements is free for homeowners. Where SCREWW introduces optional value-added services (such as 3D visualization, escrow milestone management, or premium inspections), fees will be clearly disclosed prior to purchase."
    ]
  },
  {
    id: 29,
    title: "Prohibited Uses of the Platform",
    category: "Disputes & Conduct",
    content: [
      "You agree not to use the Platform for money laundering, copyright infringement, unauthorized vulnerability scanning, automated scraping, reverse engineering, spreading malware, or any activity in violation of Indian penal or cyber laws."
    ]
  },
  {
    id: 30,
    title: "User-Generated Content",
    category: "Legal & Governance",
    content: [
      "You retain ownership of photos, blueprints, site videos, and descriptions you upload to SCREWW. You warrant that you possess all intellectual property rights and permissions necessary to publish such media."
    ]
  },
  {
    id: 31,
    title: "Content Licence to SCREWW",
    category: "Legal & Governance",
    content: [
      "By uploading content to public feeds or project showcases, you grant SCREWW a worldwide, non-exclusive, royalty-free licence to host, display, adapt, and distribute such content for the technical operation, promotion, and enhancement of the Platform."
    ]
  },
  {
    id: 32,
    title: "SCREWW Intellectual Property",
    category: "Legal & Governance",
    content: [
      "The SCREWW name, trademarks, logos, algorithms, user interface, database architecture, design system, and underlying software are the exclusive intellectual property of SCREWW and protected under Indian and international copyright and trademark laws."
    ]
  },
  {
    id: 33,
    title: "Privacy & Data Protection (DPDP Act, 2023)",
    category: "Legal & Governance",
    highlight: "SCREWW strictly adheres to the Digital Personal Data Protection (DPDP) Act, 2023 of India.",
    content: [
      "1. Data Collection & Purpose: SCREWW collects only essential personal data (such as mobile number, name, email address, service location, and contractor portfolio details) for the specified lawful purpose of account authentication, contractor discovery, project quotes, and platform communication.",
      "2. Strict User Data Isolation: In accordance with data privacy principles, a registered user has access exclusively to their own account records, private inquiries, and notifications. Personal login credentials and private tickets are strictly shielded and never accessible by other users.",
      "3. User Rights under DPDP Act: As a Data Principal, you are entitled to statutory rights including the Right to Access a summary of your personal data, the Right to Correction & Updating of inaccurate information via Account Settings, and the Right to Erasure (Account Deletion).",
      "4. Permanent Account Deletion & Right to Erasure: Users may permanently delete their SCREWW account and erase all associated personal data at any time directly through Settings > Account > Delete My Account. Deletion takes immediate effect and permanently wipes all profile records, credentials, and preferences from our active databases.",
      "5. Grievance Redressal: If you have questions, concerns, or requests regarding the processing of your personal data, you may contact our dedicated Grievance Officer at info@screww.in.",
      "6. Dedicated Privacy Policy: For a complete itemized inventory of all personal information collected (including full name, contact mobile number, email, location, and contractor portfolio details), visit our dedicated Privacy Policy at /privacy."
    ]
  },
  {
    id: 34,
    title: "Third-Party Services & Integrations",
    category: "Legal & Governance",
    content: [
      "SCREWW may integrate with licensed third-party services for SMS OTP verification, payment gateway processing, mapping, and cloud hosting. These services may operate under separate provider terms."
    ]
  },
  {
    id: 35,
    title: "Platform Availability & Uptime",
    category: "Legal & Governance",
    content: [
      "While SCREWW strives for high service reliability, the Platform is provided on an 'as-is' and 'as-available' basis without warranties of uninterrupted, timely, or error-free continuous operation."
    ]
  },
  {
    id: 36,
    title: "No Construction Guarantee by Platform",
    category: "Legal & Governance",
    content: [
      "SCREWW makes no statutory warranty regarding the final physical structure, civil durability, structural safety, or aesthetic outcome of projects executed by independent contractors."
    ]
  },
  {
    id: 37,
    title: "User Indemnification",
    category: "Legal & Governance",
    content: [
      "You agree to defend, indemnify, and hold harmless SCREWW, its founders, directors, employees, and affiliates from all claims, damages, liabilities, and legal costs arising from your breach of these Terms, misrepresentation of property ownership, or violation of applicable laws."
    ]
  },
  {
    id: 38,
    title: "Limitation of Liability",
    category: "Legal & Governance",
    highlight: "Liability is strictly limited to the fullest extent permitted by Indian law.",
    content: [
      "To the maximum extent permitted by applicable law, in no event shall SCREWW be liable for any indirect, incidental, special, consequential, or punitive damages, or loss of profits, data, goodwill, or project investments arising from platform use or contractor engagement."
    ]
  },
  {
    id: 39,
    title: "Mandatory Statutory Consumer Rights",
    category: "Legal & Governance",
    content: [
      "Nothing in these Terms limits or excludes consumer rights that cannot legally be waived or modified under applicable Indian consumer protection legislation."
    ]
  },
  {
    id: 40,
    title: "Complaints & Grievance Redressal",
    category: "Legal & Governance",
    content: [
      "Users may report fraudulent listings, safety violations, identity theft, or misconduct to our Grievance Officer via info@screww.in for prompt investigation within statutory turnaround timelines."
    ]
  },
  {
    id: 41,
    title: "Account Suspension",
    category: "Legal & Governance",
    content: [
      "SCREWW reserves the right to temporarily suspend accounts reasonably suspected of fraudulent listings, abusive conduct, impersonation, or safety violations pending formal verification."
    ]
  },
  {
    id: 42,
    title: "Account Termination",
    category: "Legal & Governance",
    content: [
      "SCREWW may permanently terminate accounts for repeated or egregious breaches. Users may terminate their account and discontinue platform use at any time by contacting support."
    ]
  },
  {
    id: 43,
    title: "Electronic Acceptance & Validity",
    category: "Legal & Governance",
    content: [
      "Selecting 'I Agree', creating an account, posting a project, or continuing to use SCREWW constitutes valid, legally enforceable electronic signature and acceptance under the Information Technology Act, 2000."
    ]
  },
  {
    id: 44,
    title: "Amendments to These Terms",
    category: "Legal & Governance",
    content: [
      "SCREWW may periodically update these Terms to reflect legislative changes, platform evolution, or new service offerings. Notice of material modifications will be posted with updated effective dates."
    ]
  },
  {
    id: 45,
    title: "Governing Law & Jurisdiction",
    category: "Legal & Governance",
    highlight: "Governed by the laws of India with exclusive jurisdiction in Visakhapatnam, Andhra Pradesh.",
    content: [
      "These Terms & Conditions shall be governed by and construed in accordance with the laws of the Republic of India. Any disputes arising out of or in connection with these Terms shall be subject to the exclusive jurisdiction of the competent courts in Visakhapatnam, Andhra Pradesh, India."
    ]
  },
  {
    id: 46,
    title: "Force Majeure",
    category: "Legal & Governance",
    content: [
      "SCREWW shall not be liable for failure or delay in platform performance resulting from acts of God, pandemics, natural catastrophes, war, cyber attacks, civil unrest, utility grid failure, or government directives."
    ]
  },
  {
    id: 47,
    title: "Severability & Entire Agreement",
    category: "Legal & Governance",
    content: [
      "If any provision of these Terms is deemed unlawful or unenforceable by a competent court, that provision shall be severed without affecting the validity and enforceability of remaining provisions.",
      "These Terms represent the entire understanding between you and SCREWW regarding platform usage."
    ]
  }
];

const categories = [
  "All Sections",
  "Platform",
  "Hiring & Permits",
  "Payments & Safety",
  "Disputes & Conduct",
  "Legal & Governance"
] as const;

const Terms = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<typeof categories[number]>("All Sections");
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/");
    }
  };

  const filteredSections = useMemo(() => {
    return termsData.filter((sec) => {
      const matchesCategory =
        selectedCategory === "All Sections" || sec.category === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        sec.title.toLowerCase().includes(q) ||
        sec.content.some((c) => c.toLowerCase().includes(q)) ||
        (sec.highlight && sec.highlight.toLowerCase().includes(q)) ||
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
            FULL-WIDTH HERO HEADER (Charcoal Theme)
        ========================================= */}
        <section className="bg-gradient-to-br from-[#14171c] via-[#1a1d24] to-[#121417] text-white py-14 md:py-20 border-b border-gray-800">
          <div className="w-full max-w-[1500px] mx-auto px-4 sm:px-8 lg:px-14">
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
                <a
                  href="/privacy"
                  className="hidden sm:inline-flex items-center gap-1.5 text-xs text-white font-bold hover:text-primary transition-colors bg-white/5 border border-white/10 px-3 py-1.5 rounded-lg"
                >
                  Privacy Policy →
                </a>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-200 bg-[#2b2b2b] border border-gray-700 px-3.5 py-1 rounded-full shadow-xs">
                  <Shield className="h-3.5 w-3.5 text-gray-400" /> Legal & Compliance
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
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-white tracking-tight leading-tight">
                SCREWW Terms & Conditions
              </h1>
              <p className="text-gray-300 text-sm sm:text-base leading-relaxed max-w-3xl font-normal">
                Official User, Homeowner & Construction Professional Agreement governing access and usage of the SCREWW Platform, services, contractor discovery, project listings, and digital features.
              </p>
            </div>

            {/* Live Search Bar in Hero */}
            <div className="mt-8 max-w-2xl">
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-white/70" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search across all 47 clauses (e.g. payment, dispute, liability, verification)..."
                  className="pl-10 pr-4 h-12 bg-[#22262f]/90 border border-white focus-visible:border-white focus-visible:ring-1 focus-visible:ring-white text-white placeholder:text-gray-300 rounded-xl text-sm backdrop-blur-md"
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
            CATEGORY PILLS (Quick Filtering with Inset Margins)
        ========================================= */}
        <div className="sticky top-16 z-30 bg-white/95 dark:bg-black/95 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 shadow-xs py-2.5 sm:py-3">
          <div className="w-full max-w-[1500px] mx-auto px-4 sm:px-8 lg:px-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto py-1 px-1 sm:px-0 no-scrollbar scrollbar-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`text-xs font-bold px-3.5 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    selectedCategory === cat
                      ? "bg-[#2b2b2b] dark:bg-white text-white dark:text-black shadow-xs"
                      : "bg-gray-100/90 dark:bg-neutral-900 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-neutral-800 hover:text-black dark:hover:text-white border border-gray-200/60 dark:border-gray-800"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="text-xs text-gray-500 dark:text-gray-400 font-semibold shrink-0 hidden md:block pr-1">
              Showing {filteredSections.length} of {termsData.length} clauses
            </div>
          </div>
        </div>

        {/* =========================================
            FULL-SCREEN 2-COLUMN OPEN CONTENT
        ========================================= */}
        <main className="w-full max-w-[1500px] mx-auto px-4 sm:px-8 lg:px-14 py-8 sm:py-10 md:py-14">
          <div className="flex gap-10 xl:gap-14 items-start">
            {/* Left Sidebar: Sticky Table of Contents */}
            <aside className="w-72 xl:w-80 shrink-0 sticky top-36 max-h-[calc(100vh-10rem)] overflow-y-auto pr-3 hidden lg:block text-xs scrollbar-thin">
              <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <span className="font-extrabold uppercase tracking-wider text-[#1a1a1a] flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-[#2b2b2b]" /> Table of Contents
                  </span>
                  <span className="text-[11px] font-bold text-gray-400">47 Clauses</span>
                </div>

                <nav className="space-y-1">
                  {termsData.map((sec) => (
                    <button
                      key={sec.id}
                      onClick={() => scrollToSection(sec.id)}
                      className="w-full text-left py-1.5 px-2.5 rounded-lg hover:bg-gray-100 transition-colors flex items-center justify-between text-gray-700 hover:text-black font-medium group cursor-pointer"
                    >
                      <span className="truncate pr-2">
                        <strong className="text-gray-400 font-bold mr-1.5">{sec.id < 10 ? `0${sec.id}` : sec.id}.</strong>
                        {sec.title}
                      </span>
                      <ChevronRight className="h-3 w-3 text-gray-300 group-hover:text-gray-700 group-hover:translate-x-0.5 transition-transform shrink-0" />
                    </button>
                  ))}
                </nav>

                <div className="pt-3 border-t border-gray-100">
                  <button
                    onClick={() => setIsSupportOpen(true)}
                    className="w-full text-center py-2 px-3 rounded-xl bg-gray-100 hover:bg-gray-200 border border-gray-300/80 text-gray-800 font-bold text-xs transition-colors cursor-pointer"
                  >
                    Have a legal question? Contact us
                  </button>
                </div>
              </div>
            </aside>

            {/* Right Main Column: Spacious, Open Full-Screen Cards */}
            <div className="flex-1 min-w-0 space-y-6">
              {filteredSections.length === 0 ? (
                <div className="bg-white rounded-3xl p-12 text-center border border-gray-200 shadow-xs space-y-4">
                  <div className="h-12 w-12 rounded-2xl bg-gray-100 text-[#2b2b2b] flex items-center justify-center mx-auto">
                    <Search className="h-6 w-6" />
                  </div>
                  <h3 className="font-bold text-lg text-[#1a1a1a]">
                    No matching clauses found
                  </h3>
                  <p className="text-xs text-gray-500 max-w-sm mx-auto">
                    No terms matched "{searchQuery}". Try searching for terms like "payment", "liability", "dispute", or clear your filter.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedCategory("All Sections");
                    }}
                    className="font-bold text-xs rounded-xl border-gray-300 text-[#2b2b2b] hover:bg-gray-100"
                  >
                    Reset Search & Filters
                  </Button>
                </div>
              ) : (
                filteredSections.map((sec) => (
                  <article
                    key={sec.id}
                    id={`section-${sec.id}`}
                    className="bg-white dark:bg-black rounded-2xl sm:rounded-3xl p-5 sm:p-7 md:p-10 border border-gray-200/90 dark:border-gray-800 shadow-xs transition-shadow hover:shadow-sm"
                  >
                    {/* Header bar of the section */}
                    <div className="flex items-center justify-between gap-4 mb-4 pb-3 border-b border-gray-100 dark:border-gray-800">
                      <div className="flex items-center gap-2.5">
                        <span className="font-bold text-xs px-2.5 py-1 rounded-md bg-[#2b2b2b] dark:bg-white text-white dark:text-black">
                          Clause {sec.id < 10 ? `0${sec.id}` : sec.id}
                        </span>
                        <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          {sec.category}
                        </span>
                      </div>
                      <button
                        onClick={() => scrollToSection(sec.id)}
                        className="text-[11px] font-semibold text-gray-400 hover:text-black dark:hover:text-white transition-colors hidden sm:block"
                      >
                        #section-{sec.id}
                      </button>
                    </div>

                    {/* Section Title */}
                    <h2 className="text-xl sm:text-2xl font-bold text-[#1a1a1a] dark:text-white tracking-tight mb-4">
                      {sec.id}. {sec.title}
                    </h2>

                    {/* Prominent Callout Highlight if available */}
                    {sec.highlight && (
                      <div className="mb-4 p-4 rounded-xl bg-gray-100 dark:bg-neutral-900 border-l-4 border-[#2b2b2b] dark:border-white text-[#1a1a1a] dark:text-white text-xs sm:text-sm font-semibold leading-relaxed">
                        {sec.highlight}
                      </div>
                    )}

                    {/* Paragraph Content with generous open typography */}
                    <div className="space-y-3.5 text-gray-700 dark:text-gray-300 text-sm sm:text-[15px] leading-relaxed font-normal">
                      {sec.content.map((p, idx) => (
                        <p key={idx}>{p}</p>
                      ))}
                    </div>
                  </article>
                ))
              )}

              {/* Bottom Acceptance & Confirmation Bar - Charcoal theme */}
              <div className="bg-white rounded-3xl p-8 border border-gray-200 shadow-sm mt-12 flex flex-col sm:flex-row items-center justify-between gap-6">
                <div className="space-y-1 text-center sm:text-left">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-700 bg-gray-100 border border-gray-300/80 px-2.5 py-0.5 rounded-full">
                    <CheckCircle2 className="h-3.5 w-3.5 text-gray-700" /> Legally Enforceable Document
                  </div>
                  <h4 className="font-bold text-[#1a1a1a] text-base">
                    Questions Regarding Platform Policies?
                  </h4>
                  <p className="text-xs text-gray-500">
                    Our compliance and customer legal team is available to clarify any contractual inquiries.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto shrink-0">
                  <Button
                    type="button"
                    onClick={() => setIsSupportOpen(true)}
                    className="w-full sm:w-auto bg-[#2b2b2b] hover:bg-[#1a1a1a] text-white font-bold h-11 px-5 rounded-xl text-xs shadow-xs justify-center text-center whitespace-nowrap"
                  >
                    Contact Support
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleBack}
                    className="w-full sm:w-auto border-gray-300 text-gray-800 hover:bg-gray-100 font-bold h-11 px-5 rounded-xl text-xs justify-center text-center whitespace-nowrap inline-flex items-center gap-2"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                    <span>Return to Previous Page</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </main>

        <SupportModal
          isOpen={isSupportOpen}
          onClose={() => setIsSupportOpen(false)}
          defaultCategory="General Inquiry"
        />
      </div>
    </Layout>
  );
};

export default Terms;
