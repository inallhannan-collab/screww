import { Shield, ShieldCheck, ShieldAlert, Star } from "lucide-react";
import { cn } from "@/lib/utils";

interface TrustBadgeProps {
  score: number;
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
  className?: string;
}

const getTrustLevel = (score: number) => {
  if (score >= 85) return { label: "Verified Elite", color: "text-primary bg-primary/20 border-primary/30", icon: Star };
  if (score >= 70) return { label: "Trusted Pro", color: "text-primary bg-primary/10 border-primary/20", icon: ShieldCheck };
  if (score >= 50) return { label: "Growing", color: "text-primary/70 bg-primary/5 border-primary/10", icon: Shield };
  return { label: "New", color: "text-primary/50 bg-primary/5 border-primary/10", icon: ShieldAlert };
};

const TrustBadge = ({ score, size = "md", showLabel = true, className }: TrustBadgeProps) => {
  const level = getTrustLevel(score);
  const Icon = level.icon;

  const sizeClasses = {
    sm: "px-2 py-0.5 text-xs gap-1",
    md: "px-3 py-1 text-sm gap-1.5",
    lg: "px-4 py-1.5 text-sm gap-2",
  };

  const iconSizes = { sm: "h-3 w-3", md: "h-4 w-4", lg: "h-5 w-5" };

  return (
    <div className={cn("inline-flex items-center rounded-full border font-medium", level.color, sizeClasses[size], className)}>
      <Icon className={iconSizes[size]} />
      {showLabel && <span>{level.label}</span>}
      <span className="font-bold">{Math.round(score)}</span>
    </div>
  );
};

export default TrustBadge;
