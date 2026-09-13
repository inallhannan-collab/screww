import { motion } from "framer-motion";
import Layout from "@/components/Layout";
import { ShieldCheck, HardHat, Award, Users, CheckCircle2, Building2, Sparkles, PhoneCall, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" } },
};

const stagger = {
  visible: { transition: { staggerChildren: 0.1 } },
};

const AboutUs = () => {
  return (
    <Layout>
      {/* Hero Section */}
      <section className="relative bg-[#17253d] py-16 md:py-24 text-white overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-[#17253d] via-[#1f3354] to-[#111c2c]" />
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:20px_20px]" />

        <div className="container relative z-10 text-center max-w-3xl mx-auto">
          <motion.div initial="hidden" animate="visible" variants={stagger} className="space-y-4">
            <motion.div variants={fadeUp} className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-4 py-1 text-xs font-bold text-amber-300">
              <Sparkles className="h-3.5 w-3.5" /> India's Trusted Construction Network
            </motion.div>
            <motion.h1 variants={fadeUp} className="font-display text-4xl md:text-6xl font-black tracking-tight text-white">
              About <span className="text-amber-400">SCREWW</span>
            </motion.h1>
            <motion.p variants={fadeUp} className="text-base md:text-lg text-white/80 leading-relaxed font-medium">
              We bridge the gap between homeowners and verified construction professionals — making building transparent, reliable, and stress-free.
            </motion.p>
          </motion.div>
        </div>
      </section>

      {/* Mission & Vision */}
      <section className="py-16 md:py-20 bg-white">
        <div className="container max-w-5xl">
          <div className="grid md:grid-cols-2 gap-10 items-center">
            <div className="space-y-4">
              <span className="text-xs font-bold uppercase tracking-wider text-primary">Our Purpose</span>
              <h2 className="font-display text-2xl md:text-4xl font-extrabold text-gray-900 tracking-tight">
                Empowering India to Build with Confidence
              </h2>
              <p className="text-gray-600 text-sm leading-relaxed">
                Building or renovating a property is one of life’s biggest milestones. Yet finding reliable, skilled contractors has historically been riddled with uncertainty, opaque pricing, and delays.
              </p>
              <p className="text-gray-600 text-sm leading-relaxed">
                SCREWW was built to solve this. We curate and verify top-tier builders, masons, electricians, carpenters, plumbers, tilers, and painters across India's fastest-growing hubs.
              </p>
            </div>

            <div className="bg-slate-50 p-8 rounded-3xl border border-slate-200/80 shadow-xs space-y-5">
              <div className="flex items-start gap-4">
                <div className="h-10 w-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-base">Rigorous Verification</h3>
                  <p className="text-xs text-gray-600 mt-1">
                    Every Verified Pro is manually reviewed for government identity, track record, and verified client references.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="h-10 w-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-base">Direct Transparency</h3>
                  <p className="text-xs text-gray-600 mt-1">
                    Direct communication, clear per-metric pricing, and transparent milestone tracking with zero middlemen markups.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="h-10 w-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-base">Quality Craftsmanship</h3>
                  <p className="text-xs text-gray-600 mt-1">
                    From foundational civil engineering to final coat finishes, we uphold premium construction standards.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trust Pillars */}
      <section className="py-16 bg-slate-50 border-y border-slate-200">
        <div className="container max-w-5xl">
          <div className="text-center max-w-xl mx-auto mb-12">
            <h2 className="font-display text-2xl md:text-3xl font-extrabold text-gray-900">
              Why Homeowners & Pros Trust SCREWW
            </h2>
            <p className="text-gray-500 text-xs md:text-sm mt-2">
              Designed specifically for the nuances of Indian construction projects.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-5">
            {[
              { title: "Strict Auditing", desc: "No auto-verification. Every profile is inspected before verified pro badges are granted." },
              { title: "Standardized Rates", desc: "Understand budgets with per metric (sq.ft) transparent ranges." },
              { title: "Local Presence", desc: "Focusing on key urban corridors including Vizag, Vijayawada, Indore, Bhopal, Nagpur, Pune & Surat." },
              { title: "Protected Data", desc: "Your contact details and project plans are encrypted and safe." },
            ].map((p, i) => (
              <div key={i} className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-xs space-y-2">
                <div className="h-7 w-7 rounded-lg bg-[#17253d] text-white flex items-center justify-center text-xs font-black">
                  0{i + 1}
                </div>
                <h4 className="font-bold text-gray-900 text-sm">{p.title}</h4>
                <p className="text-xs text-gray-500 leading-relaxed">{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 bg-white">
        <div className="container max-w-3xl text-center space-y-6">
          <h2 className="font-display text-2xl md:text-4xl font-extrabold text-gray-900">
            Ready to Connect?
          </h2>
          <p className="text-gray-600 text-sm max-w-lg mx-auto">
            Whether you need a trusted builder or are a skilled professional looking to grow your business, join the SCREWW network today.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <Link to="/contractors">
              <Button className="bg-[#17253d] hover:bg-[#223554] text-white font-bold px-7 h-11 text-xs rounded-xl shadow-sm">
                Find Contractors
              </Button>
            </Link>
            <Link to="/auth?mode=signup">
              <Button variant="outline" className="border-gray-300 font-bold px-7 h-11 text-xs rounded-xl">
                Join as a Professional
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default AboutUs;
