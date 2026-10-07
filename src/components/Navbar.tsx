import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Menu, X, LogOut, ShieldCheck, HardHat, User, Home, ChevronDown, Eye, Headphones } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import SupportModal from "@/components/SupportModal";
import ContractorEditProfileModal from "@/components/ContractorEditProfileModal";
import { useQueryClient } from "@tanstack/react-query";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

const navLinks = [
  { to: "/", label: "Home" },
  { to: "/feed", label: "Feed" },
  { to: "/contractors", label: "Contractors" },
  { to: "/projects?tab=post", label: "Post a Project" },
];

const Navbar = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, role, loading, signOut, openAuthModal } = useAuth();
  const queryClient = useQueryClient();

  const isContractorUser =
    role === "contractor" ||
    user?.user_metadata?.role === "contractor" ||
    (user?.id ? Boolean(localStorage.getItem(`screww_contractor_profile_${user.id}`)) : false);

  const handleConfirmSignOut = async () => {
    setShowSignOutConfirm(false);
    setMobileOpen(false);
    await signOut();
    navigate("/");
  };

  const isLinkActive = (to: string) => {
    if (to.includes("?")) {
      const [path, search] = to.split("?");
      return location.pathname === path && location.search === `?${search}`;
    }
    return location.pathname === to;
  };

  // Single source for navigation links - accessible for all roles
  const displayLinks = user
    ? role === "contractor"
      ? [
          { to: "/projects?tab=browse", label: "Browse Projects" },
          { to: "/feed", label: "Feed" },
          { to: "/contractors", label: "Contractors" },
        ]
      : [
          { to: "/", label: "Home" },
          { to: "/feed", label: "Feed" },
          { to: "/contractors", label: "Contractors" },
          { to: "/projects?tab=post", label: "Post a Project" },
        ]
    : navLinks;

  const isSyntheticEmail = Boolean(user?.email && user.email.endsWith("@screww.in"));
  const rawPhone = user?.user_metadata?.phone || (user as any)?.phone || (isSyntheticEmail ? user?.email?.split("@")[0] : "");
  const formattedPhone = rawPhone && rawPhone.length >= 10 ? `+91 ${rawPhone.slice(-10)}` : "";

  const userDisplayName = 
    user?.user_metadata?.full_name || 
    formattedPhone || 
    (user?.email && !isSyntheticEmail ? user.email.split("@")[0] : "User");

  const userInitial = (
    user?.user_metadata?.full_name?.charAt(0) || 
    userDisplayName.replace(/^\+91\s*/, "").charAt(0) || 
    "U"
  ).toUpperCase();

  return (
    <header className="sticky top-0 z-50 border-b border-border/50 bg-white/95 backdrop-blur-xl shadow-xs">
      <div className="container flex h-16 items-center justify-between">
        <Link to={role === "contractor" ? "/projects?tab=browse" : "/"} className="flex items-center gap-2.5 group">
          <img
            src="/screww-logo-original.png"
            alt="SCREWW Logo"
            className="h-10 w-auto object-contain transition-transform group-hover:scale-105 shrink-0"
          />
          <span className="font-display font-black text-xl tracking-wider text-black">SCREWW</span>
        </Link>
        <nav className="hidden items-center gap-0.5 md:flex">
          {displayLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-all ${
                isLinkActive(link.to)
                  ? "bg-primary/10 text-primary font-semibold"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {loading ? (
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          ) : user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button 
                  className="flex items-center gap-1.5 p-1 rounded-full border border-gray-300 bg-white hover:bg-gray-50 transition-all outline-none focus:ring-2 focus:ring-black/20 shadow-xs cursor-pointer group" 
                  title={role === "contractor" ? "Contractor Profile & Dashboard" : userDisplayName}
                >
                  <span className="flex items-center justify-center h-8 w-8 rounded-full bg-neutral-900 text-white font-bold text-xs select-none">
                    {userInitial}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-gray-400 group-hover:text-gray-700 mr-1 transition-colors" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60 rounded-xl p-2 shadow-xl border border-gray-100">
                <DropdownMenuLabel className="p-2 bg-gray-50/80 rounded-lg mb-1">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-gray-900 truncate">{userDisplayName}</p>
                    {role === "contractor" && (
                      <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                        Contractor
                      </span>
                    )}
                  </div>
                  {user?.email && !isSyntheticEmail ? (
                    <p className="text-[10px] text-gray-500 truncate">{user.email}</p>
                  ) : formattedPhone && userDisplayName !== formattedPhone ? (
                    <p className="text-[10px] text-gray-500 truncate">{formattedPhone}</p>
                  ) : null}
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="my-1" />
                {role === "contractor" && (
                  <>
                    <DropdownMenuItem 
                      onClick={() => navigate("/dashboard")} 
                      className="cursor-pointer text-xs font-semibold py-2"
                    >
                      <HardHat className="h-3.5 w-3.5 mr-2 text-gray-500" /> Contractor Dashboard
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => navigate(`/contractor/${user.id}`)} className="cursor-pointer text-xs font-semibold py-2">
                      <Eye className="h-3.5 w-3.5 mr-2 text-gray-500" /> View Public Profile
                    </DropdownMenuItem>
                  </>
                )}
                {role !== "contractor" && role !== "admin" && (
                  <DropdownMenuItem 
                    onClick={() => navigate("/homeowner-dashboard")} 
                    className="cursor-pointer text-xs font-semibold py-2"
                  >
                    <Home className="h-3.5 w-3.5 mr-2 text-gray-500" /> My Projects
                  </DropdownMenuItem>
                )}
                {role === "admin" && (
                  <DropdownMenuItem onClick={() => navigate("/admin")} className="cursor-pointer text-xs font-semibold py-2">
                    <ShieldCheck className="h-3.5 w-3.5 mr-2" /> Admin Dashboard
                  </DropdownMenuItem>
                )}
                {isContractorUser && (
                  <DropdownMenuItem 
                    onClick={() => setIsEditProfileOpen(true)} 
                    className="cursor-pointer text-xs font-semibold py-2"
                  >
                    <User className="h-3.5 w-3.5 mr-2 text-gray-500" /> Edit Profile
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => setIsSupportOpen(true)} className="cursor-pointer text-xs font-semibold py-2">
                  <Headphones className="h-3.5 w-3.5 mr-2 text-black" /> Contact Support & Help
                </DropdownMenuItem>
                <DropdownMenuSeparator className="my-1" />
                <DropdownMenuItem
                  onClick={() => setShowSignOutConfirm(true)}
                  className="cursor-pointer text-xs font-bold text-red-600 focus:text-red-700 focus:bg-red-50 py-2"
                >
                  <LogOut className="h-3.5 w-3.5 mr-2" /> Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button
              size="sm"
              className="bg-[#2b2b2b] hover:bg-[#1a1a1a] text-white font-semibold text-xs h-9 px-4 rounded-lg shadow-xs transition-colors"
              onClick={() => navigate("/auth?mode=login")}
            >
              Sign In
            </Button>
          )}
        </div>

        <button className="md:hidden p-1" onClick={() => setMobileOpen(!mobileOpen)}>
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t bg-white px-4 pb-4 md:hidden">
          <nav className="flex flex-col gap-0.5 pt-3">
            {displayLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileOpen(false)}
                className={`rounded-lg px-3.5 py-2.5 text-sm font-medium ${
                  isLinkActive(link.to)
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-muted-foreground"
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="mt-4 pt-3 border-t flex flex-col gap-2">
            {loading ? null : user ? (
              <>
                {role === "contractor" ? (
                  <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl mb-1 flex items-center justify-between">
                    <div className="flex items-center gap-2.5 min-w-0 pr-2">
                      <div className="h-9 w-9 rounded-full bg-neutral-900 text-white font-bold text-xs flex items-center justify-center shrink-0">
                        {userInitial}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-gray-900 truncate">{userDisplayName}</p>
                        <p className="text-[10px] text-amber-800 font-extrabold uppercase">Contractor Account</p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => { setMobileOpen(false); navigate("/dashboard"); }}
                      className="bg-black hover:bg-neutral-800 text-white text-xs font-bold h-8 px-3 rounded-lg flex items-center gap-1.5 shrink-0"
                    >
                      <HardHat className="h-3.5 w-3.5 text-white" />
                      <span>Dashboard</span>
                    </Button>
                  </div>
                ) : role !== "admin" ? (
                  <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl mb-1 flex items-center justify-between">
                    <div className="flex items-center gap-2.5 min-w-0 pr-2">
                      <div className="h-9 w-9 rounded-full bg-neutral-900 text-white font-bold text-xs flex items-center justify-center shrink-0">
                        {userInitial}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-gray-900 truncate">{userDisplayName}</p>
                        <p className="text-[10px] text-gray-500 font-medium">Homeowner / Client</p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => { setMobileOpen(false); navigate("/homeowner-dashboard"); }}
                      className="bg-black hover:bg-neutral-800 text-white text-xs font-bold h-8 px-3 rounded-lg flex items-center gap-1.5 shrink-0"
                    >
                      <Home className="h-3.5 w-3.5 text-white" />
                      <span>My Projects</span>
                    </Button>
                  </div>
                ) : null}
                {isContractorUser && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full text-gray-700 border-gray-200 hover:bg-gray-50 font-semibold text-xs h-10 flex items-center justify-center gap-2"
                    onClick={() => {
                      setMobileOpen(false);
                      setIsEditProfileOpen(true);
                    }}
                  >
                    <User className="h-4 w-4 text-gray-600" /> Edit Profile
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full text-black border-neutral-300 hover:bg-neutral-100 font-semibold text-xs h-10 flex items-center justify-center gap-2"
                  onClick={() => {
                    setMobileOpen(false);
                    setIsSupportOpen(true);
                  }}
                >
                  <Headphones className="h-4 w-4 text-black" /> Contact Support & Help
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full text-red-600 border-red-200 hover:bg-red-50 font-semibold text-xs h-10"
                  onClick={() => setShowSignOutConfirm(true)}
                >
                  <LogOut className="h-4 w-4 mr-2" /> Sign Out ({userDisplayName})
                </Button>
              </>
            ) : (
              <div className="space-y-2">
                <Button
                  size="sm"
                  className="w-full bg-[#2b2b2b] hover:bg-[#1a1a1a] text-white font-semibold text-xs h-10 rounded-lg"
                  onClick={() => {
                    setMobileOpen(false);
                    navigate("/auth?mode=login");
                  }}
                >
                  Sign In
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full text-black border-neutral-300 hover:bg-neutral-100 font-semibold text-xs h-10 flex items-center justify-center gap-2 rounded-lg"
                  onClick={() => {
                    setMobileOpen(false);
                    setIsSupportOpen(true);
                  }}
                >
                  <Headphones className="h-4 w-4 text-black" /> Contact Support & Help
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sign Out Confirmation Modal */}
      <Dialog open={showSignOutConfirm} onOpenChange={setShowSignOutConfirm}>
        <DialogContent className="max-w-sm rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-gray-900">Sign Out Confirmation</DialogTitle>
            <DialogDescription className="text-xs text-gray-500 pt-1">
              Are you sure you want to sign out of your SCREWW account?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2 sm:justify-end mt-4">
            <Button
              variant="outline"
              size="sm"
              className="text-xs font-semibold"
              onClick={() => setShowSignOutConfirm(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              className="text-xs font-semibold bg-red-600 hover:bg-red-700"
              onClick={handleConfirmSignOut}
            >
              Yes, Sign Out
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SupportModal
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
        defaultCategory="General Inquiry"
      />

      {isContractorUser && (
        <ContractorEditProfileModal
          isOpen={isEditProfileOpen}
          onClose={() => setIsEditProfileOpen(false)}
          onProfileUpdated={() => {
            queryClient.invalidateQueries({ queryKey: ["contractor-profile"] });
            queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
            queryClient.invalidateQueries({ queryKey: ["featured-contractors"] });
          }}
        />
      )}
    </header>
  );
};

export default Navbar;
