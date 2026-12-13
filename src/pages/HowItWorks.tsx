import { useState } from "react";
import { Link } from "react-router-dom";
import Layout from "@/components/Layout";

const HowItWorks = () => {
  const [activeTab, setActiveTab] = useState<"homeowner" | "contractor">("homeowner");
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const toggleFaq = (index: number) => {
    setOpenFaq((prev) => (prev === index ? null : index));
  };

  const homeownerSteps = [
    {
      step: "1",
      title: "Search local contractors and tradesmen",
      description:
        "Look for civil contractors, plumbers, electricians, painters, or interior designers working in your city. Check their past work pictures, customer reviews, and basic rates like cost per square foot or per metre.",
    },
    {
      step: "2",
      title: "Call them directly or post your job",
      description:
        "You can pick up your phone and call or WhatsApp any contractor directly. If you want multiple people to contact you, post your project details on our job board and let local contractors respond.",
    },
    {
      step: "3",
      title: "Meet on site and agree on the quote",
      description:
        "Have the contractor visit your site to understand the work. Discuss material choices, timelines, and payment stages so everything is clear in writing before the work begins.",
    },
    {
      step: "4",
      title: "Get the work done and pay in stages",
      description:
        "Pay the contractor directly as agreed site milestones finish. When your project is completed, leave an honest review to help other people in your city hire the right person.",
    },
  ];

  const contractorSteps = [
    {
      step: "1",
      title: "Create your free trade profile",
      description:
        "Sign up with your mobile number. Select the work you do (civil work, interior, electrical, plumbing, painting, etc.), the areas you take jobs in, and your standard rate per sq ft or metre.",
    },
    {
      step: "2",
      title: "Add pictures of your completed sites",
      description:
        "Upload clear photos of actual sites you have finished. Homeowners want to see real work before calling you for an inspection.",
    },
    {
      step: "3",
      title: "Get direct calls from clients",
      description:
        "Homeowners in your area can find your number and call or WhatsApp you directly. You can also view posted customer requirements and reach out to them directly.",
    },
    {
      step: "4",
      title: "Work directly with no middleman commission",
      description:
        "You deal with the client directly and agree on your own payment terms. SCREWW does not take any cut from your hard-earned work.",
    },
  ];

  const faqs = [
    {
      question: "Is it free for homeowners to use SCREWW?",
      answer:
        "Yes, it is completely free. You can search contractor profiles, view their rates, contact them directly, and post your project without paying any platform charges.",
    },
    {
      question: "Why do contractors show rates per sq ft or per metre?",
      answer:
        "In construction, lump sum quotes often cause disagreements later. We ask contractors to show their basic unit rates (such as per square foot, per running metre, or per point) so you have an honest starting point to compare before meeting.",
    },
    {
      question: "Do I have to pay the contractor through SCREWW?",
      answer:
        "No. You pay the contractor directly according to the stages you both agree on. We do not hold your money or take a commission from the contractor.",
    },
    {
      question: "Can I call the contractor directly on phone or WhatsApp?",
      answer:
        "Yes. Every contractor profile shows their contact details. You can call or message them directly without going through any customer care executive.",
    },
    {
      question: "How are contractors verified?",
      answer:
        "We confirm each contractor's mobile number with a one-time SMS code, review their listed business or trade details, and check their location and uploaded work photos before listing them.",
    },
    {
      question: "How do contractors find work through SCREWW?",
      answer:
        "Contractors get phone calls directly from clients searching by city and trade. They can also browse projects posted by clients on the job board and contact them with an estimate.",
    },
  ];

  return (
    <Layout>
      <div className="min-h-screen bg-[#f5f5f5] text-black">
        {/* Top Header */}
        <div className="bg-[#1a1a1a] text-white py-12 md:py-16 border-b border-[#2d2d2d]">
          <div className="container mx-auto px-4 max-w-4xl text-center">
            <p className="text-xs uppercase tracking-wider text-[#999999] mb-2 font-bold">
              Simple Guide
            </p>
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-white mb-4">
              How SCREWW Works
            </h1>
            <p className="text-sm sm:text-base text-[#cccccc] max-w-2xl mx-auto leading-relaxed">
              A straightforward way for homeowners to find local construction professionals,
              and for contractors to get work directly without paying middlemen commissions.
            </p>

            {/* Toggle Switcher */}
            <div className="mt-8 inline-flex p-1 bg-[#111111] rounded border border-[#333333]">
              <button
                type="button"
                onClick={() => setActiveTab("homeowner")}
                className={`px-5 py-2 text-sm font-bold transition-colors cursor-pointer rounded ${
                  activeTab === "homeowner"
                    ? "bg-white text-black"
                    : "text-[#999999] hover:text-white"
                }`}
              >
                For Homeowners
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("contractor")}
                className={`px-5 py-2 text-sm font-bold transition-colors cursor-pointer rounded ${
                  activeTab === "contractor"
                    ? "bg-white text-black"
                    : "text-[#999999] hover:text-white"
                }`}
              >
                For Contractors
              </button>
            </div>
          </div>
        </div>

        {/* Step-by-Step Walkthrough */}
        <div className="py-12 md:py-16 bg-white border-b border-[#e5e5e5]">
          <div className="container mx-auto px-4 max-w-4xl">
            <div className="text-center mb-10">
              <p className="text-xs uppercase font-bold tracking-wider text-[#666666] mb-1">
                {activeTab === "homeowner" ? "Homeowner Steps" : "Contractor Steps"}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-black">
                {activeTab === "homeowner"
                  ? "How to hire the right contractor"
                  : "How to get work on SCREWW"}
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {(activeTab === "homeowner" ? homeownerSteps : contractorSteps).map((step) => (
                <div
                  key={step.step}
                  className="bg-[#fafafa] border border-[#d6d6d6] rounded p-6 hover:border-[#1a1a1a] transition-colors"
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#666666]">
                      Step {step.step}
                    </span>
                    <span className="text-lg font-bold text-[#1a1a1a]">
                      0{step.step}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-black mb-2">
                    {step.title}
                  </h3>
                  <p className="text-sm text-[#444444] leading-relaxed">
                    {step.description}
                  </p>
                </div>
              ))}
            </div>

            {/* Quick Actions */}
            <div className="mt-10 text-center">
              {activeTab === "homeowner" ? (
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <Link
                    to="/contractors"
                    className="bg-[#1a1a1a] hover:bg-black text-white px-6 py-2.5 text-sm font-bold rounded transition-colors inline-block"
                  >
                    Find Contractors
                  </Link>
                  <Link
                    to="/projects"
                    className="border border-[#1a1a1a] text-black hover:bg-[#f0f0f0] px-6 py-2.5 text-sm font-bold rounded transition-colors inline-block"
                  >
                    Post a Project
                  </Link>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <Link
                    to="/onboarding"
                    className="bg-[#1a1a1a] hover:bg-black text-white px-6 py-2.5 text-sm font-bold rounded transition-colors inline-block"
                  >
                    Register as Contractor
                  </Link>
                  <Link
                    to="/projects"
                    className="border border-[#1a1a1a] text-black hover:bg-[#f0f0f0] px-6 py-2.5 text-sm font-bold rounded transition-colors inline-block"
                  >
                    View Job Board
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 3 Core Rules */}
        <div className="py-12 md:py-14 bg-[#f0f0f0] border-b border-[#d6d6d6]">
          <div className="container mx-auto px-4 max-w-4xl">
            <div className="text-center mb-8">
              <h2 className="text-2xl font-bold text-black">
                Three principles of SCREWW
              </h2>
            </div>

            <div className="grid gap-6 sm:grid-cols-3">
              <div className="bg-white p-5 rounded border border-[#d6d6d6]">
                <span className="text-xs font-bold text-[#666666] uppercase block mb-1">
                  Principle 1
                </span>
                <h3 className="text-base font-bold text-black mb-2">
                  Direct contact
                </h3>
                <p className="text-sm text-[#444444] leading-relaxed">
                  You speak directly to the person doing the work on site. No call centres, sales agents, or middle parties.
                </p>
              </div>

              <div className="bg-white p-5 rounded border border-[#d6d6d6]">
                <span className="text-xs font-bold text-[#666666] uppercase block mb-1">
                  Principle 2
                </span>
                <h3 className="text-base font-bold text-black mb-2">
                  Mandatory metric rates
                </h3>
                <p className="text-sm text-[#444444] leading-relaxed">
                  Contractors list their rates per sq ft, per metre, or per unit. This gives you a clear baseline before calling.
                </p>
              </div>

              <div className="bg-white p-5 rounded border border-[#d6d6d6]">
                <span className="text-xs font-bold text-[#666666] uppercase block mb-1">
                  Principle 3
                </span>
                <h3 className="text-base font-bold text-black mb-2">
                  No commission
                </h3>
                <p className="text-sm text-[#444444] leading-relaxed">
                  We do not take a cut from the contractor's payment, and homeowners do not pay any booking fee.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* FAQs Accordion */}
        <div className="py-12 md:py-16 bg-white">
          <div className="container mx-auto px-4 max-w-3xl">
            <div className="text-center mb-8">
              <h2 className="text-2xl sm:text-3xl font-bold text-black mb-2">
                Frequently Asked Questions
              </h2>
              <p className="text-sm text-[#666666]">
                Click on any question below to read the answer.
              </p>
            </div>

            <div className="space-y-3">
              {faqs.map((faq, index) => {
                const isOpen = openFaq === index;
                return (
                  <div
                    key={index}
                    className="border border-[#d6d6d6] rounded bg-[#fafafa] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleFaq(index)}
                      className="w-full py-4 px-5 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-[#f0f0f0] transition-colors"
                      aria-expanded={isOpen}
                    >
                      <span className="text-sm sm:text-base font-bold text-black">
                        {faq.question}
                      </span>
                      <span className="text-xs font-bold uppercase tracking-wider text-[#444444] shrink-0 border border-[#cccccc] px-2 py-1 rounded bg-white">
                        {isOpen ? "Close" : "Open"}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="px-5 pb-5 pt-2 text-sm text-[#333333] leading-relaxed border-t border-[#e5e5e5] bg-white">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="py-10 bg-[#1a1a1a] text-white text-center border-t border-[#2d2d2d]">
          <div className="container mx-auto px-4 max-w-xl">
            <h2 className="text-xl sm:text-2xl font-bold mb-2 text-white">
              Ready to begin?
            </h2>
            <p className="text-xs sm:text-sm text-[#cccccc] mb-6 leading-relaxed">
              Look up verified contractors in your area or post your project today.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/contractors"
                className="bg-white hover:bg-[#e5e5e5] text-black px-6 py-2.5 text-sm font-bold rounded transition-colors inline-block"
              >
                Browse Contractors
              </Link>
              <Link
                to="/about"
                className="border border-[#555555] hover:bg-[#2a2a2a] text-white px-6 py-2.5 text-sm font-bold rounded transition-colors inline-block"
              >
                About Us
              </Link>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default HowItWorks;
