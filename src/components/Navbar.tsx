import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Menu, X, LogOut, ShieldCheck, HardHat, Briefcase, User, Package, Home } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

const navLinks = [
  { to: "/", label: "Home" },
  { to: "/contractors", label: "Contractors" },
  { to: "/suppliers", label: "Suppliers" },
  { to: "/projects", label: "Post a Project" },
];

const Navbar = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, role, signOut } = useAuth();

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  const isContractorOrSupplier = role === "contractor" || role === "supplier" || role === "admin";
  const projectLabel = isContractorOrSupplier ? "Browse Projects" : "Post a Project";

  const displayLinks = user 
    ? role === "homeowner" || role === "contractor" || role === "supplier"
      ? [
          { to: "/contractors", label: "Contractors" },
          { to: "/suppliers", label: "Suppliers" },
          { to: "/projects", label: projectLabel },
        ]
      : [
          { to: "/", label: "Home" },
          { to: "/contractors", label: "Contractors" },
          { to: "/suppliers", label: "Suppliers" },
          { to: "/projects", label: projectLabel },
        ]
    : navLinks;

  return (
    <header className="sticky top-0 z-50 border-b border-border/50 bg-card/90 backdrop-blur-xl">
      <div className="container flex h-16 items-center justify-between">
        <Link to="/" className="flex items-center gap-2 group">
          <img 
            src="/screww-logo.png" 
            alt="SCREWW Logo" 
            className="h-9 md:h-10 w-auto object-contain transition-transform group-hover:scale-105 shrink-0" 
          />
          <span className="font-display text-xl md:text-2xl font-black tracking-tight text-foreground">
            SCREWW
          </span>
        </Link>
        <nav className="hidden items-center gap-0.5 md:flex">
          {displayLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-all ${
                location.pathname === link.to
                  ? "bg-primary/10 text-primary font-semibold"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          {user ? (
            <>
              {role === "admin" && (
                <Button variant="ghost" size="sm" className="text-primary font-medium gap-1" onClick={() => navigate("/admin")}>
                  <ShieldCheck className="h-4 w-4" /> Admin
                </Button>
              )}
              {role === "contractor" && (
                <Button variant="ghost" size="sm" className="text-primary font-medium gap-1" onClick={() => navigate("/dashboard")}>
                  <HardHat className="h-4 w-4" /> Dashboard
                </Button>
              )}
              {role === "supplier" && (
                <Button variant="ghost" size="sm" className="text-primary font-medium gap-1" onClick={() => navigate("/supplier-dashboard")}>
                  <Package className="h-4 w-4" /> Dashboard
                </Button>
              )}
              {role === "homeowner" && (
                <Button variant="ghost" size="sm" className="text-primary font-medium gap-1" onClick={() => navigate("/homeowner-dashboard")}>
                  <Home className="h-4 w-4" /> Home
                </Button>
              )}
              <span className="text-sm text-muted-foreground truncate max-w-[140px]">{user.email}</span>
              <Button variant="ghost" size="sm" onClick={handleSignOut}>
                <LogOut className="h-4 w-4 mr-1" /> Sign Out
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" className="font-medium" onClick={() => navigate("/auth?mode=login")}>
                Log In
              </Button>
              <Button size="sm" className="bg-accent text-accent-foreground hover:bg-accent/90 shadow-md shadow-accent/25 font-semibold" onClick={() => navigate("/auth?mode=signup")}>
                Sign Up Free
              </Button>
            </>
          )}
        </div>

        <button className="md:hidden p-1" onClick={() => setMobileOpen(!mobileOpen)}>
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t bg-card px-4 pb-4 md:hidden">
          <nav className="flex flex-col gap-0.5 pt-3">
            {displayLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileOpen(false)}
                className={`rounded-lg px-3.5 py-2.5 text-sm font-medium ${
                  location.pathname === link.to
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-muted-foreground"
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="mt-4 flex gap-2 flex-wrap">
            {user ? (
              <>
                {role === "admin" && (
                  <Button variant="ghost" size="sm" className="flex-none" onClick={() => { setMobileOpen(false); navigate("/admin"); }}>
                    <ShieldCheck className="h-4 w-4 mr-1" /> Admin
                  </Button>
                )}
                {role === "contractor" && (
                  <Button variant="ghost" size="sm" className="flex-none" onClick={() => { setMobileOpen(false); navigate("/dashboard"); }}>
                    <HardHat className="h-4 w-4 mr-1" /> Dashboard
                  </Button>
                )}
                {role === "supplier" && (
                  <Button variant="ghost" size="sm" className="flex-none text-primary" onClick={() => { setMobileOpen(false); navigate("/supplier-dashboard"); }}>
                    <Package className="h-4 w-4 mr-1" /> Dashboard
                  </Button>
                )}
                {role === "homeowner" && (
                  <Button variant="ghost" size="sm" className="flex-none text-primary" onClick={() => { setMobileOpen(false); navigate("/homeowner-dashboard"); }}>
                    <Home className="h-4 w-4 mr-1" /> Home
                  </Button>
                )}
                <Button variant="ghost" size="sm" className="flex-1" onClick={handleSignOut}>
                  <LogOut className="h-4 w-4 mr-1" /> Sign Out
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" size="sm" className="flex-1 font-medium" onClick={() => { setMobileOpen(false); navigate("/auth?mode=login"); }}>Log In</Button>
                <Button size="sm" className="flex-1 bg-accent text-accent-foreground hover:bg-accent/90 font-semibold" onClick={() => { setMobileOpen(false); navigate("/auth?mode=signup"); }}>Sign Up Free</Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
