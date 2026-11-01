import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, ShieldCheck, IndianRupee, HelpCircle, ArrowRight, Sparkles } from "lucide-react";

interface PricingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PricingModal = ({ isOpen, onClose }: PricingModalProps) => {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[600px] rounded-3xl p-0 overflow-hidden border-none shadow-2xl [&>button]:text-black [&>button]:bg-white hover:[&>button]:bg-neutral-200 [&>button]:rounded-full [&>button]:w-8 [&>button]:h-8 [&>button]:flex [&>button]:items-center [&>button]:justify-center [&>button]:opacity-100 [&>button]:right-4 [&>button]:top-4 [&>button]:transition-all [&>button]:shadow-md [&>button]:border [&>button]:border-neutral-200 [&>button]:z-50 focus:[&>button]:ring-2 focus:[&>button]:ring-white [&>button>svg]:h-4.5 [&>button>svg]:w-4.5 [&>button>svg]:stroke-[2.5] cursor-pointer">
        <div className="bg-black p-6 pr-14 text-white">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-widest mb-1">
            <Sparkles className="h-4 w-4 text-amber-400" /> Clear & Transparent Pricing
          </div>
          <DialogTitle className="text-2xl font-display font-extrabold text-white">
            Contractor Lead Pricing & Platform Fees
          </DialogTitle>
          <DialogDescription className="text-white/80 text-xs mt-1">
            Zero hidden charges. Pay only for verified homeowner leads with guaranteed PIN code matching.
          </DialogDescription>
        </div>

        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {/* Pricing Tiers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Pay Per Verified Lead Plan */}
            <div className="rounded-2xl border-2 border-primary p-5 bg-primary/5 relative space-y-3">
              <Badge className="absolute -top-3 right-4 bg-primary text-primary-foreground font-bold">
                Most Popular
              </Badge>
              <h4 className="font-extrabold text-base text-foreground">Pay Per Lead</h4>
              <div className="text-3xl font-black font-display text-primary">
                ₹199 <span className="text-xs text-muted-foreground font-normal">/ verified lead</span>
              </div>
              <ul className="text-xs text-muted-foreground space-y-2">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-neutral-900 shrink-0" />
                  Verified phone & PIN code brief
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-neutral-900 shrink-0" />
                  Exclusive lead (shared with max 3 pros)
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-neutral-900 shrink-0" />
                  1-Tap WhatsApp & SMS alerts
                </li>
              </ul>
            </div>

            {/* Direct Booking Commission Plan */}
            <div className="rounded-2xl border border-border p-5 bg-card space-y-3">
              <h4 className="font-extrabold text-base text-foreground">Direct Marketplace</h4>
              <div className="text-3xl font-black font-display text-foreground">
                0% <span className="text-xs text-muted-foreground font-normal">commission</span>
              </div>
              <ul className="text-xs text-muted-foreground space-y-2">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-neutral-900 shrink-0" />
                  Direct homeowner directory inquiries
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-neutral-900 shrink-0" />
                  Free portfolio & badge listing
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-neutral-900 shrink-0" />
                  Keep 100% of your job earnings
                </li>
              </ul>
            </div>
          </div>

          {/* Refund Guarantee Box */}
          <div className="rounded-2xl bg-neutral-100 border border-neutral-300 p-4 flex items-start gap-3">
            <ShieldCheck className="h-6 w-6 text-neutral-900 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <h5 className="font-extrabold text-neutral-950">100% Lead Verification Guarantee</h5>
              <p className="text-neutral-700 leading-relaxed">
                If a lead contains an unreachable phone number or wrong PIN code location, flag it within 48 hours for an instant 100% credit refund.
              </p>
            </div>
          </div>

          {/* FAQ */}
          <div className="space-y-3">
            <h4 className="font-extrabold text-sm text-foreground flex items-center gap-1.5">
              <HelpCircle className="h-4 w-4 text-primary" /> Frequently Asked Questions
            </h4>
            <div className="space-y-2 text-xs text-muted-foreground">
              <div className="p-3 rounded-xl bg-muted/40 border border-border/60">
                <p className="font-bold text-foreground mb-1">Are there monthly subscription fees?</p>
                <p>No! Registering and listing your contractor profile on SCREWW is completely free.</p>
              </div>
              <div className="p-3 rounded-xl bg-muted/40 border border-border/60">
                <p className="font-bold text-foreground mb-1">How are lead alerts delivered?</p>
                <p>In addition to your dashboard, instant alerts are sent via SMS and WhatsApp so you never miss an urgent inquiry.</p>
              </div>
            </div>
          </div>

          <Button onClick={onClose} className="w-full h-11 bg-primary text-primary-foreground font-bold rounded-xl">
            Got it, thanks!
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default PricingModal;
