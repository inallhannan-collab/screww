import { Link } from "react-router-dom";
import { Wrench, Mail, MapPin } from "lucide-react";

const Footer = () => (
  <footer className="border-t bg-foreground text-background">
    <div className="container py-14">
      <div className="grid gap-10 md:grid-cols-3">
        <div className="md:col-span-1">
          <div className="flex items-center gap-2.5 mb-4">
            <img src="/screww-logo.png" alt="SCREWW Logo" className="h-9 w-auto object-contain" />
            <span className="font-display text-xl font-extrabold">SCREWW</span>
          </div>
          <p className="text-sm text-background/60 leading-relaxed">
            From foundation to finish — your trusted one-stop platform for house construction.
          </p>
          <p className="mt-4 text-xs font-bold tracking-wider text-accent uppercase italic">
            Crafting Dreams, Building Reality
          </p>
        </div>
        <div>
          <h4 className="mb-4 font-display font-bold text-sm uppercase tracking-wider text-background/50">Platform</h4>
          <div className="flex flex-col gap-2.5 text-sm text-background/70">
            <Link to="/contractors" className="hover:text-accent transition-colors">Find Contractors</Link>
            <Link to="/suppliers" className="hover:text-accent transition-colors">Material Suppliers</Link>
          </div>
        </div>
        <div>
          <h4 className="mb-4 font-display font-bold text-sm uppercase tracking-wider text-background/50">Contact</h4>
          <div className="flex flex-col gap-3.5 text-sm text-background/70">
            <span className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-accent shrink-0" />
              <a href="mailto:info@screww.in" className="hover:text-accent transition-colors">info@screww.in</a>
            </span>
            <span className="flex items-start gap-2">
              <MapPin className="h-4 w-4 text-accent shrink-0 mt-0.5" />
              <span>Visakhapatnam, Andhra Pradesh</span>
            </span>
          </div>
        </div>
      </div>
      <div className="mt-10 border-t border-background/10 pt-6 text-center text-xs text-background/40">
        © {new Date().getFullYear()} SCREWW. All rights reserved. Built for India.
      </div>
    </div>
  </footer>
);

export default Footer;
