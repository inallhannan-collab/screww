/**
 * PullToRefresh
 *
 * Adds a native-app-style pull-to-refresh gesture for mobile/touch devices.
 * When the user is at the top of the page and drags DOWN ≥ 72 px, a small
 * spinner appears and `window.location.reload()` is called — identical to the
 * behaviour of Android/iOS market apps.
 *
 * Rules:
 * - Only active on touch devices with viewport width < 1024 px.
 * - Gesture is cancelled if scroll position > 0 (user is mid-page).
 * - Gesture is cancelled if the touch started inside a Dialog, Sheet, or any
 *   element marked [data-no-ptr] to avoid conflicting with in-modal scrolling.
 * - Vertical drag must be ≥ 1.5× the horizontal drag (clearly downward).
 */

import React, { useEffect, useRef, useState, useCallback } from "react";
import { RefreshCw } from "lucide-react";

const THRESHOLD = 72; // px of pull needed to trigger reload
const MAX_PULL = 110; // cap visual indicator distance

const PullToRefresh: React.FC = () => {
  const [pullDistance, setPullDistance] = useState(0);
  const [isReleasing, setIsReleasing] = useState(false);
  const startYRef = useRef(0);
  const startXRef = useRef(0);
  const isPullingRef = useRef(false);
  const isTrackingRef = useRef(false);
  const pullDistanceRef = useRef(0);

  const isTouchDevice = useCallback(() => {
    if (typeof window === "undefined") return false;
    return (
      window.innerWidth < 1024 &&
      ("ontouchstart" in window || navigator.maxTouchPoints > 0)
    );
  }, []);

  useEffect(() => {
    if (!isTouchDevice()) return;

    const handleTouchStart = (e: TouchEvent) => {
      isTrackingRef.current = false;
      if (e.touches.length !== 1) return;

      // Only start tracking when the page is scrolled to the very top
      if (window.scrollY > 4) return;

      const target = e.target as HTMLElement | null;
      if (!target) return;

      // Don't intercept touches inside modals, dialogs, or no-ptr zones
      if (
        target.closest(
          '[role="dialog"], [role="alertdialog"], [data-no-ptr], .no-ptr, [data-radix-popper-content-wrapper]'
        )
      ) {
        return;
      }

      let ancestor: HTMLElement | null = target;
      while (ancestor && ancestor !== document.body && ancestor !== document.documentElement) {
        const overflowY = window.getComputedStyle(ancestor).overflowY;
        if ((overflowY === "auto" || overflowY === "scroll") && ancestor.scrollTop > 0) return;
        ancestor = ancestor.parentElement;
      }

      startYRef.current = e.touches[0].clientY;
      startXRef.current = e.touches[0].clientX;
      isPullingRef.current = false;
      isTrackingRef.current = true;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!isTrackingRef.current) return;
      if (e.touches.length !== 1 || window.scrollY > 4) {
        isTrackingRef.current = false;
        pullDistanceRef.current = 0;
        setPullDistance(0);
        return;
      }

      const dy = e.touches[0].clientY - startYRef.current;
      const dx = Math.abs(e.touches[0].clientX - startXRef.current);

      // Must be pulling DOWN and predominantly vertical
      if (dy <= 0 || dy < dx * 1.5) {
        if (!isPullingRef.current) {
          isTrackingRef.current = false;
          return;
        }
      }

      isPullingRef.current = true;
      // Apply rubber-band resistance — pull feels progressively harder
      const resistance = 0.45;
      const visual = Math.max(0, Math.min(dy * resistance, MAX_PULL));
      pullDistanceRef.current = visual;
      setPullDistance(visual);
    };

    const handleTouchEnd = () => {
      if (!isTrackingRef.current || !isPullingRef.current) {
        setPullDistance(0);
        isPullingRef.current = false;
        isTrackingRef.current = false;
        pullDistanceRef.current = 0;
        return;
      }

      if (pullDistanceRef.current >= THRESHOLD * 0.45) {
        // Threshold met — animate briefly then reload
        setIsReleasing(true);
        setTimeout(() => {
          window.location.reload();
        }, 280);
      } else {
        // Not enough pull — snap back
        setPullDistance(0);
      }

      isPullingRef.current = false;
      isTrackingRef.current = false;
      pullDistanceRef.current = 0;
    };

    const handleTouchCancel = () => {
      isTrackingRef.current = false;
      isPullingRef.current = false;
      pullDistanceRef.current = 0;
      setPullDistance(0);
    };

    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });
    window.addEventListener("touchcancel", handleTouchCancel, { passive: true });

    return () => {
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
      window.removeEventListener("touchcancel", handleTouchCancel);
    };
  }, [isTouchDevice]);

  if (pullDistance <= 2 && !isReleasing) return null;

  const progress = Math.min(pullDistance / (THRESHOLD * 0.45), 1);
  const isTriggered = progress >= 1 || isReleasing;

  return (
    <div
      className="fixed top-0 left-0 right-0 flex items-center justify-center pointer-events-none z-[200000]"
      style={{
        height: `${Math.max(pullDistance, isReleasing ? 52 : 0)}px`,
        transition: isReleasing ? "height 0.18s ease-out" : "none",
      }}
    >
      <div
        className="flex items-center justify-center rounded-full bg-white shadow-lg border border-gray-200"
        style={{
          width: 40,
          height: 40,
          opacity: Math.min(progress * 1.4, 1),
          transform: `scale(${0.6 + progress * 0.4})`,
          transition: isReleasing ? "transform 0.18s ease-out, opacity 0.18s ease-out" : "none",
        }}
      >
        <RefreshCw
          className={`h-5 w-5 ${isTriggered ? "text-black animate-spin" : "text-gray-500"}`}
          style={{
            transform: isTriggered ? undefined : `rotate(${progress * 270}deg)`,
            transition: isReleasing ? "transform 0.18s ease-out" : "none",
          }}
        />
      </div>
    </div>
  );
};

export default PullToRefresh;

