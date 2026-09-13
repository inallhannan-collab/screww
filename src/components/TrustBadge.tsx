import { Shield, ShieldCheck, Star, Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type TrustTier = "basic" | "verified" | "top_rated";

interface TrustBadgeProps {
  tier?: TrustTier;
  score?: number;
  isVerified?: boolean;
  rating?: number | string;
  jobsCount?: number;
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
  className?: string;
}

export const getTrustTier = (
  isVerified?: boolean,
  rating?: number | string,
  jobsCount?: number,
  score?: number
): { tier: TrustTier; label: string; color: string; icon: any } => {
  const numRating = typeof rating === "number" ? rating : parseFloat(rating || "0");
  const numJobs = jobsCount || 0;

  if ((numRating >= 4.5 && numJobs >= 5) || (score && score >= 85)) {
    return {
      tier: "top_rated",
      label: "Top Rated",
      color: "bg-amber-500/15 text-amber-600 border-amber-500/30 font-bold",
      icon: Star,
    };
  }

  if (isVerified || (score && score >= 50)) {
    return {
      tier: "verified",
      label: "Verified Pro",
      color: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30 font-bold",
      icon: ShieldCheck,
    };
  }

  return {
    tier: "basic",
    label: "Basic Member",
    color: "bg-slate-500/10 text-slate-600 border-slate-500/20 font-medium",
    icon: Shield,
  };
};

const TrustBadge = ({
  tier,
  score,
  isVerified,
  rating,
  jobsCount,
  size = "md",
  showLabel = true,
  className,
}: TrustBadgeProps) => {
  const resolved = tier
    ? tier === "top_rated"
      ? { tier: "top_rated" as TrustTier, label: "Top Rated", color: "bg-amber-500/15 text-amber-600 border-amber-500/30 font-bold", icon: Star }
      : tier === "verified"
      ? { tier: "verified" as TrustTier, label: "Verified Pro", color: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30 font-bold", icon: ShieldCheck }
      : { tier: "basic" as TrustTier, label: "Basic Member", color: "bg-slate-500/10 text-slate-600 border-slate-500/20 font-medium", icon: Shield }
    : getTrustTier(isVerified, rating, jobsCount, score);

  const Icon = resolved.icon;

  const sizeClasses = {
    sm: "px-2 py-0.5 text-[11px] gap-1",
    md: "px-2.5 py-1 text-xs gap-1.5",
    lg: "px-3.5 py-1.5 text-sm gap-2",
  };

  const iconSizes = { sm: "h-3 w-3", md: "h-3.5 w-3.5", lg: "h-4 w-4" };

  if (resolved.tier === "verified" || isVerified) {
    return (
      <div
        className={cn(
          "inline-flex items-center justify-center rounded-full bg-black text-white p-1 shadow-sm border border-black/10",
          className
        )}
        title="Verified"
      >
        <Check className={cn(iconSizes[size], "text-white stroke-[3]")} />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-md border shadow-xs transition-colors",
        resolved.color,
        sizeClasses[size],
        className
      )}
    >
      <Icon className={cn(iconSizes[size], "shrink-0 fill-current/20")} />
      {showLabel && <span className="uppercase tracking-wider font-extrabold">{resolved.label}</span>}
    </div>
  );
};

export default TrustBadge;
