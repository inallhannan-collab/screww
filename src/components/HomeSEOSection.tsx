import React from "react";
import { Link } from "react-router-dom";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { CheckCircle2, ShieldCheck, MapPin, Wrench, Building2, HelpCircle } from "lucide-react";

const popularTrades = [
  { name: "Builders & Civil Contractors", query: "Builder", desc: "Turnkey residential, commercial construction, structural framing, and home foundation works." },
  { name: "Masons & Bricklayers", query: "Mason", desc: "Bricklaying, plastering, concrete pouring, boundary walls, and masonry structural repairs." },
  { name: "Certified Electricians", query: "Electrician", desc: "Residential wiring, three-phase power distribution, switchboards, lighting, and solar setups." },
  { name: "Carpenters & Woodworkers", query: "Carpenter", desc: "Custom modular kitchens, wardrobe manufacturing, door framing, and wooden furnishings." },
  { name: "Licensed Plumbers", query: "Plumber", desc: "Sanitary pipe layout, borewell connections, CP fittings, water proofing, and drainage solutions." },
  { name: "Tilers & Flooring Specialists", query: "Tiler", desc: "Vitrified tiling, Italian marble laying, granite countertops, and bathroom anti-skid flooring." },
  { name: "Painters & Waterproofing Experts", query: "Painter", desc: "Interior emulsion, exterior weather coats, royal texture designs, and dampness waterproofing." },
  { name: "Interior Designers", query: "Interior+Designer", desc: "Turnkey 2D/3D interior architecture, false ceilings, lighting layouts, and ambient decors." },
  { name: "Architectural Planners", query: "Planner", desc: "Municipal building permission drawings, vastu plans, elevation 3D renders, and project BOQs." },
];

const topCities = [
  { name: "Hyderabad", state: "Telangana" },
  { name: "Bengaluru", state: "Karnataka" },
  { name: "Delhi NCR", state: "Delhi" },
  { name: "Mumbai", state: "Maharashtra" },
  { name: "Chennai", state: "Tamil Nadu" },
  { name: "Kolkata", state: "West Bengal" },
  { name: "Pune", state: "Maharashtra" },
  { name: "Ahmedabad", state: "Gujarat" },
];

const faqs = [
  {
    q: "What is SCREWW (screww.in)?",
    a: "SCREWW (often searched as screww, screw, or screww.in) is India's dedicated construction and trade hiring network. We connect homeowners, property developers, and builders directly with verified civil contractors, skilled tradespeople (masons, electricians, carpenters, plumbers, tilers, painters), interior designers, and building material suppliers with 0% brokerage.",
  },
  {
    q: "How do I find and hire verified construction contractors on SCREWW?",
    a: "You can search by your city and trade category (e.g., 'Builders in Hyderabad' or 'Interior Designers in Bengaluru'), browse live project portfolios with real-time customer reviews, and directly call, message, or request free quotes from verified contractors.",
  },
  {
    q: "Can I post my construction project to receive competitive quotes?",
    a: "Yes. Homeowners and commercial developers can post project requirements for free on the SCREWW Project Brief board. Verified local contractors review the specs and submit transparent competitive estimates.",
  },
  {
    q: "What trades and building services are available on SCREWW?",
    a: "SCREWW covers all end-to-end building trades: residential and commercial builders, brick masons, licensed electricians, custom carpenters, sanitary plumbers, tile and marble installers, waterproof painters, turnkey interior designers, architectural planners, and building material suppliers.",
  },
  {
    q: "Which cities in India does SCREWW operate in?",
    a: "SCREWW connects homeowners and trades across major metropolitan and Tier-1/Tier-2 Indian cities including Hyderabad, Bengaluru, Delhi NCR, Mumbai, Chennai, Kolkata, Pune, Ahmedabad, and expanding pan-India.",
  },
];

export const HomeSEOSection: React.FC = () => {
  return (
    <section className="border-t border-gray-100 bg-gray-50/70 py-16 text-gray-800 transition-colors dark:border-[#27272a] dark:bg-[#121212] dark:text-gray-200">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6">
        {/* Main SEO Header */}
        <header className="mb-12 text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-amber-500/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-amber-600 dark:bg-amber-400/10 dark:text-amber-400">
            <Building2 className="h-3.5 w-3.5" /> India's Premier Construction Network
          </div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl lg:text-4xl dark:text-white">
            SCREWW — Verified Construction Contractors & Skilled Trades
          </h2>
          <p className="mx-auto mt-4 max-w-3xl text-sm leading-relaxed text-gray-600 sm:text-base dark:text-gray-400">
            Whether you are building a new dream home from the ground up, remodeling an existing property, or need reliable
            specialist contractors for civil works, plumbing, wiring, or luxury interiors —{" "}
            <strong className="font-semibold text-gray-900 dark:text-white">SCREWW (screww.in)</strong> gives you direct access to
            credentialed, background-verified professionals with verified work portfolios and transparent pricing.
          </p>
        </header>

        {/* Value Proposition Highlights */}
        <div className="mb-14 grid gap-6 sm:grid-cols-3">
          <div className="rounded-xl border border-gray-200/80 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-[#27272a] dark:bg-[#18181b]">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-6 w-6 text-amber-500 shrink-0" />
              <h3 className="font-semibold text-gray-900 dark:text-white text-base">Verified Contractors</h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-gray-600 dark:text-gray-400">
              Identity verified, past site work documented with real live photo feeds and verified customer testimonials.
            </p>
          </div>

          <div className="rounded-xl border border-gray-200/80 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-[#27272a] dark:bg-[#18181b]">
            <div className="flex items-center gap-3">
              <Wrench className="h-6 w-6 text-amber-500 shrink-0" />
              <h3 className="font-semibold text-gray-900 dark:text-white text-base">End-to-End Trades</h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-gray-600 dark:text-gray-400">
              From foundation excavation and masonry to modular kitchen carpentry, waterproofing, and smart electrical layouts.
            </p>
          </div>

          <div className="rounded-xl border border-gray-200/80 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-[#27272a] dark:bg-[#18181b]">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-6 w-6 text-amber-500 shrink-0" />
              <h3 className="font-semibold text-gray-900 dark:text-white text-base">Zero Middleman Markup</h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-gray-600 dark:text-gray-400">
              Direct connection with contractors and material suppliers. Post project scopes and receive direct competitive bids.
            </p>
          </div>
        </div>

        {/* All Trades Directory */}
        <div className="mb-14">
          <div className="mb-6 flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h3 className="font-display text-xl font-bold text-gray-900 dark:text-white">
                Explore Construction Trades by Specialization
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Direct links to verified professionals across individual construction disciplines.
              </p>
            </div>
            <Link
              to="/contractors"
              className="text-xs font-semibold text-amber-600 hover:underline dark:text-amber-400"
            >
              Browse All Contractors →
            </Link>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {popularTrades.map((t) => (
              <Link
                key={t.query}
                to={`/contractors?trade=${t.query}`}
                className="group rounded-lg border border-gray-200/70 bg-white p-4 transition-all hover:border-amber-400 hover:shadow-sm dark:border-[#27272a] dark:bg-[#18181b] dark:hover:border-amber-500/50"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-gray-900 group-hover:text-amber-600 dark:text-white dark:group-hover:text-amber-400">
                    {t.name}
                  </span>
                  <span className="text-xs text-amber-500 opacity-0 transition group-hover:opacity-100">
                    View →
                  </span>
                </div>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400 line-clamp-2">
                  {t.desc}
                </p>
              </Link>
            ))}
          </div>
        </div>

        {/* City Directory */}
        <div className="mb-14 rounded-2xl border border-gray-200/80 bg-white p-6 dark:border-[#27272a] dark:bg-[#18181b]">
          <h3 className="font-display text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <MapPin className="h-5 w-5 text-amber-500" />
            Find Local Construction Contractors Across India
          </h3>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Select your city to connect with builders, renovators, and trades active in your local area:
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {topCities.map((city) => (
              <Link
                key={city.name}
                to={`/contractors?city=${encodeURIComponent(city.name)}`}
                className="rounded-full border border-gray-200 bg-gray-50 px-3.5 py-1.5 text-xs font-medium text-gray-700 transition hover:border-amber-500 hover:bg-amber-50 hover:text-amber-700 dark:border-[#2e2e32] dark:bg-[#202024] dark:text-gray-300 dark:hover:border-amber-400 dark:hover:bg-amber-950/40 dark:hover:text-amber-300"
              >
                {city.name} Contractors ({city.state})
              </Link>
            ))}
          </div>
        </div>

        {/* Frequently Asked Questions */}
        <div className="rounded-2xl border border-gray-200/80 bg-white p-6 sm:p-8 dark:border-[#27272a] dark:bg-[#18181b]">
          <div className="mb-6">
            <div className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <HelpCircle className="h-3.5 w-3.5" /> Frequently Asked Questions
            </div>
            <h3 className="font-display text-xl font-bold text-gray-900 dark:text-white sm:text-2xl">
              Everything You Need to Know About Hiring on SCREWW
            </h3>
          </div>

          <Accordion type="single" collapsible className="w-full">
            {faqs.map((faq, idx) => (
              <AccordionItem key={idx} value={`item-${idx}`} className="border-b border-gray-100 dark:border-[#27272a]">
                <AccordionTrigger className="text-left font-medium text-gray-900 hover:text-amber-600 dark:text-gray-200 dark:hover:text-amber-400">
                  {faq.q}
                </AccordionTrigger>
                <AccordionContent className="text-xs leading-relaxed text-gray-600 dark:text-gray-400 sm:text-sm">
                  {faq.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>

        {/* Footer Brand Tagline */}
        <div className="mt-10 text-center text-xs text-gray-500 dark:text-gray-500">
          <p>
            SCREWW™ (<a href="https://screww.in" className="hover:underline">screww.in</a>) — Empowering India's construction industry, contractors, masons, electricians, carpenters, plumbers, painters, tilers, and architects.
          </p>
        </div>
      </div>
    </section>
  );
};

