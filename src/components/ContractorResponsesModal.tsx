import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import ScrewwIcon from "@/components/ScrewwIcon";
import { openWhatsAppChat } from "@/lib/whatsappUtils";
import {
  ShieldCheck,
  MapPin,
  Phone,
  MessageSquare,
  ExternalLink,
  Loader2,
  Calendar,
  IndianRupee,
  Briefcase,
  User,
  CheckCircle2,
  ArrowRight,
  MessageCircle,
  XCircle,
  X,
  FileText,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getContractorContact } from "@/lib/privateData";
import { useAuth, isValidUUID } from "@/hooks/useAuth";
import { toast } from "sonner";
import { createNotification } from "@/services/notificationService";
import StructuredBriefModal from "@/components/StructuredBriefModal";

export interface InterestedContractor {
  id: string;
  contractorId: string;
  profileId?: string;
  name: string;
  category: string;
  city: string;
  trustScore?: number;
  yearsExperience?: number;
  isVerified?: boolean;
  avatarUrl?: string;
  phone?: string;
  message?: string;
  createdAt?: string;
  bio?: string;
  pricingMin?: number | null;
  pricingMax?: number | null;
}

interface ContractorResponsesModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: any | null;
}

function formatRelativeTime(dateStr?: string): string {
  if (!dateStr) return "Recently";
  try {
    const diffMs = Date.now() - new Date(dateStr).getTime();
    if (isNaN(diffMs) || diffMs < 0) return "Just now";
    const diffMins = Math.floor(diffMs / (60 * 1000));
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Date(dateStr).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "Recently";
  }
}

export function cleanContractorMessage(msg?: string): string | null {
  if (!msg || typeof msg !== "string") return null;
  const trimmed = msg.trim();
  if (!trimmed) return null;

  // Filter out any raw project briefs, metadata, or proposal approval text
  if (
    trimmed.includes("PROJECT BRIEF") ||
    trimmed.includes("DETAILED PROJECT SPECIFICATIONS") ||
    trimmed.includes("BRIEF_META") ||
    trimmed.includes("[APPROVED_BY_HOMEOWNER]") ||
    trimmed.includes("Accepted Contractor Proposal") ||
    trimmed.includes("Rough Budget:") ||
    trimmed.includes("Timeline: Start:") ||
    trimmed.includes("Services Required:") ||
    trimmed.includes("Site Location:") ||
    trimmed.includes("Layout:") ||
    trimmed.includes("Built-up Area:") ||
    trimmed.includes("expressed interest in your project") ||
    trimmed.includes("sent you a detailed project brief") ||
    trimmed.includes("View details to review the requirements") ||
    trimmed.includes("Contractor Proposal Trade:") ||
    trimmed.includes("Scope:")
  ) {
    return null;
  }

  // If excessively lengthy (more than 180 characters), it's not a short note from the contractor
  if (trimmed.length > 180) {
    return null;
  }

  return trimmed;
}

export default function ContractorResponsesModal({
  isOpen,
  onClose,
  project,
}: ContractorResponsesModalProps) {
  const navigate = useNavigate();
  const { user, openAuthModal } = useAuth();
  const [loading, setLoading] = useState(false);
  const [contractors, setContractors] = useState<InterestedContractor[]>([]);
  
  // Optional detailed brief modal state
  const [formalBriefContractor, setFormalBriefContractor] = useState<InterestedContractor | null>(null);

  // Accepted contractors set for this project
  const [acceptedContractorIds, setAcceptedContractorIds] = useState<Set<string>>(new Set());
  // Declined contractors set for this project
  const [declinedContractorIds, setDeclinedContractorIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!isOpen || !project?.id) {
      setContractors([]);
      return;
    }

    let isMounted = true;

    // Accepted / declined state comes from job_interests.status (loaded below), not from this device.
    setAcceptedContractorIds(new Set());
    setDeclinedContractorIds(new Set());

    const fetchResponses = async () => {
      setLoading(true);
      try {
        const jobId = project.id;
        const interestMap = new Map<string, { id: string; message?: string; created_at?: string; name?: string }>();

        // 1. Fetch from Supabase job_interests
        try {
          const { data: dbInterests, error } = await supabase
            .from("job_interests")
            .select("id, contractor_id, message, created_at, status")
            .eq("job_id", jobId)
            .order("created_at", { ascending: false });

          if (!error && dbInterests) {
            const accepted = dbInterests.filter((i) => i.status === "accepted").map((i) => i.contractor_id);
            const declined = dbInterests.filter((i) => i.status === "declined").map((i) => i.contractor_id);
            if (isMounted) {
              setAcceptedContractorIds((prev) => new Set([...prev, ...accepted]));
              setDeclinedContractorIds((prev) => new Set([...prev, ...declined]));
            }
            dbInterests.forEach((item: any) => {
              if (item.contractor_id) {
                interestMap.set(item.contractor_id, {
                  id: item.id,
                  message: cleanContractorMessage(item.message) || "",
                  created_at: item.created_at,
                });
              }
            });
          }
        } catch (e) {
          console.warn("Could not query DB job_interests:", e);
        }

        // 2. Fetch from Supabase notifications table (type: job_interest)
        try {
          const { data: dbNotifs } = await supabase
            .from("notifications")
            .select("id, type, data, created_at, message")
            .eq("type", "job_interest")
            .order("created_at", { ascending: false });

          if (dbNotifs && dbNotifs.length > 0) {
            dbNotifs.forEach((n: any) => {
              const cId = n.data?.contractorId;
              const matchesJob =
                n.data?.jobId === jobId ||
                (project.title && (n.data?.projectTitle === project.title || n.message?.includes(project.title)));

              if (cId && matchesJob && !interestMap.has(cId)) {
                interestMap.set(cId, {
                  id: n.id,
                  message: cleanContractorMessage(n.data?.message || n.data?.note || n.data?.contractorNote) || "",
                  created_at: n.created_at,
                  name: n.data?.contractorName,
                });
              }
            });
          }
        } catch (e) {
          console.warn("Could not query DB notifications:", e);
        }

        // 3. Check Supabase project_requests for direct project briefs / requests on this project
        try {
          const { data: dbReqs } = await supabase
            .from("project_requests")
            .select("id, contractor_id, status, created_at, price_estimate, description")
            .ilike("title", `%${project.title}%`);

          if (dbReqs && dbReqs.length > 0) {
            dbReqs.forEach((r: any) => {
              if (r.contractor_id && !interestMap.has(r.contractor_id)) {
                interestMap.set(r.contractor_id, {
                  id: r.id,
                  message: "", // Do not treat project brief descriptions as contractor notes
                  created_at: r.created_at,
                });
              }
            });
          }
        } catch (e) { /* ignore */ }

        // 4. Fetch locally stored interests for this job
        try {
          const localKey = `screww_job_interests_${jobId}`;
          const localList = JSON.parse(localStorage.getItem(localKey) || "[]");
          localList.forEach((item: any) => {
            if (item.contractor_id && !interestMap.has(item.contractor_id)) {
              interestMap.set(item.contractor_id, {
                id: item.id || `local_${Math.random()}`,
                message: cleanContractorMessage(item.message) || "",
                created_at: item.created_at || new Date().toISOString(),
                name: item.contractor_name,
              });
            }
          });
        } catch (e) { /* ignore */ }

        // 5. Check local notifications (both screww_app_notifications and screww_local_notifications)
        try {
          const allLocalNotifs = [
            ...JSON.parse(localStorage.getItem("screww_app_notifications") || "[]"),
            ...JSON.parse(localStorage.getItem("screww_local_notifications") || "[]"),
          ];
          allLocalNotifs.forEach((n: any) => {
            if (n.type === "job_interest" && n.data?.contractorId) {
              const cId = n.data.contractorId;
              const matchesJob =
                n.data?.jobId === jobId ||
                (project.title && (n.data?.projectTitle === project.title || n.message?.includes(project.title)));

              if (matchesJob && !interestMap.has(cId)) {
                interestMap.set(cId, {
                  id: n.id,
                  message: cleanContractorMessage(n.data?.message || n.data?.note || n.data?.contractorNote) || "",
                  created_at: n.created_at,
                  name: n.data?.contractorName,
                });
              }
            }
          });
        } catch (e) { /* ignore */ }

        // 6. Scan all localStorage contractor interest lists
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith("screww_contractor_interests_details_")) {
              const cUserId = key.replace("screww_contractor_interests_details_", "");
              const items = JSON.parse(localStorage.getItem(key) || "[]");
              if (Array.isArray(items)) {
                const found = items.find(
                  (item: any) =>
                    item.job_id === jobId ||
                    item.job?.id === jobId ||
                    (project.title && item.job?.title === project.title)
                );
                if (found && cUserId && !interestMap.has(cUserId)) {
                  interestMap.set(cUserId, {
                    id: found.id || `local_${cUserId}`,
                    message: cleanContractorMessage(found.message) || "",
                    created_at: found.created_at || new Date().toISOString(),
                    name: found.job?.contractor_name,
                  });
                }
              }
            }
          }
        } catch (e) { /* ignore */ }

        const contractorIds = Array.from(interestMap.keys());

        if (contractorIds.length === 0) {
          if (isMounted) {
            setContractors([]);
            setLoading(false);
          }
          return;
        }

        // 4. Fetch contractor profiles
        const validUUIDs = contractorIds.filter((id) => isValidUUID(id));
        let profilesData: any[] = [];
        let userProfilesData: any[] = [];

        if (validUUIDs.length > 0) {
          try {
            const { data: profs } = await supabase
              .from("contractor_profiles")
              .select("id, user_id, business_name, category, city, trust_score, years_experience, is_verified, bio, pricing_min, pricing_max")
              .or(`user_id.in.(${validUUIDs.join(",")}),id.in.(${validUUIDs.join(",")})`);
            if (profs) profilesData = profs;
          } catch (e) { /* ignore */ }

          try {
            const { data: uProfs } = await supabase
              .from("public_profiles")
              .select("id, full_name, avatar_url")
              .in("id", validUUIDs);
            // Contractor business phones come from get_contractor_contact() (signed-in only).
            const phones = await Promise.all(validUUIDs.map(async (uid) => [uid, await getContractorContact(uid)] as const));
            const phoneMap = Object.fromEntries(phones);
            if (uProfs) userProfilesData = uProfs.map((p: any) => ({ ...p, phone: phoneMap[p.id] || "" }));
          } catch (e) { /* ignore */ }
        }

        // 5. Check if any contractor is already accepted in database project_requests
        if (user?.id && isValidUUID(user.id)) {
          try {
            const { data: existingRequests } = await supabase
              .from("project_requests")
              .select("contractor_id, status")
              .eq("homeowner_id", user.id)
              .eq("title", project.title);

            if (existingRequests && existingRequests.length > 0) {
              const acceptedSet = new Set<string>();
              existingRequests.forEach((req) => {
                if (
                  req.status === "accepted" ||
                  req.status === "in_progress" ||
                  req.status === "completion_requested" ||
                  req.status === "completed"
                ) {
                  acceptedSet.add(req.contractor_id);
                }
              });
              if (isMounted) setAcceptedContractorIds((prev) => new Set([...prev, ...acceptedSet]));
            }
          } catch (e) { /* ignore */ }
        }

        // 6. Merge interest entries with profile details & deduplicate by canonical contractor ID
        const seenContractors = new Set<string>();
        const merged: InterestedContractor[] = [];

        contractorIds.forEach((cId) => {
          const interestMeta = interestMap.get(cId);
          const prof = profilesData.find((p) => p.user_id === cId || p.id === cId);
          const uProf = userProfilesData.find((u) => u.id === cId);

          let localProf: any = null;
          try {
            const raw = localStorage.getItem(`screww_contractor_profile_${cId}`);
            if (raw) localProf = JSON.parse(raw);
          } catch { /* ignore */ }

          const canonicalId = prof?.id || prof?.user_id || localProf?.id || cId;
          if (seenContractors.has(canonicalId)) {
            return;
          }
          seenContractors.add(canonicalId);

          const displayName =
            prof?.business_name ||
            uProf?.full_name ||
            interestMeta?.name ||
            "Contractor";

          const categoryText =
            prof?.category
              ? String(prof.category).replace(/_/g, " ")
              : localProf?.category
              ? String(localProf.category).replace(/_/g, " ")
              : (project?.trade_needed || "Contractor");

          const cityText = prof?.city || localProf?.city || uProf?.city || project?.city || "";
          const resolvedPhone = prof?.phone || localProf?.phone || uProf?.phone || (prof as any)?.contact_phone || (prof as any)?.phone_number || "";

          const cleanMsg = cleanContractorMessage(interestMeta?.message);

          merged.push({
            id: interestMeta?.id || cId,
            contractorId: cId,
            profileId: prof?.id || localProf?.id || cId,
            name: displayName,
            category: categoryText,
            city: cityText,
            yearsExperience: prof?.years_experience || localProf?.years_experience || 3,
            isVerified: Boolean(prof?.is_verified || localProf?.is_verified),
            avatarUrl: uProf?.avatar_url || localProf?.avatar_url,
            phone: resolvedPhone,
            message: cleanMsg || "",
            createdAt: interestMeta?.created_at,
            bio: prof?.bio || localProf?.bio || "",
            pricingMin: prof?.pricing_min ?? localProf?.pricing_min,
            pricingMax: prof?.pricing_max ?? localProf?.pricing_max,
          });
        });

        if (isMounted) {
          setContractors(merged);
        }
      } catch (err) {
        console.warn("Error fetching contractor responses:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchResponses();

    return () => {
      isMounted = false;
    };
  }, [isOpen, project, user]);

  const cleanPhone = (phone?: string) => {
    if (!phone) return "";
    return phone.replace(/\D/g, "").slice(-10);
  };

  const handleOpenProfile = (contractor: InterestedContractor) => {
    const targetId = contractor.profileId || contractor.contractorId;
    onClose();
    navigate(`/contractor/${targetId}`);
  };

  /** Server-side accept/decline of a job interest (only the job owner may do this). */
  const respondToJobInterest = async (jobId: string | undefined, contractorUserId: string, accept: boolean) => {
    if (!jobId || !isValidUUID(jobId) || !isValidUUID(contractorUserId)) return;
    const { error } = await supabase.rpc("respond_to_job_interest" as never, {
      _job_id: jobId,
      _contractor_id: contractorUserId,
      _accept: accept,
    } as never);
    if (error) console.warn("Could not update the interest status:", error.message);
  };

  // Handle Homeowner clicking "Accept"
  const handleAcceptContractor = async (contractor: InterestedContractor) => {
    if (!user) {
      toast.info("Please log in to accept a contractor");
      openAuthModal({ roleHint: "homeowner" });
      return;
    }

    try {
      const effectiveUserId = user.id;

      // 1. Resolve contractor profile ID for project_requests foreign key
      let contractorProfileId = contractor.profileId;
      if (!contractorProfileId || !isValidUUID(contractorProfileId)) {
        try {
          const { data: prof } = await supabase
            .from("contractor_profiles")
            .select("id")
            .eq("user_id", contractor.contractorId)
            .maybeSingle();
          if (prof?.id) {
            contractorProfileId = prof.id;
          } else {
            contractorProfileId = contractor.contractorId;
          }
        } catch {
          contractorProfileId = contractor.contractorId;
        }
      }

      // 2. Check if a project_request already exists
      let targetRequestId = "";
      if (isValidUUID(contractorProfileId)) {
        const { data: existing } = await supabase
          .from("project_requests")
          .select("id, status")
          .eq("homeowner_id", effectiveUserId)
          .eq("contractor_id", contractorProfileId)
          .eq("title", project.title)
          .maybeSingle();

        if (existing) {
          targetRequestId = existing.id;
          await supabase
            .from("project_requests")
            .update({
              status: "accepted",
              description: `[APPROVED_BY_HOMEOWNER]\n${project.description || ""}`.trim(),
            })
            .eq("id", existing.id);
        } else {
          const { data: inserted, error: insertError } = await supabase
            .from("project_requests")
            .insert({
              homeowner_id: effectiveUserId,
              contractor_id: contractorProfileId,
              title: project.title,
              description: `[APPROVED_BY_HOMEOWNER]\n${project.description || ""}`.trim(),
              status: "accepted",
              price_estimate: contractor.pricingMin || null,
              customer_name: user?.user_metadata?.full_name || (user?.email && !user.email.toLowerCase().endsWith("@screww.in") ? user.email : "Homeowner"),
              customer_email: user?.email && !user.email.toLowerCase().endsWith("@screww.in") ? user.email : null,
              customer_phone: user?.user_metadata?.phone || null,
            })
            .select()
            .maybeSingle();

          if (insertError) {
            console.warn("Could not insert directly into project_requests:", insertError);
          } else if (inserted) {
            targetRequestId = inserted.id;
          }
        }
      }

      // 3. Mark contractor as accepted in state (saved by respond_to_job_interest below)
      const nextAccepted = new Set(acceptedContractorIds);
      nextAccepted.add(contractor.contractorId);
      if (contractorProfileId) nextAccepted.add(contractorProfileId);
      setAcceptedContractorIds(nextAccepted);

      // Resolve contractor auth user_id and profile_id
      let contractorAuthId = contractor.contractorId;
      try {
        const { data: prof } = await supabase
          .from("contractor_profiles")
          .select("id, user_id")
          .or(`id.eq.${contractor.contractorId},user_id.eq.${contractor.contractorId}`)
          .maybeSingle();
        if (prof) {
          if (prof.user_id) contractorAuthId = prof.user_id;
          if (prof.id) contractorProfileId = prof.id;
        }
      } catch (e) { /* ignore */ }

      // Accepting the interest is what shares this project's phone number with the contractor.
      await respondToJobInterest(project?.id, contractorAuthId, true);

      // 4. Notify contractor of contract award
      createNotification({
        userId: contractorAuthId,
        type: "proposal_accepted",
        title: "Congratulations! You Have Been Awarded the Contract",
        message: `The homeowner accepted your proposal and awarded you the contract for "${project.title}". Work is now live in your dashboard!`,
        link: "/contractor-dashboard?tab=requests",
        data: {
          requestId: targetRequestId,
          projectTitle: project.title,
          contractorId: contractorAuthId,
          contractorProfileId,
          target_user_id: contractorAuthId,
        },
      }).catch(console.warn);

      // 5. Notify homeowner of contract award confirmation
      createNotification({
        userId: effectiveUserId,
        type: "proposal_accepted",
        title: `Contract Awarded to ${contractor.name}`,
        message: `You have successfully awarded the contract for "${project.title}" to ${contractor.name}. Track milestones in Project Progress!`,
        link: "/homeowner-dashboard",
        data: {
          requestId: targetRequestId,
          projectTitle: project.title,
          contractorId: contractorAuthId,
          contractorName: contractor.name,
          target_user_id: effectiveUserId,
        },
      }).catch(console.warn);

      toast.success(
        `Accepted ${contractor.name}! This project is now active in your Project Progress.`,
        {
          duration: 6000,
          action: {
            label: "View Progress",
            onClick: () => {
              onClose();
              navigate("/homeowner-dashboard");
            },
          },
        }
      );
    } catch (err: any) {
      console.error("Error accepting contractor:", err);
      toast.error(err.message || "Failed to accept contractor");
    }
  };

  // Handle Homeowner clicking "Decline" on an interested contractor
  const handleDeclineContractor = async (contractor: InterestedContractor) => {
    const nextDeclined = new Set(declinedContractorIds);
    nextDeclined.add(contractor.contractorId);
    if (contractor.profileId) nextDeclined.add(contractor.profileId);
    setDeclinedContractorIds(nextDeclined);

    let contractorAuthId = contractor.contractorId;
    let contractorProfileId = contractor.profileId;
    try {
      const { data: prof } = await supabase
        .from("contractor_profiles")
        .select("id, user_id")
        .or(`id.eq.${contractor.contractorId},user_id.eq.${contractor.contractorId}`)
        .maybeSingle();
      if (prof) {
        if (prof.user_id) contractorAuthId = prof.user_id;
        if (prof.id) contractorProfileId = prof.id;
      }
    } catch (e) { /* ignore */ }

    await respondToJobInterest(project?.id, contractorAuthId, false);

    // Dispatch decline notification to contractor
    createNotification({
      userId: contractorAuthId,
      type: "project_status_update",
      title: `Project Interest Update: "${project.title}"`,
      message: `The homeowner has reviewed contractor responses for "${project.title}" and opted not to proceed with this proposal.`,
      link: "/contractor-dashboard",
      data: {
        projectId: project.id,
        projectTitle: project.title,
        contractorId: contractorAuthId,
        contractorProfileId,
        status: "declined",
        declinedBy: "homeowner",
        target_user_id: contractorAuthId,
      },
    }).catch(console.warn);

    toast.info(`Declined interest from ${contractor.name}. Notification sent.`);
  };

  const handleClose = () => {
    setFormalBriefContractor(null);
    onClose();
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto p-0 rounded-2xl bg-white border border-gray-200 shadow-2xl [&>button.absolute]:hidden">
          {/* Header */}
          <DialogHeader className="p-6 pb-4 border-b border-gray-100 bg-neutral-50/80 sticky top-0 z-20 backdrop-blur-xs relative pr-12">
            <button
              type="button"
              onClick={handleClose}
              className="absolute right-4 top-4 p-2 rounded-full text-gray-500 hover:text-black hover:bg-gray-200/70 transition-colors cursor-pointer z-30"
              aria-label="Close dialog"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
              <Briefcase className="h-3.5 w-3.5 text-black" />
              Contractor Interest
            </div>
            <DialogTitle className="text-xl font-display font-bold text-gray-900 flex items-center justify-between gap-3">
              <span className="truncate">
                Contractor Interest for "{project?.title || "Project"}"
              </span>
              <Badge className="bg-black text-white text-xs font-bold px-2.5 py-0.5 rounded-full shrink-0">
                {contractors.length} Interested
              </Badge>
            </DialogTitle>
            <DialogDescription className="text-xs text-gray-500 mt-1">
              Review contractors who expressed interest in your project and give contract to your chosen specialist.
            </DialogDescription>
          </DialogHeader>

          {/* Body */}
          <div className="p-6 space-y-4">
            {loading ? (
              <div className="py-16 text-center space-y-3">
                <Loader2 className="h-8 w-8 animate-spin text-black mx-auto" />
                <p className="text-xs font-medium text-gray-500">
                  Loading interested contractors and verified credentials...
                </p>
              </div>
            ) : contractors.length === 0 ? (
              <div className="py-12 text-center space-y-4 bg-gray-50/50 rounded-2xl border border-dashed border-gray-200 p-8">
                <div className="h-14 w-14 rounded-full bg-neutral-100 text-neutral-800 flex items-center justify-center mx-auto border border-neutral-300 p-2.5">
                  <ScrewwIcon className="h-7 w-7" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-base font-bold text-gray-900">
                    No Contractor Interest Yet
                  </h4>
                  <p className="text-xs text-gray-500 max-w-md mx-auto leading-relaxed">
                    Your project is currently live on Browse Open Projects. As soon as a verified contractor clicks "Express Interest", their details and messaging option will appear right here.
                  </p>
                </div>
                <div className="pt-2">
                  <Button
                    variant="outline"
                    onClick={onClose}
                    className="text-xs font-bold rounded-xl"
                  >
                    Back to Project Progress
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {contractors.map((contractor) => {
                  const phoneNum = cleanPhone(contractor.phone);
                  const isAccepted =
                    acceptedContractorIds.has(contractor.contractorId) ||
                    Boolean(contractor.profileId && acceptedContractorIds.has(contractor.profileId));
                  const isDeclined =
                    declinedContractorIds.has(contractor.contractorId) ||
                    Boolean(contractor.profileId && declinedContractorIds.has(contractor.profileId));

                  return (
                    <div
                      key={contractor.id}
                      className={`p-4 rounded-xl border transition-all space-y-3 bg-white ${
                        isAccepted
                          ? "border-neutral-900 ring-2 ring-neutral-900/10 bg-neutral-50"
                          : "border-gray-200 hover:border-gray-300 hover:shadow-xs"
                      }`}
                    >
                      {/* Top Info row */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          {/* Contractor avatar */}
                          <div className="relative shrink-0">
                            {contractor.avatarUrl ? (
                              <img
                                src={contractor.avatarUrl}
                                alt={contractor.name}
                                className="h-12 w-12 rounded-xl object-cover border border-gray-200"
                              />
                            ) : (
                              <div className="h-12 w-12 rounded-xl bg-neutral-900 text-white flex items-center justify-center font-bold text-base shadow-xs">
                                {contractor.name.charAt(0).toUpperCase()}
                              </div>
                            )}
                            {contractor.isVerified && (
                              <div
                                className="absolute -bottom-1 -right-1 bg-neutral-900 text-white rounded-full p-0.5 ring-2 ring-white"
                                title="Verified Pro"
                              >
                                <ShieldCheck className="h-3 w-3" />
                              </div>
                            )}
                          </div>

                          {/* Contractor meta */}
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h4 className="text-sm font-bold text-gray-900 hover:underline cursor-pointer" onClick={() => handleOpenProfile(contractor)}>
                                {contractor.name}
                              </h4>
                              {contractor.isVerified && (
                                <span className="inline-flex items-center gap-1 bg-neutral-100 text-neutral-900 border border-neutral-300 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                  <ShieldCheck className="h-3 w-3 text-neutral-900" />
                                  Verified Pro
                                </span>
                              )}
                              <span className="bg-gray-100 text-gray-700 border border-gray-200 text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize">
                                {contractor.category}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                              {contractor.city && (
                                <span className="flex items-center gap-1">
                                  <MapPin className="h-3 w-3 text-gray-400" />
                                  {contractor.city}
                                </span>
                              )}
                              {contractor.yearsExperience && contractor.yearsExperience > 0 && (
                                <span>• {contractor.yearsExperience}+ yrs experience</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <span className="text-[11px] text-gray-400 font-medium shrink-0 self-start">
                          {formatRelativeTime(contractor.createdAt)}
                        </span>
                      </div>

                      {/* Contractor note (only shown if contractor entered a genuine short note) */}
                      {cleanContractorMessage(contractor.message) ? (
                        <div className="bg-neutral-50 rounded-lg p-2.5 text-xs text-gray-700 border border-gray-100 italic leading-relaxed">
                          "{cleanContractorMessage(contractor.message)}"
                        </div>
                      ) : null}

                      {/* Action buttons: Check Profile, Call/WhatsApp, Start Conversation, Accept */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
                        <div className="flex items-center gap-2">
                          {/* Check Profile button */}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenProfile(contractor)}
                            className="text-xs font-bold gap-1.5 border-gray-300 hover:bg-gray-50 text-gray-800 shadow-2xs"
                          >
                            <ExternalLink className="h-3.5 w-3.5 text-gray-500" />
                            Check Profile
                          </Button>

                          {/* Send Project Brief button */}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setFormalBriefContractor(contractor)}
                            className="text-xs font-bold gap-1.5 border-neutral-300 hover:bg-neutral-50 text-neutral-800 shadow-2xs"
                            title="Send detailed project specifications to this contractor"
                          >
                            <FileText className="h-3.5 w-3.5 text-neutral-600" />
                            Send Brief
                          </Button>

                          {/* Direct Phone or WhatsApp negotiation */}
                          {phoneNum && (
                            <>
                              <a
                                href={`tel:${phoneNum}`}
                                className="inline-flex items-center gap-1 text-xs font-bold text-neutral-800 hover:text-black border border-neutral-300 bg-white hover:bg-neutral-100 px-2.5 py-1.5 rounded-md shadow-2xs transition-colors"
                                title="Call contractor"
                              >
                                <Phone className="h-3 w-3 text-neutral-800" />
                                Call
                              </a>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  openWhatsAppChat(
                                    phoneNum,
                                    `Hi ${contractor.name}, I received your interest on my project "${project.title}" on Screww. Let's negotiate and discuss the quote.`
                                  );
                                }}
                                className="inline-flex items-center gap-1 text-xs font-bold text-neutral-900 hover:text-black border border-neutral-300 bg-neutral-100 hover:bg-neutral-200 px-2.5 py-1.5 rounded-md shadow-2xs transition-colors cursor-pointer"
                                title="Chat on WhatsApp"
                              >
                                <MessageCircle className="h-3 w-3 text-neutral-800" />
                                WhatsApp
                              </button>
                            </>
                          )}
                        </div>

                        {/* Right Actions: Decline & Give Contract */}
                        <div className="flex items-center gap-2">
                          {/* Decline Button / Declined state */}
                          {isDeclined ? (
                            <span className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 px-2.5 py-1.5 rounded-lg flex items-center gap-1">
                              <XCircle className="h-3.5 w-3.5 text-red-600" />
                              Declined
                            </span>
                          ) : !isAccepted ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDeclineContractor(contractor)}
                              className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 text-xs font-bold gap-1 shadow-2xs"
                            >
                              <XCircle className="h-3.5 w-3.5 text-red-500" />
                              Decline
                            </Button>
                          ) : null}

                          {/* Accept / Give Contract Button */}
                          {isAccepted ? (
                            <Button
                              size="sm"
                              onClick={() => {
                                onClose();
                                navigate("/homeowner-dashboard");
                              }}
                              className="bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-bold gap-1.5 shadow-xs"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Contract Given • In Dashboard
                            </Button>
                          ) : !isDeclined ? (
                            <Button
                              size="sm"
                              onClick={() => handleAcceptContractor(contractor)}
                              className="bg-black hover:bg-neutral-800 text-white text-xs font-bold gap-1.5 shadow-xs"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-white" />
                              Give Contract
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Structured Brief Modal (Optional detailed project brief) */}
      {formalBriefContractor && project && (
        <StructuredBriefModal
          isOpen={Boolean(formalBriefContractor)}
          onClose={() => setFormalBriefContractor(null)}
          recipientId={formalBriefContractor.profileId || formalBriefContractor.contractorId}
          recipientName={formalBriefContractor.name}
          recipientType="contractor"
          initialBrief={{
            projectType: project.trade_needed || "Full Construction / Renovation",
            budget: project.budget_range || "",
            timeline: project.urgency || "Flexible",
            pincode: "",
            notes: `Project Negotiation: "${project.title}"\nLocation: ${project.city || "Not specified"}\nInitial Description: ${project.description || "Looking for quotation and scope discussion."}`,
          }}
        />
      )}
    </>
  );
}
