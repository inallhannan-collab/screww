import { ReactNode } from "react";
import Navbar from "./Navbar";
import Footer from "./Footer";
import CookieConsent from "./CookieConsent";
import MobileAppBanner from "./MobileAppBanner";

const Layout = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-screen flex-col">
    <MobileAppBanner />
    <Navbar />
    <main className="flex-1">{children}</main>
    <Footer />
    <CookieConsent />
  </div>
);

export default Layout;
