import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";

type SlideDirection = "from-left" | "from-right" | "bounce-left" | "bounce-right" | null;


interface SwipeNavigationContextType {
  slideDirection: SlideDirection;
  setSlideDirection: (dir: SlideDirection) => void;
  triggerSlide: (dir: "from-left" | "from-right", label?: string) => void;
  clearSlideDirection: () => void;
  getCurrentTabIndex: () => number;
}

const SwipeNavigationContext = createContext<SwipeNavigationContextType>({
  slideDirection: null,
  setSlideDirection: () => {},
  triggerSlide: () => {},
  clearSlideDirection: () => {},
  getCurrentTabIndex: () => -1,
});

export const useSwipeNavigation = () => useContext(SwipeNavigationContext);

interface SwipeNavigationProviderProps {
  children: ReactNode;
}

export const SwipeNavigationProvider = ({ children }: SwipeNavigationProviderProps) => {
  const [slideDirection, setSlideDirection] = useState<SlideDirection>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, role } = useAuth();
  const resetTimerRef = useRef<NodeJS.Timeout | null>(null);

  const isContractorUser =
    role === "contractor" ||
    user?.user_metadata?.role === "contractor" ||
    (user?.id ? Boolean(localStorage.getItem(`screww_contractor_profile_${user.id}`)) : false);

  // Tabs matching the exact sequence in Navbar bottom navigation
  const tabs = useMemo(() => {
    if (user) {
      if (isContractorUser) {
        return [
          { to: "/contractor-dashboard", label: "Home" },
          { to: "/projects?tab=browse", label: "Leads" },
          { to: "/feed", label: "Feed" },
          { to: "/profile", label: "Profile" },
        ];
      }
      return [
        { to: "/", label: "Home" },
        { to: "/feed", label: "Feed" },
        { to: "/contractors", label: "Contractors" },
        { to: "/projects", label: "Post" },
        { to: "/profile", label: "Profile" },
      ];
    }
    return [
      { to: "/", label: "Home" },
      { to: "/feed", label: "Feed" },
      { to: "/contractors", label: "Contractors" },
      { to: "/projects", label: "Post" },
    ];
  }, [user, isContractorUser]);

  const getCurrentTabIndex = useCallback(() => {
    const path = location.pathname;
    const search = location.search;

    if (isContractorUser) {
      if (path === "/contractor-dashboard" || path === "/dashboard") return 0;
      if (path === "/projects" || path === "/job-board") {
        if (search.includes("browse")) return 1;
        return 1;
      }
      if (path.startsWith("/feed") && !path.includes("analytics") && !path.includes("followers")) return 2;
      if (path === "/profile") return 3;
      return -1;
    }

    if (path === "/") return 0;
    if (path.startsWith("/feed") && !path.includes("analytics") && !path.includes("followers")) return 1;
    if (path === "/contractors" || path === "/saved-contractors") return 2;
    if (path === "/projects" || path === "/job-board") return 3;
    if (user && path === "/profile") return 4;
    return -1;
  }, [location.pathname, location.search, isContractorUser, user]);

  const clearSlideDirection = useCallback(() => {
    setSlideDirection(null);
  }, []);

  const triggerSlide = useCallback(
    (dir: "from-left" | "from-right", _label?: string) => {
      if (typeof window !== "undefined" && navigator.vibrate) {
        try {
          navigator.vibrate(10);
        } catch {}
      }
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      setSlideDirection(dir);
      resetTimerRef.current = setTimeout(() => {
        setSlideDirection(null);
      }, 350);
    },
    []
  );

  const triggerBounce = useCallback((bounce: "bounce-left" | "bounce-right") => {
    if (typeof window !== "undefined" && navigator.vibrate) {
      try {
        navigator.vibrate(8);
      } catch {}
    }
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    setSlideDirection(bounce);
    resetTimerRef.current = setTimeout(() => {
      setSlideDirection(null);
    }, 320);
  }, []);

  // Handle swipe gestures
  useEffect(() => {
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let isTracking = false;
    let isCancelled = false;
    let directionDetermined = false;

    const isTouchDevice = () => {
      if (typeof window === "undefined") return false;
      return window.innerWidth < 1024 && ("ontouchstart" in window || navigator.maxTouchPoints > 0);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (!isTouchDevice()) return;
      if (e.touches.length > 1) return;

      const target = e.target as HTMLElement | null;
      if (!target) return;

      // Ignore interactive form controls and dialog overlays
      if (
        target.closest(
          'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="tablist"], [role="slider"], .no-swipe, [data-no-swipe]'
        )
      ) {
        return;
      }

      // Ignore horizontally scrollable containers (carousels, chips lists, horizontal tabs)
      let curr: HTMLElement | null = target;
      let inHorizontalScroll = false;
      while (curr && curr !== document.body && curr !== document.documentElement) {
        if (curr.scrollWidth > curr.clientWidth + 12) {
          const overflowX = window.getComputedStyle(curr).overflowX;
          if (overflowX === "auto" || overflowX === "scroll") {
            inHorizontalScroll = true;
            break;
          }
        }
        curr = curr.parentElement;
      }
      if (inHorizontalScroll) return;

      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startTime = Date.now();
      isTracking = true;
      isCancelled = false;
      directionDetermined = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!isTracking || isCancelled) return;
      const currentX = e.touches[0].clientX;
      const currentY = e.touches[0].clientY;
      const deltaX = currentX - startX;
      const deltaY = currentY - startY;

      const absX = Math.abs(deltaX);
      const absY = Math.abs(deltaY);

      if (!directionDetermined) {
        if (absX > 8 || absY > 8) {
          directionDetermined = true;
          // If vertical movement is dominant, immediately cancel horizontal swipe
          // This ensures standard page vertical scrolling is 100% native and buttery smooth
          if (absY >= absX) {
            isCancelled = true;
            isTracking = false;
            return;
          }
        }
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (!isTracking || isCancelled) {
        isTracking = false;
        return;
      }
      isTracking = false;

      const endX = e.changedTouches[0].clientX;
      const endY = e.changedTouches[0].clientY;
      const deltaX = endX - startX;
      const deltaY = endY - startY;
      const deltaTime = Date.now() - startTime;

      const absX = Math.abs(deltaX);
      const absY = Math.abs(deltaY);

      // Swipe requirements:
      // 1. Gesture completed within 650ms (quick deliberate swipe/flick, not slow reading drag)
      // 2. Predominantly horizontal angle: absX > absY * 1.3
      // 3. Minimum flick velocity or distance threshold
      const velocity = absX / Math.max(1, deltaTime);
      const isFlick = velocity >= 0.22 && absX >= 45;
      const isDeliberateSwipe = absX >= 70;

      if (deltaTime <= 650 && absX > absY * 1.3 && (isFlick || isDeliberateSwipe)) {
        const currentIndex = getCurrentTabIndex();

        if (deltaX > 0) {
          // Swiped from LEFT to RIGHT:
          // User drags right -> opens the LEFT-side nav page (previous page in sequence)
          if (currentIndex > 0) {
            const prevTab = tabs[currentIndex - 1];
            if (prevTab) {
              triggerSlide("from-left", prevTab.label);
              navigate(prevTab.to);
            }
          } else if (currentIndex === 0) {
            // Already at the leftmost page (Home)
            triggerBounce("bounce-left");
          } else {
            // On a sub-page (e.g., contractor profile, settings, about, etc.)
            // Swiping left-to-right acts as standard mobile back navigation
            triggerSlide("from-left");
            if (window.history.length > 1) {
              navigate(-1);
            } else {
              navigate(isContractorUser ? "/contractor-dashboard" : "/");
            }
          }
        } else {
          // Swiped from RIGHT to LEFT:
          // User drags left -> opens the RIGHT-side nav page (next page in sequence)
          if (currentIndex >= 0 && currentIndex < tabs.length - 1) {
            const nextTab = tabs[currentIndex + 1];
            if (nextTab) {
              triggerSlide("from-right", nextTab.label);
              navigate(nextTab.to);
            }
          } else if (currentIndex === tabs.length - 1) {
            // Already at the rightmost page
            triggerBounce("bounce-right");
          }
        }
      }
    };

    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, [getCurrentTabIndex, tabs, triggerSlide, triggerBounce, navigate, isContractorUser]);

  return (
    <SwipeNavigationContext.Provider
      value={{
        slideDirection,
        setSlideDirection,
        triggerSlide,
        clearSlideDirection,
        getCurrentTabIndex,
      }}
    >
      {children}
    </SwipeNavigationContext.Provider>
  );
};
