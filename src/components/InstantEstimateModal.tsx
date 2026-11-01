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
  // Filter trades matching contractor's specific service
  const matchedTradeKey = Object.keys(TRADE_RATES).find((t) => {
    if (!defaultTrade) return false;
    const dt = defaultTrade.toLowerCase();
    const tk = t.toLowerCase();
    return tk.includes(dt) || dt.includes(tk) ||
      (dt.includes("electric") && tk.includes("electric")) ||
      (dt.includes("plumb") && tk.includes("plumb")) ||
      (dt.includes("paint") && tk.includes("paint")) ||
      (dt.includes("carpent") && tk.includes("carpent")) ||
      (dt.includes("interior") && tk.includes("woodwork")) ||
      (dt.includes("floor") && tk.includes("floor")) ||
      (dt.includes("tile") && tk.includes("tile")) ||
      (dt.includes("build") && tk.includes("construction"));
  });

  const availableTrades = matchedTradeKey ? [matchedTradeKey] : Object.keys(TRADE_RATES);

  const [trade, setTrade] = useState<string>(
    matchedTradeKey || "Masonry & Construction"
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
        <DialogContent className="sm:max-w-[550px] rounded-3xl p-0 overflow-hidden border-none shadow-2xl [&>button]:text-black [&>button]:bg-white hover:[&>button]:bg-neutral-200 [&>button]:rounded-full [&>button]:w-8 [&>button]:h-8 [&>button]:flex [&>button]:items-center [&>button]:justify-center [&>button]:opacity-100 [&>button]:right-4 [&>button]:top-4 [&>button]:transition-all [&>button]:shadow-md [&>button]:border [&>button]:border-neutral-200 [&>button]:z-50 focus:[&>button]:ring-2 focus:[&>button]:ring-white [&>button>svg]:h-4.5 [&>button>svg]:w-4.5 [&>button>svg]:stroke-[2.5] cursor-pointer">
          <div className="bg-black p-6 pr-14 text-white">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-widest mb-1">
              <Calculator className="h-4 w-4 text-amber-400" /> Instant Cost Estimator
            </div>
            <DialogTitle className="text-2xl font-display font-extrabold text-white">
              {contractorName ? `Pricing Calculator: ${contractorName}` : "Project Pricing Calculator"}
            </DialogTitle>
            <DialogDescription className="text-white/80 text-xs mt-1">
              {matchedTradeKey
                ? `Specialized trade rate for ${contractorName || "this professional"}.`
                : "Estimate rough project costs transparently before reaching out to pros."}
            </DialogDescription>
          </div>

          <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
            {/* Step 1: Select Trade */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  1. Service / Work Category
                </Label>
                {matchedTradeKey && (
                  <span className="text-[11px] font-bold text-neutral-900 bg-neutral-100 px-2 py-0.5 rounded-md border border-neutral-300">
                    Pro Specialty
                  </span>
                )}
              </div>
              <div className={availableTrades.length === 1 ? "grid grid-cols-1" : "grid grid-cols-2 gap-2"}>
                {availableTrades.map((t) => (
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
                    <div className="font-bold">{t}</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">{TRADE_RATES[t]?.label}</div>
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
                <span className="text-xs font-bold uppercase tracking-wider text-accent-foreground/80">
                  Estimated Price Range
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
