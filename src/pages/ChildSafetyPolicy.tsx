import { useNavigate, Link } from "react-router-dom";
import { 
  ShieldCheck, 
  ArrowLeft, 
  AlertTriangle, 
  CheckCircle2, 
  Mail, 
  ExternalLink,
  Lock,
  Flag,
  FileText,
  PhoneCall,
  Scale
} from "lucide-react";
import Layout from "@/components/Layout";

export const ChildSafetyPolicy = () => {
  const navigate = useNavigate();

  return (
    <Layout>
      <div className="min-h-screen bg-neutral-50/70 py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto space-y-6">
          {/* Top Bar */}
          <div className="flex items-center justify-between">
            <button
              onClick={() => navigate(-1)}
              className="inline-flex items-center text-sm font-semibold text-neutral-600 hover:text-neutral-900 transition-colors"
            >
              <ArrowLeft className="h-4 w-4 mr-1.5" /> Back
            </button>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                <ShieldCheck className="h-3.5 w-3.5 mr-1" /> POCSO Act & IT Rules Compliant
              </span>
              <span className="inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                Google Play Compliant
              </span>
            </div>
          </div>

          {/* Header Card */}
          <div className="bg-white rounded-2xl border border-neutral-200 p-6 sm:p-8 shadow-sm">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-red-50 text-red-600 rounded-xl border border-red-100 shrink-0">
                <Scale className="h-7 w-7" />
              </div>
              <div className="space-y-1">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                  Standards Against Child Sexual Abuse and Exploitation (CSAE)
                </h1>
                <p className="text-sm font-semibold text-primary">
                  Application: <strong>SCREWW</strong> (<code className="font-mono text-xs">in.screww.app</code>) • Developer: <strong>SCREWW INDIA PRIVATE LIMITED</strong>
                </p>
                <p className="text-xs text-neutral-500">Effective Date: November 2026 • Policy Version 1.0</p>
              </div>
            </div>
          </div>

          {/* Policy Overview & Zero Tolerance */}
          <div className="bg-white rounded-2xl border border-neutral-200 p-6 sm:p-8 shadow-sm space-y-4">
            <div className="flex items-center gap-2 text-red-600 font-bold text-base">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h2>1. Strict Zero-Tolerance Policy</h2>
            </div>
            <p className="text-sm text-neutral-700 leading-relaxed">
              <strong>SCREWW INDIA PRIVATE LIMITED</strong> maintains an uncompromising, zero-tolerance policy regarding <strong>Child Sexual Abuse and Exploitation (CSAE)</strong> and <strong>Child Sexual Abuse Material (CSAM)</strong> in any form.
            </p>
            <p className="text-sm text-neutral-700 leading-relaxed">
              SCREWW is a professional network designed solely for construction contractors, home builders, interior designers, and property owners. The creation, sharing, transmission, solicitation, promotion, or hosting of any content depicting, encouraging, or related to the sexual abuse or exploitation of minors is strictly prohibited and constitutes a criminal offense.
            </p>
          </div>

          {/* Legal Framework */}
          <div className="bg-white rounded-2xl border border-neutral-200 p-6 sm:p-8 shadow-sm space-y-4">
            <div className="flex items-center gap-2 text-neutral-900 font-bold text-base">
              <FileText className="h-5 w-5 text-primary shrink-0" />
              <h2>2. Legal & Regulatory Framework</h2>
            </div>
            <p className="text-sm text-neutral-700 leading-relaxed">
              These standards operate in strict accordance with applicable statutory child protection laws and global guidelines:
            </p>
            <ul className="text-xs sm:text-sm text-neutral-700 space-y-2 list-disc list-inside">
              <li><strong>The Protection of Children from Sexual Offences (POCSO) Act, 2012</strong> (India).</li>
              <li><strong>The Information Technology Act, 2000</strong> (Sections 67B and 79) and the <strong>IT Rules, 2021</strong> (Intermediary Guidelines and Digital Media Ethics Code).</li>
              <li><strong>The Digital Personal Data Protection (DPDP) Act, 2023</strong> (Section 9 – Obligations regarding personal data of children).</li>
              <li><strong>Google Play Developer Program Policies</strong> regarding Child Sexual Abuse Material (CSAM) and Child Exploitation.</li>
            </ul>
          </div>

          {/* Prevention & Moderation */}
          <div className="bg-white rounded-2xl border border-neutral-200 p-6 sm:p-8 shadow-sm space-y-4">
            <div className="flex items-center gap-2 text-neutral-900 font-bold text-base">
              <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0" />
              <h2>3. Prevention, Content Moderation & Detection</h2>
            </div>
            <p className="text-sm text-neutral-700 leading-relaxed">
              To prevent and eradicate any harmful material, SCREWW employs a multi-layered defense strategy across all user-generated content (including Feed posts, project briefs, comments, and profile uploads):
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200">
                <strong className="block text-neutral-900 mb-1">Pre-Upload Scanning & Type Restrictions</strong>
                <p className="text-neutral-600">Media uploads are restricted to standard architectural images and construction progress photos. Prohibited extensions and non-image payload executions are blocked.</p>
              </div>
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200">
                <strong className="block text-neutral-900 mb-1">Active Community Flagging</strong>
                <p className="text-neutral-600">Every post, comment, and profile provides an immediate report button enabling users to flag inappropriate or abusive content 24 hours a day.</p>
              </div>
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200">
                <strong className="block text-neutral-900 mb-1">Rapid Human Moderation</strong>
                <p className="text-neutral-600">Flagged content is routed immediately to our trust and safety review team for priority inspection and immediate enforcement.</p>
              </div>
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200">
                <strong className="block text-neutral-900 mb-1">Strict Age Gating</strong>
                <p className="text-neutral-600">SCREWW is exclusively intended for adults aged 18 and older. Minors are barred from creating commercial contractor or client accounts.</p>
              </div>
            </div>
          </div>

          {/* Enforcement Actions */}
          <div className="bg-white rounded-2xl border border-neutral-200 p-6 sm:p-8 shadow-sm space-y-4">
            <div className="flex items-center gap-2 text-neutral-900 font-bold text-base">
              <Lock className="h-5 w-5 text-red-600 shrink-0" />
              <h2>4. Immediate Enforcement Actions</h2>
            </div>
            <p className="text-sm text-neutral-700 leading-relaxed">
              Upon detecting or receiving a report of any violation involving CSAE:
            </p>
            <ol className="text-xs sm:text-sm text-neutral-700 space-y-2 list-decimal list-inside pl-1">
              <li><strong>Immediate Content Removal:</strong> The offending media or text is purged immediately from our live feed and CDN servers.</li>
              <li><strong>Permanent Account Termination:</strong> The associated user account is permanently terminated without notice or appeal.</li>
              <li><strong>Device & Identity Ban:</strong> The offender's verified phone number, email address, and IP address are permanently blacklisted from re-registering on the platform.</li>
              <li><strong>Evidence Preservation:</strong> System logs, timestamps, and upload metadata are securely archived solely for legal handover to law enforcement authorities.</li>
            </ol>
          </div>

          {/* Mandatory Law Enforcement Reporting */}
          <div className="bg-white rounded-2xl border border-neutral-200 p-6 sm:p-8 shadow-sm space-y-4">
            <div className="flex items-center gap-2 text-neutral-900 font-bold text-base">
              <PhoneCall className="h-5 w-5 text-blue-600 shrink-0" />
              <h2>5. Mandatory Reporting to Law Enforcement & NCMEC</h2>
            </div>
            <p className="text-sm text-neutral-700 leading-relaxed">
              SCREWW actively cooperates with law enforcement agencies and specialized global organizations to protect children and hold perpetrators accountable:
            </p>
            <ul className="text-xs sm:text-sm text-neutral-700 space-y-2 list-disc list-inside">
              <li><strong>National Cyber Crime Reporting Portal (India):</strong> All credible instances of child exploitation or illegal content are immediately reported to the Indian Cyber Crime Coordination Centre (I4C) at <a href="https://cybercrime.gov.in" target="_blank" rel="noopener noreferrer" className="underline font-semibold text-primary">cybercrime.gov.in</a> and local law enforcement authorities.</li>
              <li><strong>National Center for Missing & Exploited Children (NCMEC):</strong> Violations involving CSAM are reported directly to NCMEC's CyberTipline in accordance with international protocols.</li>
            </ul>
          </div>

          {/* How to Report Abuse */}
          <div className="bg-white rounded-2xl border border-neutral-200 p-6 sm:p-8 shadow-sm space-y-4">
            <div className="flex items-center gap-2 text-neutral-900 font-bold text-base">
              <Flag className="h-5 w-5 text-primary shrink-0" />
              <h2>6. How to Report CSAE Violations</h2>
            </div>
            <p className="text-sm text-neutral-700 leading-relaxed">
              We urge anyone who observes or suspects content that exploits or harms children to report it immediately through any of the following channels:
            </p>

            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200">
                <strong className="block text-sm text-neutral-900 mb-0.5">In-App Reporting:</strong>
                <p className="text-xs text-neutral-600">Tap the three dots (•••) on any post or comment in the SCREWW app and select <strong>Report Post</strong>.</p>
              </div>

              <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200">
                <strong className="block text-sm text-blue-950 mb-0.5">Dedicated Child Safety Reporting Email:</strong>
                <p className="text-xs text-blue-900 mb-2">
                  Send details (URL, screenshot, or user phone number) directly to our safety desk:
                </p>
                <div className="flex flex-wrap gap-3">
                  <a
                    href="mailto:safety@screww.in?subject=URGENT%20-%20CSAE%20Report"
                    className="inline-flex items-center text-xs font-bold text-blue-900 underline hover:text-blue-950"
                  >
                    <Mail className="h-3.5 w-3.5 mr-1" /> safety@screww.in
                  </a>
                  <a
                    href="mailto:info@screww.in?subject=URGENT%20-%20CSAE%20Report"
                    className="inline-flex items-center text-xs font-bold text-blue-900 underline hover:text-blue-950"
                  >
                    <Mail className="h-3.5 w-3.5 mr-1" /> info@screww.in
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Links */}
          <div className="flex items-center justify-center gap-6 text-xs text-neutral-500 pt-2 pb-6">
            <Link to="/privacy" className="hover:text-neutral-900 underline flex items-center gap-1">
              Privacy Policy <ExternalLink className="h-3 w-3" />
            </Link>
            <span>•</span>
            <Link to="/terms" className="hover:text-neutral-900 underline flex items-center gap-1">
              Terms of Service <ExternalLink className="h-3 w-3" />
            </Link>
            <span>•</span>
            <Link to="/account-deletion" className="hover:text-neutral-900 underline flex items-center gap-1">
              Account Deletion <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default ChildSafetyPolicy;

