import { useEffect } from "react";
import { useLocation } from "react-router-dom";

export const SEOManager = () => {
  const location = useLocation();

  useEffect(() => {
    const pathname = location.pathname;
    const searchParams = new URLSearchParams(location.search);
    const tradeParam = searchParams.get("trade");
    const cityParam = searchParams.get("city");
    const searchKeyword = searchParams.get("search");

    let title = "SCREWW: #1 Construction Platform | Find Verified Contractors, Builders & Interior Experts";
    let description = "Connect with top verified civil contractors, house builders, interior designers, architects, and trade specialists in India on SCREWW. Get transparent quotes and explore live project feeds.";

    if (pathname === "/contractors") {
      if (tradeParam && cityParam) {
        title = `Best ${tradeParam}s in ${cityParam} | Verified Construction Experts | SCREWW`;
        description = `Hire verified ${tradeParam}s in ${cityParam} on SCREWW. Compare authentic completed project photos, customer reviews, ratings, and request direct quotes.`;
      } else if (tradeParam) {
        title = `Top Verified ${tradeParam}s & Contractors Near You | SCREWW`;
        description = `Find the best verified ${tradeParam}s for your residential or commercial project. Browse verified portfolios, experience credentials, and get free quotes on SCREWW.`;
      } else if (cityParam) {
        title = `Verified Construction Contractors & Builders in ${cityParam} | SCREWW`;
        description = `Find trusted civil contractors, builders, interior designers, and trade specialists in ${cityParam} on SCREWW. Verified portfolios and instant quotes.`;
      } else if (searchKeyword) {
        title = `Search Results for "${searchKeyword}" - Verified Contractors | SCREWW`;
        description = `Browse verified construction contractors and trade specialists matching "${searchKeyword}" on SCREWW.`;
      } else {
        title = "Find Verified Construction Contractors & Trade Experts Near You | SCREWW";
        description = "Search trusted builders, civil contractors, electricians, plumbers, carpenters, painters, and interior designers across India on SCREWW.";
      }
    } else if (pathname === "/feed") {
      title = "Live Construction Feed: Real-Time Site Updates & Contractor Portfolios | SCREWW";
      description = "Discover authentic ongoing construction projects, site photos, architectural drawings, and video showcases posted live by verified contractors across India on SCREWW Feed.";
    } else if (pathname === "/job-board" || pathname === "/projects") {
      title = "Post a Construction Project & Receive Competitive Contractor Quotes | SCREWW";
      description = "Post your home construction, villa, renovation, or commercial building requirements. Verified contractors submit competitive quotes with no middlemen.";
    } else if (pathname === "/about") {
      title = "About SCREWW: Transforming Construction & Contractor Hiring in India";
      description = "Learn how SCREWW is organizing India's construction sector through verified contractor credentials, live project proof, transparent pricing, and trusted workflows.";
    } else if (pathname === "/how-it-works") {
      title = "How SCREWW Works: Step-by-Step Guide for Homeowners & Contractors";
      description = "From posting your building requirements to comparing verified contractor bids and reviewing completed work, explore how SCREWW simplifies construction.";
    } else if (pathname === "/terms") {
      title = "Terms of Service & Privacy Policy | SCREWW";
      description = "Read SCREWW's user agreement, privacy guidelines, and terms of service for homeowners, building contractors, and material suppliers.";
    } else if (pathname === "/privacy") {
      title = "Privacy Policy & DPDP Data Protection | SCREWW";
      description = "Learn how SCREWW protects personal user data in accordance with India's Digital Personal Data Protection (DPDP) Act, 2023. User data rights, right to access, and right to erasure.";
    } else if (pathname === "/delete-account" || pathname === "/account-deletion") {
      title = "Request Account & Data Deletion | SCREWW";
      description = "Request permanent deletion of your SCREWW account and associated personal data under Google Play Data Safety and DPDP Act, 2023.";
    } else if (pathname === "/auth") {
      title = "Sign In / Register - Join India's Verified Construction Platform | SCREWW";
      description = "Create a free homeowner account or register as a verified contractor on SCREWW to access leads, post requirements, and showcase projects.";
    } else if (pathname.startsWith("/contractor/") || pathname.startsWith("/contractors/")) {
      title = "Verified Contractor Profile, Work History & Project Portfolio | SCREWW";
      description = "View verified credentials, authentic site photos, past completed construction work, verified badges, and direct contact details for this contractor on SCREWW.";
    }

    // 1. Update Document Title
    document.title = title;

    // 2. Update Meta Description
    let descEl = document.querySelector('meta[name="description"]');
    if (descEl) {
      descEl.setAttribute("content", description);
    } else {
      descEl = document.createElement("meta");
      descEl.setAttribute("name", "description");
      descEl.setAttribute("content", description);
      document.head.appendChild(descEl);
    }

    // 3. Update Canonical URL
    const canonicalUrl = `https://screww.in${pathname}${location.search ? location.search : ""}`;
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
    if (ogTitle) ogTitle.setAttribute("content", title);

    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute("content", description);

    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute("content", canonicalUrl);

    // 5. Update Twitter Cards
    const twTitle = document.querySelector('meta[name="twitter:title"]');
    if (twTitle) twTitle.setAttribute("content", title);

    const twDesc = document.querySelector('meta[name="twitter:description"]');
    if (twDesc) twDesc.setAttribute("content", description);
  }, [location.pathname, location.search]);

  return null;
};
