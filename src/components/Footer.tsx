import { useState } from "react";
import { Link } from "react-router-dom";
import { Mail, Headphones } from "lucide-react";
import SupportModal from "./SupportModal";

const Footer = () => {
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  return (
  <footer className="bg-[#f0f0f0] border-t border-gray-200">
    <div className="container py-12">
      <div className="grid gap-10 md:grid-cols-3">
        {/* Brand */}
        <div className="md:col-span-1">
          <div className="flex items-center gap-2 mb-4">
            <img
              src="/screww-logo-original.png"
              alt="SCREWW Logo"
              className="h-11 w-auto object-contain shrink-0"
            />
            <span className="font-display font-black text-xl tracking-wider text-gray-900">SCREWW</span>
          </div>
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
              onClick={() => setIsSupportOpen(true)}
              className="flex items-center gap-2 hover:text-black transition-colors font-semibold text-left cursor-pointer pt-1 text-black"
            >
              <Headphones className="h-4 w-4 shrink-0 text-black" />
              <span>Contact Support & Help</span>
            </button>
          </div>
        </div>
      </div>

      <SupportModal
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
        defaultCategory="General Inquiry"
      />

      {/* Bottom bar */}
      <div className="mt-10 border-t border-gray-300 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-gray-500 gap-2">
        <span>© {new Date().getFullYear()} SCREWW. All rights reserved. Built for India.</span>
        <div className="flex items-center gap-4">
          <Link to="/terms" className="hover:text-gray-900 underline underline-offset-2 transition-colors">
            Terms & Conditions
          </Link>
        </div>
      </div>
    </div>
  </footer>
  );
};

export default Footer;
