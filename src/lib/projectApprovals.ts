import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface BriefApprovalState {
  contractorApproved: boolean;
  homeownerApproved: boolean;
  isBothApproved: boolean;
  isRejected: boolean;
  cleanDescription: string;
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

  const cleanDescription = desc
    .replace(/\[APPROVED_BY_CONTRACTOR\]/g, "")
    .replace(/\[APPROVED_BY_HOMEOWNER\]/g, "")
    .trim();

  return {
    contractorApproved,
    homeownerApproved,
    isBothApproved,
    isRejected,
    cleanDescription,
  };
}

/**
 * Handles approving a project request by contractor or homeowner.
 * If both have approved, sets status to 'accepted' so it moves to active My Projects.
 */
export async function handleApproveProjectRequest(
  req: { id: string; description?: string | null; status?: string },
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
        updated_at: new Date().toISOString(),
      })
      .eq("id", req.id);

    if (error) throw error;

    if (willBothBeApproved) {
      toast.success("🎉 Project Approved by both parties! It is now active in My Projects.");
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
 * Handles rejecting a project request by contractor or homeowner.
 */
export async function handleRejectProjectRequest(
  id: string,
  onSuccess?: () => void
): Promise<boolean> {
  try {
    const { error } = await supabase
      .from("project_requests")
      .update({
        status: "rejected",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) throw error;

    toast.info("Project request has been rejected.");
    if (onSuccess) onSuccess();
    return true;
  } catch (err: any) {
    console.error("Error rejecting project request:", err);
    toast.error(err.message || "Failed to reject project");
    return false;
  }
}
