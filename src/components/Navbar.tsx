import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Menu,
  X,
  LogOut,
  Shield,
  ShieldCheck,
  User,
  ChevronDown,
  Eye,
  Headphones,
  FileText,
  Briefcase,
  Clock,
  Bookmark,
  Settings as SettingsIcon,
  Home,
  Flame,
  Users,
  PlusCircle,
  MoreVertical,
  Building2,
  BarChart3,
  ThumbsUp,
  MessageSquare,
} from "lucide-react";
import ScrewwIcon from "@/components/ScrewwIcon";
import { useAuth, isValidUUID, checkIsAdmin } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import SupportModal from "@/components/SupportModal";
import ContractorEditProfileModal from "@/components/ContractorEditProfileModal";
import AddProjectModal from "@/components/AddProjectModal";
import { useQueryClient } from "@tanstack/react-query";
import { useSwipeNavigation } from "@/context/SwipeNavigationContext";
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
import NotificationDropdown from "@/components/NotificationDropdown";

const navLinks = [
  { to: "/", label: "Home" },
  { to: "/feed", label: "Feed" },
  { to: "/contractors", label: "Contractors" },
  { to: "/projects", label: "Post & Manage Project" },
  { to: "/about", label: "About Us" },
];

const Navbar = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [supportInitialTab, setSupportInitialTab] = useState<"menu" | "new" | "history">("menu");
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isAddProjectOpen, setIsAddProjectOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, role, loading, signOut, openAuthModal } = useAuth();
  const queryClient = useQueryClient();
  const { triggerSlide, getCurrentTabIndex } = useSwipeNavigation();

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
    if (to === "/contractor-dashboard") {
      return location.pathname === "/contractor-dashboard" || location.pathname === "/dashboard";
    }
    if (to === "/contractors") {
      return location.pathname === "/contractors" || location.pathname === "/saved-contractors";
    }
    if (to.includes("?")) {
      const [path, search] = to.split("?");
      return location.pathname === path && location.search === `?${search}`;
    }
    return location.pathname === to;
  };

  const handleProtectedNav = (to: string, label: string) => {
    if (!user) {
      openAuthModal({
        initialMode: "signup",
        title: "Join SCREWW to Continue",
        description: `Sign up to access ${label}.`,
        onSuccess: () => {
          navigate(to);
          window.scrollTo({ top: 0, behavior: "smooth" });
        },
      });
      return;
    }
    navigate(to);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Single source for navigation links - accessible for all roles, About Us is the last button
  const displayLinks = user
    ? isContractorUser
      ? [
          { to: "/contractor-dashboard", label: "Home" },
          { to: "/projects?tab=browse", label: "Leads" },
          { to: "/feed", label: "Feed" },
          { to: "/about", label: "About Us" },
        ]
      : [
          { to: "/", label: "Home" },
          { to: "/feed", label: "Feed" },
          { to: "/contractors", label: "Contractors" },
          { to: "/projects", label: "Post & Manage Project" },
          { to: "/about", label: "About Us" },
        ]
    : navLinks;

  // Mobile Bottom Navigation Links - One by one beside each other in the exact same sequence
  const mobileLinks = user
    ? isContractorUser
      ? [
          { to: "/contractor-dashboard", label: "Home", icon: Home },
          { to: "/projects?tab=browse", label: "Leads", icon: Briefcase },
          { to: "/feed", label: "Feed", icon: Flame },
          { to: "/profile", label: "Profile", icon: User },
        ]
      : [
          { to: "/", label: "Home", icon: Home },
          { to: "/feed", label: "Feed", icon: Flame },
          { to: "/contractors", label: "Contractors", icon: Users },
          { to: "/projects", label: "Post", icon: PlusCircle },
          { to: "/profile", label: "Profile", icon: User },
        ]
    : [
        { to: "/", label: "Home", icon: Home },
        { to: "/feed", label: "Feed", icon: Flame },
        { to: "/contractors", label: "Contractors", icon: Users },
        { to: "/projects", label: "Post", icon: PlusCircle },
      ];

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

  const [userAvatarUrl, setUserAvatarUrl] = useState<string>(() => {
    try {
      const uMeta = user?.user_metadata?.avatar_url || (user as any)?.avatar_url;
      if (uMeta && !uMeta.includes("placeholder") && !uMeta.includes("contr_1")) return uMeta;

      if (user?.id) {
        const localProf = localStorage.getItem(`screww_contractor_profile_${user.id}`);
        if (localProf) {
          const parsed = JSON.parse(localProf);
          if (parsed?.avatar_url && !parsed.avatar_url.includes("placeholder") && !parsed.avatar_url.includes("contr_1")) {
            return parsed.avatar_url;
          }
        }
      }

      const globalProf = localStorage.getItem("screww_contractor_profile");
      if (globalProf) {
        const parsed = JSON.parse(globalProf);
        if (parsed?.avatar_url && !parsed.avatar_url.includes("placeholder") && !parsed.avatar_url.includes("contr_1")) {
          return parsed.avatar_url;
        }
      }

      const customUser = localStorage.getItem("screww_custom_user");
      if (customUser) {
        const parsed = JSON.parse(customUser);
        const aUrl = parsed?.user_metadata?.avatar_url || parsed?.avatar_url;
        if (aUrl && !aUrl.includes("placeholder") && !aUrl.includes("contr_1")) {
          return aUrl;
        }
      }
    } catch {}
    return "";
  });

  useEffect(() => {
    if (!user) {
      setUserAvatarUrl("");
      return;
    }

    let isMounted = true;

    const resolveAvatar = async () => {
      try {
        const uMeta = user?.user_metadata?.avatar_url || (user as any)?.avatar_url;
        if (uMeta && !uMeta.includes("placeholder") && !uMeta.includes("contr_1")) {
          if (isMounted) setUserAvatarUrl(uMeta);
          return;
        }

        if (user.id) {
          const localProf = localStorage.getItem(`screww_contractor_profile_${user.id}`);
          if (localProf) {
            const parsed = JSON.parse(localProf);
            if (parsed?.avatar_url && !parsed.avatar_url.includes("placeholder") && !parsed.avatar_url.includes("contr_1")) {
              if (isMounted) setUserAvatarUrl(parsed.avatar_url);
              return;
            }
          }
        }

        const customUser = localStorage.getItem("screww_custom_user");
        if (customUser) {
          const parsed = JSON.parse(customUser);
          const aUrl = parsed?.user_metadata?.avatar_url || parsed?.avatar_url;
          if (aUrl && !aUrl.includes("placeholder") && !aUrl.includes("contr_1")) {
            if (isMounted) setUserAvatarUrl(aUrl);
            return;
          }
        }

        const globalProf = localStorage.getItem("screww_contractor_profile");
        if (globalProf) {
          const parsed = JSON.parse(globalProf);
          if (parsed?.avatar_url && !parsed.avatar_url.includes("placeholder") && !parsed.avatar_url.includes("contr_1")) {
            if (isMounted) setUserAvatarUrl(parsed.avatar_url);
            return;
          }
        }
      } catch {}

      try {
        if (user.id && isValidUUID(user.id)) {
          const { data: profileDoc } = await supabase
            .from("profiles")
            .select("avatar_url")
            .eq("id", user.id)
            .maybeSingle();

          if (profileDoc?.avatar_url && !profileDoc.avatar_url.includes("placeholder") && !profileDoc.avatar_url.includes("contr_1")) {
            if (isMounted) setUserAvatarUrl(profileDoc.avatar_url);
            return;
          }

          const { data: contractorDoc } = await supabase
            .from("contractor_profiles")
            .select("reference_contacts")
            .or(`user_id.eq.${user.id},id.eq.${user.id}`)
            .maybeSingle();

          const cpAvatar = (typeof contractorDoc?.reference_contacts === "object" ? (contractorDoc?.reference_contacts as any)?.avatar_url : null);
          if (cpAvatar && !cpAvatar.includes("placeholder") && !cpAvatar.includes("contr_1")) {
            if (isMounted) setUserAvatarUrl(cpAvatar);
            return;
          }
        }
      } catch (err) {
        console.warn("Could not load user avatar in navbar:", err);
      }
    };

    resolveAvatar();

    const handleAvatarUpdate = (e: any) => {
      if (e?.detail?.avatar_url) {
        if (isMounted) setUserAvatarUrl(e.detail.avatar_url);
      } else {
        resolveAvatar();
      }
    };

    window.addEventListener("screww:avatar_updated", handleAvatarUpdate);
    window.addEventListener("storage", resolveAvatar);
    return () => {
      isMounted = false;
      window.removeEventListener("screww:avatar_updated", handleAvatarUpdate);
      window.removeEventListener("storage", resolveAvatar);
    };
  }, [user]);

  const renderUserMenu = () => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button 
          className="relative flex items-center justify-center h-9 w-9 rounded-full border border-gray-200 bg-white hover:bg-gray-50 text-neutral-800 hover:text-black transition-all outline-none focus:ring-2 focus:ring-black/20 shadow-2xs cursor-pointer group shrink-0" 
          title={role === "contractor" ? "Contractor Profile & Dashboard" : userDisplayName}
          onClick={() => setMobileOpen(false)}
          aria-label="Profile"
        >
          <User className="h-4.5 w-4.5 stroke-[1.75] transition-transform group-hover:scale-110" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 rounded-xl p-2 shadow-xl border border-gray-100">
        <DropdownMenuLabel className="p-2 bg-gray-50/80 rounded-lg mb-1">
          <div className="flex items-center gap-2.5">
            <div className="relative h-9 w-9 rounded-full overflow-hidden bg-neutral-900 text-white flex items-center justify-center shrink-0 border border-neutral-200">
              {userAvatarUrl ? (
                <img
                  src={userAvatarUrl}
                  alt={userDisplayName}
                  className="h-full w-full object-cover object-center block rounded-full"
                  onError={(e) => {
                    (e.currentTarget as HTMLElement).style.display = "none";
                  }}
                />
              ) : null}
              <span className="items-center justify-center font-bold text-xs select-none leading-none flex w-full h-full text-center">
                {userInitial}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <p className="text-xs font-bold text-gray-900 truncate">{userDisplayName}</p>
                {role === "contractor" && (
                  <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-800 border border-neutral-200 shrink-0">
                    Contractor
                  </span>
                )}
              </div>
              {user?.email && !isSyntheticEmail ? (
                <p className="text-[10px] text-gray-500 truncate">{user.email}</p>
              ) : formattedPhone && userDisplayName !== formattedPhone ? (
                <p className="text-[10px] text-gray-500 truncate">{formattedPhone}</p>
              ) : null}
            </div>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="my-1" />
        {role === "contractor" && (
          <DropdownMenuItem onClick={() => navigate(`/contractor/${user.id}`)} className="cursor-pointer text-xs font-semibold py-2">
            <Eye className="h-3.5 w-3.5 mr-2 text-gray-500" /> View Public Profile
          </DropdownMenuItem>
        )}
        {!isContractorUser && role !== "admin" && (
          <DropdownMenuItem 
            onClick={() => navigate("/homeowner-dashboard")} 
            className="cursor-pointer text-xs font-semibold py-2"
          >
            <Briefcase className="h-3.5 w-3.5 mr-2 text-gray-500" /> My Projects
          </DropdownMenuItem>
        )}
        {(role === "admin" || checkIsAdmin(user?.email, user?.phone || (user?.user_metadata as any)?.phone)) && (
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
        <DropdownMenuItem 
          onClick={() => navigate("/saved-contractors")} 
          className="cursor-pointer text-xs font-semibold py-2"
        >
          <Bookmark className="h-3.5 w-3.5 mr-2 text-gray-500" /> Saved Contractors
        </DropdownMenuItem>
        <DropdownMenuItem 
          onClick={() => navigate("/settings")} 
          className="cursor-pointer text-xs font-semibold py-2"
        >
          <SettingsIcon className="h-3.5 w-3.5 mr-2 text-gray-500" /> Settings
        </DropdownMenuItem>
        <DropdownMenuItem 
          onClick={() => {
            setSupportInitialTab("new");
            setIsSupportOpen(true);
          }} 
          className="cursor-pointer text-xs font-semibold py-2"
        >
          <Headphones className="h-3.5 w-3.5 mr-2 text-black" /> Contact Support
        </DropdownMenuItem>
        <DropdownMenuItem 
          onClick={() => {
            setSupportInitialTab("history");
            setIsSupportOpen(true);
          }} 
          className="cursor-pointer text-xs font-semibold py-2"
        >
          <Clock className="h-3.5 w-3.5 mr-2 text-black" /> My Support Requests
        </DropdownMenuItem>
        <DropdownMenuItem 
          onClick={() => navigate("/terms")} 
          className="cursor-pointer text-xs font-semibold py-2"
        >
          <FileText className="h-3.5 w-3.5 mr-2 text-gray-500" /> Terms & Conditions
        </DropdownMenuItem>
        <DropdownMenuItem 
          onClick={() => navigate("/privacy")} 
          className="cursor-pointer text-xs font-semibold py-2"
        >
          <Shield className="h-3.5 w-3.5 mr-2 text-gray-500" /> Privacy Policy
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
  );

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 border-none bg-white pt-[env(safe-area-inset-top,0px)] before:content-[''] before:absolute before:inset-x-0 before:-top-32 before:h-32 before:bg-white before:pointer-events-none">
      <div className="container flex h-16 items-center justify-between">
        <Link
          to={isContractorUser ? "/contractor-dashboard" : "/"}
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="flex items-center gap-2.5 group"
        >
          <img
            src="/screww-logo-original.png"
            alt="SCREWW Logo"
            className="h-10 w-auto object-contain transition-transform group-hover:scale-105 shrink-0"
          />
          <span className="font-display font-black text-xl tracking-wider text-black">SCREWW</span>
        </Link>
        <nav className="hidden items-center gap-1 lg:flex">
          {displayLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onClick={(e) => {
                if (!user) {
                  e.preventDefault();
                  e.stopPropagation();
                  openAuthModal({
                    initialMode: "signup",
                    title: "Join SCREWW to Continue",
                    description: `Sign up to access ${link.label}.`,
                    onSuccess: () => {
                      navigate(link.to);
                    },
                  });
                  return;
                }
                if (link.to === "/feed" && location.pathname === "/feed") {
                  window.dispatchEvent(new CustomEvent("screww_refresh_feed"));
                }
              }}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition-all ${
                isLinkActive(link.to)
                  ? "bg-primary/10 text-primary font-semibold"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex">
          {loading ? (
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          ) : user ? (
            <>
              <NotificationDropdown />
              {renderUserMenu()}
            </>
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

        <div className="flex items-center gap-1 sm:gap-2 lg:hidden">
          {loading ? (
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          ) : user ? (
            <NotificationDropdown />
          ) : (
            <Button
              size="sm"
              className="bg-[#2b2b2b] hover:bg-[#1a1a1a] text-white font-semibold text-xs h-8 px-3 rounded-lg shadow-xs transition-colors"
              onClick={() => navigate("/auth?mode=login")}
            >
              Sign In
            </Button>
          )}

          {/* 3-Dot Vertical Menu - on extreme right beside notification button */}
          {!(
            location.pathname === "/profile" ||
            location.pathname.startsWith("/profile/") ||
            location.pathname.startsWith("/contractor/") ||
            location.pathname.startsWith("/contractor-profile/")
          ) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={`flex items-center justify-center h-9 w-9 rounded-full transition-colors cursor-pointer outline-none hover:bg-neutral-100 ${
                    location.pathname === "/about" || location.pathname === "/settings" || location.search.includes("view=")
                      ? "text-black bg-neutral-100 font-bold"
                      : "text-neutral-700"
                  }`}
                  aria-label="More options"
                >
                  <MoreVertical className="h-5 w-5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                side="bottom"
                sideOffset={8}
                className="w-52 rounded-2xl p-1.5 bg-white shadow-2xl border border-neutral-200 animate-in fade-in zoom-in-95"
              >
                {/* 1. Feed Page Menu Options */}
                {location.pathname === "/feed" ||
                location.pathname.startsWith("/feed") ||
                location.pathname === "/liked-posts" ||
                location.pathname === "/commented-posts" ||
                location.pathname === "/saved-posts" ? (
                  <>
                    <DropdownMenuItem
                      onClick={() => handleProtectedNav("/liked-posts", "Liked Posts")}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-100 hover:text-black cursor-pointer"
                    >
                      <ThumbsUp className="h-4 w-4 text-neutral-700" />
                      <span>Liked Posts</span>
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onClick={() => handleProtectedNav("/commented-posts", "Commented Posts")}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-100 hover:text-black cursor-pointer"
                    >
                      <MessageSquare className="h-4 w-4 text-neutral-700" />
                      <span>Commented Posts</span>
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onClick={() => handleProtectedNav("/saved-posts", "Saved Posts")}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-100 hover:text-black cursor-pointer"
                    >
                      <Bookmark className="h-4 w-4 text-neutral-700" />
                      <span>Saved Posts</span>
                    </DropdownMenuItem>

                    {(location.pathname === "/liked-posts" ||
                      location.pathname === "/commented-posts" ||
                      location.pathname === "/saved-posts") && (
                      <DropdownMenuItem
                        onClick={() => handleProtectedNav("/feed", "All Feed Posts")}
                        className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-100 hover:text-black cursor-pointer border-t border-neutral-100 mt-1"
                      >
                        <Flame className="h-4 w-4 text-neutral-700" />
                        <span>All Feed Posts</span>
                      </DropdownMenuItem>
                    )}
                  </>
                ) : location.pathname === "/contractors" ||
                  location.pathname.startsWith("/contractors") ||
                  location.pathname === "/saved-contractors" ? (
                  /* 2. Contractors Page Menu Options */
                  <>
                    <DropdownMenuItem
                      onClick={() => handleProtectedNav("/saved-contractors", "Saved Contractors")}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-100 hover:text-black cursor-pointer"
                    >
                      <Bookmark className="h-4 w-4 text-neutral-700" />
                      <span>Saved Contractors</span>
                    </DropdownMenuItem>

                    {location.pathname === "/saved-contractors" && (
                      <DropdownMenuItem
                        onClick={() => handleProtectedNav("/contractors", "Browse Contractors")}
                        className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-100 hover:text-black cursor-pointer border-t border-neutral-100 mt-1"
                      >
                        <Users className="h-4 w-4 text-neutral-700" />
                        <span>Browse Contractors</span>
                      </DropdownMenuItem>
                    )}
                  </>
                ) : (
                  /* 3. Home Page, Post Page & Other Pages - Keep existing options exactly as now */
                  <>
                    {isContractorUser && (
                      <>
                        <DropdownMenuItem
                          onClick={() => {
                            navigate(`/contractor/${user?.id}`);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-100 hover:text-black cursor-pointer"
                        >
                          <Eye className="h-4 w-4 text-neutral-600" />
                          <span>Public Profile</span>
                        </DropdownMenuItem>

                        <DropdownMenuItem
                          onClick={() => {
                            navigate("/feed/analytics");
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-100 hover:text-black cursor-pointer"
                        >
                          <BarChart3 className="h-4 w-4 text-neutral-600" />
                          <span>Feed Analytics</span>
                        </DropdownMenuItem>

                        <DropdownMenuItem
                          onClick={() => {
                            setIsEditProfileOpen(true);
                          }}
                          className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-100 hover:text-black cursor-pointer"
                        >
                          <User className="h-4 w-4 text-neutral-600" />
                          <span>Edit Profile</span>
                        </DropdownMenuItem>

                        <DropdownMenuItem
                          onClick={() => {
                            setIsAddProjectOpen(true);
                          }}
                          className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-100 hover:text-black cursor-pointer"
                        >
                          <PlusCircle className="h-4 w-4 text-neutral-600" />
                          <span>Add Project</span>
                        </DropdownMenuItem>
                      </>
                    )}

                    <DropdownMenuItem
                      onClick={() => handleProtectedNav("/about", "About Us")}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-100 hover:text-black cursor-pointer"
                    >
                      <Building2 className="h-4 w-4 text-neutral-600" />
                      <span>About Us</span>
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onClick={() => handleProtectedNav("/settings", "Settings")}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-100 hover:text-black cursor-pointer"
                    >
                      <SettingsIcon className="h-4 w-4 text-neutral-600" />
                      <span>Settings</span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    </header>
    {/* Layout spacer for fixed header */}
    <div className="h-16 w-full shrink-0" />

    {/* Mobile Bottom Navigation Bar - anchored flush to bottom of screen with zero gap */}
    {typeof document !== "undefined" &&
      createPortal(
        <nav
          aria-label="Mobile Navigation"
          className="screww-mobile-bottom-nav fixed bottom-[-8px] inset-x-0 left-0 right-0 w-full z-50 lg:hidden bg-white border-none border-t-0 shadow-[0_-4px_16px_rgba(0,0,0,0.03)]"
          style={{
            position: "fixed",
            bottom: "-8px",
            left: 0,
            right: 0,
            width: "100%",
            margin: 0,
            paddingBottom: "calc(14px + env(safe-area-inset-bottom, 0px))",
            zIndex: 99999,
          }}
        >
          <div className="flex h-14 sm:h-16 items-center justify-around px-1 max-w-md mx-auto">
            {mobileLinks.map((link, idx) => {
              const active = isLinkActive(link.to);
              const Icon = link.icon;
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={(e) => {
                    if (!user) {
                      e.preventDefault();
                      e.stopPropagation();
                      openAuthModal({
                        initialMode: "signup",
                        title: "Join SCREWW to Continue",
                        description: `Sign up to access ${link.label}.`,
                        onSuccess: () => {
                          navigate(link.to);
                          const currentIdx = getCurrentTabIndex();
                          if (currentIdx >= 0 && idx !== currentIdx) {
                            triggerSlide(idx > currentIdx ? "from-right" : "from-left");
                          }
                        },
                      });
                      return;
                    }
                    const currentIdx = getCurrentTabIndex();
                    // If tapping the already-active tab, smoothly scroll to top
                    // and refresh active feed if on feed (standard native app behaviour)
                    if (active || idx === currentIdx) {
                      e.preventDefault();
                      e.stopPropagation();
                      window.scrollTo({ top: 0, behavior: "smooth" });
                      if (link.to === "/feed" || location.pathname === "/feed") {
                        window.dispatchEvent(new CustomEvent("screww_refresh_feed"));
                      }
                      return;
                    }
                    if (link.to === "/feed" && location.pathname === "/feed") {
                      window.dispatchEvent(new CustomEvent("screww_refresh_feed"));
                    }
                    window.scrollTo({ top: 0, behavior: "smooth" });
                    if (currentIdx >= 0 && idx !== currentIdx) {
                      triggerSlide(idx > currentIdx ? "from-right" : "from-left");
                    }
                  }}
                  className={`flex flex-col items-center justify-center flex-1 h-full py-1.5 transition-colors ${
                    active
                      ? "text-black font-bold"
                      : "text-neutral-500 hover:text-neutral-900 font-medium"
                  }`}
                >
                  <Icon className={`h-5 w-5 mb-0.5 ${active ? "stroke-[2.5]" : "stroke-[1.75]"}`} />
                  <span className="text-[11px] font-medium leading-tight truncate max-w-[64px] text-center">
                    {link.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>,
        document.body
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
      initialTab={supportInitialTab}
    />

    {isContractorUser && (
      <>
        <ContractorEditProfileModal
          isOpen={isEditProfileOpen}
          onClose={() => setIsEditProfileOpen(false)}
          onProfileUpdated={() => {
            queryClient.invalidateQueries({ queryKey: ["contractor-profile"] });
            queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
            queryClient.invalidateQueries({ queryKey: ["featured-contractors"] });
          }}
        />

        <AddProjectModal
          isOpen={isAddProjectOpen}
          onClose={() => setIsAddProjectOpen(false)}
          contractorId={user?.id || ""}
          onProjectAdded={() => {
            queryClient.invalidateQueries({ queryKey: ["project-requests"] });
            queryClient.invalidateQueries({ queryKey: ["my-projects"] });
            queryClient.invalidateQueries({ queryKey: ["contractor-projects"] });
          }}
        />
      </>
    )}
  </>
);
};

export default Navbar;
