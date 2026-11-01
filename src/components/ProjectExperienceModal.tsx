import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import {
  Briefcase,
  Calendar,
  Building,
  MapPin,
  IndianRupee,
  User,
  Phone,
  Image as ImageIcon,
  Plus,
  Trash2,
  Loader2,
  Lock,
} from "lucide-react";
import {
  ProjectExperience,
  PROJECT_TYPES,
  MONTHS,
  validateProjectExperience,
  saveContractorProject,
  uploadProjectImages,
} from "@/services/contractorExperienceService";
import { toTitleCase, autoCapitalizeFirstLetter } from "@/lib/textFormatters";

interface ProjectExperienceModalProps {
  isOpen: boolean;
  onClose: () => void;
  contractorId: string;
  userId?: string;
  initialData?: Partial<ProjectExperience> | null;
  onSaveSuccess?: (savedProject: ProjectExperience) => void;
  completedProjects?: any[];
  allProjects?: any[];
}

const currentYear = new Date().getFullYear();
const currentMonth = new Date().getMonth() + 1;
const YEARS = Array.from({ length: 45 }, (_, i) => currentYear - i);

const ProjectExperienceModal: React.FC<ProjectExperienceModalProps> = ({
  isOpen,
  onClose,
  contractorId,
  userId,
  initialData,
  onSaveSuccess,
  completedProjects,
  allProjects,
}) => {
  const isEditing = Boolean(initialData && initialData.id);

  // Form State
  const [projectTitle, setProjectTitle] = useState("");
  const [projectType, setProjectType] = useState<string>("Residential Construction");
  const [isOngoing, setIsOngoing] = useState(false);
  const [startMonth, setStartMonth] = useState<number>(currentMonth);
  const [startYear, setStartYear] = useState<number>(currentYear);
  const [endMonth, setEndMonth] = useState<number>(currentMonth);
  const [endYear, setEndYear] = useState<number>(currentYear);
  const [description, setDescription] = useState("");
  const [projectLocation, setProjectLocation] = useState("");
  const [projectBudget, setProjectBudget] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [projectImages, setProjectImages] = useState<string[]>([]);

  // UI state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  // Reset or populate fields when modal opens
  useEffect(() => {
    if (isOpen) {
      setValidationErrors({});
      if (initialData) {
        setProjectTitle(initialData.project_title || "");
        setProjectType(initialData.project_type || "Residential Construction");
        setIsOngoing(Boolean(initialData.is_ongoing));
        setStartMonth(initialData.start_month || currentMonth);
        setStartYear(initialData.start_year || currentYear);
        setEndMonth(initialData.end_month || currentMonth);
        setEndYear(initialData.end_year || currentYear);
        setDescription(initialData.description || "");
        setProjectLocation(initialData.project_location || "");
        setProjectBudget(
          initialData.project_budget !== null && initialData.project_budget !== undefined
            ? String(initialData.project_budget)
            : ""
        );
        setClientName(initialData.client_name || "");
        setClientPhone(initialData.client_phone || "");
        setProjectImages(initialData.project_images || []);
      } else {
        setProjectTitle("");
        setProjectType("Residential Construction");
        setIsOngoing(false);
        setStartMonth(Math.max(1, currentMonth - 2));
        setStartYear(currentYear);
        setEndMonth(currentMonth);
        setEndYear(currentYear);
        setDescription("");
        setProjectLocation("");
        setProjectBudget("");
        setClientName("");
        setClientPhone("");
        setProjectImages([]);
      }
    }
  }, [isOpen, initialData]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (projectImages.length + files.length > 8) {
      toast.error("You can upload up to 8 photos per project.");
      return;
    }

    setIsUploadingImages(true);
    try {
      const fileArray = Array.from(files);
      const { urls, errors } = await uploadProjectImages(fileArray, contractorId || "draft");

      if (errors.length > 0) {
        toast.error(errors[0]);
      }

      if (urls.length > 0) {
        setProjectImages((prev) => [...prev, ...urls]);
        toast.success(`${urls.length} photo${urls.length > 1 ? "s" : ""} added`);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to upload photo");
    } finally {
      setIsUploadingImages(false);
      e.target.value = "";
    }
  };

  const handleRemoveImage = (indexToRemove: number) => {
    setProjectImages((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleImportCompletedProject = (req: any) => {
    if (!req) return;
    const rawDesc = String(req.description || "");
    const title = String(req.title || (req.status === "completed" ? "Completed Project" : "Active Project"))
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/\[.*?\]/g, "")
      .trim();

    // Match trade/type
    const rawTrade = (req.trade_needed || "").toLowerCase();
    let matchedType: string = "Residential Construction";
    for (const t of PROJECT_TYPES) {
      if (t.toLowerCase() === rawTrade || rawTrade.includes(t.toLowerCase()) || t.toLowerCase().includes(rawTrade)) {
        matchedType = t;
        break;
      }
    }
    if (matchedType === "Residential Construction" && rawTrade) {
      if (rawTrade.includes("renovat")) matchedType = "Home Renovation";
      else if (rawTrade.includes("interior")) matchedType = "Interior Design";
      else if (rawTrade.includes("kitchen")) matchedType = "Modular Kitchen & Wardrobe";
      else if (rawTrade.includes("paint")) matchedType = "Painting & Waterproofing";
      else if (rawTrade.includes("plumb")) matchedType = "Plumbing & Sanitation";
      else if (rawTrade.includes("electr")) matchedType = "Electrical Work";
      else if (rawTrade.includes("carpent")) matchedType = "Carpentry & Woodwork";
      else if (rawTrade.includes("commercial")) matchedType = "Commercial Construction";
    }

    const cDate = req.created_at ? new Date(req.created_at) : new Date();
    const uDate = req.updated_at ? new Date(req.updated_at) : new Date();
    const isProjectActive = req.status !== "completed";

    let budgetStr = "";
    if (req.price_estimate || req.price_quote) {
      budgetStr = String(req.price_estimate || req.price_quote);
    } else if (req.budget_range) {
      const match = String(req.budget_range).replace(/[^\d]/g, "");
      if (match) budgetStr = match;
    }

    const clientProfile = Array.isArray(req.profiles) ? req.profiles[0] : req.profiles;
    const cName = req.customer_name || clientProfile?.full_name || "";
    const rawPhone = req.customer_phone || clientProfile?.phone || "";
    const cPhone = rawPhone.replace(/\D/g, "").slice(-10);

    // Clean description: remove internal markup
    const cleanNotes = rawDesc
      .replace(/\[APPROVED_BY_CONTRACTOR\]/g, "")
      .replace(/\[APPROVED_BY_HOMEOWNER\]/g, "")
      .replace(/\[COMPLETION_REQUESTED:[^\]]*\]/g, "")
      .replace(/\[COMPLETION_CONFIRMED:[^\]]*\]/g, "")
      .replace(/\[CONCERN_RAISED:[^\]]*\]/g, "")
      .replace(/\[AUTO_CONFIRMED\]/g, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .trim();

    setProjectTitle(title);
    setProjectType(matchedType);
    setIsOngoing(isProjectActive);
    setStartMonth(cDate.getMonth() + 1);
    setStartYear(cDate.getFullYear());
    setEndMonth(uDate.getMonth() + 1);
    setEndYear(uDate.getFullYear());
    setDescription(cleanNotes);
    setProjectLocation(req.city || "");
    setProjectBudget(budgetStr);
    setClientName(cName && cName !== "Homeowner" ? cName : "");
    setClientPhone(cPhone);
    setValidationErrors({});
    toast.success(
      isProjectActive
        ? "Active project details imported! (Marked as Currently Working). Review and click Save."
        : "Completed project details imported! Review and click Save."
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    const candidate: Partial<ProjectExperience> = {
      id: initialData?.id,
      contractor_id: contractorId,
      project_title: autoCapitalizeFirstLetter(projectTitle.trim()),
      project_type: projectType,
      is_ongoing: isOngoing,
      start_month: Number(startMonth),
      start_year: Number(startYear),
      end_month: isOngoing ? null : Number(endMonth),
      end_year: isOngoing ? null : Number(endYear),
      description: description.trim() || null,
      project_location: projectLocation.trim() ? toTitleCase(projectLocation.trim()) : null,
      project_budget: projectBudget ? parseFloat(projectBudget) : null,
      client_name: clientName.trim() ? toTitleCase(clientName.trim()) : null,
      client_phone: clientPhone.trim() ? clientPhone.replace(/\D/g, "").slice(-10) : null,
      project_images: projectImages,
      created_at: initialData?.created_at,
    };

    const validation = validateProjectExperience(candidate);
    if (!validation.isValid) {
      setValidationErrors(validation.errors);
      const firstKey = Object.keys(validation.errors)[0];
      toast.error(validation.errors[firstKey]);
      return;
    }

    setValidationErrors({});
    setIsSubmitting(true);

    try {
      const result = await saveContractorProject(candidate, contractorId, userId);
      if (!result.success || !result.data) {
        toast.error(result.error || "Failed to save project");
        return;
      }

      toast.success(isEditing ? "Project updated successfully!" : "Project added to your timeline!");
      if (onSaveSuccess) {
        onSaveSuccess(result.data);
      }
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Failed to save project");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white rounded-2xl border border-neutral-200">
        <DialogHeader className="p-5 pb-3 border-b border-neutral-100 bg-neutral-50/50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-neutral-900 text-white flex items-center justify-center shrink-0">
              <Briefcase className="h-4 w-4" />
            </div>
            <div>
              <DialogTitle className="text-base sm:text-lg font-bold text-neutral-900">
                {isEditing ? "Edit Project Experience" : "Add Past Project & Experience"}
              </DialogTitle>
              <DialogDescription className="text-xs text-neutral-500">
                Showcase your previous work history in chronological order.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Quick Import from Active or Completed Projects */}
          {(() => {
            const availableProjects = (allProjects && allProjects.length > 0)
              ? allProjects
              : (completedProjects && completedProjects.length > 0)
              ? completedProjects
              : [];

            if (availableProjects.length === 0 || isEditing) return null;

            return (
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/90 space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="import-project-select" className="text-xs font-bold text-neutral-900 cursor-pointer">
                    Select from Your Active or Completed Projects
                  </Label>
                  <span className="text-[10px] font-semibold text-neutral-500">
                    {availableProjects.length} available
                  </span>
                </div>
                <p className="text-[11px] text-neutral-500">
                  Choose any active or completed project from your portfolio to autofill its title, trade, location, and dates.
                </p>
                <Select
                  onValueChange={(reqId) => {
                    const found = availableProjects.find((p: any) => p.id === reqId);
                    if (found) {
                      handleImportCompletedProject(found);
                    }
                  }}
                >
                  <SelectTrigger id="import-project-select" className="h-9 text-xs bg-white border-neutral-300">
                    <SelectValue placeholder="Choose a project to autofill..." />
                  </SelectTrigger>
                  <SelectContent className="max-h-56">
                    {availableProjects.map((p: any) => {
                      const rawTitle = String(p.title || (p.status === "completed" ? "Completed Project" : "Active Project"))
                        .replace(/<!--[\s\S]*?-->/g, "")
                        .replace(/\[.*?\]/g, "")
                        .trim();
                      const isCompleted = p.status === "completed";
                      const pDate = p.created_at
                        ? new Date(p.created_at).toLocaleDateString("en-IN", {
                            month: "short",
                            year: "numeric",
                          })
                        : "";
                      return (
                        <SelectItem key={p.id} value={p.id} className="text-xs">
                          <span className={isCompleted ? "text-emerald-700 font-semibold" : "text-amber-700 font-semibold"}>
                            [{isCompleted ? "Completed" : "Active"}]
                          </span>{" "}
                          {rawTitle} {pDate ? `(${pDate})` : ""}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            );
          })()}

          {/* 1. Project Title */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="proj-title" className="text-xs font-bold text-neutral-800">
                Project Title / Name <span className="text-red-500">*</span>
              </Label>
              <span className="text-[10px] text-neutral-400">{projectTitle.length}/150</span>
            </div>
            <Input
              id="proj-title"
              placeholder="e.g. 3BHK Luxury Villa Construction / Modern Kitchen Renovation"
              value={projectTitle}
              maxLength={150}
              onChange={(e) => {
                setProjectTitle(e.target.value);
                if (validationErrors.project_title) {
                  setValidationErrors((prev) => ({ ...prev, project_title: "" }));
                }
              }}
              className={`text-xs h-9 bg-white ${
                validationErrors.project_title ? "border-red-500 focus-visible:ring-red-400" : ""
              }`}
            />
            {validationErrors.project_title && (
              <p className="text-[11px] text-red-500 font-medium">{validationErrors.project_title}</p>
            )}
          </div>

          {/* 2. Project Type */}
          <div className="space-y-1.5">
            <Label htmlFor="proj-type" className="text-xs font-bold text-neutral-800">
              Project Type / Category <span className="text-red-500">*</span>
            </Label>
            <Select value={projectType} onValueChange={(val) => setProjectType(val)}>
              <SelectTrigger id="proj-type" className="h-9 text-xs bg-white">
                <SelectValue placeholder="Select project type" />
              </SelectTrigger>
              <SelectContent className="max-h-56">
                {PROJECT_TYPES.map((type) => (
                  <SelectItem key={type} value={type} className="text-xs">
                    {type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* 3. Ongoing Checkbox */}
          <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200/80 flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="proj-ongoing" className="text-xs font-bold text-neutral-900 cursor-pointer">
                Currently Working on This Project
              </Label>
              <p className="text-[11px] text-neutral-500">
                Displays as &ldquo;Present&rdquo; in your timeline and keeps the end date open.
              </p>
            </div>
            <Checkbox
              id="proj-ongoing"
              checked={isOngoing}
              onCheckedChange={(checked) => {
                setIsOngoing(Boolean(checked));
                if (validationErrors.end_date) {
                  setValidationErrors((prev) => ({ ...prev, end_date: "", end_year: "", end_month: "" }));
                }
              }}
            />
          </div>

          {/* 4. Dates: Start & End */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {/* Start Date */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-neutral-800 flex items-center gap-1">
                <Calendar className="h-3 w-3 text-neutral-500" /> Start Date <span className="text-red-500">*</span>
              </Label>
              <div className="grid grid-cols-2 gap-2">
                <Select
                  value={String(startMonth)}
                  onValueChange={(val) => {
                    setStartMonth(Number(val));
                    setValidationErrors((prev) => ({ ...prev, start_month: "", start_year: "" }));
                  }}
                >
                  <SelectTrigger className="h-9 text-xs bg-white">
                    <SelectValue placeholder="Month" />
                  </SelectTrigger>
                  <SelectContent className="max-h-52">
                    {MONTHS.map((m) => (
                      <SelectItem key={m.value} value={String(m.value)} className="text-xs">
                        {m.short} ({m.label})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={String(startYear)}
                  onValueChange={(val) => {
                    setStartYear(Number(val));
                    setValidationErrors((prev) => ({ ...prev, start_year: "", end_date: "" }));
                  }}
                >
                  <SelectTrigger className="h-9 text-xs bg-white">
                    <SelectValue placeholder="Year" />
                  </SelectTrigger>
                  <SelectContent className="max-h-52">
                    {YEARS.map((yr) => (
                      <SelectItem key={yr} value={String(yr)} className="text-xs">
                        {yr}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {validationErrors.start_year && (
                <p className="text-[11px] text-red-500 font-medium">{validationErrors.start_year}</p>
              )}
            </div>

            {/* End Date (disabled/hidden if ongoing) */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-neutral-800 flex items-center gap-1">
                <Calendar className="h-3 w-3 text-neutral-500" /> End Date {!isOngoing && <span className="text-red-500">*</span>}
              </Label>
              {isOngoing ? (
                <div className="h-9 px-3 rounded-md bg-neutral-100 border border-neutral-200 flex items-center text-xs font-semibold text-neutral-600">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 mr-2 animate-pulse" />
                  Present (In Progress)
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    value={String(endMonth)}
                    onValueChange={(val) => {
                      setEndMonth(Number(val));
                      setValidationErrors((prev) => ({ ...prev, end_month: "", end_date: "" }));
                    }}
                  >
                    <SelectTrigger className="h-9 text-xs bg-white">
                      <SelectValue placeholder="Month" />
                    </SelectTrigger>
                    <SelectContent className="max-h-52">
                      {MONTHS.map((m) => (
                        <SelectItem key={m.value} value={String(m.value)} className="text-xs">
                          {m.short} ({m.label})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={String(endYear)}
                    onValueChange={(val) => {
                      setEndYear(Number(val));
                      setValidationErrors((prev) => ({ ...prev, end_year: "", end_date: "" }));
                    }}
                  >
                    <SelectTrigger className="h-9 text-xs bg-white">
                      <SelectValue placeholder="Year" />
                    </SelectTrigger>
                    <SelectContent className="max-h-52">
                      {YEARS.map((yr) => (
                        <SelectItem key={yr} value={String(yr)} className="text-xs">
                          {yr}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {validationErrors.end_date && (
                <p className="text-[11px] text-red-500 font-medium">{validationErrors.end_date}</p>
              )}
              {validationErrors.end_year && (
                <p className="text-[11px] text-red-500 font-medium">{validationErrors.end_year}</p>
              )}
            </div>
          </div>

          {/* 5. Project Location & Budget (Optional) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="proj-loc" className="text-xs font-medium text-neutral-700 flex items-center gap-1">
                <MapPin className="h-3 w-3 text-neutral-400" /> Location / City <span className="text-neutral-400 font-normal">(optional)</span>
              </Label>
              <Input
                id="proj-loc"
                placeholder="e.g. Agra, Uttar Pradesh"
                value={projectLocation}
                onChange={(e) => setProjectLocation(e.target.value)}
                className="text-xs h-9 bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="proj-budget" className="text-xs font-medium text-neutral-700 flex items-center gap-1">
                <IndianRupee className="h-3 w-3 text-neutral-400" /> Budget in ₹ <span className="text-neutral-400 font-normal">(optional)</span>
              </Label>
              <Input
                id="proj-budget"
                type="number"
                min="0"
                placeholder="e.g. 1500000"
                value={projectBudget}
                onChange={(e) => {
                  setProjectBudget(e.target.value);
                  if (validationErrors.project_budget) {
                    setValidationErrors((prev) => ({ ...prev, project_budget: "" }));
                  }
                }}
                className={`text-xs h-9 bg-white ${
                  validationErrors.project_budget ? "border-red-500 focus-visible:ring-red-400" : ""
                }`}
              />
              {validationErrors.project_budget && (
                <p className="text-[11px] text-red-500 font-medium">{validationErrors.project_budget}</p>
              )}
            </div>
          </div>

          {/* 6. Description (Optional) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="proj-desc" className="text-xs font-medium text-neutral-700">
                Project Description <span className="text-neutral-400 font-normal">(optional)</span>
              </Label>
              <span className="text-[10px] text-neutral-400">{description.length}/2500</span>
            </div>
            <Textarea
              id="proj-desc"
              rows={3}
              placeholder="Describe scope of work, materials used, architectural highlights, challenges overcome, etc."
              value={description}
              maxLength={2500}
              onChange={(e) => setDescription(e.target.value)}
              className="text-xs bg-white resize-none"
            />
          </div>

          {/* 7. Client Information (Optional with strict privacy notice) */}
          <div className="p-3.5 rounded-xl bg-neutral-50/80 border border-neutral-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-800">
                <User className="h-3.5 w-3.5 text-neutral-500" /> Client Details (Optional)
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-neutral-500 bg-neutral-100 px-2 py-0.5 rounded-full border border-neutral-200">
                <Lock className="h-2.5 w-2.5" /> Privacy Protected
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="proj-client-name" className="text-[11px] font-medium text-neutral-600">
                  Client Name (e.g. Mr. Sharma)
                </Label>
                <Input
                  id="proj-client-name"
                  placeholder="e.g. Ramesh Verma"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="text-xs h-8 bg-white"
                />
                <p className="text-[10px] text-neutral-400">Optional client or homeowner attribution.</p>
              </div>

              <div className="space-y-1">
                <Label htmlFor="proj-client-phone" className="text-[11px] font-medium text-neutral-600">
                  Client Phone (Private Record)
                </Label>
                <Input
                  id="proj-client-phone"
                  placeholder="e.g. 9876543210"
                  maxLength={10}
                  value={clientPhone}
                  onChange={(e) => {
                    setClientPhone(e.target.value);
                    if (validationErrors.client_phone) {
                      setValidationErrors((prev) => ({ ...prev, client_phone: "" }));
                    }
                  }}
                  className={`text-xs h-8 bg-white ${
                    validationErrors.client_phone ? "border-red-500 focus-visible:ring-red-400" : ""
                  }`}
                />
                <p className="text-[10px] text-neutral-400">
                  Private &mdash; strictly for your records; never shown publicly.
                </p>
                {validationErrors.client_phone && (
                  <p className="text-[10px] text-red-500 font-medium">{validationErrors.client_phone}</p>
                )}
              </div>
            </div>
          </div>

          {/* 8. Project Images (Optional) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold text-neutral-800 flex items-center gap-1.5">
                <ImageIcon className="h-3.5 w-3.5 text-neutral-500" /> Project Photos{" "}
                <span className="text-neutral-400 font-normal text-[11px]">(optional, max 8)</span>
              </Label>
              <span className="text-[10px] text-neutral-400">{projectImages.length}/8 uploaded</span>
            </div>

            {projectImages.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {projectImages.map((imgUrl, idx) => (
                  <div
                    key={idx}
                    className="relative aspect-video rounded-lg overflow-hidden border border-neutral-200 bg-neutral-100 group"
                  >
                    <img src={imgUrl} alt={`Project ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(idx)}
                      className="absolute top-1 right-1 p-1 rounded-md bg-black/70 hover:bg-red-600 text-white transition-colors"
                      title="Remove image"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                    <span className="absolute bottom-1 left-1 bg-black/60 text-white text-[9px] px-1 rounded">
                      #{idx + 1}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {projectImages.length < 8 && (
              <label className="border-2 border-dashed border-neutral-200 hover:border-neutral-400 bg-neutral-50/50 hover:bg-neutral-50 rounded-xl p-3 flex items-center justify-center gap-2 cursor-pointer transition-colors text-xs text-neutral-600 font-medium">
                {isUploadingImages ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-neutral-700" />
                    <span>Compressing & uploading...</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4 text-neutral-700" />
                    <span>Upload Project Photos (JPG, PNG, WebP &bull; Max 8MB)</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  multiple
                  disabled={isUploadingImages}
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </form>

        <DialogFooter className="p-4 border-t border-neutral-100 bg-neutral-50/50 flex flex-row items-center justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={isSubmitting || isUploadingImages}
            className="bg-neutral-900 text-white hover:bg-black font-bold text-xs"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> Saving...
              </>
            ) : isEditing ? (
              "Update Project"
            ) : (
              "Save Project"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ProjectExperienceModal;

