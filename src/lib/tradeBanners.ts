export const TRADE_BANNERS: Record<string, string> = {
  electrician: "/screww/11.webp",
  carpenter: "/screww/8.webp",
  plumber: "/screww/9.webp",
  mason: "/screww/10.webp",
  painter: "/screww/14.webp",
  tiler: "/screww/13.webp",
  builder: "/screww/12.webp",
  contractor: "/screww/12.webp",
  general: "/screww/12.webp",
  interior: "/screww/15.webp",
  interior_designer: "/screww/15.webp",
  planner: "/screww/16.webp",
  architect: "/screww/16.webp",
  project_planner: "/screww/16.webp",
};

export const DEFAULT_SCREWW_BANNER = "/screww-default-banner.svg";

/**
 * Returns the trade-specific default banner based on trade or category name.
 * Strictly adheres to SCREWW homepage trade visual assets.
 */
export const getDefaultTradeBanner = (tradeOrCategory?: string | null): string => {
  if (!tradeOrCategory) return DEFAULT_SCREWW_BANNER;
  const t = tradeOrCategory.toLowerCase().trim().replace(/[\s_-]+/g, "");

  if (t.includes("electr")) return TRADE_BANNERS.electrician;
  if (t.includes("carpent")) return TRADE_BANNERS.carpenter;
  if (t.includes("plumb")) return TRADE_BANNERS.plumber;
  if (t.includes("mason")) return TRADE_BANNERS.mason;
  if (t.includes("paint")) return TRADE_BANNERS.painter;
  if (t.includes("tile") || t.includes("floor")) return TRADE_BANNERS.tiler;
  if (t.includes("interior") || t.includes("decor")) return TRADE_BANNERS.interior;
  if (t.includes("plan") || t.includes("architect")) return TRADE_BANNERS.planner;
  if (t.includes("build") || t.includes("contract") || t.includes("civil")) return TRADE_BANNERS.builder;

  return DEFAULT_SCREWW_BANNER;
};

/**
 * Returns a tailored default bio that NEVER mentions construction services
 * for Interior Designers or Project Planners / Architects.
 */
export const getDefaultTradeBio = (
  tradeOrCategory?: string | null,
  businessName = "Our firm",
  yearsExperience?: number | string
): string => {
  const t = (tradeOrCategory || "").toLowerCase().trim();
  const expStr = yearsExperience ? `With over ${yearsExperience} years of proven expertise, ` : "We specialize in ";

  if (t.includes("interior") || t.includes("decor")) {
    return `Welcome to ${businessName}. ${expStr}we craft bespoke residential and commercial interior environments, modern aesthetics, functional space planning, 3D visualizations, and premium turnkey fit-outs. We pride ourselves on attention to detail, elegant finishes, and tailored client satisfaction.`;
  }

  if (t.includes("plan") || t.includes("architect")) {
    return `Welcome to ${businessName}. ${expStr}we deliver high-precision 2D floor layouts, structural engineering blueprints, 3D exterior elevations, municipal sanction approvals, and comprehensive BOQ estimation to bring architectural visions to life.`;
  }

  const tradeTitle = tradeOrCategory ? tradeOrCategory.replace(/_/g, " ") : "trade professionals";
  return `Welcome to ${businessName}. ${expStr}we are certified ${tradeTitle} specialized in delivering high-standard craftsmanship, durable materials, transparent pricing, and dependable on-time execution.`;
};

export type ValidContractorCategory =
  | "mason"
  | "carpenter"
  | "painter"
  | "electrician"
  | "plumber"
  | "interior_designer"
  | "architect"
  | "welder"
  | "tiler"
  | "roofer"
  | "general";

/**
 * Normalizes any freeform trade string or category into a strictly valid Postgres enum value for contractor_profiles.category.
 */
export const normalizeCategoryToEnum = (tradeOrCategory?: string | null): ValidContractorCategory => {
  if (!tradeOrCategory) return "general";
  const t = tradeOrCategory.toLowerCase().trim();
  if (t.includes("interior") || t.includes("decor")) return "interior_designer";
  if (t.includes("plan") || t.includes("architect")) return "architect";
  if (t.includes("electr")) return "electrician";
  if (t.includes("carpent")) return "carpenter";
  if (t.includes("plumb")) return "plumber";
  if (t.includes("mason")) return "mason";
  if (t.includes("paint")) return "painter";
  if (t.includes("tile") || t.includes("floor")) return "tiler";
  if (t.includes("weld")) return "welder";
  if (t.includes("roof")) return "roofer";
  return "general";
};

export const getDefaultPricingForCategory = (category?: string) => {
  const cat = (category || "").toLowerCase();
  if (cat.includes("interior")) {
    return { title: "Turnkey Interior Design", min: 250, max: 650, unit: "sq.ft" };
  }
  if (cat.includes("architect") || cat.includes("planner")) {
    return { title: "Architectural Planning & 3D", min: 35, max: 80, unit: "sq.ft" };
  }
  if (cat.includes("electrician")) {
    return { title: "Electrical Point & Wiring", min: 150, max: 350, unit: "point" };
  }
  if (cat.includes("plumber")) {
    return { title: "Plumbing Installation & Piping", min: 200, max: 450, unit: "point" };
  }
  if (cat.includes("carpenter")) {
    return { title: "Custom Woodwork & Carpentry", min: 280, max: 550, unit: "sq.ft" };
  }
  if (cat.includes("painter")) {
    return { title: "Wall Painting & Surface Prep", min: 18, max: 40, unit: "sq.ft" };
  }
  if (cat.includes("mason") || cat.includes("tiler")) {
    return { title: "Masonry & Tile Flooring", min: 45, max: 85, unit: "sq.ft" };
  }
  return { title: "Turnkey Construction", min: 1800, max: 2400, unit: "sq.ft" };
};
