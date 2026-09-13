import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MapPin, Calendar, IndianRupee, FileText, Send, Sparkles, Check, Loader2 } from "lucide-react";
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

const STORAGE_KEY = "screww_saved_brief";

export const getSavedBrief = (): BriefData => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved);
  } catch (e) {
    console.error("Failed to load saved brief:", e);
  }
  return {
    projectType: "Full Construction / Renovation",
    budget: "₹50,000 - ₹2,000,000",
    timeline: "Within 1-2 Weeks",
    pincode: "",
    notes: "",
  };
};

export const saveBriefToStorage = (data: BriefData) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error("Failed to save brief to storage:", e);
  }
};

const PROJECT_TYPES = [
  "Full Construction / Renovation",
  "Plumbing & Sanitation",
  "Electrical & Lighting",
  "Masonry & Civil Work",
  "Interior Design & Carpentry",
  "Painting & Wall Finishes",
  "Tiles & Flooring Installation",
];

const BUDGET_RANGES = [
  "Under ₹25,000",
  "₹25,000 - ₹50,000",
  "₹50,000 - ₹2,000,000",
  "₹2,000,000 - ₹5,000,000",
  "₹5,000,000+",
  "Custom",
];

const TIMELINES = [
  "Immediate (Next 48 Hours)",
  "Within 1-2 Weeks",
  "Within 1 Month",
  "Planning Stage (Flexible)",
];

const StructuredBriefModal = ({
  isOpen,
  onClose,
  recipientId,
  recipientName,
  recipientType = "contractor",
  initialBrief,
}: StructuredBriefModalProps) => {
  const { user } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [brief, setBrief] = useState<BriefData>(() => getSavedBrief());

  useEffect(() => {
    const saved = getSavedBrief();
    if (initialBrief) {
      setBrief({ ...saved, ...initialBrief });
    } else {
      setBrief(saved);
    }
  }, [isOpen, initialBrief]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error("Please sign in to send project brief");
      return;
    }

    if (!brief.pincode || brief.pincode.length < 6) {
      toast.error("Please provide a valid 6-digit PIN code");
      return;
    }

    setIsSubmitting(true);
    try {
      saveBriefToStorage(brief);

      const briefSummary = `📋 PROJECT BRIEF:\n- Type: ${brief.projectType}\n- Rough Budget: ${brief.budget}\n- Timeline: ${brief.timeline}\n- Location Pincode: ${brief.pincode}\n${brief.notes ? `- Notes: ${brief.notes}` : ''}`;

      const authUser = (await supabase.auth.getUser())?.data?.user;
      const activeUser = authUser || user;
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
          title: `${brief.projectType} Brief`,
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

      toast.success(`Structured brief sent to ${recipientName}! Brief auto-saved for future requests.`);
      onClose();
    } catch (err: any) {
      console.error("Error submitting brief:", err);
      toast.error(err.message || "Failed to send brief");
    } finally {
      setIsSubmitting(false);
    }
  };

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
            Fill this 4-step brief once — it auto-saves so you can send it to multiple trade pros instantly!
          </DialogDescription>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Step 1: Project Type */}
          <div className="space-y-1.5">
            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-primary" /> 1. Project / Work Type
            </Label>
            <Select
              value={brief.projectType}
              onValueChange={(val) => setBrief((prev) => ({ ...prev, projectType: val }))}
            >
              <SelectTrigger className="h-11 rounded-xl font-medium border-border/80">
                <SelectValue placeholder="Select type..." />
              </SelectTrigger>
              <SelectContent>
                {PROJECT_TYPES.map((t) => (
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
              <IndianRupee className="h-3.5 w-3.5 text-primary" /> 2. Rough Budget Range
            </Label>
            <Select
              value={brief.budget}
              onValueChange={(val) => setBrief((prev) => ({ ...prev, budget: val }))}
            >
              <SelectTrigger className="h-11 rounded-xl font-medium border-border/80">
                <SelectValue placeholder="Select budget..." />
              </SelectTrigger>
              <SelectContent>
                {BUDGET_RANGES.map((b) => (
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
              <Calendar className="h-3.5 w-3.5 text-primary" /> 3. Preferred Timeline
            </Label>
            <Select
              value={brief.timeline}
              onValueChange={(val) => setBrief((prev) => ({ ...prev, timeline: val }))}
            >
              <SelectTrigger className="h-11 rounded-xl font-medium border-border/80">
                <SelectValue placeholder="Select timeline..." />
              </SelectTrigger>
              <SelectContent>
                {TIMELINES.map((tm) => (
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
              <MapPin className="h-3.5 w-3.5 text-primary" /> 4. PIN Code / Area Location
            </Label>
            <Input
              type="tel"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="e.g. 400001"
              value={brief.pincode}
              onChange={(e) => {
                const val = e.target.value.replace(/\D/g, "").slice(0, 6);
                setBrief((prev) => ({ ...prev, pincode: val }));
              }}
              className="h-11 rounded-xl font-semibold border-border/80"
              required
            />
          </div>

          {/* Additional Notes */}
          <div className="space-y-1.5 pt-1">
            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Additional Details (Optional)
            </Label>
            <Textarea
              placeholder="Any specific requests, materials required, or work scope..."
              value={brief.notes}
              onChange={(e) => setBrief((prev) => ({ ...prev, notes: e.target.value }))}
              className="rounded-xl border-border/80 min-h-[70px] text-sm"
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
              Send Structured Brief
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default StructuredBriefModal;
