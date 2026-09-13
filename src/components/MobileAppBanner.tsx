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
    <aside aria-label="Mobile App Announcement" className="md:hidden bg-[#17253d] text-white px-3.5 py-2.5 text-xs border-b border-white/10 relative z-50 flex items-center justify-between gap-2 shadow-md">
      <div className="flex items-center gap-2 flex-1">
        <span className="flex h-6 w-6 rounded-full bg-blue-500/20 text-blue-300 items-center justify-center shrink-0">
          <Smartphone className="h-3.5 w-3.5 text-amber-400" />
        </span>
        <p className="font-medium text-[11px] leading-tight text-white/95">
          <strong className="text-amber-400 font-bold">App launching soon in App Store!</strong> Please use the desktop version for the best experience.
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
