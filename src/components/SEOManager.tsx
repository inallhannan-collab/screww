import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const routeMeta: Record<string, { title: string; description: string }> = {
  "/": {
    title: "SCREWW - Find Verified Construction Contractors, Builders & Interior Experts",
    description: "Connect with verified building contractors, civil engineers, architects, and interior designers in India on SCREWW. Get instant quotes and showcase project work.",
  },
  "/contractors": {
    title: "Find Verified Contractors & Builders Near You | SCREWW",
    description: "Browse top verified civil contractors, electricians, plumbers, painters, and interior designers. Filter by trade and city to hire trusted professionals.",
  },
  "/feed": {
    title: "Live Construction Projects & Contractor Showcases | SCREWW Feed",
    description: "Explore ongoing house construction updates, architectural drawings, site photos, and videos posted directly by verified contractors across India on SCREWW.",
  },
  "/about": {
    title: "About Us - India's Verified Construction Ecosystem | SCREWW",
    description: "Discover SCREWW's mission to organize India's construction sector with verified contractor profiles, transparent quotes, and authentic portfolio verification.",
  },
  "/how-it-works": {
    title: "How SCREWW Works - Verified Quotes & Contractor Hiring | SCREWW",
    description: "Learn how homeowners and contractors connect on SCREWW. Post project requirements, compare verified quotes, and hire with confidence.",
  },
  "/job-board": {
    title: "Post a Construction Project & Get Contractor Quotes | SCREWW",
    description: "Post your residential or commercial construction requirements. Receive competitive quotes from verified contractors in your city on SCREWW.",
  },
  "/projects": {
    title: "Construction Leads & Project Requirements | SCREWW",
    description: "Browse verified residential and commercial construction job briefs and client requirements on SCREWW.",
  },
  "/terms": {
    title: "Terms & Conditions & Privacy Policy | SCREWW",
    description: "Terms and conditions, privacy guidelines, and user agreement for the SCREWW platform and mobile application.",
  },
  "/auth": {
    title: "Sign In / Register as Homeowner or Contractor | SCREWW",
    description: "Sign in to your SCREWW account to manage construction projects, quotes, and contractor profiles.",
  },
};

export const SEOManager = () => {
  const location = useLocation();

  useEffect(() => {
    const pathname = location.pathname;
    let meta = routeMeta[pathname];

    // Handle dynamic contractor profile routes
    if (!meta && (pathname.startsWith("/contractor/") || pathname.startsWith("/contractors/"))) {
      meta = {
        title: "Verified Contractor Profile & Portfolio | SCREWW",
        description: "View verified contractor experience, past completed construction projects, client reviews, and request a direct quote on SCREWW.",
      };
    }

    if (!meta) {
      meta = {
        title: "SCREWW - India's Verified Construction Platform",
        description: "Find verified contractors, builders, and construction professionals on SCREWW.",
      };
    }

    // 1. Update Document Title
    document.title = meta.title;

    // 2. Update or create Meta Description
    let descEl = document.querySelector('meta[name="description"]');
    if (descEl) {
      descEl.setAttribute("content", meta.description);
    } else {
      descEl = document.createElement("meta");
      descEl.setAttribute("name", "description");
      descEl.setAttribute("content", meta.description);
      document.head.appendChild(descEl);
    }

    // 3. Update or create Canonical link
    const canonicalUrl = `https://screww.in${pathname}`;
    let canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) {
      canonicalEl.setAttribute("href", canonicalUrl);
    } else {
      canonicalEl = document.createElement("link");
      canonicalEl.setAttribute("rel", "canonical");
      canonicalEl.setAttribute("href", canonicalUrl);
      document.head.appendChild(canonicalEl);
    }

    // 4. Update OpenGraph Tags
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute("content", meta.title);

    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute("content", meta.description);

    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute("content", canonicalUrl);

    // 5. Update Twitter Cards
    const twTitle = document.querySelector('meta[name="twitter:title"]');
    if (twTitle) twTitle.setAttribute("content", meta.title);

    const twDesc = document.querySelector('meta[name="twitter:description"]');
    if (twDesc) twDesc.setAttribute("content", meta.description);
  }, [location.pathname]);

  return null;
};

