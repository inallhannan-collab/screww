/**
 * Contractor dashboard: project-request parsing and shared types.
 * Moved out of src/pages/ContractorDashboard.tsx (no behaviour change).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

export const CATEGORIES = [
  { value: "builder", label: "Builder / Construction Firm" },
  { value: "electrician", label: "Electrician" },
  { value: "carpenter", label: "Carpenter" },
  { value: "plumber", label: "Plumber" },
  { value: "mason", label: "Mason" },
  { value: "painter", label: "Painter" },
  { value: "tiler", label: "Tiler & Flooring" },
  { value: "interior_designer", label: "Interior Designer" },
  { value: "architect", label: "Architect / Planner" },
  { value: "other", label: "Other Construction Trade (Custom)" },
];

export interface ProjectRequest {
  id: string;
  contractor_id: string;
  homeowner_id: string;
  title: string;
  description: string;
  status: string;
  created_at: string;
  updated_at?: string;
  price_estimate?: number;
  start_date?: string | null;
  end_date?: string | null;
  city?: string | null;
  timeline?: string | null;
  customer_name?: string;
  customer_phone?: string;
  customer_email?: string;
  profiles?: {
    full_name: string | null;
    phone: string | null;
    email: string | null;
  };
  [key: string]: any;
}


type ParsedRequestDetails = NonNullable<ReturnType<typeof parseProjectRequestDetailsImpl>>;

/** Returns null only when called without a request. */
export function parseProjectRequestDetails(req: object): ParsedRequestDetails;
export function parseProjectRequestDetails(req: null | undefined): null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseProjectRequestDetails(req: any) {
  return parseProjectRequestDetailsImpl(req);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseProjectRequestDetailsImpl(req: any) {
  if (!req) return null;

  const rawDesc = String(req.description || "");
  const title = String(req.title || "Project Request").replace(/<!--[\s\S]*?-->/g, "").trim();

  // 1. Extract embedded JSON metadata if present
  let meta: any = null;
  const metaMatch = rawDesc.match(/<!--\s*BRIEF_META:\s*({[\s\S]*?})\s*-->/);
  if (metaMatch) {
    try {
      meta = JSON.parse(metaMatch[1]);
    } catch (e) {
      console.warn("Failed to parse embedded brief meta", e);
    }
  }

  // 2. Strip all HTML comments, internal tags, and approval markers
  const cleanDesc = rawDesc
    .replace(/\[APPROVED_BY_CONTRACTOR\]/g, "")
    .replace(/\[APPROVED_BY_HOMEOWNER\]/g, "")
    .replace(/\[COMPLETION_REQUESTED:[^\]]*\]/g, "")
    .replace(/\[COMPLETION_CONFIRMED:[^\]]*\]/g, "")
    .replace(/\[CONCERN_RAISED:[^\]]*\]/g, "")
    .replace(/\[AUTO_CONFIRMED\]/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();

  // 3. Extract Work/Project Type
  let projectType = meta?.projectType || meta?.propertyType;
  if (!projectType) {
    const typeMatch = cleanDesc.match(/(?:- Type|Type|Project Type|Trade):\s*([^\n•]+)/i);
    if (typeMatch) projectType = typeMatch[1].trim();
  }
  if (!projectType && req.trade_needed) {
    projectType = req.trade_needed;
  }
  if (!projectType) {
    const cleanedTitle = title.replace(/\s*(?:Brief|Quote Request for)\s*/gi, "").trim();
    if (cleanedTitle && cleanedTitle !== title) projectType = cleanedTitle;
  }
  if (!projectType) projectType = "General Work";

  // 4. Extract Budget
  let budget = meta?.budgetRange || (req.price_estimate ? `₹${Number(req.price_estimate).toLocaleString('en-IN')}` : null) || req.budget_range;
  if (!budget) {
    const budgetMatch = cleanDesc.match(/(?:- Rough Budget|Rough Budget|Estimated Budget|Budget):\s*([^\n•]+)/i);
    if (budgetMatch) budget = budgetMatch[1].trim();
  }
  if (!budget) budget = "Quote Discussion";

  // 5. Extract Timeline
  let timeline = meta?.startDate || req.timeline || req.urgency;
  if (!timeline) {
    const timeMatch = cleanDesc.match(/(?:- Timeline|Timeline|Timeline:):\s*([^\n•]+)/i);
    if (timeMatch) timeline = timeMatch[1].trim();
  }
  if (!timeline) timeline = "Flexible";

  // 6. Extract Location / City / Pincode
  let location = meta?.fullAddress || (meta?.pincode ? `PIN: ${meta.pincode}` : null);
  if (!location) {
    const pinMatch = cleanDesc.match(/(?:- Location Pincode|Location Pincode|PIN|Pincode|City):\s*([^\n•]+)/i);
    if (pinMatch) location = pinMatch[1].trim();
  }
  if (!location && req.city) {
    location = req.city;
  }
  if (!location) location = "Site location on inquiry";

  // 7. Extract Property Type / Area / Layout if available
  const propertySpecs: string[] = [];
  if (meta?.propertyType && meta.propertyType !== projectType) propertySpecs.push(meta.propertyType);
  if (meta?.totalArea) propertySpecs.push(`${meta.totalArea} ${meta.areaUnit || 'Sq Ft'}`);
  if (meta?.bedrooms) propertySpecs.push(`${meta.bedrooms} BHK`);
  if (meta?.floors) propertySpecs.push(`${meta.floors} Floors`);
  const propertyDetails = propertySpecs.length > 0 ? propertySpecs.join(" • ") : null;

  // 8. Extract Notes / Detailed Scope of Work
  let notes = "";
  const notesMatch = cleanDesc.match(/(?:- Notes|Notes|Scope):\s*([\s\S]*)/i);
  if (notesMatch && notesMatch[1].trim()) {
    notes = notesMatch[1].trim();
  } else {
    const lines = cleanDesc.split("\n");
    const remainingLines = lines.filter(line => {
      const trimmed = line.trim();
      if (!trimmed) return false;
      if (/^PROJECT BRIEF/i.test(trimmed)) return false;
      if (/^Accepted Contractor Proposal/i.test(trimmed)) return false;
      if (/^Trade:[^\n]*/i.test(trimmed)) return false;
      if (/^Budget:[^\n]*/i.test(trimmed)) return false;
      if (/^City:[^\n]*/i.test(trimmed)) return false;
      if (/^Scope:/i.test(trimmed)) return false;
      if (/^(?:•|-)\s*(?:Type|Project Type|Rough Budget|Estimated Budget|Timeline|Location Pincode|Site Location|PIN|Contact Email|Visibility)/i.test(trimmed)) return false;
      if (/^General quote request for/i.test(trimmed)) return false;
      return true;
    });
    notes = remainingLines.join("\n").trim();
  }

  // Strip any lingering visibility lines from existing saved records
  if (notes) {
    notes = notes
      .replace(/^[•-]?\s*Visibility:[^\n]*\n?/gim, "")
      .replace(/\n[•-]?\s*Visibility:[^\n]*/gim, "")
      .trim();
  }

  if (!notes || notes.length < 3) {
    if (/quote request/i.test(title) || /quote request/i.test(rawDesc)) {
      notes = "Direct quote and consultation request submitted by the homeowner for your profile. Please review the project specifications above and connect with the homeowner directly via call or chat.";
    } else {
      notes = "Homeowner submitted this inquiry with the specifications listed above. Please contact the client directly to discuss site visit and project scope.";
    }
  }

  // Clean title for display
  const cleanTitle = title
    .replace(/\[.*?\]/g, "")
    .replace(/<!--.*?-->/g, "")
    .trim();

  // 9. Client profile details
  const clientProfile = Array.isArray(req.profiles) ? req.profiles[0] : req.profiles;
  const rawPhone = req.customer_phone || clientProfile?.phone || "";
  const clientPhone = rawPhone.replace(/\D/g, "").slice(-10);
  const rawEmail = req.customer_email || clientProfile?.email || "";
  const isSyntheticEmail = Boolean(rawEmail && rawEmail.toLowerCase().endsWith("@screww.in"));
  const clientEmail = !isSyntheticEmail ? rawEmail : "";
  const customerName = req.customer_name || clientProfile?.full_name || "Homeowner";

  return {
    cleanTitle,
    projectType,
    budget,
    timeline,
    location,
    propertyDetails,
    notes,
    customerName,
    clientPhone,
    clientEmail,
  };
}
