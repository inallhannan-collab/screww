import { fixLegacyViewerLinks, publicOrigin } from "@/lib/siteUrl";

export interface BriefMeta {
  projectType?: string;
  propertyType?: string;
  totalArea?: string;
  areaUnit?: string;
  floors?: string;
  bedrooms?: string;
  bathrooms?: string;
  startDate?: string;
  completionDate?: string;
  fullAddress?: string;
  state?: string;
  pincode?: string;
  contactEmail?: string;
  budgetRange?: string;
  selectedServices?: string[];
  images?: string[];
  visibility?: "public" | "private";
  [key: string]: any;
}

export interface ParsedJobBrief {
  cleanDescription: string;
  propertyType?: string;
  areaDisplay?: string;
  layoutDisplay?: string;
  timelineDisplay?: string;
  locationDisplay?: string;
  contactEmail?: string;
  budgetDisplay?: string;
  services: string[];
  images: string[];
  rawMeta?: BriefMeta;
  hasStructuredSpecs: boolean;
  visibility?: "public" | "private";
}

/**
 * Sanitizes image URLs to prevent leaking Supabase API keys, tokens, or private auth headers.
 */
export function sanitizeImageUrl(url: string): string {
  if (!url) return "";
  if (url.startsWith("data:")) return url;
  try {
    const parsed = new URL(url);
    parsed.searchParams.delete("apikey");
    parsed.searchParams.delete("token");
    parsed.searchParams.delete("Authorization");
    return parsed.toString();
  } catch {
    return url.replace(/([?&])(apikey|token|Authorization)=[^&#]*/gi, "").replace(/[?&]$/, "");
  }
}

export function formatBedrooms(b?: string): string {
  if (!b) return "";
  const cleaned = String(b)
    .replace(/\bbhk\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const digits = cleaned.match(/\d+(\+)?/);
  if (digits) {
    return `${digits[0]} BHK`;
  }
  return cleaned ? `${cleaned} BHK` : String(b).trim();
}

export function formatFloors(f?: string): string {
  if (!f) return "";
  const cleaned = String(f)
    .replace(/\bfloors?\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const digits = cleaned.match(/\d+(\+)?/);
  if (digits) {
    const isSingle = digits[0] === "1";
    return isSingle ? "1 Floor" : `${digits[0]} Floors`;
  }
  return cleaned ? `${cleaned} Floors` : String(f).trim();
}

export function formatBathrooms(b?: string): string {
  if (!b) return "";
  const cleaned = String(b)
    .replace(/\bbaths?\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const digits = cleaned.match(/\d+(\+)?/);
  if (digits) {
    const isSingle = digits[0] === "1";
    return isSingle ? "1 Bath" : `${digits[0]} Baths`;
  }
  return cleaned ? `${cleaned} Baths` : String(b).trim();
}

/**
 * Parses any job post description into structured brief details.
 * Supports:
 * 1. Embedded JSON <!-- BRIEF_META: {...} -->
 * 2. Structured text bullets (e.g. • Property Type:, • Layout:, etc.)
 * 3. StructuredBriefModal format (PROJECT BRIEF: - Type: ... - Timeline: ...)
 * 4. Free-form plain text descriptions
 */
export function parseJobBrief(
  job: {
    description?: string | null;
    trade_needed?: string | null;
    city?: string | null;
    budget_range?: string | null;
    urgency?: string | null;
  } | null | undefined
): ParsedJobBrief {
  if (!job) {
    return {
      cleanDescription: "",
      services: [],
      images: [],
      hasStructuredSpecs: false,
    };
  }

  const rawDesc = fixLegacyViewerLinks(job.description || "");
  let meta: BriefMeta | undefined;

  // 1. Check for embedded JSON metadata comment
  const metaMatch = rawDesc.match(/<!--\s*BRIEF_META:\s*({[\s\S]*?})\s*-->/);
  if (metaMatch) {
    try {
      meta = JSON.parse(metaMatch[1]);
    } catch (e) {
      console.warn("Failed to parse embedded brief metadata:", e);
    }
  }

  // Strip all HTML comments (e.g. <!-- BRIEF_META: ... -->) completely
  const cleanDesc = rawDesc.replace(/<!--[\s\S]*?-->/g, "").trim();

  // Extract images from metadata or embedded tags (sanitizing URLs to prevent key leakage)
  let images: string[] = [];
  if (meta?.images && Array.isArray(meta.images)) {
    images = meta.images.filter(Boolean).map(sanitizeImageUrl);
  }
  const imgUrlRegex = /(?:!\[.*?\]\((https?:\/\/[^\s)]+|data:image\/[^\s)]+)\)|https?:\/\/[^\s)]+\.(?:jpg|jpeg|png|webp|gif|svg))/gi;
  let m;
  while ((m = imgUrlRegex.exec(cleanDesc)) !== null) {
    let candidate = m[1] || m[0];
    // A photo-viewer link (…/projects?viewPhoto=<photo>.jpg) ends in .jpg too: the photo is what it points at.
    const viewerTarget = /[?&]viewPhoto=([^&\s)]+)/.exec(candidate)?.[1];
    if (viewerTarget) {
      try {
        candidate = decodeURIComponent(viewerTarget);
      } catch {
        continue;
      }
    }
    const found = sanitizeImageUrl(candidate);
    if (found && !images.includes(found)) {
      images.push(found);
    }
  }

  // Extract from metadata if available
  let propertyType = meta?.propertyType;
  let areaDisplay = meta?.totalArea ? `${meta.totalArea} ${meta.areaUnit || "Sq Ft"}` : undefined;
  
  const layoutParts: string[] = [];
  if (meta?.bedrooms) layoutParts.push(formatBedrooms(meta.bedrooms));
  if (meta?.bathrooms) layoutParts.push(formatBathrooms(meta.bathrooms));
  if (meta?.floors) layoutParts.push(formatFloors(meta.floors));
  let layoutDisplay = layoutParts.length > 0 ? layoutParts.join(" • ") : undefined;

  const timelineParts: string[] = [];
  if (meta?.startDate) timelineParts.push(`Start: ${meta.startDate}`);
  if (meta?.completionDate) timelineParts.push(`Target: ${meta.completionDate}`);
  let timelineDisplay = timelineParts.length > 0 ? timelineParts.join(" → ") : undefined;

  const locationParts: string[] = [];
  if (meta?.fullAddress) locationParts.push(meta.fullAddress);
  if (meta?.pincode) locationParts.push(`PIN: ${meta.pincode}`);
  let locationDisplay = locationParts.length > 0 ? locationParts.join(", ") : undefined;

  let contactEmail = meta?.contactEmail;
  let budgetDisplay = meta?.budgetRange || job.budget_range || undefined;

  // 2. Parse from text if meta not fully populated
  if (!propertyType) {
    const propMatch = cleanDesc.match(/(?:Property Type|Property|- Type):\s*([^\n•]+)/i);
    if (propMatch) propertyType = propMatch[1].trim();
  }

  if (!areaDisplay) {
    const areaMatch = cleanDesc.match(/(?:Built-up Area|Total Area|Area):\s*([^\n•]+)/i);
    if (areaMatch) areaDisplay = areaMatch[1].trim();
  }

  if (!layoutDisplay) {
    const layoutMatch = cleanDesc.match(/(?:Layout|Configuration):\s*([^\n•]+)/i);
    if (layoutMatch) layoutDisplay = layoutMatch[1].trim();
  }

  if (layoutDisplay) {
    layoutDisplay = layoutDisplay
      .replace(/\bBHK(\s+BHK)+\b/gi, "BHK")
      .replace(/\bFloors?(\s+Floors?)+\b/gi, "Floors")
      .replace(/\bBaths?(\s+Baths?)+\b/gi, "Baths");
  }

  if (!timelineDisplay) {
    const timeMatch = cleanDesc.match(/(?:Timeline|- Timeline):\s*([^\n•]+)/i);
    if (timeMatch) {
      timelineDisplay = timeMatch[1].trim();
    } else if (job.urgency) {
      timelineDisplay = job.urgency;
    }
  }

  if (!locationDisplay) {
    const locMatch = cleanDesc.match(/(?:Site Location|Location Pincode|- Location Pincode):\s*([^\n•]+)/i);
    if (locMatch) locationDisplay = locMatch[1].trim();
  }

  if (contactEmail && contactEmail.toLowerCase().endsWith("@screww.in")) {
    contactEmail = undefined;
  }
  if (!contactEmail) {
    const emailMatch = cleanDesc.match(/(?:Contact Email|Email):\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i);
    if (emailMatch && !emailMatch[1].trim().toLowerCase().endsWith("@screww.in")) {
      contactEmail = emailMatch[1].trim();
    }
  }

  if (!budgetDisplay) {
    const budMatch = cleanDesc.match(/(?:Estimated Budget|Rough Budget|- Rough Budget):\s*([^\n•]+)/i);
    if (budMatch) budgetDisplay = budMatch[1].trim();
  }

  // Extract clean description text strictly excluding the spec bullet section and technical metadata
  const specSplit = cleanDesc.split(/(?:📋\s*)?(?:DETAILED\s+)?PROJECT\s+SPECIFICATIONS:|(?:📋\s*)?PROJECT\s+BRIEF(?: - [^\n]+)?:/i);
  let formattedBody = (specSplit[0] || "").trim();

  // Strip "Accepted Contractor Proposal\nTrade: ...\nScope: ..." wrapper if present
  if (/Accepted Contractor Proposal/i.test(formattedBody)) {
    const scopeMatch = formattedBody.match(/Scope:\s*([\s\S]*)/i);
    if (scopeMatch && scopeMatch[1].trim()) {
      formattedBody = scopeMatch[1].trim();
    } else {
      formattedBody = formattedBody
        .replace(/Accepted Contractor Proposal/gi, "")
        .replace(/Trade:[^\n]*/gi, "")
        .replace(/Budget:[^\n]*/gi, "")
        .replace(/City:[^\n]*/gi, "")
        .replace(/Scope:/gi, "")
        .trim();
    }
  }

  // Strip "Homeowner Project Note:" prefix or surrounding quotes if present
  formattedBody = formattedBody
    .replace(/^(?:📝\s*)?(?:Homeowner\s+)?(?:Project\s+)?(?:Note|Scope|Description):\s*/i, "")
    .replace(/^["']|["']$/g, "")
    .trim();

  // Strip any orphan bullet lines (e.g. • Property:, • Layout:, etc.) that might remain
  formattedBody = formattedBody
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (trimmed.startsWith("• ") || trimmed.startsWith("- ")) {
        return !/^(?:•|-)\s*(?:Project Type|Property|Built-up Area|Layout|Services Required|Timeline|Site Location|Estimated Budget|Attached Photos|Attached Drawings|Contact Email|Location)/i.test(trimmed);
      }
      return true;
    })
    .join("\n")
    .replace(/!\[.*?\]\([^\s)]+\)/g, "") // markdown images
    .replace(/https?:\/\/[^\s)]+\/storage\/v1\/object\/public\/[^\s)]+/gi, "") // storage URLs
    .trim();

  // Parse services
  const rawServices = job.trade_needed || "";
  const servicesList = rawServices
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const hasStructuredSpecs = Boolean(
    propertyType || areaDisplay || layoutDisplay || timelineDisplay || locationDisplay || meta || (images && images.length > 0)
  );

  return {
    cleanDescription: formattedBody,
    propertyType,
    areaDisplay,
    layoutDisplay,
    timelineDisplay,
    locationDisplay,
    contactEmail,
    budgetDisplay: budgetDisplay || job.budget_range || undefined,
    services: servicesList.length > 0 ? servicesList : ["General Contractor"],
    images,
    rawMeta: meta,
    hasStructuredSpecs,
    visibility: meta?.visibility || ((job as any)?.visibility as "public" | "private") || "public",
  };
}

/**
 * Encodes structured project brief into a rich description string
 * with human-readable text and clean embedded metadata.
 */
export function formatProjectBriefDescription(params: {
  description: string;
  projectType?: string;
  propertyType?: string;
  totalArea?: string;
  areaUnit?: string;
  floors?: string;
  bedrooms?: string;
  bathrooms?: string;
  startDate?: string;
  completionDate?: string;
  fullAddress?: string;
  city?: string;
  state?: string;
  pincode?: string;
  budgetRange?: string;
  contactEmail?: string;
  selectedServices?: string[];
  images?: string[];
  visibility?: "public" | "private";
}): string {
  const {
    description,
    projectType,
    propertyType,
    totalArea,
    areaUnit = "Sq Ft",
    floors,
    bedrooms,
    bathrooms,
    startDate,
    completionDate,
    fullAddress,
    city,
    state,
    pincode,
    budgetRange,
    contactEmail,
    selectedServices,
    images,
    visibility = "public",
  } = params;

  const sanitizedImages = (images || []).map(sanitizeImageUrl).filter(Boolean);

  const specs: string[] = [];

  const propertyLabel = propertyType
    ? projectType && projectType.toLowerCase() !== propertyType.toLowerCase()
      ? `${propertyType} (${projectType})`
      : propertyType
    : projectType;

  if (propertyLabel) specs.push(`• Property: ${propertyLabel}`);
  if (totalArea) specs.push(`• Built-up Area: ${totalArea} ${areaUnit}`);

  const layoutParts: string[] = [];
  if (bedrooms) layoutParts.push(formatBedrooms(bedrooms));
  if (bathrooms) layoutParts.push(formatBathrooms(bathrooms));
  if (floors) layoutParts.push(formatFloors(floors));
  if (layoutParts.length > 0) specs.push(`• Layout: ${layoutParts.join(", ")}`);

  if (selectedServices && selectedServices.length > 0) {
    specs.push(`• Services Required: ${selectedServices.join(", ")}`);
  }

  const timeParts: string[] = [];
  if (startDate) timeParts.push(`Start: ${startDate}`);
  if (completionDate) timeParts.push(`Target: ${completionDate}`);
  if (timeParts.length > 0) specs.push(`• Timeline: ${timeParts.join(" → ")}`);

  const locParts: string[] = [];
  if (fullAddress) locParts.push(fullAddress);
  if (city) locParts.push(city);
  if (state) locParts.push(state);
  if (pincode) locParts.push(`PIN: ${pincode}`);
  if (locParts.length > 0) specs.push(`• Site Location: ${locParts.join(", ")}`);

  if (budgetRange) specs.push(`• Estimated Budget: ${budgetRange}`);
  if (contactEmail && !contactEmail.toLowerCase().endsWith("@screww.in")) specs.push(`• Contact Email: ${contactEmail}`);

  // Hidden/Masked photo links so raw backend Supabase tokens / storage URLs are never leaked in text
  if (sanitizedImages.length > 0) {
    const photoLinks = sanitizedImages.map((imgUrl, i) => {
      const viewerUrl = `${publicOrigin()}/projects?viewPhoto=${encodeURIComponent(imgUrl)}`;
      return `[📷 View Photo ${i + 1}](${viewerUrl})`;
    });
    specs.push(`• Attached Drawings & Photos: ${photoLinks.join(" | ")}`);
  }

  const cleanUserDesc = description.trim();
  let result = "";

  if (cleanUserDesc) {
    result = `📝 Homeowner Project Note:\n"${cleanUserDesc}"\n\n`;
  }

  if (specs.length > 0) {
    result += `📋 PROJECT SPECIFICATIONS:\n${specs.join("\n")}`;
  }

  // Embed clean JSON metadata comment for lossless retrieval
  const meta: BriefMeta = {
    projectType,
    propertyType,
    totalArea,
    areaUnit,
    floors,
    bedrooms,
    bathrooms,
    startDate,
    completionDate,
    fullAddress,
    state,
    pincode,
    budgetRange,
    contactEmail,
    selectedServices,
    images: sanitizedImages.length > 0 ? sanitizedImages : undefined,
    visibility,
  };

  const metaTag = `\n<!-- BRIEF_META: ${JSON.stringify(meta)} -->`;
  return `${result}${metaTag}`;
}

/**
 * Formats a date string into human-friendly relative time (e.g. "Just now", "2h ago", "3d ago", "1w ago")
 */
export function formatRelativeTime(dateString?: string | null): string {
  if (!dateString) return "Recently";
  const date = new Date(dateString);
  const now = new Date();
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return date.toLocaleDateString("en-IN", { month: "short", day: "numeric" });
}

/**
 * Resolves whether a project is public or private.
 * Defaults to 'public' if not explicitly marked 'private'.
 */
export function getProjectVisibility(job: any): "public" | "private" {
  if (!job) return "public";
  if (job.visibility === "private" || job.visibility === "public") {
    return job.visibility;
  }
  try {
    const parsed = parseJobBrief(job);
    if (parsed.rawMeta?.visibility === "private" || parsed.rawMeta?.visibility === "public") {
      return parsed.rawMeta.visibility;
    }
  } catch { /* ignore */ }
  if (typeof window !== "undefined" && job.id) {
    try {
      const local = localStorage.getItem(`screww_project_visibility_${job.id}`);
      if (local === "private" || local === "public") return local as "public" | "private";
    } catch { /* ignore */ }
  }
  return "public";
}


