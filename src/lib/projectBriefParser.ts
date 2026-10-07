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
  rawMeta?: BriefMeta;
  hasStructuredSpecs: boolean;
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
      hasStructuredSpecs: false,
    };
  }

  const rawDesc = job.description || "";
  let meta: BriefMeta | undefined;
  let cleanDesc = rawDesc;

  // 1. Check for embedded JSON metadata comment
  const metaMatch = rawDesc.match(/<!--\s*BRIEF_META:\s*({[\s\S]*?})\s*-->/);
  if (metaMatch) {
    try {
      meta = JSON.parse(metaMatch[1]);
      cleanDesc = rawDesc.replace(metaMatch[0], "").trim();
    } catch (e) {
      console.warn("Failed to parse embedded brief metadata:", e);
    }
  }

  // Extract from metadata if available
  let propertyType = meta?.propertyType;
  let areaDisplay = meta?.totalArea ? `${meta.totalArea} ${meta.areaUnit || "Sq Ft"}` : undefined;
  
  let layoutParts: string[] = [];
  if (meta?.bedrooms) layoutParts.push(`${meta.bedrooms} BHK`);
  if (meta?.bathrooms) layoutParts.push(`${meta.bathrooms} Baths`);
  if (meta?.floors) layoutParts.push(`${meta.floors} Floors`);
  let layoutDisplay = layoutParts.length > 0 ? layoutParts.join(" • ") : undefined;

  let timelineParts: string[] = [];
  if (meta?.startDate) timelineParts.push(`Start: ${meta.startDate}`);
  if (meta?.completionDate) timelineParts.push(`Target: ${meta.completionDate}`);
  let timelineDisplay = timelineParts.length > 0 ? timelineParts.join(" → ") : undefined;

  let locationParts: string[] = [];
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

  if (!contactEmail) {
    const emailMatch = cleanDesc.match(/(?:Contact Email|Email):\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i);
    if (emailMatch) contactEmail = emailMatch[1].trim();
  }

  if (!budgetDisplay) {
    const budMatch = cleanDesc.match(/(?:Estimated Budget|Rough Budget|- Rough Budget):\s*([^\n•]+)/i);
    if (budMatch) budgetDisplay = budMatch[1].trim();
  }

  // Extract clean description text excluding the spec bullet section if formatted
  let formattedBody = cleanDesc
    .replace(/(?:📋\s*)?DETAILED PROJECT SPECIFICATIONS:[\s\S]*$/i, "")
    .replace(/PROJECT BRIEF(?: - [^\n]+)?:[\s\S]*$/i, "")
    .trim();

  // If formattedBody became empty, use cleanDesc directly
  if (!formattedBody) {
    formattedBody = cleanDesc;
  }

  // Parse services
  const rawServices = job.trade_needed || "";
  const servicesList = rawServices
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const hasStructuredSpecs = Boolean(
    propertyType || areaDisplay || layoutDisplay || timelineDisplay || locationDisplay || meta
  );

  return {
    cleanDescription: formattedBody,
    propertyType,
    areaDisplay,
    layoutDisplay,
    timelineDisplay,
    locationDisplay,
    contactEmail,
    budgetDisplay: budgetDisplay || job.budget_range || "Open to Quotes",
    services: servicesList.length > 0 ? servicesList : ["General Contractor"],
    rawMeta: meta,
    hasStructuredSpecs,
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
  } = params;

  const specs: string[] = [];

  if (projectType) specs.push(`• Project Type: ${projectType}`);
  if (propertyType) specs.push(`• Property: ${propertyType}`);
  if (totalArea) specs.push(`• Built-up Area: ${totalArea} ${areaUnit}`);

  const layoutParts: string[] = [];
  if (bedrooms) layoutParts.push(`${bedrooms} BHK`);
  if (bathrooms) layoutParts.push(`${bathrooms} Baths`);
  if (floors) layoutParts.push(`${floors} Floors`);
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
  if (contactEmail) specs.push(`• Contact Email: ${contactEmail}`);

  let result = description.trim();

  if (specs.length > 0) {
    const specBlock = `\n\nDETAILED PROJECT SPECIFICATIONS:\n${specs.join("\n")}`;
    result = result ? `${result}${specBlock}` : `DETAILED PROJECT SPECIFICATIONS:\n${specs.join("\n")}`;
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

