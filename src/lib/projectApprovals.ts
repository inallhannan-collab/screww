import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { createNotification } from "@/services/notificationService";
import { parseJobBrief } from "@/lib/projectBriefParser";
import { getNowIST } from "@/lib/timeUtils";

export interface BriefApprovalState {
  contractorApproved: boolean;
  homeownerApproved: boolean;
  isBothApproved: boolean;
  isRejected: boolean;
  cleanDescription: string;
  specsSummary?: string;
  fullCleanBrief?: string;
  propertyType?: string;
  areaDisplay?: string;
  layoutDisplay?: string;
}

/**
 * Parses approval state from project request description and status
 */
export function getBriefApprovalState(req: { description?: string | null; status?: string }): BriefApprovalState {
  const desc = req?.description || "";
  const status = req?.status || "pending";
  const isExplicitlyAccepted = status === "accepted" || status === "in_progress" || status === "completed";
  const isRejected = status === "rejected";

  const contractorApproved = isExplicitlyAccepted || desc.includes("[APPROVED_BY_CONTRACTOR]");
  const homeownerApproved = isExplicitlyAccepted || desc.includes("[APPROVED_BY_HOMEOWNER]");
  const isBothApproved = isExplicitlyAccepted || (contractorApproved && homeownerApproved);

  // Strip all approval tags, completion tags, and all HTML comments (including <!-- BRIEF_META: ... -->)
  const stripped = desc
    .replace(/\[APPROVED_BY_CONTRACTOR\]/g, "")
    .replace(/\[APPROVED_BY_HOMEOWNER\]/g, "")
    .replace(/\[COMPLETION_REQUESTED:[^\]]*\]/g, "")
    .replace(/\[COMPLETION_CONFIRMED:[^\]]*\]/g, "")
    .replace(/\[CONCERN_RAISED:[^\]]*\]/g, "")
    .replace(/\[AUTO_CONFIRMED\]/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();

  // Parse structured data using projectBriefParser
  const parsed = parseJobBrief({ description: stripped });

  let cleanDescription = parsed.cleanDescription || "";

  // If cleanDescription is empty, extract scope or fallback to stripped
  if (!cleanDescription) {
    if (/Accepted Contractor Proposal/i.test(stripped)) {
      const scopeMatch = stripped.match(/Scope:\s*([\s\S]*?)(?:DETAILED PROJECT SPECIFICATIONS:|$)/i);
      cleanDescription = scopeMatch ? scopeMatch[1].trim() : "";
    }
  }

  // Build clean specs summary line (e.g. "Villa · 2456 Sq Ft · 3 BHK")
  const specParts: string[] = [];
  if (parsed.propertyType) specParts.push(parsed.propertyType);
  if (parsed.areaDisplay) specParts.push(parsed.areaDisplay);
  if (parsed.layoutDisplay) specParts.push(parsed.layoutDisplay);
  const specsSummary = specParts.join(" · ");

  // Full clean brief without any HTML comments or duplicate tags
  const fullCleanBrief = stripped;

  return {
    contractorApproved,
    homeownerApproved,
    isBothApproved,
    isRejected,
    cleanDescription: cleanDescription || specsSummary || fullCleanBrief,
    specsSummary,
    fullCleanBrief,
    propertyType: parsed.propertyType,
    areaDisplay: parsed.areaDisplay,
    layoutDisplay: parsed.layoutDisplay,
  };
}

export interface ProjectCompletionState {
  isCompletionRequested: boolean;
  completionRequestedAt: string | null;
  isMutualCompleted: boolean;
  isConcernRaised: boolean;
  concernNote: string | null;
  autoConfirmDaysRemaining: number | null;
  isAutoConfirmed: boolean;
}

/**
 * Parses mutual completion status:
 * 1. Contractor marks 'completion_requested'
 * 2. Homeowner confirms completion or raises a concern
 * 3. Auto-confirms after 7 days if no concern is raised
 */
export function getProjectCompletionState(req: {
  description?: string | null;
  status?: string;
  updated_at?: string;
  created_at?: string;
}): ProjectCompletionState {
  const desc = req?.description || "";
  const status = req?.status || "pending";

  const isCompletionRequested = status === "completion_requested" || desc.includes("[COMPLETION_REQUESTED");
  const isMutualCompleted = status === "completed";
  const isConcernRaised = status === "concern_raised" || desc.includes("[CONCERN_RAISED");
  const isAutoConfirmed = desc.includes("[AUTO_CONFIRMED]");

  // Extract completion request timestamp
  let completionRequestedAt: string | null = null;
  const reqMatch = desc.match(/\[COMPLETION_REQUESTED:([^\]]+)\]/);
  if (reqMatch && reqMatch[1]) {
    completionRequestedAt = reqMatch[1];
  } else if (isCompletionRequested && req.updated_at) {
    completionRequestedAt = req.updated_at;
  }

  // Extract concern note if present
  let concernNote: string | null = null;
  const concernMatch = desc.match(/\[CONCERN_RAISED:([^:]+):([^\]]+)\]/);
  if (concernMatch && concernMatch[2]) {
    concernNote = concernMatch[2];
  }

  // Calculate 7-day auto-confirm countdown
  let autoConfirmDaysRemaining: number | null = null;
  if (isCompletionRequested && completionRequestedAt && !isMutualCompleted && !isConcernRaised) {
    try {
      const requestTime = new Date(completionRequestedAt).getTime();
      const elapsedMs = Date.now() - requestTime;
      const elapsedDays = Math.floor(elapsedMs / (24 * 60 * 60 * 1000));
      autoConfirmDaysRemaining = Math.max(0, 7 - elapsedDays);
    } catch {
      autoConfirmDaysRemaining = 7;
    }
  }

  return {
    isCompletionRequested,
    completionRequestedAt,
    isMutualCompleted,
    isConcernRaised,
    concernNote,
    autoConfirmDaysRemaining,
    isAutoConfirmed,
  };
}

/**
 * Handles approving a project request by contractor or homeowner.
 * If both have approved, sets status to 'accepted' so it moves to active My Projects.
 */
export async function handleApproveProjectRequest(
  req: { id: string; description?: string | null; status?: string; [key: string]: any },
  approverRole: "contractor" | "homeowner",
  onSuccess?: () => void
): Promise<boolean> {
  try {
    const currentState = getBriefApprovalState(req);
    let desc = req.description || "";

    let willBothBeApproved = false;

    if (approverRole === "contractor") {
      if (!desc.includes("[APPROVED_BY_CONTRACTOR]")) {
        desc = `${desc.trim()}\n[APPROVED_BY_CONTRACTOR]`;
      }
      willBothBeApproved = currentState.homeownerApproved;
    } else {
      if (!desc.includes("[APPROVED_BY_HOMEOWNER]")) {
        desc = `${desc.trim()}\n[APPROVED_BY_HOMEOWNER]`;
      }
      willBothBeApproved = currentState.contractorApproved;
    }

    const newStatus = willBothBeApproved ? "accepted" : "pending";

    const { error } = await supabase
      .from("project_requests")
      .update({
        description: desc,
        status: newStatus,
        updated_at: getNowIST(),
      })
      .eq("id", req.id);

    if (error) throw error;

    // Dispatch real-time and persistent notification to the counterparty
    try {
      let contractorId = (req as any).contractor_id;
      let homeownerId = (req as any).homeowner_id;
      let projectTitle = (req as any).project_title || (req as any).title || "Project";

      if (!contractorId || !homeownerId) {
        const { data: dbReq } = await supabase
          .from("project_requests")
          .select("contractor_id, homeowner_id, title")
          .eq("id", req.id)
          .single();
        if (dbReq) {
          contractorId = contractorId || dbReq.contractor_id;
          homeownerId = homeownerId || dbReq.homeowner_id;
          projectTitle = (req as any).project_title || (req as any).title || dbReq.title || "Project";
        }
      }

      if (approverRole === "homeowner") {
        if (contractorId) {
          let contractorUserId = contractorId;
          try {
            const { data: prof } = await supabase
              .from("contractor_profiles")
              .select("id, user_id")
              .or(`id.eq.${contractorId},user_id.eq.${contractorId}`)
              .maybeSingle();
            if (prof?.user_id) {
              contractorUserId = prof.user_id;
            }
          } catch (e) { /* ignore */ }

          createNotification({
            userId: contractorUserId,
            type: willBothBeApproved ? "project_status_update" : "proposal_accepted",
            title: willBothBeApproved ? "Project Fully Approved" : "Proposal Accepted by Homeowner",
            message: willBothBeApproved
              ? `Both you and the homeowner approved '${projectTitle}'. Work can now begin!`
              : `The homeowner has accepted and approved your proposal for '${projectTitle}'.`,
            link: "/contractor-dashboard?tab=requests",
            data: { requestId: req.id, projectTitle, status: newStatus, contractorProfileId: contractorId },
          }).catch(console.warn);
        }
      } else {
        if (homeownerId) {
          createNotification({
            userId: homeownerId,
            type: willBothBeApproved ? "project_status_update" : "proposal_accepted",
            title: willBothBeApproved ? "Project Fully Approved" : "Action Needed: Your Decision Needed",
            message: willBothBeApproved
              ? `Both parties have approved '${projectTitle}'. It is now live in Project Progress!`
              : `The contractor has accepted and approved '${projectTitle}'. Please review and submit your decision!`,
            link: "/homeowner-dashboard?tab=approvals",
            data: { requestId: req.id, projectTitle, status: newStatus },
          }).catch(console.warn);
        }
      }
    } catch (notifErr) {
      console.warn("Could not dispatch approval notification:", notifErr);
    }

    if (willBothBeApproved) {
      toast.success("Project Approved by both parties! It is now active in Project Progress.");
    } else {
      if (approverRole === "contractor") {
        toast.success("✓ You approved this project! Waiting for the client's approval to start.");
      } else {
        toast.success("✓ You approved this project! Waiting for the contractor's approval to start.");
      }
    }

    if (onSuccess) onSuccess();
    return true;
  } catch (err: any) {
    console.error("Error approving project request:", err);
    toast.error(err.message || "Failed to approve project");
    return false;
  }
}

/**
 * Handles rejecting / declining a project request or proposal.
 * Automatically dispatches instant and persistent notifications to the other party.
 */
export async function handleRejectProjectRequest(
  reqOrId: string | { id: string; title?: string; contractor_id?: string; homeowner_id?: string; description?: string; [key: string]: any },
  roleOrSuccess?: "homeowner" | "contractor" | (() => void),
  onSuccessCb?: () => void,
  reasonParam?: string
): Promise<boolean> {
  let declinerRole: "homeowner" | "contractor" | undefined = undefined;
  let onSuccess: (() => void) | undefined = undefined;

  if (typeof roleOrSuccess === "function") {
    onSuccess = roleOrSuccess;
  } else if (typeof roleOrSuccess === "string") {
    declinerRole = roleOrSuccess;
    onSuccess = onSuccessCb;
  }

  const requestId = typeof reqOrId === "string" ? reqOrId : reqOrId.id;

  try {
    // 1. Fetch request details to identify contractor, homeowner, and title
    let contractorId = typeof reqOrId === "object" ? reqOrId.contractor_id : null;
    let homeownerId = typeof reqOrId === "object" ? reqOrId.homeowner_id : null;
    let projectTitle = typeof reqOrId === "object" ? (reqOrId.title || (reqOrId as any).project_title) : "";
    let rawDescription = typeof reqOrId === "object" ? (reqOrId.description || "") : "";

    if (!contractorId || !homeownerId || !projectTitle) {
      try {
        const { data: dbReq } = await supabase
          .from("project_requests")
          .select("contractor_id, homeowner_id, title, description")
          .eq("id", requestId)
          .maybeSingle();

        if (dbReq) {
          contractorId = contractorId || dbReq.contractor_id;
          homeownerId = homeownerId || dbReq.homeowner_id;
          projectTitle = projectTitle || dbReq.title || "Project";
          rawDescription = rawDescription || dbReq.description || "";
        }
      } catch (e) { /* ignore */ }
    }

    projectTitle = projectTitle || "Project";

    // 2. Identify decliner role if not explicitly passed
    const { data: authData } = await supabase.auth.getUser();
    const currentUserId = authData?.user?.id;

    if (!declinerRole && currentUserId) {
      if (homeownerId && currentUserId === homeownerId) {
        declinerRole = "homeowner";
      } else if (contractorId && currentUserId === contractorId) {
        declinerRole = "contractor";
      } else {
        // Check if current user is the contractor via contractor_profiles
        try {
          const { data: prof } = await supabase
            .from("contractor_profiles")
            .select("id, user_id")
            .eq("user_id", currentUserId)
            .maybeSingle();
          if (prof?.id && prof.id === contractorId) {
            declinerRole = "contractor";
          }
        } catch (e) { /* ignore */ }
      }
    }

    const reasonText = reasonParam?.trim() || "";
    const updatePayload: any = { status: "rejected" };
    if (reasonText) {
      const actorLabel = declinerRole === "contractor" ? "CONTRACTOR" : "HOMEOWNER";
      updatePayload.description = `${rawDescription}\n\n[CANCELLED_BY_${actorLabel}: ${reasonText} (on ${new Date().toLocaleDateString("en-IN")})]`.trim();
    }

    // 3. Update database status to 'rejected'
    const { error } = await supabase
      .from("project_requests")
      .update(updatePayload)
      .eq("id", requestId);

    if (error) throw error;

    // 4. Dispatch notification to the counterparty
    try {
      if (declinerRole === "homeowner") {
        // Homeowner declined -> Notify the contractor
        let contractorUserId = contractorId;
        if (contractorId) {
          try {
            const { data: prof } = await supabase
              .from("contractor_profiles")
              .select("id, user_id")
              .or(`id.eq.${contractorId},user_id.eq.${contractorId}`)
              .maybeSingle();
            if (prof?.user_id) contractorUserId = prof.user_id;
          } catch (e) { /* ignore */ }

          if (contractorUserId) {
            const reasonMsg = reasonText ? ` Reason: "${reasonText}".` : "";
            await createNotification({
              userId: contractorUserId,
              type: "project_status_update",
              title: `Project Request Declined by Homeowner`,
              message: `The homeowner has declined the project request for "${projectTitle}".${reasonMsg}`,
              link: "/contractor-dashboard?tab=requests",
              data: {
                requestId,
                projectTitle,
                status: "rejected",
                declinedBy: "homeowner",
                cancellationReason: reasonText || undefined,
                contractorProfileId: contractorId,
                target_user_id: contractorUserId,
              },
            }).catch(console.warn);
          }
        }
      } else {
        // Contractor declined -> Notify the homeowner
        if (homeownerId) {
          const reasonMsg = reasonText ? ` Reason: "${reasonText}".` : " The contractor is unable to take up this project.";
          await createNotification({
            userId: homeownerId,
            type: "project_status_update",
            title: `Project Cancelled by Contractor: "${projectTitle}"`,
            message: `Contractor cancelled the project "${projectTitle}".${reasonMsg}`,
            link: "/homeowner-dashboard",
            data: {
              requestId,
              projectTitle,
              status: "rejected",
              declinedBy: "contractor",
              cancellationReason: reasonText || undefined,
              target_user_id: homeownerId,
            },
          }).catch(console.warn);
        }
      }
    } catch (notifErr) {
      console.warn("Could not dispatch decline notification:", notifErr);
    }

    toast.info("Project request declined. Notification sent.");
    if (onSuccess) onSuccess();
    return true;
  } catch (err: any) {
    console.error("Error declining project request:", err);
    toast.error(err.message || "Failed to decline project request");
    return false;
  }
}


/**
 * Handles contractor requesting project completion.
 * Changes status to 'completion_requested' and notifies homeowner for review.
 */
export async function handleRequestProjectCompletion(
  req: { id: string; description?: string | null; [key: string]: any },
  onSuccess?: () => void
): Promise<boolean> {
  try {
    let desc = req.description || "";
    // Clean prior tags
    desc = desc
      .replace(/\[COMPLETION_REQUESTED:[^\]]*\]/g, "")
      .replace(/\[CONCERN_RAISED:[^\]]*\]/g, "")
      .trim();

    const timestamp = getNowIST();
    desc = `${desc}\n[COMPLETION_REQUESTED:${timestamp}]`;

    const currentStatus = (req.status === "in_progress" || req.status === "accepted") ? req.status : "in_progress";

    const { error } = await supabase
      .from("project_requests")
      .update({
        status: currentStatus,
        description: desc,
        updated_at: timestamp,
      })
      .eq("id", req.id);

    if (error) throw error;

    // Notify homeowner
    try {
      const homeownerId = (req as any).homeowner_id;
      const projectTitle = (req as any).title || (req as any).project_title || "Project";
      if (homeownerId) {
        createNotification({
          userId: homeownerId,
          type: "project_status_update",
          title: "Decision Needed: Contractor Marked Work Complete",
          message: `Contractor marked '${projectTitle}' as finished. Please inspect the site and confirm completion or raise a concern.`,
          link: "/homeowner-dashboard?tab=projects",
          data: { requestId: req.id, projectTitle, status: "completion_requested" },
        }).catch(console.warn);
      }
    } catch (notifErr) {
      console.warn("Could not dispatch completion request notification:", notifErr);
    }

    toast.success("Completion requested. The client has been notified to inspect and confirm.");
    if (onSuccess) onSuccess();
    return true;
  } catch (err: any) {
    console.error("Error requesting completion:", err);
    toast.error(err.message || "Failed to request completion");
    return false;
  }
}

/**
 * Handles homeowner confirming project completion.
 * Changes status to 'completed' and unlocks verified reviews.
 */
export async function handleConfirmProjectCompletion(
  req: { id: string; description?: string | null; [key: string]: any },
  onSuccess?: () => void
): Promise<boolean> {
  try {
    let desc = req.description || "";
    const timestamp = getNowIST();
    desc = `${desc.trim()}\n[COMPLETION_CONFIRMED:${timestamp}]`;

    const { error } = await supabase
      .from("project_requests")
      .update({
        status: "completed",
        description: desc,
        updated_at: timestamp,
      })
      .eq("id", req.id);

    if (error) throw error;

    // Notify contractor
    try {
      const contractorId = (req as any).contractor_id;
      const projectTitle = (req as any).title || (req as any).project_title || "Project";
      if (contractorId) {
        let contractorUserId = contractorId;
        try {
          const { data: prof } = await supabase
            .from("contractor_profiles")
            .select("id, user_id")
            .or(`id.eq.${contractorId},user_id.eq.${contractorId}`)
            .maybeSingle();
          if (prof?.user_id) contractorUserId = prof.user_id;
        } catch { /* ignore */ }

        createNotification({
          userId: contractorUserId,
          type: "project_status_update",
          title: "Completion Confirmed by Homeowner",
          message: `The client has inspected and confirmed completion for '${projectTitle}'. Great job!`,
          link: "/dashboard?tab=projects",
          data: { requestId: req.id, projectTitle, status: "completed" },
        }).catch(console.warn);
      }
    } catch (notifErr) {
      console.warn("Could not dispatch completion confirmed notification:", notifErr);
    }

    toast.success("Project completion confirmed. You can now rate and review the professional.");
    if (onSuccess) onSuccess();
    return true;
  } catch (err: any) {
    console.error("Error confirming completion:", err);
    toast.error(err.message || "Failed to confirm completion");
    return false;
  }
}

/**
 * Handles homeowner raising a concern if work is unfinished or deficient.
 * Changes status to 'concern_raised' and notifies contractor to address it.
 */
export async function handleRaiseProjectConcern(
  req: { id: string; description?: string | null; [key: string]: any },
  concernText: string,
  onSuccess?: () => void
): Promise<boolean> {
  try {
    let desc = req.description || "";
    // Clean prior tags
    desc = desc.replace(/\[CONCERN_RAISED:[^\]]*\]/g, "").trim();

    const timestamp = getNowIST();
    desc = `${desc}\n[CONCERN_RAISED:${timestamp}:${concernText.replace(/[[\]]/g, "")}]`;

    const currentStatus = (req.status === "in_progress" || req.status === "accepted") ? req.status : "in_progress";

    const { error } = await supabase
      .from("project_requests")
      .update({
        status: currentStatus,
        description: desc,
        updated_at: timestamp,
      })
      .eq("id", req.id);

    if (error) throw error;

    // Notify contractor
    try {
      const contractorId = (req as any).contractor_id;
      const projectTitle = (req as any).title || (req as any).project_title || "Project";
      if (contractorId) {
        let contractorUserId = contractorId;
        try {
          const { data: prof } = await supabase
            .from("contractor_profiles")
            .select("id, user_id")
            .or(`id.eq.${contractorId},user_id.eq.${contractorId}`)
            .maybeSingle();
          if (prof?.user_id) contractorUserId = prof.user_id;
        } catch { /* ignore */ }

        createNotification({
          userId: contractorUserId,
          type: "project_status_update",
          title: "Homeowner Raised a Concern",
          message: `The client noted an issue on '${projectTitle}': "${concernText.slice(0, 90)}...". Please connect to resolve it.`,
          link: "/dashboard?tab=projects",
          data: { requestId: req.id, projectTitle, status: "concern_raised" },
        }).catch(console.warn);
      }
    } catch (notifErr) {
      console.warn("Could not dispatch concern notification:", notifErr);
    }

    toast.info("Concern submitted. Contractor has been notified to address the issue.");
    if (onSuccess) onSuccess();
    return true;
  } catch (err: any) {
    console.error("Error raising concern:", err);
    toast.error(err.message || "Failed to submit concern");
    return false;
  }
}

/**
 * Auto-confirms completion after 7 days without client objection.
 */
export async function handleAutoConfirmProjectCompletion(
  req: { id: string; description?: string | null; [key: string]: any },
  onSuccess?: () => void
): Promise<boolean> {
  try {
    let desc = req.description || "";
    const timestamp = getNowIST();
    desc = `${desc.trim()}\n[AUTO_CONFIRMED]\n[COMPLETION_CONFIRMED:${timestamp}]`;

    const { error } = await supabase
      .from("project_requests")
      .update({
        status: "completed",
        description: desc,
        updated_at: timestamp,
      })
      .eq("id", req.id);

    if (error) throw error;

    if (onSuccess) onSuccess();
    return true;
  } catch (err) {
    console.warn("Auto-confirm exception:", err);
    return false;
  }
}

