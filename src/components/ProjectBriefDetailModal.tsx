import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  Sparkles,
  Clock,
  User,
  ShieldCheck,
  Share2,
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
}

export const ProjectBriefDetailModal: React.FC<ProjectBriefDetailModalProps> = ({
  isOpen,
  onClose,
  job,
  hasInterest = false,
  onToggleInterest,
  isContractor = true,
}) => {
  const [copied, setCopied] = useState(false);

  if (!job) return null;

  const parsed = parseJobBrief(job);
  const cleanPhone = (job.homeowner_phone || "").replace(/\D/g, "").slice(-10);

  const handleCopySummary = () => {
    const lines = [
      `PROJECT BRIEF: ${job.title}`,
      `• Trade / Category: ${parsed.services.join(", ")}`,
      `• Location: ${parsed.locationDisplay || job.city || "N/A"}`,
      `• Budget: ${parsed.budgetDisplay || "N/A"}`,
      parsed.propertyType ? `• Property: ${parsed.propertyType}` : "",
      parsed.areaDisplay ? `• Built-up Area: ${parsed.areaDisplay}` : "",
      parsed.layoutDisplay ? `• Layout: ${parsed.layoutDisplay}` : "",
      parsed.timelineDisplay ? `• Timeline: ${parsed.timelineDisplay}` : "",
      `• Client: ${job.homeowner_name || "Client"}`,
      cleanPhone ? `• Phone: +91 ${cleanPhone}` : "",
      `\nDescription:\n${parsed.cleanDescription || "No detailed description provided."}`,
    ].filter(Boolean);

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

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto p-0 gap-0 rounded-2xl border border-gray-200 shadow-2xl bg-white">
        {/* Top Header Banner */}
        <div className="bg-gradient-to-r from-neutral-900 via-neutral-800 to-black p-6 text-white relative">
          <div className="flex items-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Live Project Lead
            </span>
            {formattedDate && (
              <span className="text-neutral-400 text-xs flex items-center gap-1">
                <Clock className="h-3 w-3" /> Posted {formattedDate}
              </span>
            )}
          </div>

          <DialogTitle className="text-xl sm:text-2xl font-black text-white leading-tight">
            {job.title}
          </DialogTitle>

          <DialogDescription className="text-neutral-300 text-xs mt-1 flex flex-wrap items-center gap-2">
            {job.city && (
              <span className="flex items-center gap-1 text-neutral-200 font-medium">
                <MapPin className="h-3.5 w-3.5 text-red-400" /> {job.city}
              </span>
            )}
            <span>•</span>
            <span>Comprehensive Client Project Brief</span>
          </DialogDescription>

          {/* Trade Chips */}
          <div className="flex flex-wrap gap-1.5 mt-3">
            {parsed.services.map((trade) => (
              <span
                key={trade}
                className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/10 text-white backdrop-blur-xs border border-white/20"
              >
                {trade}
              </span>
            ))}
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6">
          {/* Key Specifications Grid */}
          <div>
            <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-black" /> Project Specifications
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {/* Budget */}
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 flex flex-col justify-between">
                <span className="text-[11px] font-semibold text-gray-500 flex items-center gap-1">
                  <IndianRupee className="h-3 w-3 text-emerald-600" /> Budget Range
                </span>
                <span className="text-sm font-bold text-gray-900 mt-1">
                  {parsed.budgetDisplay}
                </span>
              </div>

              {/* Timeline */}
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 flex flex-col justify-between">
                <span className="text-[11px] font-semibold text-gray-500 flex items-center gap-1">
                  <Calendar className="h-3 w-3 text-blue-600" /> Timeline
                </span>
                <span className="text-sm font-bold text-gray-900 mt-1">
                  {parsed.timelineDisplay || job.urgency || "Flexible"}
                </span>
              </div>

              {/* Property Type */}
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 flex flex-col justify-between">
                <span className="text-[11px] font-semibold text-gray-500 flex items-center gap-1">
                  <Home className="h-3 w-3 text-purple-600" /> Property Type
                </span>
                <span className="text-sm font-bold text-gray-900 mt-1">
                  {parsed.propertyType || "Residential"}
                </span>
              </div>

              {/* Built-up Area */}
              {parsed.areaDisplay && (
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 flex flex-col justify-between">
                  <span className="text-[11px] font-semibold text-gray-500 flex items-center gap-1">
                    <Maximize2 className="h-3 w-3 text-amber-600" /> Total Area
                  </span>
                  <span className="text-sm font-bold text-gray-900 mt-1">
                    {parsed.areaDisplay}
                  </span>
                </div>
              )}

              {/* Layout / Rooms */}
              {parsed.layoutDisplay && (
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 flex flex-col justify-between">
                  <span className="text-[11px] font-semibold text-gray-500 flex items-center gap-1">
                    <Layers className="h-3 w-3 text-indigo-600" /> Configuration
                  </span>
                  <span className="text-sm font-bold text-gray-900 mt-1">
                    {parsed.layoutDisplay}
                  </span>
                </div>
              )}

              {/* Site Location */}
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 flex flex-col justify-between">
                <span className="text-[11px] font-semibold text-gray-500 flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-red-500" /> Location / PIN
                </span>
                <span className="text-sm font-bold text-gray-900 mt-1 truncate">
                  {parsed.locationDisplay || job.city || "Provided on contact"}
                </span>
              </div>
            </div>
          </div>

          {/* Detailed Scope / Description */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-black" /> Scope of Work & Description
            </h4>
            <div className="bg-gray-50/80 p-4 rounded-xl border border-gray-200/80">
              <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-line font-normal">
                {parsed.cleanDescription || "No additional scope written by the homeowner."}
              </p>
            </div>
          </div>

          {/* Client Contact & Verification Box */}
          <div className="bg-emerald-50/60 p-4 rounded-xl border border-emerald-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-9 w-9 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-sm">
                  {(job.homeowner_name || "C").charAt(0).toUpperCase()}
                </div>
                <div>
                  <h5 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                    {job.homeowner_name || "Client"}
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  </h5>
                  <p className="text-xs text-gray-500">Verified Screww Homeowner</p>
                </div>
              </div>

              {cleanPhone && (
                <div className="flex items-center gap-1.5">
                  <Button
                    asChild
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs h-8 shadow-xs"
                  >
                    <a href={`tel:${cleanPhone}`}>
                      <Phone className="h-3.5 w-3.5 mr-1" /> Call
                    </a>
                  </Button>
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="border-emerald-300 text-emerald-800 hover:bg-emerald-100 font-bold text-xs h-8"
                  >
                    <a
                      href={`https://wa.me/91${cleanPhone}?text=${whatsappMessage}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageSquare className="h-3.5 w-3.5 mr-1 text-emerald-600" /> WhatsApp
                    </a>
                  </Button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-emerald-200/60 text-xs">
              <div className="flex items-center gap-1.5 text-gray-700">
                <Phone className="h-3.5 w-3.5 text-emerald-600" />
                <span className="font-semibold">
                  {cleanPhone ? `+91 ${cleanPhone}` : "Phone calls not enabled"}
                </span>
              </div>
              {parsed.contactEmail && (
                <div className="flex items-center gap-1.5 text-gray-700 truncate">
                  <Mail className="h-3.5 w-3.5 text-blue-600" />
                  <span className="truncate">{parsed.contactEmail}</span>
                </div>
              )}
            </div>
          </div>

          {/* Action Buttons in Modal */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-gray-100">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleCopySummary}
              className="text-xs text-gray-600 hover:text-black font-semibold w-full sm:w-auto"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 mr-1.5 text-emerald-600" /> Copied Brief
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 mr-1.5" /> Copy Brief Summary
                </>
              )}
            </Button>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="font-bold text-xs h-10 px-4 w-full sm:w-auto"
              >
                Close
              </Button>

              {onToggleInterest && (
                <Button
                  type="button"
                  onClick={() => onToggleInterest(job.id)}
                  className={`font-bold text-xs h-10 px-6 shadow-sm w-full sm:w-auto ${
                    hasInterest
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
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
  );
};

export default ProjectBriefDetailModal;
