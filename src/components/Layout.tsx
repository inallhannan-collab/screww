import { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import Navbar from "./Navbar";
import Footer from "./Footer";
import MobileAppBanner from "./MobileAppBanner";
import { useSwipeNavigation } from "@/context/SwipeNavigationContext";

interface LayoutProps {
  children: ReactNode;
  hideFooter?: boolean;
}

const Layout = ({ children, hideFooter = false }: LayoutProps) => {
  const { slideDirection, clearSlideDirection } = useSwipeNavigation();
  const location = useLocation();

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
    <div className="flex min-h-[100dvh] w-full max-w-full flex-col overflow-x-clip">
      <MobileAppBanner />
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
