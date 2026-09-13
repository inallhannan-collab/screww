import { Link } from "react-router-dom";
import { Mail, MapPin } from "lucide-react";

const Footer = () => (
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
              Find Contractors
            </Link>
            <Link to="/interior" className="hover:text-gray-900 hover:underline transition-colors font-medium">
              Interior Designers
            </Link>
            <Link to="/planner" className="hover:text-gray-900 hover:underline transition-colors font-medium">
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
            <span className="flex items-start gap-2">
              <MapPin className="h-4 w-4 text-gray-500 shrink-0 mt-0.5" />
              <span className="font-medium">Visakhapatnam, Andhra Pradesh</span>
            </span>
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="mt-10 border-t border-gray-300 pt-6 text-center text-xs text-gray-500">
        © {new Date().getFullYear()} SCREWW. All rights reserved. Built for India.
      </div>
    </div>
  </footer>
);

export default Footer;
