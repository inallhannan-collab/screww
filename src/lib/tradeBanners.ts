export const TRADE_BANNERS: Record<string, string> = {
  electrician: "/screww/11.png",
  carpenter: "/screww/8.png",
  plumber: "/screww/9.png",
  mason: "/screww/10.png",
  painter: "/screww/14.png",
  tiler: "/screww/13.png",
  builder: "/screww/12.png",
  contractor: "/screww/12.png",
  general: "/screww/12.png",
  interior: "/screww/15.png",
  interior_designer: "/screww/15.png",
  planner: "/screww/16.png",
  architect: "/screww/16.png",
  project_planner: "/screww/16.png",
};

/**
 * Returns the trade-specific default banner based on trade or category name.
 * Strictly adheres to SCREWW homepage trade visual assets.
 */
export const getDefaultTradeBanner = (tradeOrCategory?: string | null): string => {
  if (!tradeOrCategory) return "/contr_1.png";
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

  return "/contr_1.png";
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
