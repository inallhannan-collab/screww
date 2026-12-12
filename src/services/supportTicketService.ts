import { supabase } from "@/integrations/supabase/client";
import { insertNotificationRow } from "@/services/notificationService";
import { toSentenceCase, toTitleCase } from "@/lib/textFormatters";

export interface SupportTicket {
  id: string; // TKT-XXXXXX
  notification_id?: string;
  user_id?: string;
  user_name: string;
  user_email: string;
  user_phone: string;
  category: string;
  subject: string;
  message: string;
  urgency: "low" | "medium" | "high";
  status: "open" | "in_progress" | "resolved";
  admin_reply?: string;
  created_at: string;
  updated_at: string;
}

export const LOCAL_SUPPORT_TICKETS_KEY = "screww_support_tickets";
export const SUPPORT_TICKETS_UPDATED_EVENT = "screww_support_tickets_updated";

// Default admin profile UUID in Supabase

const isBugReportCategory = (category?: string | null): boolean =>
  (category || "").trim().toLowerCase() === "bug report";

export const isValidUUID = (str?: string | null): boolean => {
  if (!str) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
};

/**
 * Synchronously read cached tickets from localStorage
 */
export function getLocalSupportTickets(): SupportTicket[] {
  try {
    const raw = localStorage.getItem(LOCAL_SUPPORT_TICKETS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.warn("Failed to parse local support tickets:", err);
    return [];
  }
}

/**
 * Fetch all tickets from Supabase (both support_tickets and notifications store)
 * and merge with local tickets, ensuring any user submission on any device is visible.
 */
export async function fetchAllSupportTickets(): Promise<SupportTicket[]> {
  const localList = getLocalSupportTickets();
  const ticketMap = new Map<string, SupportTicket>();

  // 1. Index local tickets first
  localList.forEach((t) => {
    if (t.id) ticketMap.set(t.id, t);
  });

  // 2. Fetch from Supabase notifications store (reliable across all devices & roles)
  try {
    const { data: notifData } = await supabase
      .from("notifications")
      .select("*")
      .eq("type", "support_ticket")
      .order("created_at", { ascending: false });

    if (Array.isArray(notifData)) {
      notifData.forEach((row: any) => {
        const payload = row.data || {};
        const ticketId = payload.id || payload.ticket_id || payload.ticket_number || `TKT-${row.id.substring(0, 6)}`;
        
        const ticketFromNotif: SupportTicket = {
          id: ticketId,
          notification_id: row.id,
          user_id: payload.user_id || row.user_id,
          user_name: payload.user_name || "User",
          user_email: payload.user_email || "Not provided",
          user_phone: payload.user_phone || "Not provided",
          category: payload.category || "General Inquiry",
          subject: payload.subject || row.title || "Support Request",
          message: payload.message || row.message || "",
          urgency: payload.urgency || "medium",
          status: payload.status || (row.is_read ? "in_progress" : "open"),
          admin_reply: payload.admin_reply,
          created_at: payload.created_at || row.created_at || new Date().toISOString(),
          updated_at: payload.updated_at || row.created_at || new Date().toISOString(),
        };

        const existing = ticketMap.get(ticketId);
        if (!existing) {
          ticketMap.set(ticketId, ticketFromNotif);
        } else {
          // Merge keeping newest updates or admin replies
          ticketMap.set(ticketId, {
            ...ticketFromNotif,
            ...existing,
            notification_id: row.id,
            admin_reply: existing.admin_reply || ticketFromNotif.admin_reply,
            status: existing.status !== "open" ? existing.status : ticketFromNotif.status,
          });
        }
      });
    }
  } catch (err) {
    console.warn("Could not query notifications for support tickets:", err);
  }

  // 3. Fetch from Supabase support_tickets table
  try {
    const { data: dbTickets } = await supabase
      .from("support_tickets")
      .select("*")
      .order("created_at", { ascending: false });

    if (Array.isArray(dbTickets)) {
      dbTickets.forEach((row: any) => {
        const ticketId = row.ticket_number || row.id;
        const fromDb: SupportTicket = {
          id: ticketId,
          user_id: row.user_id,
          user_name: row.user_name || "User",
          user_email: row.user_email || "Not provided",
          user_phone: row.user_phone || "Not provided",
          category: row.category || "General Inquiry",
          subject: row.subject || "Support Request",
          message: row.message || "",
          urgency: row.priority === "high" ? "high" : "medium",
          status: row.status || "open",
          admin_reply: row.admin_reply,
          created_at: row.created_at || new Date().toISOString(),
          updated_at: row.updated_at || new Date().toISOString(),
        };

        const existing = ticketMap.get(ticketId);
        if (!existing) {
          ticketMap.set(ticketId, fromDb);
        } else {
          ticketMap.set(ticketId, {
            ...fromDb,
            ...existing,
            admin_reply: existing.admin_reply || fromDb.admin_reply,
            status: existing.status !== "open" ? existing.status : fromDb.status,
          });
        }
      });
    }
  } catch (err) {
    console.warn("Could not query support_tickets table:", err);
  }

  // Bug reports (category "Bug Report") are listed in the admin Bugs tab, not here.
  const merged = Array.from(ticketMap.values())
    .filter((t) => !isBugReportCategory(t.category))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  // Update local cache
  try {
    localStorage.setItem(LOCAL_SUPPORT_TICKETS_KEY, JSON.stringify(merged));
  } catch { /* ignore */ }

  return merged;
}

/**
 * DPDP Act Strict User Isolation:
 * Fetches ONLY the support tickets belonging to the requested user.
 * Prevents any user from accessing or querying other users' support inquiries.
 */
export async function fetchUserSupportTickets(
  userId?: string | null,
  userEmail?: string | null
): Promise<SupportTicket[]> {
  if (!userId && !userEmail) return [];

  const localList = getLocalSupportTickets().filter((t) => {
    if (userId && t.user_id === userId) return true;
    if (userEmail && t.user_email && !userEmail.toLowerCase().endsWith("@screww.in") && t.user_email.toLowerCase() === userEmail.toLowerCase()) return true;
    return false;
  });

  const ticketMap = new Map<string, SupportTicket>();
  localList.forEach((t) => {
    if (t.id) ticketMap.set(t.id, t);
  });

  // Query notifications store strictly scoped to the user
  if (userId) {
    try {
      const { data: notifData } = await supabase
        .from("notifications")
        .select("*")
        .eq("type", "support_ticket")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

      if (Array.isArray(notifData)) {
        notifData.forEach((row: any) => {
          const payload = row.data || {};
          const ticketId = payload.id || payload.ticket_id || payload.ticket_number || `TKT-${row.id.substring(0, 6)}`;
          
          const ticketFromNotif: SupportTicket = {
            id: ticketId,
            notification_id: row.id,
            user_id: payload.user_id || row.user_id,
            user_name: payload.user_name || "User",
            user_email: payload.user_email || "Not provided",
            user_phone: payload.user_phone || "Not provided",
            category: payload.category || "General Inquiry",
            subject: payload.subject || row.title || "Support Request",
            message: payload.message || row.message || "",
            urgency: payload.urgency || "medium",
            status: payload.status || (row.is_read ? "in_progress" : "open"),
            admin_reply: payload.admin_reply,
            created_at: payload.created_at || row.created_at || new Date().toISOString(),
            updated_at: payload.updated_at || row.created_at || new Date().toISOString(),
          };

          const existing = ticketMap.get(ticketId);
          if (!existing) {
            ticketMap.set(ticketId, ticketFromNotif);
          } else {
            ticketMap.set(ticketId, {
              ...ticketFromNotif,
              ...existing,
              notification_id: row.id,
              admin_reply: existing.admin_reply || ticketFromNotif.admin_reply,
              status: existing.status !== "open" ? existing.status : ticketFromNotif.status,
            });
          }
        });
      }
    } catch (err) {
      console.warn("Could not query user notifications for support tickets:", err);
    }

    // Query support_tickets table strictly scoped to user_id
    try {
      const { data: dbTickets } = await supabase
        .from("support_tickets")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

      if (Array.isArray(dbTickets)) {
        dbTickets.forEach((row: any) => {
          const ticketId = row.ticket_number || row.id;
          const fromDb: SupportTicket = {
            id: ticketId,
            user_id: row.user_id,
            user_name: row.user_name || "User",
            user_email: row.user_email || "",
            user_phone: row.user_phone || "",
            category: row.category || "General Inquiry",
            subject: row.subject || "Support Ticket",
            message: row.message || "",
            urgency: row.urgency || "medium",
            status: row.status || "open",
            admin_reply: row.admin_reply,
            created_at: row.created_at,
            updated_at: row.updated_at || row.created_at,
          };

          const existing = ticketMap.get(ticketId);
          if (!existing) {
            ticketMap.set(ticketId, fromDb);
          } else {
            ticketMap.set(ticketId, {
              ...fromDb,
              ...existing,
              admin_reply: existing.admin_reply || fromDb.admin_reply,
              status: existing.status !== "open" ? existing.status : fromDb.status,
            });
          }
        });
      }
    } catch (err) {
      console.warn("Could not query user support_tickets table:", err);
    }
  }

  return Array.from(ticketMap.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

/**
 * Create a new support ticket and broadcast to Supabase + LocalStorage
 */
export async function createSupportTicket(data: {
  userId?: string;
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  category: string;
  subject: string;
  message: string;
  urgency?: "low" | "medium" | "high";
}): Promise<SupportTicket> {
  const cleanSubject = toSentenceCase(data.subject.trim());
  const cleanMessage = toSentenceCase(data.message.trim());
  const cleanName = toTitleCase(data.userName?.trim() || "") || "User";

  const ticketId = `TKT-${Math.floor(100000 + Math.random() * 900000)}`;
  const now = new Date().toISOString();

  const newTicket: SupportTicket = {
    id: ticketId,
    user_id: data.userId,
    user_name: cleanName,
    user_email: data.userEmail?.trim() || "Not provided",
    user_phone: data.userPhone?.trim() || "Not provided",
    category: data.category || "General Inquiry",
    subject: cleanSubject,
    message: cleanMessage,
    urgency: data.urgency || "medium",
    status: "open",
    created_at: now,
    updated_at: now,
  };

  // 1. Save to localStorage immediately
  try {
    const existing = getLocalSupportTickets();
    localStorage.setItem(LOCAL_SUPPORT_TICKETS_KEY, JSON.stringify([newTicket, ...existing]));
  } catch (err) {
    console.warn("Failed saving ticket to localStorage:", err);
  }

  // 2. Persist to Supabase notifications table (guaranteed cross-device availability for admin portal)
  try {
    if (!isValidUUID(data.userId)) throw new Error("not signed in");
    const targetUserId = String(data.userId);
    const notificationId = await insertNotificationRow({
      target: targetUserId,
      type: "support_ticket",
      title: `Support Ticket #${ticketId}: ${cleanSubject}`,
      message: `${cleanMessage}\n\nCategory: ${newTicket.category} | Submitter: ${cleanName} (${newTicket.user_phone})`,
      link: `/admin`,
      data: newTicket as unknown as Record<string, unknown>,
    });

    if (notificationId) {
      newTicket.notification_id = notificationId;
    }
  } catch (notifErr) {
    console.warn("Could not write ticket to notifications table:", notifErr);
  }

  // 3. Attempt direct insert into support_tickets table with valid schema
  try {
    const insertPayload: any = {
      ticket_number: ticketId,
      category: newTicket.category,
      subject: cleanSubject,
      message: cleanMessage,
      user_name: newTicket.user_name.slice(0, 120),
      user_email: newTicket.user_email,
      user_phone: newTicket.user_phone,
      status: "open",
      priority: newTicket.urgency,
    };
    if (isValidUUID(data.userId)) {
      insertPayload.user_id = data.userId;
    }
    await supabase.from("support_tickets").insert(insertPayload);
  } catch (dbErr) {
    // Non-blocking fallback
  }

  // 4. Dispatch browser events for live UI updates
  window.dispatchEvent(new Event(SUPPORT_TICKETS_UPDATED_EVENT));
  window.dispatchEvent(new Event("storage"));

  return newTicket;
}

/**
 * Update ticket status and/or admin reply in localStorage and Supabase
 */
export async function updateSupportTicket(
  ticketId: string,
  updates: {
    status?: "open" | "in_progress" | "resolved";
    adminReply?: string;
  }
): Promise<void> {
  const now = new Date().toISOString();

  // 1. Update localStorage
  try {
    const all = getLocalSupportTickets();
    const updated = all.map((t) =>
      t.id === ticketId
        ? {
            ...t,
            status: updates.status || t.status,
            admin_reply: updates.adminReply !== undefined ? updates.adminReply : t.admin_reply,
            updated_at: now,
          }
        : t
    );
    localStorage.setItem(LOCAL_SUPPORT_TICKETS_KEY, JSON.stringify(updated));
  } catch (err) { /* ignore */ }

  // 2. Update Supabase support_tickets table
  try {
    const dbPayload: any = { updated_at: now };
    if (updates.status) dbPayload.status = updates.status;
    if (updates.adminReply !== undefined) dbPayload.admin_reply = updates.adminReply;

    await supabase
      .from("support_tickets")
      .update(dbPayload)
      .eq("ticket_number", ticketId);
  } catch (dbErr) { /* ignore */ }

  // 3. Update Supabase notifications table
  try {
    const { data: rows } = await supabase
      .from("notifications")
      .select("id, data")
      .eq("type", "support_ticket");

    if (Array.isArray(rows)) {
      for (const row of rows) {
        const rd = (row.data ?? {}) as Record<string, any>; // notifications.data is free-form JSON
        if (rd && (rd.id === ticketId || rd.ticket_number === ticketId)) {
          const updatedData = {
            ...rd,
            status: updates.status || rd.status,
            admin_reply: updates.adminReply !== undefined ? updates.adminReply : rd.admin_reply,
            updated_at: now,
          };
          await supabase
            .from("notifications")
            .update({
              data: updatedData,
              is_read: updates.status === "resolved",
            })
            .eq("id", row.id);
        }
      }
    }
  } catch (notifErr) { /* ignore */ }

  // 4. Dispatch events
  window.dispatchEvent(new Event(SUPPORT_TICKETS_UPDATED_EVENT));
  window.dispatchEvent(new Event("storage"));
}

/**
 * Delete a support ticket
 */
export async function deleteSupportTicket(ticketId: string): Promise<void> {
  // 1. Remove from localStorage
  try {
    const all = getLocalSupportTickets();
    localStorage.setItem(LOCAL_SUPPORT_TICKETS_KEY, JSON.stringify(all.filter((t) => t.id !== ticketId)));
  } catch (err) { /* ignore */ }

  // 2. Remove from Supabase support_tickets table
  try {
    await supabase.from("support_tickets").delete().eq("ticket_number", ticketId);
  } catch (err) { /* ignore */ }

  // 3. Remove from notifications
  try {
    const { data: rows } = await supabase
      .from("notifications")
      .select("id, data")
      .eq("type", "support_ticket");

    if (Array.isArray(rows)) {
      for (const row of rows) {
        const rd = (row.data ?? {}) as Record<string, any>; // notifications.data is free-form JSON
        if (rd && (rd.id === ticketId || rd.ticket_number === ticketId)) {
          await supabase.from("notifications").delete().eq("id", row.id);
        }
      }
    }
  } catch (err) { /* ignore */ }

  window.dispatchEvent(new Event(SUPPORT_TICKETS_UPDATED_EVENT));
  window.dispatchEvent(new Event("storage"));
}
