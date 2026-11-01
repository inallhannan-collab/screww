import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Phone, PhoneCall, Clock, User, Sparkles, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth, isValidUUID } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { createNotification } from "@/services/notificationService";
import { toSentenceCase, autoCapitalizeFirstLetter } from "@/lib/textFormatters";

interface RequestCallbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  contractorId: string;
  contractorName: string;
  contractorPhone?: string | null;
}

const TIME_SLOTS = [
  "As soon as possible",
  "Morning (9:00 AM – 12:00 PM)",
  "Afternoon (12:00 PM – 4:00 PM)",
  "Evening (4:00 PM – 8:00 PM)",
];

export const RequestCallbackModal: React.FC<RequestCallbackModalProps> = ({
  isOpen,
  onClose,
  contractorId,
  contractorName,
  contractorPhone,
}) => {
  const { user, role, openAuthModal } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [preferredTime, setPreferredTime] = useState(TIME_SLOTS[0]);
  const [notes, setNotes] = useState("");

  const isContractorUser = Boolean(
    user && (
      role === "contractor" ||
      user?.user_metadata?.role === "contractor" ||
      user?.user_metadata?.account_type === "contractor" ||
      Boolean(localStorage.getItem(`screww_contractor_profile_${user.id}`))
    )
  );

  // Prepopulate user details when opened
  useEffect(() => {
    if (isOpen) {
      const initialName = user?.user_metadata?.full_name || user?.user_metadata?.name || "";
      const rawUserPhone = user?.phone || user?.user_metadata?.phone || "";
      const cleanUserPhone = String(rawUserPhone).replace(/\D/g, "").slice(-10);

      setFullName(initialName);
      setPhoneNumber(cleanUserPhone);
      setPreferredTime(TIME_SLOTS[0]);
      setNotes("");
    }
  }, [isOpen, user]);

  const cleanContractorDigits = contractorPhone ? String(contractorPhone).replace(/\D/g, "").slice(-10) : "";
  const hasDirectCall = cleanContractorDigits.length === 10;

  const handleDirectCall = () => {
    if (hasDirectCall) {
      window.location.href = `tel:+91${cleanContractorDigits}`;
    }
  };

  const executeSubmitCallback = async (overrideUser?: any) => {
    const authUser = (await supabase.auth.getUser())?.data?.user;
    const activeUser = overrideUser || authUser || user;

    if (!activeUser) {
      toast.error("Please sign in to request a callback");
      return;
    }

    if (isContractorUser) {
      toast.error("Contractor accounts cannot request callbacks from other contractors.");
      return;
    }

    const cleanDigits = phoneNumber.replace(/\D/g, "").slice(-10);
    if (cleanDigits.length !== 10) {
      toast.error("Please enter a valid 10-digit mobile number for the callback.");
      return;
    }

    const cleanName = fullName.trim() || activeUser.user_metadata?.full_name || "Homeowner";

    setIsSubmitting(true);
    try {
      // 1. Resolve contractor profile ID and target user ID
      let contractorProfileId = contractorId;
      let contractorUserId = contractorId;

      try {
        const { data: cpData } = await supabase
          .from("contractor_profiles")
          .select("id, user_id")
          .or(`id.eq.${contractorId},user_id.eq.${contractorId}`)
          .maybeSingle();

        if (cpData?.id) contractorProfileId = cpData.id;
        if (cpData?.user_id) contractorUserId = cpData.user_id;
      } catch (err) {
        console.warn("Could not query contractor_profiles for callback resolution:", err);
      }

      // 2. Resolve effective homeowner ID and ensure record exists in profiles table (to avoid FK error)
      let effectiveUserId: string | null = null;
      if (activeUser?.id && isValidUUID(activeUser.id)) {
        effectiveUserId = activeUser.id;
      } else if (user?.id && isValidUUID(user.id)) {
        effectiveUserId = user.id;
      }

      const isSynthetic = Boolean(activeUser?.email && activeUser.email.toLowerCase().endsWith("@screww.in"));
      const realEmail = activeUser?.email && !isSynthetic ? activeUser.email : null;

      if (effectiveUserId && isValidUUID(effectiveUserId)) {
        try {
          const { data: pCheck } = await supabase
            .from("profiles")
            .select("id")
            .eq("id", effectiveUserId)
            .maybeSingle();

          if (!pCheck) {
            await supabase.from("profiles").upsert(
              {
                id: effectiveUserId,
                full_name: cleanName,
                email: realEmail,
                phone: cleanDigits,
              },
              { onConflict: "id" }
            );
          }
        } catch (syncErr) {
          console.warn("Homeowner profiles record sync note:", syncErr);
        }
      }

      // 3. Format description and title
      const cleanNotes = notes.trim() ? toSentenceCase(notes.trim()) : "";
      const callTitle = cleanNotes ? `Callback: ${cleanNotes.slice(0, 45)}` : "Consultation Call Request";
      const callDescription = `CALLBACK REQUEST from ${cleanName}\n- Contact Phone: +91 ${cleanDigits}\n- Preferred Time: ${preferredTime}\n${cleanNotes ? `- Details: ${cleanNotes}\n` : ""}\nPlease call the homeowner back to discuss project requirements.`;

      // 4. Insert into project_requests
      let insertedReq: any = null;
      if (effectiveUserId && isValidUUID(effectiveUserId) && isValidUUID(contractorProfileId)) {
        try {
          const { data, error } = await supabase
            .from("project_requests")
            .insert({
              contractor_id: contractorProfileId,
              homeowner_id: effectiveUserId,
              title: callTitle,
              description: callDescription,
              status: "pending",
              customer_name: cleanName,
              customer_email: realEmail,
              customer_phone: `+91 ${cleanDigits}`,
            })
            .select()
            .maybeSingle();

          if (!error && data) {
            insertedReq = data;
          } else if (error) {
            console.warn("project_requests insert warning for callback:", error);
          }
        } catch (dbErr) {
          console.warn("project_requests insert fallback for callback:", dbErr);
        }
      }

      // 5. Dispatch notification to contractor
      const targetIds = Array.from(new Set([contractorUserId, contractorProfileId, contractorId].filter(Boolean)));
      try {
        await createNotification({
          userId: contractorUserId,
          type: "new_request",
          title: `Callback Request from ${cleanName}`,
          message: `${cleanName} requested a callback at +91 ${cleanDigits} (${preferredTime}). Tap to review and connect.`,
          link: "/contractor-dashboard?tab=requests",
          data: {
            requestId: insertedReq?.id,
            requestType: "callback",
            homeownerId: effectiveUserId,
            contractorId: contractorProfileId,
            customerName: cleanName,
            customerPhone: `+91 ${cleanDigits}`,
            customerEmail: realEmail,
            preferredTime,
            notes: cleanNotes,
            target_user_id: contractorUserId,
            targets: targetIds,
          },
        });
      } catch (notifErr) {
        console.warn("Could not send callback notification:", notifErr);
      }

      // 6. Cache locally for immediate display in contractor dashboard
      const requestRecord = {
        id: insertedReq?.id || `req_${Date.now()}`,
        contractor_id: contractorProfileId,
        homeowner_id: effectiveUserId,
        title: callTitle,
        description: callDescription,
        status: "pending",
        created_at: new Date().toISOString(),
        customer_name: cleanName,
        customer_email: realEmail,
        customer_phone: `+91 ${cleanDigits}`,
      };

      targetIds.forEach((targetId) => {
        try {
          const key = `screww_contractor_projects_${targetId}`;
          const existing = JSON.parse(localStorage.getItem(key) || "[]");
          const filtered = existing.filter((item: any) => item.id !== requestRecord.id);
          localStorage.setItem(key, JSON.stringify([requestRecord, ...filtered]));
        } catch (storageErr) {}
      });

      // 7. Dispatch events for instant updates across open tabs
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("screww:notification_updated"));
        window.dispatchEvent(new CustomEvent("screww:new_brief_received", { detail: requestRecord }));
      }

      toast.success(`Callback requested! ${contractorName} has been notified to call you.`);
      onClose();
    } catch (err: any) {
      console.error("Error submitting callback request:", err);
      toast.error(err?.message || "Failed to submit callback request. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isContractorUser) {
      toast.error("Contractor accounts cannot request callbacks from other contractors.");
      return;
    }

    const cleanDigits = phoneNumber.replace(/\D/g, "").slice(-10);
    if (cleanDigits.length !== 10) {
      toast.error("Please enter a valid 10-digit mobile number.");
      return;
    }

    const authUser = (await supabase.auth.getUser())?.data?.user;
    const activeUser = authUser || user;

    if (!activeUser) {
      openAuthModal({
        title: `Sign In to Request a Callback from ${contractorName}`,
        description: "Sign in with your phone or email so the contractor can reach you.",
        initialMode: "login",
        roleHint: "homeowner",
        onSuccess: () => {
          executeSubmitCallback();
        },
      });
      return;
    }

    await executeSubmitCallback(activeUser);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[460px] rounded-3xl p-0 overflow-hidden border-none shadow-2xl gap-0 flex flex-col [&>button]:text-white [&>button]:bg-white/20 hover:[&>button]:bg-white/35 [&>button]:rounded-full [&>button]:w-8 [&>button]:h-8 [&>button]:flex [&>button]:items-center [&>button]:justify-center [&>button]:opacity-100 [&>button]:right-4 [&>button]:top-4 [&>button]:transition-colors [&>button]:border [&>button]:border-white/20 [&>button]:z-50 focus:[&>button]:ring-white">
        {/* Header */}
        <div className="bg-[#0a0a0a] p-6 pr-14 text-white relative">
          <div className="flex items-center gap-1.5 text-xs font-bold text-gray-400 uppercase tracking-widest mb-1.5">
            <PhoneCall className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            Direct Consultation
          </div>
          <DialogTitle className="text-xl font-bold text-white break-words leading-snug">
            Request a Callback
          </DialogTitle>
          <DialogDescription className="text-gray-300 text-xs mt-1 leading-relaxed">
            Let <strong className="text-white font-semibold">{contractorName}</strong> know your contact details and preferred time to receive a call.
          </DialogDescription>
        </div>

        {isContractorUser ? (
          <div className="p-8 text-center space-y-4">
            <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
              <AlertCircle className="h-8 w-8 text-amber-600 mx-auto" />
              <p className="text-sm font-bold text-amber-900">
                Contractor Account Detected
              </p>
              <p className="text-xs text-amber-700 leading-relaxed max-w-sm mx-auto">
                Contractor accounts cannot request callbacks from other contractors. Only registered homeowners and clients can request callbacks.
              </p>
            </div>
            <Button type="button" variant="outline" onClick={onClose} className="px-6 text-xs font-semibold">
              Close
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 max-h-[75vh] overflow-y-auto">
            {/* Direct Call Banner if contractor has public phone */}
            {hasDirectCall && (
              <div className="p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200/80 flex items-center justify-between gap-3 shadow-xs">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-emerald-900 uppercase tracking-wider flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" /> Call Directly Now
                  </p>
                  <p className="text-xs font-bold text-emerald-800 truncate mt-0.5">
                    +91 {cleanContractorDigits.slice(0, 5)} {cleanContractorDigits.slice(5)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDirectCall}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 transition active:scale-95 shadow-xs"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Call Now
                </button>
              </div>
            )}

            {/* Field 1: Homeowner Name */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-wider text-neutral-600 flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-neutral-700" /> Your Full Name <span className="text-red-500 font-bold">*</span>
              </Label>
              <Input
                type="text"
                placeholder="Enter your name"
                value={fullName}
                onChange={(e) => setFullName(autoCapitalizeFirstLetter(e.target.value))}
                onBlur={() => setFullName(toSentenceCase(fullName.trim()))}
                className="h-11 rounded-xl text-sm font-semibold border-neutral-300 focus:border-black focus:ring-black"
                required
              />
            </div>

            {/* Field 2: Homeowner Phone Number */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-wider text-neutral-600 flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-neutral-700" /> Mobile Number for Callback <span className="text-red-500 font-bold">*</span>
              </Label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-500">
                  +91
                </span>
                <Input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="10-digit mobile number"
                  value={phoneNumber}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                    setPhoneNumber(digits);
                  }}
                  className="h-11 pl-12 rounded-xl text-sm font-semibold tracking-wider border-neutral-300 focus:border-black focus:ring-black"
                  required
                />
              </div>
              <p className="text-[11px] text-neutral-500">
                The contractor will call you at this number.
              </p>
            </div>

            {/* Field 3: Preferred Time to Call */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-wider text-neutral-600 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-neutral-700" /> Preferred Call Time <span className="text-red-500 font-bold">*</span>
              </Label>
              <Select value={preferredTime} onValueChange={setPreferredTime}>
                <SelectTrigger className="h-11 rounded-xl font-medium border-neutral-300 focus:border-black focus:ring-black text-xs">
                  <SelectValue placeholder="Select preferred time" />
                </SelectTrigger>
                <SelectContent>
                  {TIME_SLOTS.map((slot) => (
                    <SelectItem key={slot} value={slot} textValue={slot} className="text-xs py-2 cursor-pointer">
                      {slot}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Field 4: Optional Notes / Project Topic */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-wider text-neutral-600">
                What would you like to discuss? (Optional)
              </Label>
              <Textarea
                placeholder="e.g., Need bathroom plumbing quote, kitchen renovation estimate, site visit scheduling..."
                value={notes}
                onChange={(e) => setNotes(autoCapitalizeFirstLetter(e.target.value))}
                onBlur={() => setNotes(toSentenceCase(notes.trim()))}
                className="rounded-xl border-neutral-300 min-h-[70px] text-xs leading-relaxed focus:border-black focus:ring-black"
              />
            </div>

            {/* Submit Button */}
            <div className="pt-2">
              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-12 bg-[#0a0a0a] hover:bg-black text-white font-bold text-sm rounded-xl shadow-md flex items-center justify-center gap-2 active:scale-[0.99] transition cursor-pointer"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                ) : (
                  <PhoneCall className="h-4 w-4 shrink-0 text-emerald-400" />
                )}
                <span>Request Callback</span>
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default RequestCallbackModal;

