import { CheckCircle2, Clock, MessageSquare, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

export type StatusStage = "pending" | "accepted" | "in_progress" | "completed" | "rejected";

interface StatusTrackerProps {
  status: StatusStage | string;
  className?: string;
}

const STAGES = [
  { key: "pending", label: "Request Sent", description: "Inquiry sent to pro" },
  { key: "accepted", label: "Responded", description: "Pro responded" },
  { key: "in_progress", label: "In Discussion", description: "Scoping & terms" },
  { key: "completed", label: "Project Completed", description: "Project finished" },
];

export const getStageIndex = (status: string): number => {
  switch (status?.toLowerCase()) {
    case "pending":
      return 0;
    case "accepted":
    case "responded":
      return 1;
    case "in_progress":
      return 2;
    case "completion_requested":
      return 2;
    case "concern_raised":
      return 2;
    case "completed":
    case "fulfilled":
      return 3;
    case "rejected":
    case "ignored":
      return -1;
    default:
      return 0;
  }
};

const StatusTracker = ({ status, className }: StatusTrackerProps) => {
  const currentIndex = getStageIndex(status);
  const isRejected = currentIndex === -1;
  const isCompletionRequested = status === "completion_requested";
  const isConcernRaised = status === "concern_raised";

  if (isRejected) {
    return (
      <div className={cn("p-3 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive text-xs font-semibold flex items-center justify-between", className)}>
        <span className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-destructive animate-pulse" />
          Request Status: Declined / Closed
        </span>
        <span className="text-[10px] uppercase font-extrabold tracking-wider">Closed</span>
      </div>
    );
  }

  return (
    <div className={cn("w-full space-y-2 py-2", className)}>
      <div className="flex items-center justify-between text-xs font-bold text-muted-foreground mb-1">
        <span>Status Progress</span>
        {isCompletionRequested ? (
          <span className="text-neutral-900 font-bold flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-neutral-900 animate-pulse" />
            Completion Requested (Reviewing)
          </span>
        ) : isConcernRaised ? (
          <span className="text-red-600 font-bold flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
            Concern Raised
          </span>
        ) : (
          <span className="text-primary capitalize">
            {currentIndex === 3 ? "Mutually Verified & Closed" : `Stage ${currentIndex + 1} of 4: ${STAGES[currentIndex]?.label}`}
          </span>
        )}
      </div>
      
      {/* Progress Bar Container */}
      <div className="relative flex items-center justify-between w-full">
        {/* Connecting Track Line */}
        <div className="absolute top-1/2 left-0 w-full -translate-y-1/2 h-1 bg-muted rounded-full z-0" />
        
        {/* Filled Progress Line */}
        <div
          className="absolute top-1/2 left-0 -translate-y-1/2 h-1 bg-primary transition-all duration-500 rounded-full z-0"
          style={{ width: `${(currentIndex / (STAGES.length - 1)) * 100}%` }}
        />

        {/* Step Nodes */}
        {STAGES.map((step, idx) => {
          const isDone = idx < currentIndex;
          const isCurrent = idx === currentIndex;
          
          return (
            <div key={step.key} className="relative z-10 flex flex-col items-center group">
              <div
                className={cn(
                  "w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-300 shadow-sm",
                  isDone
                    ? "bg-primary text-primary-foreground scale-100"
                    : isCurrent
                    ? "bg-primary text-primary-foreground border-2 border-background ring-4 ring-primary/20 scale-110"
                    : "bg-muted text-muted-foreground border border-border"
                )}
              >
                {isDone ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : isCurrent ? (
                  <span className="h-2 w-2 rounded-full bg-accent animate-ping" />
                ) : (
                  idx + 1
                )}
              </div>
              
              <span
                className={cn(
                  "text-[11px] font-semibold mt-1 text-center whitespace-nowrap transition-colors",
                  isCurrent ? "text-primary font-bold" : isDone ? "text-foreground font-medium" : "text-muted-foreground/60"
                )}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default StatusTracker;
