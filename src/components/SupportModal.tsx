import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Headphones, CheckCircle2, Send, Loader2, ArrowLeft, ChevronRight, PlusCircle, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toSentenceCase, toTitleCase, autoCapitalizeFirstLetter } from "@/lib/textFormatters";
import {
  createSupportTicket,
  fetchUserSupportTickets,
  fetchAllSupportTickets,
  SupportTicket,
  SUPPORT_TICKETS_UPDATED_EVENT,
} from "@/services/supportTicketService";

export type { SupportTicket };

interface SupportModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultCategory?: string;
  initialTab?: "menu" | "new" | "history";
}

export const SupportModal: React.FC<SupportModalProps> = ({
  isOpen,
  onClose,
  defaultCategory = "General Inquiry",
  initialTab = "menu",
}) => {
  const { user } = useAuth();
  const [category, setCategory] = useState(defaultCategory);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const urgency: "low" | "medium" | "high" = "medium";
  const [name, setName] = useState(user?.user_metadata?.full_name || "");
  const [email, setEmail] = useState(
    user?.email && !user.email.endsWith("@screww.in") ? user.email : ""
  );
  const [phone, setPhone] = useState(user?.user_metadata?.phone || "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<SupportTicket | null>(null);
  const [modalTab, setModalTab] = useState<"menu" | "new" | "history">(initialTab);
  const [myTickets, setMyTickets] = useState<SupportTicket[]>([]);

  // Load tickets on open — strict filter: only show tickets belonging to THIS user
  useEffect(() => {
    let isMounted = true;
    if (isOpen) {
      const loadUserTickets = async () => {
        try {
          if (!user?.id && !user?.email) {
            setMyTickets([]);
            return;
          }
          // DPDP Act: strictly query and load only current user's tickets
          const userTickets = await fetchUserSupportTickets(
            user?.id,
            user?.email && !user.email.endsWith("@screww.in") ? user.email : undefined
          );
          if (!isMounted) return;
          setMyTickets(userTickets);
        } catch (e) {
          console.warn("Could not load user tickets:", e);
        }
      };
      loadUserTickets();

      window.addEventListener(SUPPORT_TICKETS_UPDATED_EVENT, loadUserTickets);
      window.addEventListener("storage", loadUserTickets);
      return () => {
        isMounted = false;
        window.removeEventListener(SUPPORT_TICKETS_UPDATED_EVENT, loadUserTickets);
        window.removeEventListener("storage", loadUserTickets);
      };
    }
  }, [isOpen, user, submittedTicket]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) {
      toast.error("Please enter a subject.");
      return;
    }
    if (!message.trim()) {
      toast.error("Please describe what help you need.");
      return;
    }

    setIsSubmitting(true);

    try {
      const created = await createSupportTicket({
        userId: user?.id,
        userName: name.trim() || user?.user_metadata?.full_name || "User",
        userEmail: email.trim() || (user?.email && !user.email.endsWith("@screww.in") ? user.email : "Not provided"),
        userPhone: phone.trim() || user?.user_metadata?.phone || "Not provided",
        category,
        subject,
        message,
        urgency,
      });

      setSubmittedTicket(created);
      toast.success("Support request sent! Ticket created.");
    } catch (err) {
      console.error("Support ticket creation error:", err);
      toast.error("Failed to submit support request. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setSubmittedTicket(null);
    setSubject("");
    setMessage("");
    setModalTab(initialTab);
    onClose();
  };

  useEffect(() => {
    if (isOpen) {
      setSubmittedTicket(null);
      setModalTab(initialTab);
    }
  }, [isOpen, initialTab]);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg rounded-2xl p-6">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1 text-black">
            <Headphones className="h-5 w-5" />
            <span className="text-xs font-bold uppercase tracking-wider">SCREWW Help Desk</span>
          </div>
          <DialogTitle className="text-xl font-bold">
            {submittedTicket
              ? "Request Submitted Successfully"
              : modalTab === "new"
              ? "Contact Support"
              : modalTab === "history"
              ? "My Support Requests"
              : "Help Desk"}
          </DialogTitle>
          {submittedTicket ? (
            <DialogDescription className="text-xs">
              Our admin team has received your ticket and will assist you shortly.
            </DialogDescription>
          ) : (
            <DialogDescription className="sr-only">Contact the Screww support team or see your earlier requests.</DialogDescription>
          )}
        </DialogHeader>

        {/* Auth guard: require login before showing support form */}
        {!user ? (
          <div className="py-8 text-center space-y-4">
            <Headphones className="h-10 w-10 mx-auto text-muted-foreground/40" />
            <p className="text-sm font-semibold text-gray-700">
              Please sign in to access Contact Support.
            </p>
            <p className="text-xs text-muted-foreground">
              Your session helps us link your ticket to your account and respond faster.
            </p>
            <div className="flex gap-3 justify-center pt-2">
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button
                onClick={() => { onClose(); window.location.href = "/auth"; }}
                className="bg-black text-white font-bold px-6 h-10 rounded-xl text-xs"
              >
                Sign In to Continue
              </Button>
            </div>
          </div>
        ) : submittedTicket ? (
          <div className="py-6 space-y-5 text-center">
            <div className="mx-auto w-14 h-14 rounded-full bg-neutral-900 text-white flex items-center justify-center shadow-xs">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase text-muted-foreground">Your Ticket Reference</p>
              <p className="text-2xl font-display font-black text-foreground">{submittedTicket.id}</p>
            </div>
            <div className="bg-muted/40 p-4 rounded-xl text-xs text-left space-y-2 border">
              <div>
                <span className="font-bold text-muted-foreground">Category:</span>{" "}
                <span className="font-semibold text-foreground">{submittedTicket.category}</span>
              </div>
              <div>
                <span className="font-bold text-muted-foreground">Subject:</span>{" "}
                <span className="font-semibold text-foreground">{submittedTicket.subject}</span>
              </div>
              <div>
                <span className="font-bold text-muted-foreground">Status:</span>{" "}
                <span className="inline-block bg-neutral-100 text-neutral-800 border border-neutral-300 px-2 py-0.5 rounded-full font-bold text-[10px]">
                  Pending Admin Review
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSubmittedTicket(null);
                  setModalTab("history");
                }}
                className="flex-1 text-xs font-semibold h-10 rounded-xl"
              >
                View My Support Requests
              </Button>
              <Button
                onClick={handleReset}
                className="flex-1 bg-black text-white hover:bg-neutral-800 font-bold text-xs h-10 rounded-xl"
              >
                Done / Close
              </Button>
            </div>
          </div>
        ) : modalTab === "menu" ? (
          <div className="space-y-2.5 py-2">
            <button
              type="button"
              onClick={() => setModalTab("new")}
              className="w-full flex items-center justify-between px-4 py-3.5 rounded-xl border border-neutral-200 hover:border-black bg-card hover:bg-neutral-50 transition-all text-left shadow-xs group cursor-pointer"
            >
              <span className="font-bold text-sm text-foreground group-hover:text-black flex items-center gap-2.5">
                <Headphones className="h-4 w-4 text-neutral-700 group-hover:text-black" />
                Contact Support
              </span>
              <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-black group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => setModalTab("history")}
              className="w-full flex items-center justify-between px-4 py-3.5 rounded-xl border border-neutral-200 hover:border-black bg-card hover:bg-neutral-50 transition-all text-left shadow-xs group cursor-pointer"
            >
              <span className="font-bold text-sm text-foreground group-hover:text-black flex items-center gap-2.5">
                <Clock className="h-4 w-4 text-neutral-700 group-hover:text-black" />
                <span>My Support Requests</span>
                {myTickets.length > 0 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-black text-white">
                    {myTickets.length}
                  </span>
                )}
              </span>
              <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-black group-hover:translate-x-0.5 transition-transform" />
            </button>

            <div className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="w-full text-xs font-semibold h-10 rounded-xl"
              >
                Close
              </Button>
            </div>
          </div>
        ) : modalTab === "history" ? (
          <div className="space-y-3 pt-1">

            <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              {myTickets.length === 0 ? (
                <div className="text-center py-10 text-xs text-muted-foreground border border-dashed rounded-xl">
                  No previous support requests found on this account.
                </div>
              ) : (
                myTickets.map((t) => (
                  <div key={t.id} className="p-3.5 rounded-xl border bg-card/60 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-black">{t.id}</span>
                      <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                        t.status === "resolved" ? "bg-neutral-900 text-white" : "bg-neutral-100 text-neutral-800 border border-neutral-300"
                      }`}>
                        {t.status === "resolved" ? "Resolved" : "Under Review"}
                      </span>
                    </div>
                    <h4 className="font-bold text-sm text-foreground">{t.subject}</h4>
                    <p className="text-muted-foreground whitespace-pre-wrap">{t.message}</p>
                    {t.admin_reply ? (
                      <div className="mt-2 p-2.5 rounded-lg bg-neutral-50 border border-neutral-200 text-neutral-900 space-y-1">
                        <p className="font-bold flex items-center gap-1.5 text-[11px] text-neutral-800">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Admin Assistance & Response:
                        </p>
                        <p className="text-xs">{t.admin_reply}</p>
                      </div>
                    ) : (
                      <p className="text-[10px] text-muted-foreground italic">
                        Admin review in progress. When admin assists or responds, it will appear here.
                      </p>
                    )}
                    <p className="text-[10px] text-muted-foreground text-right">{new Date(t.created_at).toLocaleString()}</p>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="w-full text-xs font-semibold h-10 rounded-xl"
              >
                Close
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 pt-1">

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="General Inquiry">General Inquiry</SelectItem>
                    <SelectItem value="Contractor Verification">Contractor Verification & Approval</SelectItem>
                    <SelectItem value="Project & Quotes Help">Project Posting & Quotes</SelectItem>
                    <SelectItem value="Profile & Photos Upload">Profile & Portfolio Upload</SelectItem>
                    <SelectItem value="Technical Bug / Issue">Technical Bug / Issue</SelectItem>
                    <SelectItem value="Billing & Pricing">Billing & Pricing</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Subject / Summary</Label>
                <Input
                  placeholder="Brief summary of your question or issue"
                  value={subject}
                  onChange={(e) => setSubject(autoCapitalizeFirstLetter(e.target.value))}
                  onBlur={() => setSubject(toSentenceCase(subject.trim()))}
                  className="h-9 text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Details & Description</Label>
                <Textarea
                  placeholder="Explain in detail what you need assistance with..."
                  value={message}
                  onChange={(e) => setMessage(autoCapitalizeFirstLetter(e.target.value))}
                  onBlur={() => setMessage(toSentenceCase(message.trim()))}
                  rows={4}
                  className="text-xs resize-none"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <Label className="text-[11px] font-medium text-muted-foreground">Your Name</Label>
                  <Input
                    placeholder="Your Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-medium text-muted-foreground">Contact Email / Phone</Label>
                  <Input
                    placeholder="Email or phone number"
                    value={email || phone}
                    onChange={(e) => {
                      if (e.target.value.includes("@")) setEmail(e.target.value);
                      else setPhone(e.target.value);
                    }}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  className="flex-1 text-xs font-semibold h-10 rounded-xl"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 bg-black hover:bg-neutral-800 text-white font-bold text-xs h-10 rounded-xl shadow-xs"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                  ) : (
                    <Send className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Submit Ticket
                </Button>
              </div>
            </form>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default SupportModal;
