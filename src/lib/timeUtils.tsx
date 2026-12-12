import { useState, useEffect } from "react";

/**
 * Real-time time ago formatter using starting letters:
 * seconds -> s (e.g. 5s)
 * minutes -> m (e.g. 2m)
 * hours   -> h (e.g. 1h)
 * days    -> d (e.g. 3d)
 * weeks   -> w (e.g. 1w)
 * months  -> mo (e.g. 2mo)
 * years   -> y (e.g. 1y)
 */
export function formatRealtimeTimeAgo(dateInput?: string | number | Date | null): string {
  if (!dateInput) return "1s";
  try {
    const time =
      typeof dateInput === "number"
        ? dateInput
        : dateInput instanceof Date
        ? dateInput.getTime()
        : new Date(dateInput).getTime();

    if (isNaN(time)) return "1s";

    const diffMs = Date.now() - time;
    if (diffMs <= 0) return "1s";

    const diffSecs = Math.floor(diffMs / 1000);
    if (diffSecs < 60) return `${Math.max(1, diffSecs)}s`;

    const diffMins = Math.floor(diffSecs / 60);
    if (diffMins < 60) return `${diffMins}m`;

    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h`;

    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d`;

    const diffWeeks = Math.floor(diffDays / 7);
    if (diffDays < 30) return `${diffWeeks}w`;

    const diffMonths = Math.floor(diffDays / 30);
    if (diffDays < 365) return `${diffMonths}mo`;

    const diffYears = Math.floor(diffDays / 365);
    return `${diffYears}y`;
  } catch {
    return "1s";
  }
}

// Centralized global time ticker to eliminate multiple concurrent setInterval timers on the main thread
let globalTickerInterval: any = null;
const tickerListeners = new Set<() => void>();

function subscribeToGlobalTicker(listener: () => void): () => void {
  tickerListeners.add(listener);
  if (!globalTickerInterval && typeof window !== "undefined") {
    globalTickerInterval = setInterval(() => {
      // Pause ticking if document is in background to preserve mobile CPU & battery
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      tickerListeners.forEach((l) => {
        try {
          l();
        } catch { /* ignore */ }
      });
    }, 1000);
  }

  return () => {
    tickerListeners.delete(listener);
    if (tickerListeners.size === 0 && globalTickerInterval) {
      clearInterval(globalTickerInterval);
      globalTickerInterval = null;
    }
  };
}

/**
 * React hook that recalculates time ago dynamically using a single centralized event loop
 */
export function useRealtimeTimeAgo(dateInput?: string | number | Date | null): string {
  const [formatted, setFormatted] = useState(() => formatRealtimeTimeAgo(dateInput));

  useEffect(() => {
    setFormatted(formatRealtimeTimeAgo(dateInput));
    const unsubscribe = subscribeToGlobalTicker(() => {
      setFormatted(formatRealtimeTimeAgo(dateInput));
    });
    return unsubscribe;
  }, [dateInput]);

  return formatted;
}

/**
 * Self-updating component to display real-time timestamps
 */
export function RealtimeTimeAgo({
  date,
  fallback,
  className,
}: {
  date?: string | number | Date | null;
  fallback?: string;
  className?: string;
}) {
  const timeStr = useRealtimeTimeAgo(date || fallback);
  return <span className={className}>{timeStr}</span>;
}

/**
 * Returns current timestamp formatted in Indian Standard Time (IST, UTC+05:30).
 * Produces an ISO-8601 string with explicit +05:30 timezone offset:
 * e.g. "2026-10-27T14:35:20.123+05:30"
 * This guarantees all stored and transmitted timestamps strictly follow Indian Standard Time (IST).
 */
export function getNowIST(dateInput?: Date | number | string | null): string {
  const d = dateInput ? new Date(dateInput) : new Date();
  const validDate = isNaN(d.getTime()) ? new Date() : d;

  // IST offset is UTC + 5 hours 30 minutes = +330 minutes
  const IST_OFFSET_MS = 330 * 60 * 1000;
  const utcMs = validDate.getTime() + validDate.getTimezoneOffset() * 60 * 1000;
  const istDate = new Date(utcMs + IST_OFFSET_MS);

  const pad = (n: number, z = 2) => String(n).padStart(z, "0");
  const yyyy = istDate.getFullYear();
  const mm = pad(istDate.getMonth() + 1);
  const dd = pad(istDate.getDate());
  const hh = pad(istDate.getHours());
  const min = pad(istDate.getMinutes());
  const ss = pad(istDate.getSeconds());
  const ms = pad(istDate.getMilliseconds(), 3);

  return `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}.${ms}+05:30`;
}

/**
 * Formats a date or timestamp into a human-readable string in Indian Standard Time (IST).
 * e.g. "27 Oct 2026, 2:35 pm IST"
 */
export function formatToIST(
  dateInput?: string | number | Date | null,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!dateInput) return "";
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return "";

  const defaultOptions: Intl.DateTimeFormatOptions = {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  };

  return new Intl.DateTimeFormat("en-IN", { ...defaultOptions, ...options }).format(d);
}
