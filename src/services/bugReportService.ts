import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { toSentenceCase, toTitleCase } from "@/lib/textFormatters";

/**
 * Bug reports from Settings are support tickets with category "Bug Report" (migration
 * 20261212000000_bug_reports.sql). The reporter creates and reads their own; admins read and manage
 * all of them through the existing support_tickets access rules.
 *
 * Older app versions stored a report in the reporter's browser and in a `bug_report` notification
 * addressed to the reporter. Those notifications are still read (admins can read every notification),
 * so nothing reported before this change is lost.
 */

export interface BugReport {
  id: string; // BUG-XXXXXX
  user_id?: string;
  user_name: string;
  user_email: string;
  user_phone: string;
  user_role?: string;
  page_url?: string;
  feature_area: string;
  title: string;
  description: string;
  severity: "low" | "medium" | "high" | "critical";
  status: "open" | "investigating" | "resolved";
  admin_notes?: string;
  admin_reply?: string;
  device_info?: string;
  resolved_at?: string;
  created_at: string;
  updated_at: string;
}

export const BUG_REPORT_CATEGORY = "Bug Report";
export const BUG_REPORTS_UPDATED_EVENT = "screww_bug_reports_updated";

/** Old versions kept every report, with reporters' contact details, in this browser key. */
const LEGACY_LOCAL_KEY = "screww_bug_reports";

type TicketRow = Tables<"support_tickets">;
type NotificationRow = Pick<Tables<"notifications">, "id" | "user_id" | "title" | "message" | "data" | "is_read" | "created_at">;

const SEVERITIES: ReadonlyArray<BugReport["severity"]> = ["low", "medium", "high", "critical"];

function toSeverity(value: unknown): BugReport["severity"] {
  const s = String(value ?? "").toLowerCase();
  return (SEVERITIES as readonly string[]).includes(s) ? (s as BugReport["severity"]) : "medium";
}

function toStatus(value: unknown): BugReport["status"] {
  const s = String(value ?? "").toLowerCase();
  if (s === "resolved" || s === "closed") return "resolved";
  if (s === "investigating" || s === "in_progress") return "investigating";
  return "open";
}

function fromTicket(row: TicketRow): BugReport {
  return {
    id: row.ticket_number || row.id,
    user_id: row.user_id ?? undefined,
    user_name: row.user_name || "User",
    user_email: row.user_email || "Not provided",
    user_phone: row.user_phone || "Not provided",
    page_url: row.page_url || "",
    feature_area: row.feature_area || "General",
    title: row.subject,
    description: row.message,
    severity: toSeverity(row.priority),
    status: toStatus(row.status),
    admin_notes: row.admin_reply ?? undefined,
    admin_reply: row.admin_reply ?? undefined,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function fromLegacyNotification(row: NotificationRow): BugReport {
  const p = (row.data && typeof row.data === "object" && !Array.isArray(row.data) ? row.data : {}) as Record<string, unknown>;
  const text = (key: string) => (typeof p[key] === "string" ? (p[key] as string) : "");
  const note = text("admin_notes") || text("admin_reply");
  return {
    id: text("id") || `BUG-${row.id.substring(0, 6)}`,
    user_id: text("user_id") || row.user_id || undefined,
    user_name: text("user_name") || "User",
    user_email: text("user_email") || "Not provided",
    user_phone: text("user_phone") || "Not provided",
    user_role: text("user_role") || undefined,
    page_url: text("page_url"),
    feature_area: text("feature_area") || "General",
    title: text("title") || row.title || "Bug report",
    description: text("description") || row.message || "",
    severity: toSeverity(p.severity),
    status: p.status ? toStatus(p.status) : row.is_read ? "resolved" : "open",
    admin_notes: note || undefined,
    admin_reply: note || undefined,
    created_at: text("created_at") || row.created_at,
    updated_at: text("updated_at") || row.created_at,
  };
}

function newestFirst(list: BugReport[]): BugReport[] {
  return list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

/** Drops the old browser copies; the database is the only store now. */
function clearLegacyLocalCopies(): void {
  try {
    localStorage.removeItem(LEGACY_LOCAL_KEY);
  } catch {
    /* storage unavailable */
  }
}

function announceChange(): void {
  window.dispatchEvent(new Event(BUG_REPORTS_UPDATED_EVENT));
}

async function legacyReports(userId?: string): Promise<{ row: NotificationRow; bug: BugReport }[]> {
  let query = supabase
    .from("notifications")
    .select("id, user_id, title, message, data, is_read, created_at")
    .eq("type", "bug_report");
  if (userId) query = query.eq("user_id", userId);
  const { data, error } = await query.order("created_at", { ascending: false });
  if (error || !data) return []; // old reports are a bonus; never hide the real list because of them
  return data.map((row) => ({ row, bug: fromLegacyNotification(row) }));
}

function merge(tickets: TicketRow[], legacy: BugReport[]): BugReport[] {
  const byId = new Map<string, BugReport>();
  legacy.forEach((b) => byId.set(b.id, b));
  tickets.forEach((t) => byId.set(t.ticket_number || t.id, fromTicket(t))); // the ticket wins
  return newestFirst(Array.from(byId.values()));
}

/** Every bug report, for the admin dashboard. Throws when the reports cannot be loaded. */
export async function fetchAllBugReports(): Promise<BugReport[]> {
  clearLegacyLocalCopies();
  const [{ data, error }, legacy] = await Promise.all([
    supabase
      .from("support_tickets")
      .select("*")
      .eq("category", BUG_REPORT_CATEGORY)
      .order("created_at", { ascending: false }),
    legacyReports(),
  ]);
  if (error) throw new Error(`Could not load bug reports: ${error.message}`);
  return merge(data ?? [], legacy.map((l) => l.bug));
}

/** The signed-in user's own reports, for Settings. */
export async function fetchMyBugReports(userId?: string | null): Promise<BugReport[]> {
  clearLegacyLocalCopies();
  if (!userId) return [];
  const [{ data, error }, legacy] = await Promise.all([
    supabase
      .from("support_tickets")
      .select("*")
      .eq("user_id", userId)
      .eq("category", BUG_REPORT_CATEGORY)
      .order("created_at", { ascending: false }),
    legacyReports(userId),
  ]);
  if (error) throw new Error(`Could not load your bug reports: ${error.message}`);
  return merge(data ?? [], legacy.map((l) => l.bug));
}

/** Saves a report. Throws with a message that is safe to show when it cannot be saved. */
export async function createBugReport(params: {
  userId?: string;
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  pageUrl?: string;
  featureArea: string;
  title: string;
  description: string;
  severity?: BugReport["severity"];
}): Promise<BugReport> {
  if (!params.userId) throw new Error("Please sign in to report a bug.");

  const { data, error } = await supabase
    .from("support_tickets")
    .insert({
      ticket_number: `BUG-${Math.floor(100000 + Math.random() * 900000)}`,
      user_id: params.userId,
      category: BUG_REPORT_CATEGORY,
      subject: toSentenceCase(params.title.trim()).slice(0, 200),
      message: toSentenceCase(params.description.trim()).slice(0, 5000),
      priority: params.severity || "medium",
      user_name: (toTitleCase(params.userName?.trim() || "") || "User").slice(0, 120),
      user_email: (params.userEmail?.trim() || "Not provided").slice(0, 320),
      user_phone: (params.userPhone?.trim() || "Not provided").slice(0, 40),
      feature_area: (params.featureArea || "General").slice(0, 100),
      // Path only: query strings can hold one-time codes.
      page_url: (params.pageUrl || window.location.pathname).split(/[?#]/)[0].slice(0, 500),
    })
    .select("*")
    .single();

  if (error || !data) {
    if (error?.hint === "rate_limited") throw new Error(error.message);
    throw new Error("Could not submit the bug report. Please check your connection and try again.");
  }
  announceChange();
  return fromTicket(data);
}

/** Admin: change the status and/or reply. Throws when nothing could be updated. */
export async function updateBugReport(
  bugId: string,
  update: { status?: BugReport["status"]; admin_notes?: string }
): Promise<void> {
  const patch: { status?: string; admin_reply?: string } = {};
  if (update.status !== undefined) patch.status = update.status;
  if (update.admin_notes !== undefined) patch.admin_reply = update.admin_notes;

  const { data, error } = await supabase
    .from("support_tickets")
    .update(patch)
    .eq("ticket_number", bugId)
    .eq("category", BUG_REPORT_CATEGORY)
    .select("id");
  if (error) throw new Error(`Could not update ${bugId}: ${error.message}`);

  if (!data?.length) {
    // A report from an older app version lives in a notification.
    const legacy = (await legacyReports()).filter((l) => l.bug.id === bugId);
    if (!legacy.length) throw new Error(`Bug report ${bugId} was not found.`);
    const now = new Date().toISOString();
    for (const { row } of legacy) {
      const old = (row.data && typeof row.data === "object" && !Array.isArray(row.data) ? row.data : {}) as Record<string, unknown>;
      const { error: legacyError } = await supabase
        .from("notifications")
        .update({
          data: {
            ...old,
            ...(update.status !== undefined ? { status: update.status } : {}),
            ...(update.admin_notes !== undefined ? { admin_notes: update.admin_notes } : {}),
            updated_at: now,
          },
          is_read: (update.status ?? toStatus(old.status)) === "resolved",
        })
        .eq("id", row.id);
      if (legacyError) throw new Error(`Could not update ${bugId}: ${legacyError.message}`);
    }
  }
  announceChange();
}

/** Admin: delete a report. Throws when it could not be deleted. */
export async function deleteBugReport(bugId: string): Promise<void> {
  const { error } = await supabase
    .from("support_tickets")
    .delete()
    .eq("ticket_number", bugId)
    .eq("category", BUG_REPORT_CATEGORY);
  if (error) throw new Error(`Could not delete ${bugId}: ${error.message}`);

  for (const { row } of (await legacyReports()).filter((l) => l.bug.id === bugId)) {
    const { error: legacyError } = await supabase.from("notifications").delete().eq("id", row.id);
    if (legacyError) throw new Error(`Could not delete ${bugId}: ${legacyError.message}`);
  }
  announceChange();
}
