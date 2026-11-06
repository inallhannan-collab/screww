import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Mail } from "lucide-react";
import SupportModal from "./SupportModal";
import { useAuth } from "@/hooks/useAuth";

const Footer = () => {
  const { role } = useAuth();
  const location = useLocation();
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [supportInitialTab, setSupportInitialTab] = useState<"menu" | "new" | "history">("menu");

  if (location.pathname === "/contractor-dashboard") {
    return null;
  }

  const homeRoute = role === "contractor" ? "/contractor-dashboard" : "/";

  return (
  <footer className="hidden md:block bg-[#f0f0f0] border-t border-gray-200">
    <div className="container py-12">
      <div className="grid gap-10 md:grid-cols-3">
        {/* Brand */}
        <div className="md:col-span-1">
          <Link
            to={homeRoute}
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="inline-flex items-center gap-2 mb-4 group cursor-pointer transition-transform hover:opacity-90"
            title="SCREWW Home"
          >
            <img
              src="/screww-logo-original.png"
              alt="SCREWW Logo"
              className="h-11 w-auto object-contain shrink-0 transition-transform group-hover:scale-105"
            />
            <span className="font-display font-black text-xl tracking-wider text-gray-900">SCREWW</span>
          </Link>
        </div>

        {/* Platform Links */}
        <div>
          <h4 className="mb-4 font-display font-bold text-xs uppercase tracking-widest text-gray-900">
            Platform
          </h4>
          <div className="flex flex-col gap-2.5 text-sm text-gray-600">
            <Link to="/contractors" className="hover:text-gray-900 hover:underline transition-colors font-medium">
              Find Contractors & All Trades
            </Link>
            <Link to="/contractors?trade=Interior+Designer" className="hover:text-gray-900 hover:underline transition-colors font-medium">
              Interior Designers
            </Link>
            <Link to="/contractors?trade=Planner" className="hover:text-gray-900 hover:underline transition-colors font-medium">
              Project Planners
            </Link>
            <Link to="/how-it-works" className="hidden md:block hover:text-gray-900 hover:underline transition-colors font-medium">
              How SCREWW Works
            </Link>
            <Link to="/about" className="hidden md:block hover:text-gray-900 hover:underline transition-colors font-medium">
              About SCREWW & Ecosystem
            </Link>
          </div>
        </div>

        {/* Contact */}
        <div>
          <h4 className="mb-4 font-display font-bold text-xs uppercase tracking-widest text-gray-900">
            Contact Us
          </h4>
          <div className="flex flex-col gap-3.5 text-sm text-gray-600">
            <span className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-gray-500 shrink-0" />
              <a
                href="mailto:info@screww.in"
                className="hover:text-gray-900 hover:underline transition-colors font-semibold"
              >
                info@screww.in
              </a>
            </span>
            <button
              type="button"
              onClick={() => {
                setSupportInitialTab("new");
                setIsSupportOpen(true);
              }}
              className="hover:text-black transition-colors font-semibold text-left cursor-pointer pt-1 text-black"
            >
              <span>Contact Support</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSupportInitialTab("history");
                setIsSupportOpen(true);
              }}
              className="hover:text-black transition-colors font-semibold text-left cursor-pointer text-black"
            >
              <span>Help</span>
            </button>
          </div>
        </div>
      </div>

      <SupportModal
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
        defaultCategory="General Inquiry"
        initialTab={supportInitialTab}
      />

      {/* Bottom bar */}
      <div className="mt-10 border-t border-gray-300 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-gray-500 gap-2">
        <span>© {new Date().getFullYear()} SCREWW. All rights reserved. Built for India.</span>
        <div className="flex items-center gap-4">
          <Link to="/about" className="hidden md:inline hover:text-gray-900 underline underline-offset-2 transition-colors">
            About Us
          </Link>
          <Link to="/terms" className="hover:text-gray-900 underline underline-offset-2 transition-colors">
            Terms & Conditions
          </Link>
          <Link to="/privacy" className="hover:text-gray-900 underline underline-offset-2 transition-colors">
            Privacy Policy
          </Link>
          <Link to="/delete-account" className="hover:text-gray-900 underline underline-offset-2 transition-colors">
            Delete Account
          </Link>
          <Link to="/csae-standards" className="hover:text-gray-900 underline underline-offset-2 transition-colors">
            Child Safety
          </Link>
        </div>
      </div>
    </div>
  </footer>
  );
};

export default Footer;
