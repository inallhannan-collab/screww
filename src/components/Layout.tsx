import { ReactNode } from "react";
import Navbar from "./Navbar";
import Footer from "./Footer";
import MobileAppBanner from "./MobileAppBanner";
import FloatingSupportButton from "./FloatingSupportButton";

const Layout = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-screen flex-col">
    <MobileAppBanner />
    <Navbar />
    <main className="flex-1">{children}</main>
    <Footer />
    <FloatingSupportButton />
  </div>
);

export default Layout;

