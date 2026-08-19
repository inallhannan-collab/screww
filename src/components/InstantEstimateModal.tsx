import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Calculator, IndianRupee, Sparkles, CheckCircle2, ArrowRight, Layers, ShieldCheck } from "lucide-react";
import StructuredBriefModal from "./StructuredBriefModal";

interface InstantEstimateModalProps {
  isOpen: boolean;
  onClose: () => void;
  contractorName?: string;
  contractorId?: string;
  defaultTrade?: string;
}

const TRADE_RATES: Record<string, { baseSqFt: number; label: string }> = {
  "Masonry & Construction": { baseSqFt: 1400, label: "Full Construction / Structural Work" },
  "Plumbing & Sanitation": { baseSqFt: 180, label: "Pipefitting, Fixtures & Bathwork" },
  "Electrical & Wiring": { baseSqFt: 150, label: "Wiring, DB Panels & Switches" },
  "Painting & Wall Finishes": { baseSqFt: 45, label: "Internal/External Primer & Emulsion" },
  "Tiles & Flooring": { baseSqFt: 110, label: "Tile Laying & Marble Polishing" },
  "Interior Carpentry & Woodwork": { baseSqFt: 650, label: "Modular Cabinets, Doors & Woodwork" },
};

const QUALITY_MULTIPLIERS: Record<string, number> = {
  Standard: 1.0,
  Premium: 1.35,
  Luxury: 1.8,
};

const InstantEstimateModal = ({
  isOpen,
  onClose,
  contractorName,
  contractorId,
  defaultTrade = "Masonry & Construction",
}: InstantEstimateModalProps) => {
  const [trade, setTrade] = useState<string>(
    Object.keys(TRADE_RATES).find((t) => t.toLowerCase().includes(defaultTrade.toLowerCase())) ||
      "Masonry & Construction"
  );
  const [areaSqFt, setAreaSqFt] = useState<number>(800);
  const [quality, setQuality] = useState<string>("Standard");
  const [showBriefModal, setShowBriefModal] = useState(false);

  const rateInfo = TRADE_RATES[trade] || TRADE_RATES["Masonry & Construction"];
  const multiplier = QUALITY_MULTIPLIERS[quality] || 1.0;

  const estimatedTotal = Math.round(areaSqFt * rateInfo.baseSqFt * multiplier);
  const minEst = Math.round(estimatedTotal * 0.9);
  const maxEst = Math.round(estimatedTotal * 1.15);

  const formatCurrency = (val: number) => {
    return "₹" + val.toLocaleString("en-IN");
  };

  const handleOpenBrief = () => {
    setShowBriefModal(true);
  };

  return (
    <>
      <Dialog open={isOpen && !showBriefModal} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-[550px] rounded-3xl p-0 overflow-hidden border-none shadow-2xl">
          <div className="bg-primary p-6 text-primary-foreground">
            <div className="flex items-center gap-2 text-xs font-bold text-accent uppercase tracking-widest mb-1">
              <Calculator className="h-4 w-4" /> Instant Cost Estimator
            </div>
            <DialogTitle className="text-2xl font-display font-extrabold text-white">
              Project Pricing Quiz
            </DialogTitle>
            <DialogDescription className="text-primary-foreground/80 text-xs mt-1">
              Estimate rough project costs transparently before reaching out to pros.
            </DialogDescription>
          </div>

          <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
            {/* Step 1: Select Trade */}
            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                1. Service / Work Category
              </Label>
              <div className="grid grid-cols-2 gap-2">
                {Object.keys(TRADE_RATES).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTrade(t)}
                    className={`p-3 rounded-xl border text-left text-xs font-semibold transition-all ${
                      trade === t
                        ? "bg-primary/10 border-primary text-primary shadow-xs font-bold"
                        : "bg-card border-border hover:bg-muted text-muted-foreground"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Step 2: Project Area */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  2. Project Area Size
                </Label>
                <span className="text-sm font-extrabold text-primary">{areaSqFt} Sq Ft</span>
              </div>
              <Input
                type="range"
                min={100}
                max={5000}
                step={50}
                value={areaSqFt}
                onChange={(e) => setAreaSqFt(Number(e.target.value))}
                className="w-full h-2 bg-muted accent-primary cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-muted-foreground font-medium">
                <span>100 sq ft (Room)</span>
                <span>1,000 sq ft (2BHK)</span>
                <span>5,000 sq ft (Villa)</span>
              </div>
            </div>

            {/* Step 3: Material Quality Tier */}
            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                3. Material & Finish Quality Level
              </Label>
              <div className="grid grid-cols-3 gap-2">
                {["Standard", "Premium", "Luxury"].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQuality(q)}
                    className={`py-2.5 px-3 rounded-xl border text-center text-xs transition-all ${
                      quality === q
                        ? "bg-primary text-primary-foreground border-primary font-bold shadow-xs"
                        : "bg-card border-border hover:bg-muted text-muted-foreground font-medium"
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            {/* Calculation Result Card */}
            <div className="rounded-2xl bg-accent/10 border border-accent/30 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-accent-foreground/80 flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-accent" /> Estimated Price Range
                </span>
                <span className="text-xs font-bold bg-accent/20 text-accent px-2 py-0.5 rounded-md">
                  {quality} Quality
                </span>
              </div>

              <div className="text-3xl font-display font-black text-foreground">
                {formatCurrency(minEst)} – {formatCurrency(maxEst)}
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                Includes estimated material costs & skilled labor for {areaSqFt} sq ft of {trade.toLowerCase()}.
              </p>
            </div>

            {/* Actions */}
            <div className="space-y-2">
              <Button
                onClick={handleOpenBrief}
                className="w-full h-12 bg-primary text-primary-foreground hover:bg-primary/90 font-extrabold text-base rounded-xl shadow-lg shadow-primary/20"
              >
                Send Request with this Estimate <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
              <Button variant="ghost" onClick={onClose} className="w-full text-xs text-muted-foreground">
                Close Calculator
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Embedded Brief Modal prefilled with estimate */}
      {showBriefModal && (
        <StructuredBriefModal
          isOpen={true}
          onClose={() => {
            setShowBriefModal(false);
            onClose();
          }}
          recipientId={contractorId || ""}
          recipientName={contractorName || "Contractor"}
          recipientType="contractor"
          initialBrief={{
            projectType: trade,
            budget: `${formatCurrency(minEst)} - ${formatCurrency(maxEst)}`,
            notes: `Calculated estimate via instant calculator for ${areaSqFt} sq ft (${quality} finish).`,
          }}
        />
      )}
    </>
  );
};

export default InstantEstimateModal;
