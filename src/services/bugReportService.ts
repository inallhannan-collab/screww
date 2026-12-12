import { supabase } from "@/integrations/supabase/client";
import { insertNotificationRow } from "@/services/notificationService";
import { toSentenceCase, toTitleCase } from "@/lib/textFormatters";

export interface BugReport {
  id: string;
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

export const LOCAL_BUG_REPORTS_KEY = "screww_bug_reports";
export const BUG_REPORTS_UPDATED_EVENT = "screww_bug_reports_updated";

export const isValidUUID = (str?: string | null): boolean => {
  if (!str) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
};

/**
 * Get all bug reports from local storage and support tickets
 */
export function getAllBugReports(): BugReport[] {
  try {
    const raw = localStorage.getItem(LOCAL_BUG_REPORTS_KEY);
    const bugList: BugReport[] = raw ? JSON.parse(raw) : [];

    // Also check support tickets for any category tagged as bug
    const supportRaw = localStorage.getItem("screww_support_tickets");
    if (supportRaw) {
      try {
        const supportTickets: any[] = JSON.parse(supportRaw);
        supportTickets.forEach((t) => {
          if (
            (t.category === "Bug Report" ||
              t.category === "Technical Bug / Issue" ||
              t.category?.toLowerCase().includes("bug")) &&
            !bugList.some((b) => b.id === t.id)
          ) {
            bugList.push({
              id: t.id,
              user_id: t.user_id,
              user_name: t.user_name || "User",
              user_email: t.user_email || "Not provided",
              user_phone: t.user_phone || "Not provided",
              feature_area: t.feature_area || "General",
              title: t.subject || "Reported Bug",
              description: t.message || "",
              severity: t.urgency === "high" ? "high" : "medium",
              status: t.status === "resolved" ? "resolved" : t.status === "in_progress" ? "investigating" : "open",
              admin_notes: t.admin_reply,
              created_at: t.created_at || new Date().toISOString(),
              updated_at: t.updated_at || new Date().toISOString(),
            });
          }
        });
      } catch { /* ignore */ }
    }

    // Sort newest first
    return bugList.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  } catch (err) {
    console.warn("Could not retrieve bug reports:", err);
    return [];
  }
}

/**
 * Fetch bug reports across devices via Supabase notifications store and merge with local cache
 */
export async function fetchAllBugReports(): Promise<BugReport[]> {
  const localList = getAllBugReports();
  const bugMap = new Map<string, BugReport>();

  localList.forEach((b) => {
    if (b.id) bugMap.set(b.id, b);
  });

  try {
    const { data: rows } = await supabase
      .from("notifications")
      .select("*")
      .eq("type", "bug_report")
      .order("created_at", { ascending: false });

    if (Array.isArray(rows)) {
      rows.forEach((row: any) => {
        const payload = row.data || {};
        const bugId = payload.id || `BUG-${row.id.substring(0, 6)}`;
        const bugFromNotif: BugReport = {
          id: bugId,
          user_id: payload.user_id || row.user_id,
          user_name: payload.user_name || "User",
          user_email: payload.user_email || "Not provided",
          user_phone: payload.user_phone || "Not provided",
          user_role: payload.user_role || "user",
          page_url: payload.page_url || "",
          feature_area: payload.feature_area || "General UI / Layout",
          title: payload.title || row.title || "Bug Report",
          description: payload.description || row.message || "",
          severity: payload.severity || "medium",
          status: payload.status || (row.is_read ? "resolved" : "open"),
          admin_notes: payload.admin_notes || payload.admin_reply,
          created_at: payload.created_at || row.created_at || new Date().toISOString(),
          updated_at: payload.updated_at || row.created_at || new Date().toISOString(),
        };

        const existing = bugMap.get(bugId);
        if (!existing) {
          bugMap.set(bugId, bugFromNotif);
        } else {
          bugMap.set(bugId, {
            ...bugFromNotif,
            ...existing,
            admin_notes: existing.admin_notes || bugFromNotif.admin_notes,
            status: existing.status !== "open" ? existing.status : bugFromNotif.status,
          });
        }
      });
    }
  } catch (err) {
    console.warn("Could not query notifications for bug reports:", err);
  }

  const merged = Array.from(bugMap.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  try {
    localStorage.setItem(LOCAL_BUG_REPORTS_KEY, JSON.stringify(merged));
  } catch { /* ignore */ }

  return merged;
}

/**
 * Get bug reports submitted by a specific user
 */
export function getUserBugReports(userId?: string | null, userEmail?: string | null): BugReport[] {
  const all = getAllBugReports();
  if (!userId && !userEmail) return [];

  return all.filter((b) => {
    if (userId && b.user_id === userId) return true;
    if (userEmail && !userEmail.endsWith("@screww.in") && b.user_email === userEmail) return true;
    return false;
  });
}

/**
 * Create a new bug report
 */
export async function createBugReport(params: {
  userId?: string;
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  userRole?: string;
  pageUrl?: string;
  featureArea: string;
  title: string;
  description: string;
  severity?: "low" | "medium" | "high" | "critical";
}): Promise<BugReport> {
  const bugId = `BUG-${Math.floor(100000 + Math.random() * 900000)}`;
  const now = new Date().toISOString();

  const newBug: BugReport = {
    id: bugId,
    user_id: params.userId,
    user_name: toTitleCase(params.userName?.trim() || "") || "User",
    user_email: params.userEmail?.trim() || "Not provided",
    user_phone: params.userPhone?.trim() || "Not provided",
    user_role: params.userRole || "user",
    page_url: params.pageUrl || window.location.pathname,
    feature_area: params.featureArea || "General",
    title: toSentenceCase(params.title.trim()),
    description: toSentenceCase(params.description.trim()),
    severity: params.severity || "medium",
    status: "open",
    created_at: now,
    updated_at: now,
  };

  // 1. Save to localStorage screww_bug_reports
  try {
    const existing = getAllBugReports();
    const updated = [newBug, ...existing.filter((b) => b.id !== bugId)];
    localStorage.setItem(LOCAL_BUG_REPORTS_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn("Failed saving bug report to localStorage:", err);
  }

  // 2. Also sync to screww_support_tickets so it automatically appears in existing admin ticket views
  try {
    const existingTicketsRaw = localStorage.getItem("screww_support_tickets");
    const tickets = existingTicketsRaw ? JSON.parse(existingTicketsRaw) : [];
    const bugTicket = {
      id: bugId,
      user_id: params.userId,
      user_name: newBug.user_name,
      user_email: newBug.user_email,
      user_phone: newBug.user_phone,
      category: "Bug Report",
      feature_area: newBug.feature_area,
      subject: `[Bug] ${newBug.title}`,
      message: `${newBug.description}\n\nFeature Area: ${newBug.feature_area}\nSeverity: ${newBug.severity.toUpperCase()}\nPage URL: ${newBug.page_url}`,
      urgency: newBug.severity === "critical" || newBug.severity === "high" ? "high" : "medium",
      status: "open",
      created_at: now,
      updated_at: now,
    };
    localStorage.setItem("screww_support_tickets", JSON.stringify([bugTicket, ...tickets]));
  } catch (err) { /* ignore */ }

  // 3. Persist to Supabase notifications table (guaranteed cross-device availability for admin portal)
  try {
    if (!isValidUUID(params.userId)) throw new Error("not signed in");
    const targetUserId = String(params.userId);
    await insertNotificationRow({
      target: targetUserId,
      type: "bug_report",
      title: `[Bug] ${newBug.title}`,
      message: `${newBug.description}\n\nSeverity: ${newBug.severity} | Area: ${newBug.feature_area}`,
      link: `/admin`,
      data: newBug as unknown as Record<string, unknown>,
    });
  } catch (notifErr) {
    console.warn("Could not write bug report to notifications table:", notifErr);
  }

  // 4. Non-blocking attempt to write to Supabase support_tickets table
  try {
    const insertPayload: any = {
      ticket_number: bugId,
      category: "Bug Report",
      subject: `[Bug] ${newBug.title}`,
      message: newBug.description,
      user_email: newBug.user_email,
      user_phone: newBug.user_phone,
      status: "open",
      priority: newBug.severity === "critical" || newBug.severity === "high" ? "high" : "medium",
    };
    if (isValidUUID(params.userId)) {
      insertPayload.user_id = params.userId;
    }
    await supabase.from("support_tickets").insert(insertPayload);
  } catch (dbErr) {
    // Non-blocking fallback
  }

  // 5. Dispatch events so open tabs / components update live
  window.dispatchEvent(new Event(BUG_REPORTS_UPDATED_EVENT));
  window.dispatchEvent(new Event("storage"));

  return newBug;
}

/**
 * Update bug report status and/or admin reply
 */
export async function updateBugReport(
  bugId: string,
  update: {
    status?: "open" | "investigating" | "resolved";
    admin_notes?: string;
  }
): Promise<void> {
  const now = new Date().toISOString();
  try {
    const all = getAllBugReports();
    const updated = all.map((b) => {
      if (b.id === bugId) {
        return {
          ...b,
          status: update.status !== undefined ? update.status : b.status,
          admin_notes: update.admin_notes !== undefined ? update.admin_notes : b.admin_notes,
          updated_at: now,
        };
      }
      return b;
    });
    localStorage.setItem(LOCAL_BUG_REPORTS_KEY, JSON.stringify(updated));

    // Also update screww_support_tickets
    const supportRaw = localStorage.getItem("screww_support_tickets");
    if (supportRaw) {
      try {
        const supportTickets: any[] = JSON.parse(supportRaw);
        const mapped = supportTickets.map((t) => {
          if (t.id === bugId) {
            return {
              ...t,
              status: update.status === "investigating" ? "in_progress" : update.status || t.status,
              admin_reply: update.admin_notes !== undefined ? update.admin_notes : t.admin_reply,
              updated_at: now,
            };
          }
          return t;
        });
        localStorage.setItem("screww_support_tickets", JSON.stringify(mapped));
      } catch { /* ignore */ }
    }

    // Update in Supabase notifications
    try {
      const { data: rows } = await supabase
        .from("notifications")
        .select("id, data")
        .eq("type", "bug_report");

      if (Array.isArray(rows)) {
        for (const row of rows) {
          const rd = (row.data ?? {}) as Record<string, any>; // notifications.data is free-form JSON
          if (rd && rd.id === bugId) {
            const updatedData = {
              ...rd,
              status: update.status !== undefined ? update.status : rd.status,
              admin_notes: update.admin_notes !== undefined ? update.admin_notes : rd.admin_notes,
              updated_at: now,
            };
            await supabase
              .from("notifications")
              .update({
                data: updatedData,
                is_read: update.status === "resolved",
              })
              .eq("id", row.id);
          }
        }
      }
    } catch { /* ignore */ }

    window.dispatchEvent(new Event(BUG_REPORTS_UPDATED_EVENT));
    window.dispatchEvent(new Event("storage"));
  } catch (err) {
    console.warn("Failed updating bug report:", err);
  }
}

/**
 * Delete a bug report
 */
export async function deleteBugReport(bugId: string): Promise<void> {
  try {
    const all = getAllBugReports();
    const filtered = all.filter((b) => b.id !== bugId);
    localStorage.setItem(LOCAL_BUG_REPORTS_KEY, JSON.stringify(filtered));

    const supportRaw = localStorage.getItem("screww_support_tickets");
    if (supportRaw) {
      try {
        const supportTickets: any[] = JSON.parse(supportRaw);
        const filteredSupport = supportTickets.filter((t) => t.id !== bugId);
        localStorage.setItem("screww_support_tickets", JSON.stringify(filteredSupport));
      } catch { /* ignore */ }
    }

    // Remove from Supabase notifications
    try {
      const { data: rows } = await supabase
        .from("notifications")
        .select("id, data")
        .eq("type", "bug_report");

      if (Array.isArray(rows)) {
        for (const row of rows) {
          const rd = (row.data ?? {}) as Record<string, any>; // notifications.data is free-form JSON
          if (rd && rd.id === bugId) {
            await supabase.from("notifications").delete().eq("id", row.id);
          }
        }
      }
    } catch { /* ignore */ }

    window.dispatchEvent(new Event(BUG_REPORTS_UPDATED_EVENT));
    window.dispatchEvent(new Event("storage"));
  } catch (err) {
    console.warn("Failed deleting bug report:", err);
  }
}
