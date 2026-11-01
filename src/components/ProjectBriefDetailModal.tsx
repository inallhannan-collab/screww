import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  FileText,
  MapPin,
  Calendar,
  IndianRupee,
  Home,
  Maximize2,
  Layers,
  Phone,
  Mail,
  CheckCircle2,
  Send,
  Copy,
  Check,
  MessageSquare,
  Clock,
  ShieldCheck,
  ThumbsUp,
  X,
  Paperclip,
  Eye,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { parseJobBrief } from "@/lib/projectBriefParser";

export interface ProjectBriefJob {
  id: string;
  title: string;
  description?: string | null;
  trade_needed?: string;
  city?: string;
  budget_range?: string | null;
  urgency?: string | null;
  status?: string;
  created_at?: string;
  homeowner_name?: string | null;
  homeowner_phone?: string | null;
  homeowner_id?: string | null;
  [key: string]: any;
}

interface ProjectBriefDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  job: ProjectBriefJob | null;
  hasInterest?: boolean;
  onToggleInterest?: (jobId: string) => void;
  isContractor?: boolean;
  isLiked?: boolean;
  onToggleLike?: (job: ProjectBriefJob) => void;
}

export const ProjectBriefDetailModal: React.FC<ProjectBriefDetailModalProps> = ({
  isOpen,
  onClose,
  job,
  hasInterest = false,
  onToggleInterest,
  isContractor = true,
  isLiked = false,
  onToggleLike,
}) => {
  const [copied, setCopied] = useState(false);
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);
  const [photoViewerIndex, setPhotoViewerIndex] = useState(0);

  const parsed = job ? parseJobBrief(job) : null;
  // Collect images from parser and direct job fields
  const directImages = job
    ? Array.isArray((job as any).images)
      ? (job as any).images
      : Array.isArray((job as any).project_images)
      ? (job as any).project_images
      : []
    : [];
  const allImages: string[] = job && parsed
    ? Array.from(new Set([...(parsed.images || []), ...directImages])).filter(Boolean)
    : [];

  const cleanPhone = (job?.homeowner_phone || "").replace(/\D/g, "").slice(-10);

  // Always ensure photo viewer starts CLOSED whenever brief modal opens or job changes
  useEffect(() => {
    setPhotoViewerOpen(false);
    setPhotoViewerIndex(0);
  }, [isOpen, job?.id]);

  // Keyboard navigation for photo lightbox
  useEffect(() => {
    if (!photoViewerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPhotoViewerOpen(false);
      } else if (e.key === "ArrowLeft" && allImages.length > 1) {
        setPhotoViewerIndex((prev) => (prev > 0 ? prev - 1 : allImages.length - 1));
      } else if (e.key === "ArrowRight" && allImages.length > 1) {
        setPhotoViewerIndex((prev) => (prev < allImages.length - 1 ? prev + 1 : 0));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [photoViewerOpen, allImages.length]);

  const handleModalClose = () => {
    setPhotoViewerOpen(false);
    setPhotoViewerIndex(0);
    onClose();
  };

  if (!job || !parsed) return null;

  const handleCopySummary = () => {
    const lines = [
      `PROJECT BRIEF: ${job.title}`,
      `• Trade / Category: ${parsed.services.join(", ")}`,
      `• Location: ${parsed.locationDisplay || job.city || "N/A"}`,
      Boolean(parsed.budgetDisplay || job.budget_range) ? `• Budget: ${parsed.budgetDisplay || job.budget_range}` : "",
      parsed.propertyType ? `• Property: ${parsed.propertyType}` : "",
      parsed.areaDisplay ? `• Built-up Area: ${parsed.areaDisplay}` : "",
      parsed.layoutDisplay ? `• Layout: ${parsed.layoutDisplay}` : "",
      parsed.timelineDisplay ? `• Timeline: ${parsed.timelineDisplay}` : "",
      `• Client: ${job.homeowner_name || "Client"}`,
      cleanPhone ? `• Phone: +91 ${cleanPhone}` : "",
      `\nDescription:\n${parsed.cleanDescription || "No detailed description provided."}`,
    ].filter(Boolean);

    if (allImages.length > 0) {
      const photoLinks = allImages.map((imgUrl, i) => {
        const viewerUrl = typeof window !== "undefined" && window.location?.origin
          ? `${window.location.origin}/projects?viewPhoto=${encodeURIComponent(imgUrl)}`
          : imgUrl;
        return `• [📷 View Photo ${i + 1}](${viewerUrl})`;
      });
      lines.push(`\nAttached Photos & Drawings:\n${photoLinks.join("\n")}`);
    }

    navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
    toast.success("Project brief copied to clipboard!");
    setTimeout(() => setCopied(false), 2000);
  };

  const formattedDate = job.created_at
    ? new Date(job.created_at).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  const whatsappMessage = encodeURIComponent(
    `Hello ${job.homeowner_name || "Sir/Madam"}, I saw your project brief "${job.title}" on Screww Hub and would like to discuss it.`
  );

  const projectCode = job.id ? `SCR-${job.id.slice(0, 6).toUpperCase()}` : "SCR-BRIEF";

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && handleModalClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto overflow-x-hidden p-0 gap-0 rounded-2xl border border-gray-200 shadow-xl bg-white">
        {/* Clean Header */}
        <div className="bg-white p-6 border-b border-gray-100 relative">
          <div className="flex items-center gap-2 flex-wrap mb-2">
            {formattedDate && (
              <span className="text-gray-400 text-xs flex items-center gap-1 font-medium">
                <Clock className="h-3 w-3" /> Posted {formattedDate}
              </span>
            )}

          </div>

          <DialogTitle className="text-xl sm:text-2xl font-bold text-gray-900 leading-snug break-words [overflow-wrap:anywhere] hyphens-auto pr-8">
            {job.title}
          </DialogTitle>

          <DialogDescription className="text-gray-500 text-xs mt-2 flex flex-wrap items-center gap-2 break-words [overflow-wrap:anywhere]">
            {job.city && (
              <span className="inline-flex items-center gap-1 font-medium text-gray-700 bg-gray-100 px-2 py-0.5 rounded">
                <MapPin className="h-3 w-3 text-gray-500 shrink-0" /> {job.city}
              </span>
            )}
            {parsed.services.map((trade) => (
              <span
                key={trade}
                className="text-xs font-semibold px-2 py-0.5 rounded bg-gray-100 text-gray-800 border border-gray-200 break-words"
              >
                {trade}
              </span>
            ))}
          </DialogDescription>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6 min-w-0">
          {/* Key Specifications Grid */}
          <div className="min-w-0">
            <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-3">
              Project Specifications
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
              {/* Budget - Hidden if homeowner skipped / did not provide budget */}
              {Boolean(parsed.budgetDisplay || job.budget_range) && (
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 min-w-0">
                  <div className="text-xs font-semibold text-gray-500 flex items-center gap-1.5">
                    <IndianRupee className="h-4 w-4 text-gray-500 shrink-0" />
                    Budget Range
                  </div>
                  <div className="text-base sm:text-lg font-bold text-gray-900 mt-1 break-words [overflow-wrap:anywhere]">
                    {parsed.budgetDisplay || job.budget_range}
                  </div>
                </div>
              )}

              {/* Timeline */}
              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 min-w-0">
                <div className="text-xs font-semibold text-gray-500 flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-gray-500 shrink-0" />
                  Timeline
                </div>
                <div className="text-base sm:text-lg font-bold text-gray-900 mt-1 break-words [overflow-wrap:anywhere]">
                  {parsed.timelineDisplay || job.urgency || "Flexible"}
                </div>
              </div>

              {/* Property Type */}
              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 min-w-0">
                <div className="text-xs font-semibold text-gray-500 flex items-center gap-1.5">
                  <Home className="h-4 w-4 text-gray-500 shrink-0" />
                  Property Type
                </div>
                <div className="text-base sm:text-lg font-bold text-gray-900 mt-1 break-words [overflow-wrap:anywhere]">
                  {parsed.propertyType || "Residential"}
                </div>
              </div>

              {/* Built-up Area */}
              {parsed.areaDisplay && (
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 min-w-0">
                  <div className="text-xs font-semibold text-gray-500 flex items-center gap-1.5">
                    <Maximize2 className="h-4 w-4 text-gray-500 shrink-0" />
                    Total Area
                  </div>
                  <div className="text-base sm:text-lg font-bold text-gray-900 mt-1 break-words [overflow-wrap:anywhere]">
                    {parsed.areaDisplay}
                  </div>
                </div>
              )}

              {/* Layout / Rooms */}
              {parsed.layoutDisplay && (
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 min-w-0">
                  <div className="text-xs font-semibold text-gray-500 flex items-center gap-1.5">
                    <Layers className="h-4 w-4 text-gray-500 shrink-0" />
                    Configuration
                  </div>
                  <div className="text-base sm:text-lg font-bold text-gray-900 mt-1 break-words [overflow-wrap:anywhere]">
                    {parsed.layoutDisplay}
                  </div>
                </div>
              )}

              {/* Site Location */}
              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 min-w-0 sm:col-span-2">
                <div className="text-xs font-semibold text-gray-500 flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-gray-500 shrink-0" />
                  Site Location
                </div>
                <div className="text-base sm:text-lg font-bold text-gray-900 mt-1 break-words [overflow-wrap:anywhere]">
                  {parsed.locationDisplay || job.city || "Available on inquiry"}
                </div>
              </div>
            </div>
          </div>

          {/* Detailed Scope / Description */}
          <div className="space-y-2 min-w-0">
            <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
              <FileText className="h-4 w-4 text-gray-700" /> Scope of Work & Description
            </h4>
            <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 min-w-0">
              <p className="text-base text-gray-900 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] hyphens-auto font-normal">
                {parsed.cleanDescription || "No additional scope written by the homeowner."}
              </p>
            </div>
          </div>

          {/* Attached Documents Notice */}
          {allImages && allImages.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3 p-3 bg-neutral-50 border border-neutral-200 rounded-xl">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-lg bg-neutral-200 flex items-center justify-center shrink-0 text-neutral-700">
                    <Paperclip className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-neutral-800 font-medium truncate">
                      <strong className="font-bold text-neutral-900">
                        {allImages.length} project file{allImages.length > 1 ? "s" : ""}
                      </strong>{" "}
                      attached by homeowner (plans & drawings).
                    </p>
                    <p className="text-[11px] text-neutral-500 font-medium">
                      Click thumbnail or expand to view photo
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPhotoViewerIndex(0);
                      setPhotoViewerOpen(true);
                    }}
                    title="Click to view and expand photo"
                    className="group/thumb relative w-10 h-10 rounded-lg overflow-hidden border border-neutral-300 bg-neutral-200 hover:ring-2 hover:ring-neutral-900 transition-all cursor-pointer"
                  >
                    <img
                      src={allImages[0]}
                      alt="Project drawing thumbnail"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = "none";
                      }}
                    />
                    <div className="absolute inset-0 bg-black/15 group-hover/thumb:bg-transparent transition-colors flex items-center justify-center">
                      <Eye className="h-3.5 w-3.5 text-white drop-shadow" />
                    </div>
                  </button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 px-2.5 text-xs font-semibold text-neutral-900 hover:bg-neutral-100 rounded-lg border-neutral-300 cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPhotoViewerIndex(0);
                      setPhotoViewerOpen(true);
                    }}
                  >
                    <Maximize2 className="h-3.5 w-3.5 mr-1 text-neutral-600" />
                    Expand
                  </Button>
                </div>
              </div>

              {/* If multiple files attached, show quick clickable thumbnails */}
              {allImages.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-0.5">
                  {allImages.map((imgUrl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPhotoViewerIndex(idx);
                        setPhotoViewerOpen(true);
                      }}
                      className="group/thumb relative h-12 w-12 rounded-lg border border-neutral-200 overflow-hidden shrink-0 hover:ring-2 hover:ring-neutral-900 transition-all bg-neutral-100 cursor-pointer"
                      title={`View file ${idx + 1}`}
                    >
                      <img
                        src={imgUrl}
                        alt={`Attachment ${idx + 1}`}
                        className="w-full h-full object-cover group-hover/thumb:scale-105 transition-transform"
                      />
                      <span className="absolute bottom-0.5 right-0.5 bg-black/70 text-[9px] text-white px-1 rounded font-mono">
                        {idx + 1}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Client Contact Box */}
          <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200 space-y-3.5 min-w-0">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-full bg-neutral-900 text-white font-bold flex items-center justify-center text-base shrink-0">
                  {(job.homeowner_name || "C").charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h5 className="text-base font-bold text-neutral-900 flex items-center gap-1.5 break-words [overflow-wrap:anywhere]">
                    {job.homeowner_name || "Client"}
                    <ShieldCheck className="h-4.5 w-4.5 text-neutral-900 shrink-0" />
                  </h5>
                  <p className="text-xs sm:text-sm text-neutral-500 font-medium">Verified SCREWW Client</p>
                </div>
              </div>

              {cleanPhone && (
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Button
                    asChild
                    size="sm"
                    className="bg-black hover:bg-neutral-800 text-white font-bold text-sm h-10 px-4 flex-1 sm:flex-initial rounded-xl"
                  >
                    <a href={`tel:${cleanPhone}`}>
                      <Phone className="h-4 w-4 mr-1.5" /> Call
                    </a>
                  </Button>
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="border-neutral-300 hover:bg-neutral-100 text-neutral-900 font-bold text-sm h-10 px-4 flex-1 sm:flex-initial rounded-xl"
                  >
                    <a
                      href={`https://wa.me/91${cleanPhone}?text=${whatsappMessage}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageSquare className="h-4 w-4 mr-1.5 text-neutral-800" /> WhatsApp
                    </a>
                  </Button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-3 border-t border-neutral-100 text-sm">
              <div className="flex items-center gap-2 text-neutral-700 min-w-0">
                <Phone className="h-4 w-4 text-neutral-400 shrink-0" />
                <span className="font-semibold break-all [overflow-wrap:anywhere]">
                  {cleanPhone ? `+91 ${cleanPhone}` : "Phone calls not enabled"}
                </span>
              </div>
              {parsed.contactEmail && !parsed.contactEmail.toLowerCase().endsWith("@screww.in") && (
                <div className="flex items-center gap-1.5 text-neutral-700 min-w-0">
                  <Mail className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
                  <span className="break-all [overflow-wrap:anywhere]">{parsed.contactEmail}</span>
                </div>
              )}
            </div>
          </div>

          {/* Action Buttons in Modal */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-neutral-100">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              {onToggleLike && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onToggleLike(job)}
                  className={`text-xs font-semibold gap-1.5 h-9 ${
                    isLiked
                      ? "text-neutral-900 border-neutral-300 bg-neutral-100 hover:bg-neutral-200"
                      : "text-neutral-700 hover:text-black border-neutral-200"
                  }`}
                >
                  <ThumbsUp className={`h-4 w-4 ${isLiked ? "fill-neutral-900 text-neutral-900" : ""}`} />
                  {isLiked ? "Liked" : "Like Project"}
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleCopySummary}
                className="text-xs text-neutral-600 hover:text-black font-semibold"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 mr-1.5 text-neutral-900" /> Copied Brief
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 mr-1.5" /> Copy Brief Summary
                  </>
                )}
              </Button>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Button
                type="button"
                variant="outline"
                onClick={handleModalClose}
                className="font-bold text-xs h-10 px-4 w-full sm:w-auto"
              >
                Close
              </Button>

              {onToggleInterest && (
                <Button
                  type="button"
                  onClick={() => onToggleInterest(job.id)}
                  className={`font-bold text-xs h-10 px-6 shadow-xs w-full sm:w-auto ${
                    hasInterest
                      ? "bg-neutral-800 hover:bg-neutral-700 text-white"
                      : "bg-black hover:bg-neutral-800 text-white"
                  }`}
                >
                  {hasInterest ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 mr-1.5" /> Interest Expressed
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4 mr-1.5" /> Express Interest
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    {/* Expanded Full-Resolution Photo Viewer Lightbox */}
    {photoViewerOpen &&
      typeof document !== "undefined" &&
      createPortal(
        <div
          className="fixed inset-0 z-[99999] bg-[#000000] flex flex-col items-center justify-between p-3 sm:p-6 select-none animate-in fade-in duration-150"
          onClick={() => setPhotoViewerOpen(false)}
        >
          {/* Top Control Bar */}
          <div
            className="w-full max-w-5xl flex items-center justify-between text-white py-2 px-1 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs sm:text-sm font-semibold tracking-wide text-neutral-200 truncate">
                Plans & Drawings {allImages.length > 1 ? `(${photoViewerIndex + 1} of ${allImages.length})` : ""}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {allImages[photoViewerIndex] && (
                <a
                  href={allImages[photoViewerIndex]}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-300 hover:text-white bg-neutral-800 hover:bg-neutral-700 transition-colors"
                  title="Open original file in new tab"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Open Original</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setPhotoViewerOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
                aria-label="Close photo view"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Photo Display Viewport */}
          <div
            className="relative w-full max-w-5xl flex-1 flex items-center justify-center p-2 min-h-0"
            onClick={(e) => e.stopPropagation()}
          >
            {allImages[photoViewerIndex] ? (
              <div className="relative max-w-full max-h-full flex items-center justify-center">
                <img
                  src={allImages[photoViewerIndex]}
                  alt={`Project plan photo ${photoViewerIndex + 1}`}
                  className="max-w-full max-h-[75vh] w-auto h-auto object-contain rounded-lg shadow-2xl border border-neutral-800"
                />
              </div>
            ) : (
              <div className="text-neutral-400 text-sm">Image preview unavailable</div>
            )}

            {/* Navigation Arrows (if multiple photos) */}
            {allImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPhotoViewerIndex((prev) => (prev > 0 ? prev - 1 : allImages.length - 1));
                  }}
                  className="absolute left-2 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-neutral-900/80 hover:bg-white hover:text-black text-white border border-neutral-700 transition-all shadow-lg"
                  aria-label="Previous photo"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPhotoViewerIndex((prev) => (prev < allImages.length - 1 ? prev + 1 : 0));
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-neutral-900/80 hover:bg-white hover:text-black text-white border border-neutral-700 transition-all shadow-lg"
                  aria-label="Next photo"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
          </div>

          {/* Bottom Indicators / Thumbnails */}
          <div
            className="w-full max-w-xl flex flex-col items-center gap-2 py-2 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {allImages.length > 1 ? (
              <div className="flex items-center gap-2 overflow-x-auto p-1 max-w-full">
                {allImages.map((thumbUrl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPhotoViewerIndex(idx)}
                    className={`relative h-12 w-12 rounded-md overflow-hidden border-2 transition-all shrink-0 ${
                      idx === photoViewerIndex
                        ? "border-white scale-105 shadow-md"
                        : "border-neutral-700 opacity-60 hover:opacity-100"
                    }`}
                  >
                    <img src={thumbUrl} alt={`Thumbnail ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-neutral-400">Click anywhere outside or press Escape to close</p>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export default ProjectBriefDetailModal;
