import { motion } from "framer-motion";
import Layout from "@/components/Layout";

// Smooth sliding transitions and easing curves
const smoothSlideUp = {
  hidden: { opacity: 0, y: 35 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] },
  },
};

const smoothSlideLeft = {
  hidden: { opacity: 0, x: -45 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.75, ease: [0.22, 1, 0.36, 1] },
  },
};

const smoothSlideRight = {
  hidden: { opacity: 0, x: 45 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.75, ease: [0.22, 1, 0.36, 1] },
  },
};

const staggerContainer = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.12,
      delayChildren: 0.08,
    },
  },
};

// Tactical film grain texture overlay to give images authentic raw, grainy texture
const grainTextureStyle = {
  backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)' opacity='0.09'/%3E%3C/svg%3E")`,
};

const AboutUs = () => {
  return (
    <Layout>
      <div className="bg-[#f7f8f9] dark:bg-black text-[#1a1a1a] dark:text-white selection:bg-[#2b2b2b] selection:text-white scroll-smooth overflow-x-hidden">
        {/* =========================================
            SECTION 1: HERO (Charcoal / Pure Black in Dark Mode)
        ========================================= */}
        <section className="relative min-h-[500px] md:min-h-[560px] flex items-center overflow-hidden bg-[#14171c] dark:bg-black text-white border-b border-gray-800">
          {/* Charcoal desaturated background with sunlight removed & enhanced grit */}
          <div
            className="absolute inset-0 bg-cover bg-center pointer-events-none transform scale-[1.02]"
            style={{
              backgroundImage: "url('/about/01_hero_construction_sunset.png?v=2')",
              filter: "grayscale(92%) contrast(1.32) brightness(0.56)",
            }}
          />

          {/* Film Grain Texture Layer */}
          <div
            className="absolute inset-0 pointer-events-none opacity-45 mix-blend-overlay"
            style={grainTextureStyle}
          />

          {/* Charcoal gradient vignette focused on far left corner */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#14171c]/95 dark:from-black/95 via-[#14171c]/60 dark:via-black/60 to-transparent pointer-events-none" />

          <div className="relative z-10 py-16 md:py-24 max-w-[1480px] w-full mx-auto px-6 sm:px-10 md:px-14 lg:px-16">
            <motion.div
              initial="hidden"
              animate="visible"
              variants={staggerContainer}
              className="w-full md:max-w-sm lg:max-w-md xl:max-w-[430px] space-y-4"
            >
              {/* Eyebrow - Charcoal / Gray theme */}
              <motion.div variants={smoothSlideUp} className="flex items-center gap-2.5">
                <span className="w-5 h-[2px] bg-gray-400 inline-block shrink-0" />
                <span className="text-gray-300 dark:text-gray-200 font-bold text-[11px] sm:text-xs uppercase tracking-widest">
                  ABOUT SCREWW
                </span>
              </motion.div>

              {/* Title */}
              <motion.h1
                variants={smoothSlideUp}
                className="text-4xl sm:text-5xl md:text-[50px] font-extrabold text-white tracking-tight leading-[1.12]"
              >
                We're building{" "}
                <br />
                a better way to{" "}
                <br />
                build.
              </motion.h1>

              {/* Subtext */}
              <motion.p
                variants={smoothSlideUp}
                className="text-gray-300 dark:text-gray-200 text-sm sm:text-[14.5px] leading-relaxed pt-1 max-w-sm font-normal"
              >
                Screww is a construction technology platform that connects homeowners with skilled professionals, making it simpler, clearer and more transparent to bring your dream projects to life.
              </motion.p>
            </motion.div>
          </div>
        </section>

        {/* =========================================
            SECTION 2: OUR MISSION (Charcoal & Black in Dark Mode)
        ========================================= */}
        <section className="py-16 md:py-24 bg-white dark:bg-black border-b border-gray-200 dark:border-gray-800 overflow-hidden">
          <div className="container max-w-6xl mx-auto px-6 sm:px-8">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              variants={staggerContainer}
              className="grid md:grid-cols-12 gap-10 lg:gap-14 items-center"
            >
              {/* Left Column Text: Slides smoothly from Left */}
              <motion.div variants={smoothSlideLeft} className="md:col-span-6 space-y-5">
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-[2.5px] bg-[#2b2b2b] dark:bg-gray-400 inline-block shrink-0" />
                  <span className="text-gray-700 dark:text-gray-300 font-bold text-[11px] sm:text-xs uppercase tracking-widest">
                    OUR MISSION
                  </span>
                </div>

                <h2 className="text-2xl sm:text-3xl md:text-[32px] font-bold text-[#1a1a1a] dark:text-white tracking-tight leading-[1.25]">
                  Born from a simple{" "}
                  <br className="hidden sm:inline" />
                  question: why is it so hard{" "}
                  <br className="hidden sm:inline" />
                  to find the right people{" "}
                  <br className="hidden sm:inline" />
                  for your home?
                </h2>

                <div className="space-y-4 text-gray-600 dark:text-gray-300 text-[13.5px] sm:text-sm leading-relaxed pt-1">
                  <p>
                    We saw homeowners struggling with endless referrals, fragmented local networks and no real way to compare quality, pricing or past work. So we decided to build something better: a platform that puts transparency, choice and control back in the hands of the people who matter.
                  </p>
                  <p>
                    What started as a small idea between a few passionate builders and technologists is now a growing platform on a mission to transform how India builds.
                  </p>
                </div>
              </motion.div>

              {/* Right Column: Charcoal theme image & quote block */}
              <motion.div variants={smoothSlideRight} className="md:col-span-6">
                <div className="grid grid-cols-1 sm:grid-cols-12 bg-white dark:bg-black overflow-hidden rounded-2xl shadow-sm border border-gray-300/80 dark:border-gray-800">
                  {/* Photo: Two engineers with blueprints (Grainy / desaturated) */}
                  <div className="sm:col-span-7 relative min-h-[260px] sm:min-h-[320px] overflow-hidden bg-[#181a1d] dark:bg-black">
                    <img
                      src="/about/02_mission_builders_blueprint.jpg"
                      alt="Screww Builders and Technologists reviewing blueprints"
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 hover:scale-105"
                      style={{
                        filter: "grayscale(88%) contrast(1.28) brightness(0.72)",
                      }}
                    />
                    <div
                      className="absolute inset-0 pointer-events-none opacity-40 mix-blend-overlay"
                      style={grainTextureStyle}
                    />
                  </div>

                  {/* Quote block: Charcoal theme card */}
                  <div className="sm:col-span-5 bg-[#1f2227] dark:bg-black text-white p-7 sm:p-8 flex flex-col justify-between border-t sm:border-t-0 sm:border-l border-gray-800">
                    <div>
                      <span className="text-gray-600 dark:text-gray-500 text-4xl leading-none block select-none -mb-2">
                        “
                      </span>
                      <p className="text-gray-200 dark:text-white font-semibold text-xs sm:text-[13px] leading-relaxed pt-2">
                        We're not just{" "}
                        <br />
                        building a product.{" "}
                        <br />
                        We're building{" "}
                        <br />
                        a more connected{" "}
                        <br />
                        construction{" "}
                        <br />
                        ecosystem.
                      </p>
                    </div>
                    <div className="w-8 h-[2px] bg-gray-500 mt-6" />
                  </div>
                </div>
              </motion.div>
            </motion.div>
          </div>
        </section>

        {/* =========================================
            SECTION 3: WHY WE EXIST & THE BIGGER PICTURE (Pure Black in Dark Mode)
        ========================================= */}
        <section className="relative py-20 md:py-28 bg-[#121417] dark:bg-black text-white border-y border-gray-800 overflow-hidden">
          {/* Charcoal Background with sunlight completely removed */}
          <div
            className="absolute inset-0 bg-cover bg-center pointer-events-none transform scale-[1.02]"
            style={{
              backgroundImage: "url('/about/03_construction_city_sunset.png?v=2')",
              filter: "grayscale(94%) contrast(1.36) brightness(0.52)",
            }}
          />

          {/* Film Grain Texture Layer */}
          <div
            className="absolute inset-0 pointer-events-none opacity-45 mix-blend-overlay"
            style={grainTextureStyle}
          />

          {/* Deep charcoal side vignettes */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#121417]/95 dark:from-black/95 via-transparent to-[#121417]/90 dark:to-black/90 pointer-events-none" />

          <div className="relative z-10 max-w-[1480px] w-full mx-auto px-6 sm:px-10 md:px-14 lg:px-16">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              variants={staggerContainer}
              className="flex flex-col md:flex-row items-start justify-between gap-10 lg:gap-16 w-full"
            >
              {/* Column 1: Why We Exist (Anchored to Left Corner) */}
              <motion.div
                variants={smoothSlideLeft}
                className="w-full md:max-w-xs lg:max-w-sm xl:max-w-[400px] space-y-4 shrink-0"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-[2px] bg-gray-400 inline-block shrink-0" />
                  <span className="text-gray-300 dark:text-gray-200 font-bold text-[11px] sm:text-xs uppercase tracking-widest">
                    WHY WE EXIST
                  </span>
                </div>

                <h3 className="text-2xl sm:text-3xl md:text-[30px] font-bold text-white tracking-tight leading-[1.2]">
                  Construction is complex.{" "}
                  <br />
                  Finding the right people{" "}
                  <br />
                  shouldn't be.
                </h3>

                <p className="text-gray-300 dark:text-gray-200 text-[13.5px] sm:text-sm leading-relaxed pt-1 font-normal">
                  Homeowners face too many uncertainties: unreliable information, no price transparency, and little visibility into a professional's real work. On the other side, skilled professionals struggle to find consistent work and the right clients.
                </p>

                <p className="text-gray-100 dark:text-white font-semibold text-sm pt-1">
                  Screww exists to bridge this gap.
                </p>
              </motion.div>

              {/* Column 2: The Bigger Picture (Anchored to Right Corner) */}
              <motion.div
                variants={smoothSlideRight}
                className="w-full md:max-w-xs lg:max-w-sm xl:max-w-[400px] md:ml-auto shrink-0 space-y-4"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-[2px] bg-gray-400 inline-block shrink-0" />
                  <span className="text-gray-300 dark:text-gray-200 font-bold text-[11px] sm:text-xs uppercase tracking-widest">
                    THE BIGGER PICTURE
                  </span>
                </div>

                <h3 className="text-2xl sm:text-3xl md:text-[30px] font-bold text-white tracking-tight leading-[1.2]">
                  A revolution in{" "}
                  <br />
                  how India builds.
                </h3>

                <p className="text-gray-300 dark:text-gray-200 text-[13.5px] sm:text-sm leading-relaxed pt-1 font-normal">
                  We're not just creating a marketplace. We're building a long-term ecosystem that will go far beyond contractor discovery, including construction materials, labour hiring, project management and more.
                </p>

                <p className="text-gray-100 dark:text-white font-semibold text-sm pt-1">
                  One platform. Every step of the journey.
                </p>
              </motion.div>
            </motion.div>
          </div>
        </section>

        {/* =========================================
            SECTION 4: OUR VISION (Pure Black & White in Dark Mode)
        ========================================= */}
        <section className="py-16 md:py-24 bg-[#f4f5f7] dark:bg-black border-b border-gray-200 dark:border-gray-800 overflow-hidden">
          <div className="container max-w-6xl mx-auto px-6 sm:px-8">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              variants={staggerContainer}
              className="grid md:grid-cols-12 gap-10 lg:gap-14 items-center"
            >
              {/* Left Column: Worker on site photo (Grainy & desaturated) */}
              <motion.div variants={smoothSlideLeft} className="md:col-span-6">
                <div className="overflow-hidden rounded-2xl border border-gray-300/80 dark:border-gray-800 shadow-sm relative bg-[#181a1d] dark:bg-black">
                  <img
                    src="/about/04_worker_on_site.jpg"
                    alt="Construction worker on site rebar structure"
                    className="w-full h-auto object-cover max-h-[380px] transition-transform duration-700 hover:scale-105"
                    style={{
                      filter: "grayscale(88%) contrast(1.28) brightness(0.72)",
                    }}
                  />
                  <div
                    className="absolute inset-0 pointer-events-none opacity-40 mix-blend-overlay"
                    style={grainTextureStyle}
                  />
                </div>
              </motion.div>

              {/* Right Column: Our Vision text (Charcoal theme / Pure White in Dark Mode) */}
              <motion.div variants={smoothSlideRight} className="md:col-span-6 space-y-5">
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-[2.5px] bg-[#2b2b2b] dark:bg-gray-400 inline-block shrink-0" />
                  <span className="text-gray-700 dark:text-gray-300 font-bold text-[11px] sm:text-xs uppercase tracking-widest">
                    OUR VISION
                  </span>
                </div>

                <h2 className="text-2xl sm:text-3xl md:text-[32px] font-bold text-[#1a1a1a] dark:text-white tracking-tight leading-[1.25]">
                  A complete construction{" "}
                  <br />
                  ecosystem, for everyone.
                </h2>

                <div className="space-y-4 text-gray-600 dark:text-gray-300 text-[13.5px] sm:text-sm leading-relaxed pt-1">
                  <p>
                    We envision a future where building a home is as easy as planning a trip with the right information, the right people and the right tools, all in one place.
                  </p>
                  <p>
                    From finding skilled professionals to sourcing materials, hiring labour and managing your project, Screww aims to be the go-to platform for every stage of construction.
                  </p>
                  <p className="text-[#1a1a1a] dark:text-white font-semibold text-sm pt-2">
                    Bigger than a marketplace. It's a movement.
                  </p>
                </div>
              </motion.div>
            </motion.div>
          </div>
        </section>

        {/* =========================================
            SECTION 5: OUR VALUES (Pure Black in Dark Mode)
        ========================================= */}
        <section className="py-16 md:py-20 bg-[#16181d] dark:bg-black text-white border-b border-gray-800 overflow-hidden">
          <div className="container max-w-6xl mx-auto px-6 sm:px-8">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              variants={staggerContainer}
              className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center"
            >
              {/* Left headline */}
              <motion.div variants={smoothSlideLeft} className="lg:col-span-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-[2px] bg-gray-400 inline-block shrink-0" />
                  <span className="text-gray-300 dark:text-gray-200 font-bold text-[11px] sm:text-xs uppercase tracking-widest">
                    OUR VALUES
                  </span>
                </div>

                <h3 className="text-2xl sm:text-3xl md:text-[32px] font-bold text-white tracking-tight">
                  What drives us.
                </h3>

                <p className="text-gray-400 dark:text-gray-300 text-xs sm:text-[13px] leading-relaxed pt-1 max-w-sm">
                  We're a team of builders, problem-solvers and dreamers working towards a future where construction is simpler, more transparent and more accessible for everyone.
                </p>
              </motion.div>

              {/* Right 4 value columns: Charcoal borders & clean gray/white text */}
              <motion.div
                variants={staggerContainer}
                className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-4 pt-4 lg:pt-0"
              >
                {/* 1 */}
                <motion.div variants={smoothSlideUp} className="border-l border-gray-700/80 dark:border-gray-800 pl-4 sm:pl-5 space-y-1.5">
                  <h4 className="font-bold text-gray-100 dark:text-white text-xs sm:text-[13px] tracking-tight">
                    Customer First
                  </h4>
                  <p className="text-gray-400 dark:text-gray-300 text-[11px] sm:text-xs leading-relaxed">
                    Real problems.{" "}
                    <br />
                    Real people. Real impact.
                  </p>
                </motion.div>

                {/* 2 */}
                <motion.div variants={smoothSlideUp} className="border-l border-gray-700/80 dark:border-gray-800 pl-4 sm:pl-5 space-y-1.5">
                  <h4 className="font-bold text-gray-100 dark:text-white text-xs sm:text-[13px] tracking-tight">
                    Transparency
                  </h4>
                  <p className="text-gray-400 dark:text-gray-300 text-[11px] sm:text-xs leading-relaxed">
                    More information.{" "}
                    <br />
                    Better decisions.
                  </p>
                </motion.div>

                {/* 3 */}
                <motion.div variants={smoothSlideUp} className="border-l border-gray-700/80 dark:border-gray-800 pl-4 sm:pl-5 space-y-1.5">
                  <h4 className="font-bold text-gray-100 dark:text-white text-xs sm:text-[13px] tracking-tight">
                    Innovation
                  </h4>
                  <p className="text-gray-400 dark:text-gray-300 text-[11px] sm:text-xs leading-relaxed">
                    Technology that{" "}
                    <br />
                    works for people.
                  </p>
                </motion.div>

                {/* 4 */}
                <motion.div variants={smoothSlideUp} className="border-l border-gray-700/80 dark:border-gray-800 pl-4 sm:pl-5 space-y-1.5">
                  <h4 className="font-bold text-gray-100 dark:text-white text-xs sm:text-[13px] tracking-tight">
                    Long Term Thinking
                  </h4>
                  <p className="text-gray-400 dark:text-gray-300 text-[11px] sm:text-xs leading-relaxed">
                    Building an ecosystem{" "}
                    <br />
                    that grows with India.
                  </p>
                </motion.div>
              </motion.div>
            </motion.div>
          </div>
        </section>

        {/* =========================================
            SECTION 6: THE JOURNEY AHEAD (Pure Black in Dark Mode)
        ========================================= */}
        <section className="relative min-h-[480px] md:min-h-[540px] flex items-center overflow-hidden bg-[#121417] dark:bg-black text-white">
          {/* Charcoal Background with sunlight completely removed */}
          <div
            className="absolute inset-0 bg-cover bg-center pointer-events-none transform scale-[1.02]"
            style={{
              backgroundImage: "url('/about/06_sunset_reflections_above_the_city.png?v=2')",
              filter: "grayscale(92%) contrast(1.35) brightness(0.50)",
            }}
          />

          {/* Film Grain Texture Layer */}
          <div
            className="absolute inset-0 pointer-events-none opacity-45 mix-blend-overlay"
            style={grainTextureStyle}
          />

          {/* Charcoal side vignettes: center remains open to see the architecture */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#121417]/95 dark:from-black/95 via-transparent to-[#121417]/90 dark:to-black/90 pointer-events-none" />

          <div className="relative z-10 py-16 md:py-20 max-w-[1480px] w-full mx-auto px-6 sm:px-10 md:px-14 lg:px-16">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              variants={staggerContainer}
              className="flex flex-col md:flex-row items-start md:items-center justify-between gap-10 lg:gap-16 w-full"
            >
              {/* Left Column: Slides smoothly into far left corner */}
              <motion.div
                variants={smoothSlideLeft}
                className="w-full md:max-w-xs lg:max-w-sm xl:max-w-[400px] space-y-4 shrink-0"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-[2px] bg-gray-400 inline-block shrink-0" />
                  <span className="text-gray-300 dark:text-gray-200 font-bold text-[11px] sm:text-xs uppercase tracking-widest">
                    THE JOURNEY AHEAD
                  </span>
                </div>

                <h3 className="text-3xl sm:text-4xl lg:text-[38px] font-bold text-white tracking-tight leading-[1.15]">
                  Together, we're building{" "}
                  <br />
                  a better tomorrow.
                </h3>

                <div className="space-y-3.5 text-gray-300 dark:text-gray-200 text-[13px] sm:text-sm leading-relaxed pt-1 font-normal">
                  <p>
                    Thank you for being part of this journey, whether you're a homeowner, a skilled professional, or someone who believes in a simpler, more connected construction future.
                  </p>
                  <p className="text-gray-200 dark:text-gray-100">
                    Because at Screww, we believe:{" "}
                    <br />
                    <span className="font-semibold text-white">
                      better connections build better homes, and a stronger India.
                    </span>
                  </p>
                </div>
              </motion.div>

              {/* Right Column: Slides smoothly into far right corner */}
              <motion.div
                variants={smoothSlideRight}
                className="w-full md:max-w-xs lg:max-w-sm xl:max-w-[400px] md:ml-auto shrink-0"
              >
                <div className="space-y-5">
                  <blockquote className="italic text-gray-200 dark:text-gray-100 text-base sm:text-[17px] leading-snug">
                    “To the homeowners chasing their dreams,{" "}
                    <br className="hidden sm:inline" />
                    and the skilled hands with the talent to build them,{" "}
                    <br className="hidden sm:inline" />
                    this is for you.”
                  </blockquote>

                  <div className="space-y-1.5 pt-2">
                    <p className="font-bold text-[11px] sm:text-xs tracking-[0.18em] text-gray-400 uppercase">
                      CRAFTING DREAMS. BUILDING REALITY.
                    </p>
                    <p className="text-xs sm:text-sm font-bold tracking-wider text-white">
                      HANNAN & AKSHITH
                    </p>
                    <p className="text-[11px] sm:text-xs text-gray-400">
                      (Co-founders of Screww)
                    </p>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          </div>
        </section>
      </div>
    </Layout>
  );
};

export default AboutUs;
