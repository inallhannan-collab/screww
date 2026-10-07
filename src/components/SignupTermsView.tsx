import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ArrowLeft, ArrowRight, Shield, FileText, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import type { UserRole } from "@/hooks/useAuth";

interface SignupTermsViewProps {
  onAccept?: () => void;
  onBack?: () => void;
  isLoading?: boolean;
  selectedRole?: UserRole | null;
  standalone?: boolean;
}

export const SignupTermsView: React.FC<SignupTermsViewProps> = ({
  onAccept,
  onBack,
  isLoading = false,
  selectedRole = null,
  standalone = false,
}) => {
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [agreedIndependent, setAgreedIndependent] = useState(false);
  const [agreedNoSupervision, setAgreedNoSupervision] = useState(false);
  const [agreedRisks, setAgreedRisks] = useState(false);

  const allChecked = agreedTerms && agreedIndependent && agreedNoSupervision && agreedRisks;

  const handleToggleSelectAll = () => {
    const nextVal = !allChecked;
    setAgreedTerms(nextVal);
    setAgreedIndependent(nextVal);
    setAgreedNoSupervision(nextVal);
    setAgreedRisks(nextVal);
  };

  const handleContinueClick = () => {
    if (!allChecked) {
      toast.error("Please agree to all 4 declarations below before continuing.");
      return;
    }
    if (onAccept) {
      onAccept();
    }
  };

  return (
    <div className="space-y-5">
      {/* Back button & Title */}
      <div>
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground mb-3 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to details
        </button>

        <div className="flex items-center gap-2 mb-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-primary flex items-center gap-1">
            <Shield className="h-3.5 w-3.5 text-primary" /> Legal Agreement
          </span>
          <span className="text-gray-300">•</span>
          <span className="text-[11px] text-muted-foreground font-medium">Mandatory Review</span>
        </div>

        <h2 className="font-display text-2xl font-black text-gray-900 tracking-tight">
          SCREWW Terms & Conditions
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Please review the User & Homeowner Terms & Conditions before proceeding with account verification.
        </p>
      </div>

      {/* Scrollable Terms Content */}
      <div className="relative border border-gray-200 rounded-2xl bg-white shadow-2xs overflow-hidden">
        <div className="bg-slate-50 border-b border-gray-200/80 px-4 py-2.5 flex items-center justify-between text-xs">
          <span className="font-bold text-gray-700 flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-primary" /> SCREWW USER / HOMEOWNER TERMS & CONDITIONS
          </span>
          <span className="text-[10px] text-muted-foreground font-semibold">Scroll to read all 48 sections</span>
        </div>

        <div className="h-[360px] sm:h-[400px] overflow-y-auto p-4 sm:p-5 text-xs text-gray-700 space-y-4 leading-relaxed font-normal">
          <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 text-xs text-gray-800 space-y-1">
            <p className="font-bold text-gray-900">Welcome to SCREWW.</p>
            <p className="text-muted-foreground">
              These User Terms & Conditions ("<strong>User Terms</strong>") govern your use of SCREWW as a homeowner, property owner, project owner, customer or person seeking construction-related services.
            </p>
            <p className="text-muted-foreground">
              By creating an account, submitting a project, contacting a Contractor, requesting a quotation, hiring a Contractor, using SCREWW's services, or clicking <strong>"I Agree"</strong>, you agree to these User Terms.
            </p>
            <p className="text-red-600 font-semibold">
              If you do not agree, you must not use SCREWW.
            </p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">1. About SCREWW</h3>
            <p>
              SCREWW is a digital platform that helps Users discover, compare, communicate with and potentially hire construction professionals.
            </p>
            <p>SCREWW may provide: Contractor profiles; portfolios; ratings and reviews; project listings; search and discovery; communication; quotations; verification features; digital agreements; payment-related services; and other construction-related services.</p>
            <p className="font-semibold text-gray-800">SCREWW is a technology platform and marketplace.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">2. SCREWW Is Not the Contractor</h3>
            <p>
              SCREWW is not automatically: the builder; contractor; architect; engineer; labour provider; supplier; construction manager; or site supervisor for a project merely because the Contractor was discovered through SCREWW.
            </p>
            <p className="font-semibold text-gray-800">Contractors are independent service providers unless expressly stated otherwise.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">3. User Eligibility</h3>
            <p>You must provide accurate information when using SCREWW. You represent that: you have legal capacity to use the Platform; the information provided by you is accurate; you have authority to request the relevant work; and you will use SCREWW lawfully.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">4. Your Account</h3>
            <p>You are responsible for: maintaining account security; keeping login information confidential; providing accurate information; and notifying SCREWW of suspected unauthorised access.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">5. Project Information</h3>
            <p>You must provide accurate and reasonably complete information about your project. This may include property location, type of construction, renovation requirements, approximate area, drawings, specifications, budget, required services, site access, known site conditions, and desired timeline. You must not intentionally provide materially false information.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">6. Property Authority</h3>
            <p>You represent that you have the necessary authority to request work at the property. Where applicable, you are responsible for obtaining consent from co-owners, landlords, housing societies, associations, lenders, or government authorities. SCREWW does not automatically verify property ownership or authority.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">7. Permissions and Approvals</h3>
            <p>You are responsible for obtaining permissions and approvals that are your responsibility as property/project owner (building permissions, municipal approvals, society approvals, utility permissions, neighbour permissions). SCREWW does not guarantee that your project has obtained all required permissions.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">8. Finding a Contractor</h3>
            <p>SCREWW may provide Contractor profiles, portfolios, reviews, ratings and verification information. You are responsible for conducting appropriate due diligence before hiring (experience, qualifications, references, licences, insurance, scope, payment terms, and written agreement).</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">9. Contractor Verification</h3>
            <p>A Contractor marked "Verified", "Trusted", "Checked" or similar is not guaranteed by SCREWW. Verification only indicates that SCREWW completed the specific verification process associated with that status. SCREWW does not guarantee workmanship, honesty, competence, safety, project completion, project cost, or material quality.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">10. Quotations</h3>
            <p>You should carefully review every quotation before accepting it (scope, price, labour, materials, taxes, exclusions, payment schedule, timeline, warranty, and additional-work charges).</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">11. Written Construction Agreement</h3>
            <p>Before substantial construction work begins, you should enter into a written agreement with the Contractor detailing scope, price, payment schedule, materials, specifications, timeline, safety, defects, and dispute resolution.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">12. Payments</h3>
            <p>You are responsible for making payments according to your agreement with the Contractor. Maintain payment records, request invoices, verify payment details, and follow agreed payment schedules.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">13. Construction Site Responsibility</h3>
            <p>Construction sites involve inherent risks. To the extent within your control, you are responsible for lawful site access, information concerning known hazards, timely approvals, and safeguarding personal valuables.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">14. Site Hazards</h3>
            <p>You should inform the Contractor of known material hazards (unstable structures, exposed electrical wiring, gas lines, water lines, hazardous materials, structural weaknesses).</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">15. Accidents, Injury and Death</h3>
            <p>Construction activities involve serious risks. The Contractor is responsible for construction activities under their control. In an emergency, contact emergency services and authorities immediately.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">16. SCREWW Not Responsible for Construction Site Losses</h3>
            <p>SCREWW does not own, operate, supervise or control construction sites. To the maximum extent permitted by applicable law, SCREWW shall not be responsible for losses, claims, damages, expenses, injuries or liabilities arising from construction activities, contractor acts or omissions, accidents, defective workmanship, incomplete work, delays, theft, or negligence.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">17. Property and Valuables</h3>
            <p>You should remove or protect valuable personal belongings before construction begins. SCREWW is not responsible for loss or damage caused by independent Contractors or third parties.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">18. Changes to Project Scope</h3>
            <p>Material changes to the project (price, materials, specifications, quantities, timeline, or scope) must be documented in writing.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">19. Additional Work</h3>
            <p>Before approving substantial additional work, obtain written confirmation of additional cost, materials, revised scope, and timeline.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">20. Delays</h3>
            <p>Construction timelines may be affected by weather, material availability, labour, or unforeseen conditions. Address timelines directly with the Contractor.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">21. Defective or Incomplete Work</h3>
            <p>If work is defective or incomplete, notify the Contractor, document the issue with photos/videos, retain agreements and records, and allow reasonable opportunity to respond.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">22. Contractor Disputes</h3>
            <p>Disputes concerning payment, workmanship, defects, delays, materials, or termination are primarily disputes between the User and Contractor.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">23. Reviews and Ratings</h3>
            <p>Reviews must reflect genuine experiences. You must not fabricate reviews, manipulate ratings, or submit reviews for services not received.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">24. User Conduct</h3>
            <p>You must treat Contractors and Workers lawfully and respectfully without threats, harassment, discrimination, or abuse.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">25. Fraudulent Projects</h3>
            <p>You must not create fake projects to deceive contractors, harvest confidential data, or conduct unlawful activities.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">26. Contractor Information</h3>
            <p>Information about Contractors received through SCREWW must not be sold, spammed, published privately, or unlawfully misused.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">27. Off-Platform Transactions</h3>
            <p>You must not deliberately circumvent applicable SCREWW lead or commercial fees by concealing or restructuring transactions.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">28. SCREWW Fees</h3>
            <p>SCREWW may charge Users for premium project-management or value-added services. All charges are disclosed prior to purchase.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">29. Prohibited Use</h3>
            <p>You must not use SCREWW for fraud, unlawful activity, harassment, identity theft, unauthorized access, or malicious activity.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">30. User Content</h3>
            <p>You may upload photographs, project descriptions, reviews, drawings, and documents for which you own or hold required rights.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">31. Content Licence</h3>
            <p>You grant SCREWW a non-exclusive, worldwide, royalty-free licence to host, display, and use uploaded content to operate and improve the Platform.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">32. Intellectual Property</h3>
            <p>SCREWW owns or licenses rights in its software, brand, designs, databases, and proprietary materials.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">33. Privacy</h3>
            <p>Personal information is processed in accordance with the SCREWW Privacy Policy and applicable data protection law.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">34. Third-Party Services</h3>
            <p>SCREWW utilizes trusted third-party providers (payments, messaging, maps, cloud hosting) which may be subject to separate terms.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">35. Platform Availability</h3>
            <p>SCREWW may modify, suspend, or update features and does not guarantee uninterrupted or error-free continuous operation.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">36. No Construction Guarantee</h3>
            <p>SCREWW does not guarantee Contractor performance, workmanship quality, project completion, cost, materials, or timelines.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">37. User Indemnification</h3>
            <p>You agree to indemnify and hold harmless SCREWW and its representatives against claims and liabilities arising from unlawful conduct, fraud, or breach of these Terms.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">38. Limitation of SCREWW Liability</h3>
            <p>To the maximum extent permitted by law, SCREWW is not liable for indirect or consequential damages resulting from dealings with independent contractors.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">39. Mandatory Legal Rights</h3>
            <p>Nothing in these Terms excludes consumer rights that cannot legally be limited under applicable law.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">40. Complaints</h3>
            <p>You may report fraudulent profiles, fake portfolios, safety concerns, or misconduct to SCREWW support for prompt investigation.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">41. Account Suspension</h3>
            <p>SCREWW may suspend accounts involved in fraud, false information, safety risks, or material violations of these Terms.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">42. Account Termination</h3>
            <p>SCREWW may terminate accounts for repeated violations. Users may stop using the Platform at any time.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">43. Electronic Acceptance</h3>
            <p>Selecting "I Agree", "Register", "Accept", or "Continue" constitutes binding electronic acceptance to the extent permitted by law.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">44. Changes to These Terms</h3>
            <p>SCREWW may update Terms periodically. Continued use after the effective update date constitutes acceptance.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">45. Governing Law</h3>
            <p>These Terms are governed by the laws of India, subject to the jurisdiction of competent courts in Visakhapatnam, Andhra Pradesh, India.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">46. Force Majeure</h3>
            <p>SCREWW is not responsible for failures or delays caused by natural disasters, telecommunications outages, or events beyond reasonable control.</p>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold text-gray-900 text-sm">47. Severability</h3>
            <p>If any provision is held unenforceable, remaining provisions remain in full force and effect.</p>
          </div>
        </div>
      </div>

      {/* USER ACCEPTANCE SECTION */}
      <div className="rounded-2xl border border-gray-200 bg-slate-50/70 p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between border-b pb-2.5">
          <h4 className="text-xs font-black uppercase tracking-wider text-gray-900">
            User Acceptance Declarations
          </h4>
          <button
            type="button"
            onClick={handleToggleSelectAll}
            className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
          >
            {allChecked ? "Deselect All" : "Select All 4"}
          </button>
        </div>

        <div className="space-y-3">
          {/* Declaration 1 */}
          <label className="flex items-start gap-3 cursor-pointer group">
            <Checkbox
              checked={agreedTerms}
              onCheckedChange={(val) => setAgreedTerms(Boolean(val))}
              className="mt-0.5"
            />
            <span className="text-xs text-gray-700 group-hover:text-gray-900 leading-snug">
              I have read and agree to the <strong>SCREWW User Terms & Conditions</strong>.
            </span>
          </label>

          {/* Declaration 2 */}
          <label className="flex items-start gap-3 cursor-pointer group">
            <Checkbox
              checked={agreedIndependent}
              onCheckedChange={(val) => setAgreedIndependent(Boolean(val))}
              className="mt-0.5"
            />
            <span className="text-xs text-gray-700 group-hover:text-gray-900 leading-snug">
              I understand that Contractors listed on SCREWW are <strong>independent professionals</strong> unless expressly stated otherwise.
            </span>
          </label>

          {/* Declaration 3 */}
          <label className="flex items-start gap-3 cursor-pointer group">
            <Checkbox
              checked={agreedNoSupervision}
              onCheckedChange={(val) => setAgreedNoSupervision(Boolean(val))}
              className="mt-0.5"
            />
            <span className="text-xs text-gray-700 group-hover:text-gray-900 leading-snug">
              I understand that SCREWW does not supervise or control construction sites or construction work.
            </span>
          </label>

          {/* Declaration 4 */}
          <label className="flex items-start gap-3 cursor-pointer group">
            <Checkbox
              checked={agreedRisks}
              onCheckedChange={(val) => setAgreedRisks(Boolean(val))}
              className="mt-0.5"
            />
            <span className="text-xs text-gray-700 group-hover:text-gray-900 leading-snug">
              I understand that construction activities involve risks and that I should enter into an appropriate <strong>written agreement</strong> with the Contractor.
            </span>
          </label>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
        {onBack && (
          <Button
            type="button"
            variant="outline"
            onClick={onBack}
            disabled={isLoading}
            className="w-full sm:w-auto h-11 px-5 rounded-xl font-bold text-xs"
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back
          </Button>
        )}

        <Button
          type="button"
          onClick={handleContinueClick}
          disabled={isLoading || !allChecked}
          className="w-full sm:flex-1 h-11 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-black text-xs shadow-md disabled:opacity-50 transition-all flex items-center justify-center gap-2"
        >
          {isLoading ? (
            "Sending verification code..."
          ) : (
            <>
              [I AGREE & CONTINUE] <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>
      </div>
    </div>
  );
};

export default SignupTermsView;
