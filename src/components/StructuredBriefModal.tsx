import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MapPin, Calendar, IndianRupee, FileText, Send, Sparkles, Loader2, FolderKanban, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { useAuth, isValidUUID } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

interface StructuredBriefModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipientId: string;
  recipientName: string;
  recipientType?: "contractor" | "supplier";
  initialBrief?: Partial<BriefData>;
}

export interface BriefData {
  projectType: string;
  budget: string;
  timeline: string;
  pincode: string;
  notes: string;
}

interface PostedProjectOption {
  id: string;
  title: string;
  trade_needed?: string;
  budget_range?: string;
  urgency?: string;
  pincode?: string;
  city?: string;
  description?: string;
  isDraft?: boolean;
}

const STORAGE_KEY = "screww_saved_brief";

export const getEmptyBrief = (): BriefData => ({
  projectType: "",
  budget: "",
  timeline: "",
  pincode: "",
  notes: "",
});

export const getSavedBrief = (): BriefData => getEmptyBrief();

export const saveBriefToStorage = (_data: BriefData) => {
  // Deliberately no-op to ensure brief forms open fresh without stale defaults
};

const PROJECT_TYPES = [
  "Full Construction / Renovation",
  "Plumbing & Sanitation",
  "Electrical & Lighting",
  "Masonry & Civil Work",
  "Interior Design & Carpentry",
  "Painting & Wall Finishes",
  "Tiles & Flooring Installation",
  "Welding & Steel Fabrication",
  "Waterproofing & POP Work",
  "Other Construction Service",
];

const BUDGET_RANGES = [
  "Under ₹25,000",
  "₹25,000 - ₹50,000",
  "₹50,000 - ₹2,00,000",
  "₹2,00,000 - ₹10,00,000",
  "₹10,00,000 - ₹50,00,000",
  "₹50,00,000+",
  "Custom / To be discussed",
];

const TIMELINES = [
  "Immediate (Next 48 Hours)",
  "Within 1-2 Weeks",
  "Within 1 Month",
  "Within 2-3 Months",
  "Planning Stage (Flexible)",
];

const mapTradeToProjectType = (raw: string = ""): string => {
  if (!raw) return PROJECT_TYPES[0];
  const lower = raw.toLowerCase();
  if (lower.includes("plumb") || lower.includes("pipe") || lower.includes("sanitary")) return "Plumbing & Sanitation";
  if (lower.includes("electr") || lower.includes("wiring") || lower.includes("light")) return "Electrical & Lighting";
  if (lower.includes("mason") || lower.includes("brick") || lower.includes("civil") || lower.includes("concrete") || lower.includes("builder")) return "Masonry & Civil Work";
  if (lower.includes("interior") || lower.includes("carpent") || lower.includes("wood") || lower.includes("furniture") || lower.includes("modular")) return "Interior Design & Carpentry";
  if (lower.includes("paint") || lower.includes("wall") || lower.includes("polish")) return "Painting & Wall Finishes";
  if (lower.includes("tile") || lower.includes("floor") || lower.includes("granite") || lower.includes("marble")) return "Tiles & Flooring Installation";
  if (lower.includes("weld") || lower.includes("steel") || lower.includes("fabricat") || lower.includes("iron") || lower.includes("grill")) return "Welding & Steel Fabrication";
  if (lower.includes("waterproof") || lower.includes("pop") || lower.includes("false ceiling") || lower.includes("roof")) return "Waterproofing & POP Work";
  if (lower.includes("construct") || lower.includes("renovat") || lower.includes("build") || lower.includes("turnkey")) return "Full Construction / Renovation";

  const direct = PROJECT_TYPES.find((pt) => pt.toLowerCase() === lower);
  if (direct) return direct;

  return raw;
};

const mapBudget = (raw: string = ""): string => {
  if (!raw) return BUDGET_RANGES[3];
  const direct = BUDGET_RANGES.find((b) => b.toLowerCase() === raw.toLowerCase());
  if (direct) return direct;

  const lower = raw.toLowerCase();
  if (lower.includes("below 5") || lower.includes("under 5") || lower.includes("under 25") || lower.includes("50,000")) return "₹50,000 - ₹2,00,000";
  if (lower.includes("5l - 15l") || lower.includes("5 to 15") || lower.includes("2,00,000 - 10,00,000")) return "₹2,00,000 - ₹10,00,000";
  if (lower.includes("15l - 50l") || lower.includes("10,00,000 - 50,00,000")) return "₹10,00,000 - ₹50,00,000";
  if (lower.includes("50l+") || lower.includes("50,00,000+")) return "₹50,00,000+";

  return raw;
};

const mapTimeline = (raw: string = ""): string => {
  if (!raw) return TIMELINES[1];
  const direct = TIMELINES.find((t) => t.toLowerCase() === raw.toLowerCase());
  if (direct) return direct;

  const lower = raw.toLowerCase();
  if (lower.includes("immediate") || lower.includes("urgent") || lower.includes("48 hour")) return "Immediate (Next 48 Hours)";
  if (lower.includes("1-2 week") || lower.includes("week") || lower.includes("soon")) return "Within 1-2 Weeks";
  if (lower.includes("1 month") || lower.includes("month")) return "Within 1 Month";
  if (lower.includes("2-3 month")) return "Within 2-3 Months";
  if (lower.includes("flexible") || lower.includes("planning")) return "Planning Stage (Flexible)";

  return raw;
};

const extractPincode = (text: string = ""): string => {
  const match = text.match(/\b([1-9][0-9]{5})\b/);
  return match ? match[1] : "";
};

const StructuredBriefModal = ({
  isOpen,
  onClose,
  recipientId,
  recipientName,
  recipientType = "contractor",
  initialBrief,
}: StructuredBriefModalProps) => {
  const { user, role, openAuthModal } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [brief, setBrief] = useState<BriefData>(() => getEmptyBrief());

  const isContractorUser = Boolean(
    role === "contractor" ||
    user?.user_metadata?.role === "contractor" ||
    user?.user_metadata?.account_type === "contractor" ||
    localStorage.getItem("screww_cached_role") === "contractor" ||
    (user?.id && localStorage.getItem(`screww_contractor_profile_${user.id}`)) ||
    localStorage.getItem("screww_contractor_profile")
  );
  const cannotSendAsContractor = recipientType === "contractor" && isContractorUser;

  // User posted projects for auto-filling
  const [userProjects, setUserProjects] = useState<PostedProjectOption[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [selectedProjectTitle, setSelectedProjectTitle] = useState<string>("");
  const [isLoadingProjects, setIsLoadingProjects] = useState(false);

  useEffect(() => {
    if (isOpen) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (e) {}

      if (initialBrief) {
        setBrief({
          projectType: initialBrief.projectType || "",
          budget: initialBrief.budget || "",
          timeline: initialBrief.timeline || "",
          pincode: initialBrief.pincode || "",
          notes: initialBrief.notes || "",
        });
      } else {
        setBrief(getEmptyBrief());
      }

      setSelectedProjectId("");
      setSelectedProjectTitle("");

      // Fetch user projects from Supabase and localStorage draft
      const loadUserProjects = async () => {
        setIsLoadingProjects(true);
        const projectList: PostedProjectOption[] = [];

        // 1. Check local draft from "Post a Project"
        try {
          const draftStr = localStorage.getItem("screww_project_draft");
          if (draftStr) {
            const draft = JSON.parse(draftStr);
            if (draft && (draft.projectTitle || draft.selectedServices?.length || draft.projectDescription)) {
              projectList.push({
                id: "draft_local",
                title: draft.projectTitle ? `[Draft] ${draft.projectTitle}` : "[Draft] Project from Post a Project",
                trade_needed: draft.selectedServices?.[0] || draft.projectType || "",
                budget_range: draft.budgetRange || "",
                urgency: draft.startDate ? "Within 1-2 Weeks" : "Planning Stage (Flexible)",
                pincode: draft.pincode || "",
                city: draft.city || "",
                description: draft.projectDescription || (draft.selectedServices?.length ? `Services needed: ${draft.selectedServices.join(", ")}` : ""),
                isDraft: true,
              });
            }
          }
        } catch (err) {
          console.warn("Could not read project draft from localStorage", err);
        }

        // 2. Fetch from Supabase job_posts
        try {
          const authUser = (await supabase.auth.getUser())?.data?.user;
          const activeUser = authUser || user;
          let effectiveUserId: string | null = null;
          if (authUser?.id && isValidUUID(authUser.id)) {
            effectiveUserId = authUser.id;
          } else if (user?.id && isValidUUID(user.id)) {
            effectiveUserId = user.id;
          }

          if (!effectiveUserId && activeUser) {
            const cleanPhone = (activeUser?.user_metadata?.phone || (activeUser as any)?.phone || String(activeUser?.id || "").replace(/\D/g, "")).slice(-10);
            if (cleanPhone.length === 10) {
              const { data } = await supabase.from("profiles").select("id").eq("phone", cleanPhone).order("created_at", { ascending: false }).limit(1);
              if (data && data[0]?.id && isValidUUID(data[0].id)) {
                effectiveUserId = data[0].id;
              }
            }
          }

          if (effectiveUserId) {
            const { data, error } = await supabase
              .from("job_posts")
              .select("id, title, description, trade_needed, city, budget_range, urgency, homeowner_id, created_at")
              .or(`homeowner_id.eq.${effectiveUserId},user_id.eq.${effectiveUserId}`)
              .order("created_at", { ascending: false });

            if (!error && data && data.length > 0) {
              data.forEach((p) => {
                projectList.push({
                  id: p.id,
                  title: p.title || "Untitled Project",
                  trade_needed: p.trade_needed || "",
                  budget_range: p.budget_range || "",
                  urgency: p.urgency || "",
                  city: p.city || "",
                  description: p.description || "",
                  isDraft: false,
                });
              });
            }
          }
        } catch (err) {
          console.warn("Could not fetch user posted projects", err);
        } finally {
          setUserProjects(projectList);
          setIsLoadingProjects(false);
        }
      };

      loadUserProjects();
    }
  }, [isOpen, initialBrief, user]);

  const handleSelectProject = (projectId: string) => {
    if (projectId === "manual" || !projectId) {
      setSelectedProjectId("manual");
      setSelectedProjectTitle("");
      setBrief(getEmptyBrief());
      return;
    }

    const proj = userProjects.find((p) => p.id === projectId);
    if (!proj) return;

    setSelectedProjectId(proj.id);
    const cleanTitle = proj.title.replace(/^\[Draft\]\s*/i, "").trim();
    setSelectedProjectTitle(cleanTitle);

    // Auto-fill brief according to project details
    const matchedType = mapTradeToProjectType(proj.trade_needed || proj.title);
    const matchedBudget = mapBudget(proj.budget_range);
    const matchedTimeline = mapTimeline(proj.urgency);
    const matchedPincode = proj.pincode || extractPincode(proj.description || "") || "";
    const matchedNotes = proj.description || "";

    setBrief({
      projectType: matchedType,
      budget: matchedBudget,
      timeline: matchedTimeline,
      pincode: matchedPincode,
      notes: matchedNotes,
    });

    toast.success(`Auto-filled details from "${cleanTitle}"!`);
  };

  const executeSendBrief = async (overrideUser?: any) => {
    const authUser = (await supabase.auth.getUser())?.data?.user;
    const activeUser = overrideUser || authUser || user;
    if (!activeUser) {
      toast.error("Please sign in to send project brief");
      return;
    }

    if (!brief.projectType || !brief.projectType.trim()) {
      toast.error("Please select a Project / Work Type *");
      return;
    }

    if (!brief.budget || !brief.budget.trim()) {
      toast.error("Please select a rough Budget Range *");
      return;
    }

    if (!brief.timeline || !brief.timeline.trim()) {
      toast.error("Please select a preferred Timeline *");
      return;
    }

    if (!brief.pincode || brief.pincode.replace(/\D/g, "").length !== 6) {
      toast.error("Please provide a valid 6-digit PIN code *");
      return;
    }

    setIsSubmitting(true);
    try {
      const briefTitle = selectedProjectTitle
        ? `${selectedProjectTitle} Brief`
        : `${brief.projectType} Brief`;

      const briefSummary = `PROJECT BRIEF${selectedProjectTitle ? ` - ${selectedProjectTitle}` : ""}:\n- Type: ${brief.projectType}\n- Rough Budget: ${brief.budget}\n- Timeline: ${brief.timeline}\n- Location Pincode: ${brief.pincode}\n${brief.notes ? `- Notes: ${brief.notes}` : ""}`;

      let effectiveUserId: string | null = null;
      if (authUser?.id && isValidUUID(authUser.id)) {
        effectiveUserId = authUser.id;
      } else if (user?.id && isValidUUID(user.id)) {
        effectiveUserId = user.id;
      }

      if (!effectiveUserId) {
        const cleanPhone = (activeUser?.user_metadata?.phone || (activeUser as any)?.phone || String(activeUser?.id || "").replace(/\D/g, "")).slice(-10);
        if (cleanPhone.length === 10) {
          const { data } = await supabase.from("profiles").select("id").eq("phone", cleanPhone).order("created_at", { ascending: false }).limit(1);
          if (data && data[0]?.id && isValidUUID(data[0].id)) {
            effectiveUserId = data[0].id;
          }
        }
      }

      if (recipientType === "contractor") {
        const { error } = await supabase.from("project_requests").insert({
          contractor_id: recipientId,
          homeowner_id: effectiveUserId,
          title: briefTitle,
          description: briefSummary,
          status: "pending",
          customer_name: activeUser?.user_metadata?.full_name || activeUser?.email || "Homeowner",
          customer_email: activeUser?.email || null,
          customer_phone: activeUser?.user_metadata?.phone || (activeUser as any)?.phone || null,
        });
        if (error) {
          if (error.message?.includes("violates row-level security policy")) {
            throw new Error("Permission error (RLS): Please run the updated SQL in fix_rls_security.sql in your Supabase SQL Editor to allow project requests.");
          }
          throw error;
        }
      } else {
        const { error } = await supabase.from("supplier_requests").insert({
          supplier_id: recipientId,
          customer_id: effectiveUserId,
          type: "bulk_quote",
          status: "pending",
          message: briefSummary,
          customer_name: activeUser?.user_metadata?.full_name || activeUser?.email || "Customer",
          customer_email: activeUser?.email || null,
          customer_phone: activeUser?.user_metadata?.phone || (activeUser as any)?.phone || null,
        });
        if (error) throw error;
      }

      if (cannotSendAsContractor) {
        toast.error("Contractor accounts cannot request quotes or send briefs to other contractors. Only homeowners and clients can request quotes.");
        return;
      }

      toast.success(`Project brief sent successfully to ${recipientName}!`);
      onClose();
    } catch (err: any) {
      console.error("Error submitting brief:", err);
      const errMsg = String(err?.message || "").toLowerCase();
      if (
        errMsg.includes("project_requests_homeowner_id_fkey") ||
        errMsg.includes("foreign key constraint")
      ) {
        toast.error("Contractor accounts cannot request quotes or send briefs to other contractors. Only registered homeowners can create project requests.");
      } else {
        toast.error(err.message || "Failed to send brief");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (cannotSendAsContractor) {
      toast.error("Contractor accounts cannot request quotes or send briefs to other contractors. Only homeowners and clients can request quotes.");
      return;
    }

    if (!brief.projectType || !brief.projectType.trim()) {
      toast.error("Please select a Project / Work Type *");
      return;
    }

    if (!brief.budget || !brief.budget.trim()) {
      toast.error("Please select a rough Budget Range *");
      return;
    }

    if (!brief.timeline || !brief.timeline.trim()) {
      toast.error("Please select a preferred Timeline *");
      return;
    }

    if (!brief.pincode || brief.pincode.replace(/\D/g, "").length !== 6) {
      toast.error("Please provide a valid 6-digit PIN code *");
      return;
    }

    const authUser = (await supabase.auth.getUser())?.data?.user;
    const activeUser = authUser || user;

    if (!activeUser) {
      openAuthModal({
        title: `Sign In to Send Brief to ${recipientName}`,
        description: "Sign in or register to send your project brief directly.",
        initialMode: "login",
        roleHint: "homeowner",
        onSuccess: () => {
          executeSendBrief();
        },
      });
      return;
    }

    await executeSendBrief(activeUser);
  };

  // Compile full options lists including any auto-filled custom value so Select can render cleanly
  const allProjectTypes = brief.projectType && !PROJECT_TYPES.includes(brief.projectType)
    ? [brief.projectType, ...PROJECT_TYPES]
    : PROJECT_TYPES;

  const allBudgetRanges = brief.budget && !BUDGET_RANGES.includes(brief.budget)
    ? [brief.budget, ...BUDGET_RANGES]
    : BUDGET_RANGES;

  const allTimelines = brief.timeline && !TIMELINES.includes(brief.timeline)
    ? [brief.timeline, ...TIMELINES]
    : TIMELINES;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[500px] rounded-3xl p-0 overflow-hidden border-none shadow-2xl">
        <div className="bg-primary p-6 text-primary-foreground relative">
          <div className="flex items-center gap-2 text-xs font-bold text-accent uppercase tracking-widest mb-1">
            <Sparkles className="h-4 w-4" /> Instant Structured Inquiry
          </div>
          <DialogTitle className="text-2xl font-display font-extrabold text-white">
            Send Brief to {recipientName}
          </DialogTitle>
          <DialogDescription className="text-primary-foreground/80 text-xs mt-1">
            Request a customized quote by selecting one of your posted projects or providing new details.
          </DialogDescription>
        </div>

        {cannotSendAsContractor ? (
          <div className="p-8 text-center space-y-4">
            <div className="p-5 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 space-y-2">
              <AlertCircle className="h-8 w-8 text-red-600 dark:text-red-400 mx-auto" />
              <p className="text-sm font-bold text-red-900 dark:text-red-200">
                You cannot send project briefs as a contractor
              </p>
              <p className="text-xs text-red-700 dark:text-red-300 leading-relaxed max-w-sm mx-auto">
                Contractor accounts cannot request quotes or send briefs to other contractors. Quotes and project requests can only be sent by homeowners and clients.
              </p>
            </div>
            <Button type="button" variant="destructive" onClick={onClose} className="px-6 text-xs font-semibold">
              Close
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Dropdown: Auto-fill from user's posted projects */}
          <div className="bg-gradient-to-r from-amber-50 to-orange-50/50 dark:from-amber-950/20 dark:to-orange-950/10 border-2 border-amber-300/80 dark:border-amber-800/40 rounded-2xl p-4 space-y-2 shadow-xs">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-black uppercase tracking-wider text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                <FolderKanban className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                Select from Your Posted Projects
              </Label>
              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500 text-white shadow-xs">
                Auto-Fill
              </span>
            </div>

            <Select
              value={selectedProjectId}
              onValueChange={handleSelectProject}
            >
              <SelectTrigger className="h-11 rounded-xl bg-white dark:bg-zinc-900 font-semibold border-amber-300 text-xs shadow-xs focus:ring-amber-500">
                <SelectValue
                  placeholder={
                    isLoadingProjects
                      ? "Loading your posted projects..."
                      : userProjects.length > 0
                      ? "Choose from your projects to auto-fill..."
                      : "No posted projects found (Fill manually)"
                  }
                />
              </SelectTrigger>
              <SelectContent className="max-h-64">
                <SelectItem value="manual" className="text-xs font-bold text-muted-foreground py-2 cursor-pointer">
                  Fill details manually (New custom brief)
                </SelectItem>
                {userProjects.map((p) => (
                  <SelectItem key={p.id} value={p.id} className="text-xs py-2.5 cursor-pointer">
                    <div className="flex flex-col gap-0.5 text-left">
                      <span className="font-extrabold text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                        {p.title}
                        {p.isDraft && (
                          <span className="text-[9px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.2 rounded">Draft</span>
                        )}
                      </span>
                      <span className="text-[11px] text-muted-foreground font-medium">
                        {(p.trade_needed || "General")} {p.city ? `• ${p.city}` : ""} {p.budget_range ? `• ${p.budget_range}` : ""}
                      </span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {userProjects.length > 0 ? (
              <p className="text-[11px] text-amber-900/80 dark:text-amber-300/80 font-medium">
                Clicking a project title automatically fills your trade, budget, timeline, and scope below. You can still adjust any field before submitting.
              </p>
            ) : (
              <p className="text-[11px] text-muted-foreground font-medium">
                Projects you post via <strong className="text-primary font-bold">Post a Project</strong> will appear here for 1-click quote requests!
              </p>
            )}
          </div>

          {/* Step 1: Project Type */}
          <div className="space-y-1.5">
            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-primary" /> 1. Project / Work Type <span className="text-red-500 font-bold">*</span>
            </Label>
            <Select
              value={brief.projectType}
              onValueChange={(val) => setBrief((prev) => ({ ...prev, projectType: val }))}
            >
              <SelectTrigger className="h-11 rounded-xl font-medium border-border/80">
                <SelectValue placeholder="Select project / work type..." />
              </SelectTrigger>
              <SelectContent>
                {allProjectTypes.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Step 2: Budget Range */}
          <div className="space-y-1.5">
            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <IndianRupee className="h-3.5 w-3.5 text-primary" /> 2. Rough Budget Range <span className="text-red-500 font-bold">*</span>
            </Label>
            <Select
              value={brief.budget}
              onValueChange={(val) => setBrief((prev) => ({ ...prev, budget: val }))}
            >
              <SelectTrigger className="h-11 rounded-xl font-medium border-border/80">
                <SelectValue placeholder="Select rough budget range..." />
              </SelectTrigger>
              <SelectContent>
                {allBudgetRanges.map((b) => (
                  <SelectItem key={b} value={b}>
                    {b}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {/* Show free-text input when Custom is selected */}
            {brief.budget === "Custom" && (
              <Input
                type="text"
                placeholder="e.g. ₹3.5 Lakhs, Negotiable, TBD..."
                className="h-10 rounded-xl text-sm mt-2 border-border/80"
                onChange={(e) => setBrief((prev) => ({ ...prev, budget: e.target.value || "Custom" }))}
              />
            )}
          </div>

          {/* Step 3: Timeline */}
          <div className="space-y-1.5">
            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-primary" /> 3. Preferred Timeline <span className="text-red-500 font-bold">*</span>
            </Label>
            <Select
              value={brief.timeline}
              onValueChange={(val) => setBrief((prev) => ({ ...prev, timeline: val }))}
            >
              <SelectTrigger className="h-11 rounded-xl font-medium border-border/80">
                <SelectValue placeholder="Select preferred timeline..." />
              </SelectTrigger>
              <SelectContent>
                {allTimelines.map((tm) => (
                  <SelectItem key={tm} value={tm}>
                    {tm}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Step 4: Location PIN Code */}
          <div className="space-y-1.5">
            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-primary" /> 4. PIN Code / Area Location <span className="text-red-500 font-bold">*</span>
            </Label>
            <Input
              type="tel"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="e.g. 530017 (6-digit PIN)"
              value={brief.pincode}
              onChange={(e) => {
                const val = e.target.value.replace(/\D/g, "").slice(0, 6);
                setBrief((prev) => ({ ...prev, pincode: val }));
              }}
              className="h-11 rounded-xl font-semibold border-border/80"
              required
            />
          </div>

          {/* Additional Notes / Scope */}
          <div className="space-y-1.5 pt-1">
            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Additional Details & Scope of Work
            </Label>
            <Textarea
              placeholder="Describe your project requirements, scope of work, materials required..."
              value={brief.notes}
              onChange={(e) => setBrief((prev) => ({ ...prev, notes: e.target.value }))}
              className="rounded-xl border-border/80 min-h-[75px] text-sm"
            />
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-12 bg-primary text-primary-foreground hover:bg-primary/90 font-extrabold text-base rounded-xl shadow-lg shadow-primary/20"
            >
              {isSubmitting ? (
                <Loader2 className="h-5 w-5 animate-spin mr-2" />
              ) : (
                <Send className="h-4 w-4 mr-2" />
              )}
              {selectedProjectTitle ? `Send Brief for "${selectedProjectTitle}"` : "Send Structured Brief"}
            </Button>
          </div>
        </form>
      )}
    </DialogContent>
  </Dialog>
);
};

export default StructuredBriefModal;
