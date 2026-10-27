import { useState, useEffect } from "react";
import { Smartphone, X, Monitor } from "lucide-react";

const MobileAppBanner = () => {
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    // Only show on small/mobile screens and if not already dismissed in this session
    const isMobile = window.innerWidth < 768;
    const isDismissed = sessionStorage.getItem("screww_mobile_notice_dismissed") === "true";
    if (isMobile && !isDismissed) {
      setDismissed(false);
    }
  }, []);

  const handleDismiss = () => {
    sessionStorage.setItem("screww_mobile_notice_dismissed", "true");
    setDismissed(true);
  };

  if (dismissed) return null;

  return (
    <aside aria-label="Mobile App Announcement" className="md:hidden bg-neutral-900 text-white px-3.5 py-2.5 pt-[calc(0.625rem+env(safe-area-inset-top,0px))] text-xs border-b border-neutral-800 relative z-[60] flex items-center justify-between gap-2 shadow-[0_-100px_0_0_#171717,0_4px_6px_-1px_rgb(0_0_0_/_0.1)]">
      <div className="flex items-center gap-2 flex-1">
        <span className="flex h-6 w-6 rounded-full bg-white/10 text-white items-center justify-center shrink-0">
          <Smartphone className="h-3.5 w-3.5 text-white" />
        </span>
        <p className="font-medium text-[11px] leading-tight text-white/95">
          <strong className="text-white font-bold">App launching soon in App Store!</strong> Please use the desktop version for the best experience.
        </p>
      </div>
      <button
        onClick={handleDismiss}
        className="p-1 rounded-md text-white/60 hover:text-white hover:bg-white/10 shrink-0"
        aria-label="Dismiss banner"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </aside>
  );
};

export default MobileAppBanner;
