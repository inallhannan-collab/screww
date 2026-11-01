import { ReactNode, useEffect } from "react";
import { useLocation } from "react-router-dom";
import Navbar from "./Navbar";
import Footer from "./Footer";
import { useSwipeNavigation } from "@/context/SwipeNavigationContext";
import { useAuth } from "@/hooks/useAuth";

interface LayoutProps {
  children: ReactNode;
  hideFooter?: boolean;
}

const Layout = ({ children, hideFooter = false }: LayoutProps) => {
  const { user, openAuthModal } = useAuth();
  const { slideDirection, clearSlideDirection } = useSwipeNavigation();
  const location = useLocation();

  // Global tab & nav interceptor for unauthenticated visitors
  useEffect(() => {
    if (user) return; // Authenticated users work normally

    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      // Do not intercept clicks inside the open modal dialog itself or on close buttons
      if (
        target.closest("[role='dialog']") ||
        target.closest(".screww-auth-modal") ||
        target.closest("[data-radix-portal]")
      ) {
        return;
      }

      // Check if target is a tab element or navigation item
      const tabElement = target.closest<HTMLElement>(
        '[role="tab"], [data-tab], .tab-trigger, [role="tablist"] button, [data-card-id]'
      );

      if (tabElement) {
        e.preventDefault();
        e.stopPropagation();

        const label = tabElement.innerText?.trim() || "this tab";
        openAuthModal({
          initialMode: "signup",
          title: "Join SCREWW to Continue",
          description: `Sign up to access ${label}.`,
          onSuccess: () => {
            tabElement.click();
          },
        });
      }
    };

    document.addEventListener("click", handleGlobalClick, true);
    return () => document.removeEventListener("click", handleGlobalClick, true);
  }, [user, openAuthModal]);

  const animationClass =
    slideDirection === "from-left"
      ? "animate-slide-from-left"
      : slideDirection === "from-right"
      ? "animate-slide-from-right"
      : slideDirection === "bounce-left"
      ? "animate-bounce-left"
      : slideDirection === "bounce-right"
      ? "animate-bounce-right"
      : "";

  return (
    <div className="flex min-h-[100dvh] w-full max-w-full flex-col overflow-x-clip bg-white">
      <Navbar />
      <main
        key={location.pathname + location.search}
        onAnimationEnd={clearSlideDirection}
        className={`flex-1 w-full max-w-full flex flex-col ${animationClass} screww-main-container`}
      >
        {children}
      </main>
      {!hideFooter && <Footer />}
    </div>
  );
};

export default Layout;
