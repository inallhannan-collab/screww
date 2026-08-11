import { Link } from "react-router-dom";
import { Wrench, Mail, MapPin } from "lucide-react";

const Footer = () => (
  <footer className="relative overflow-hidden border-t bg-primary text-primary-foreground">
    <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary/95 to-[hsl(224,58%,18%)]" />
    {/* Blue Tiles grid pattern */}
    <div className="absolute inset-0 opacity-10 pointer-events-none" style={{
      backgroundImage: `url("data:image/svg+xml,%3Csvg width='48' height='48' viewBox='0 0 48 48' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%2360a5fa' fill-opacity='0.4'%3E%3Cpath d='M0 0h24v24H0zM24 24h24v24H24z'/%3E%3Cpath d='M24 0h24v24H24zM0 24h24v24H0z' fill='%233b82f6' fill-opacity='0.2'/%3E%3C/g%3E%3C/svg%3E")`,
    }} />
    <div className="container relative z-10 py-14">
      <div className="grid gap-10 md:grid-cols-3">
        <div className="md:col-span-1">
          <div className="flex items-center gap-2 mb-4 -ml-3">
            <img src="/screww-logo.png" alt="SCREWW Logo" className="h-24 md:h-32 w-auto object-contain brightness-0 invert drop-shadow-lg shrink-0" />
            <span className="font-display text-3xl md:text-4xl font-black tracking-tight text-white">SCREWW</span>
          </div>
          <p className="text-sm text-white font-medium leading-relaxed">
            From foundation to finish — your trusted one-stop platform for house construction.
          </p>
          <p className="mt-4 text-xs font-bold tracking-wider text-accent uppercase italic">
            Crafting Dreams, Building Reality
          </p>
        </div>
        <div>
          <h4 className="mb-4 font-display font-bold text-sm uppercase tracking-wider text-accent">Platform</h4>
          <div className="flex flex-col gap-2.5 text-sm text-white/90">
            <Link to="/contractors" className="hover:text-accent hover:underline transition-colors font-medium">Find Contractors</Link>
            <Link to="/suppliers" className="hover:text-accent hover:underline transition-colors font-medium">Material Suppliers</Link>
          </div>
        </div>
        <div>
          <h4 className="mb-4 font-display font-bold text-sm uppercase tracking-wider text-accent">Contact Us</h4>
          <div className="flex flex-col gap-3.5 text-sm text-white/90">
            <span className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-accent shrink-0" />
              <a href="mailto:info@screww.in" className="hover:text-accent hover:underline transition-colors font-semibold">info@screww.in</a>
            </span>
            <span className="flex items-start gap-2">
              <MapPin className="h-4 w-4 text-accent shrink-0 mt-0.5" />
              <span className="font-medium">Visakhapatnam, Andhra Pradesh</span>
            </span>
          </div>
        </div>
      </div>
      <div className="mt-10 border-t border-primary-foreground/20 pt-6 text-center text-xs text-white/70">
        © {new Date().getFullYear()} SCREWW. All rights reserved. Built for India.
      </div>
    </div>
  </footer>
);

export default Footer;
