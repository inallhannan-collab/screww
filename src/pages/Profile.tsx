import React, { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import { isContractorAccount } from "@/lib/roles";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import ScrewwIcon from "@/components/ScrewwIcon";
import ContractorEditProfileModal from "@/components/ContractorEditProfileModal";
import CityAutocomplete from "@/components/CityAutocomplete";
import { getNowIST } from "@/lib/timeUtils";
import {
  User,
  Phone,
  Mail,
  ChevronRight,
  ArrowLeft,
  Settings as SettingsIcon,
  Headphones,
  Clock,
  FileText,
  LogOut,
  Briefcase,
  Eye,
  ShieldCheck,
  Send,
  Loader2,
  MapPin,
  Save,
  BookOpen,
  Building2,
  Bookmark,
  BookmarkCheck,
  Trash2,
  ArrowRight,
  CheckCircle,
} from "lucide-react";
import {
  getSavedContractors,
  SAVED_CONTRACTORS_UPDATED_EVENT,
} from "@/services/savedContractorsService";
import {
  getSavedPosts,
  removeSavedPost,
  SAVED_POSTS_UPDATED_EVENT,
  SavedFeedPost,
} from "@/services/savedPostsService";
import { formatRealtimeTimeAgo } from "@/lib/timeUtils";

interface SupportTicketItem {
  id: string;
  user_id?: string;
  user_name: string;
  user_email: string;
  user_phone: string;
  category: string;
  subject: string;
  message: string;
  status: "open" | "in_progress" | "resolved";
  admin_reply?: string;
  created_at: string;
}

const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = searchParams.get("section");
  const { user, role, loading, signOut, setAuthenticatedUser } = useAuth();

  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [isEditContractorOpen, setIsEditContractorOpen] = useState(false);

  // Profile Edit fields
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Support Form fields
  const [supportCategory, setSupportCategory] = useState("General Inquiry");
  const [supportSubject, setSupportSubject] = useState("");
  const [supportMessage, setSupportMessage] = useState("");
  const [isSubmittingSupport, setIsSubmittingSupport] = useState(false);
  const [myTickets, setMyTickets] = useState<SupportTicketItem[]>([]);
  const [savedCount, setSavedCount] = useState<number>(() => {
    try {
      return getSavedContractors(user?.id).length;
    } catch {
      return 0;
    }
  });

  const [savedPosts, setSavedPosts] = useState<SavedFeedPost[]>(() => {
    try {
      return getSavedPosts(user?.id);
    } catch {
      return [];
    }
  });

  // Track saved and followed contractors count
  useEffect(() => {
    const updateCount = () => {
      setSavedCount(getSavedContractors(user?.id).length);
    };
    updateCount();
    window.addEventListener(SAVED_CONTRACTORS_UPDATED_EVENT, updateCount);
    window.addEventListener("storage", updateCount);
    return () => {
      window.removeEventListener(SAVED_CONTRACTORS_UPDATED_EVENT, updateCount);
      window.removeEventListener("storage", updateCount);
    };
  }, [user?.id]);

  // Track saved feed posts
  useEffect(() => {
    const updatePosts = () => {
      setSavedPosts(getSavedPosts(user?.id));
    };
    updatePosts();
    window.addEventListener(SAVED_POSTS_UPDATED_EVENT, updatePosts);
    window.addEventListener("storage", updatePosts);
    return () => {
      window.removeEventListener(SAVED_POSTS_UPDATED_EVENT, updatePosts);
      window.removeEventListener("storage", updatePosts);
    };
  }, [user?.id]);

  const isContractorUser = isContractorAccount(user, role);

  const isSyntheticEmail = Boolean(user?.email && user.email.endsWith("@screww.in"));
  const rawPhone = user?.user_metadata?.phone || (user as any)?.phone || (isSyntheticEmail ? user?.email?.split("@")[0] : "");
  const formattedPhone = rawPhone && rawPhone.length >= 10 ? `+91 ${rawPhone.slice(-10)}` : rawPhone;

  const userDisplayName =
    user?.user_metadata?.full_name ||
    formattedPhone ||
    (user?.email && !isSyntheticEmail ? user.email.split("@")[0] : "User");

  const userInitial = (
    user?.user_metadata?.full_name?.charAt(0) ||
    userDisplayName.replace(/^\+91\s*/, "").charAt(0) ||
    "U"
  ).toUpperCase();

  // Redirect to login if user is not authenticated
  useEffect(() => {
    if (!loading && !user) {
      navigate("/auth?mode=login", { replace: true });
    }
  }, [user, loading, navigate]);

  // Populate user data (fetch location from DB since user_metadata may be stale)
  useEffect(() => {
    if (!user) return;
    setName(user.user_metadata?.full_name || "");
    setEmail(user.email && !isSyntheticEmail ? user.email : "");
    setPhone(rawPhone);
    // Set from metadata immediately as a fallback
    setLocation(user.user_metadata?.location || user.user_metadata?.city || "");

    // Then fetch the real location from the database
    const fetchLocation = async () => {
      // 1. Check local storage contractor profile first for immediate responsiveness
      try {
        const localKey = `screww_contractor_profile_${user.id}`;
        const localRaw = localStorage.getItem(localKey) || localStorage.getItem("screww_contractor_profile");
        if (localRaw) {
          const parsed = JSON.parse(localRaw);
          const localArea = Array.isArray(parsed.areas_served) ? parsed.areas_served[0] : (parsed.city || parsed.location);
          if (localArea) {
            setLocation(localArea);
            return;
          }
        }
      } catch { /* ignore */ }

      // 2. Try contractor_profiles.areas_served from Supabase
      try {
        const { data: cpRec } = await supabase
          .from("contractor_profiles")
          .select("areas_served, city")
          .eq("user_id", user.id)
          .maybeSingle();

        if (cpRec) {
          const cpArea = (Array.isArray(cpRec.areas_served) && cpRec.areas_served[0]) || cpRec.city;
          if (cpArea) {
            setLocation(cpArea);
            return;
          }
        }
      } catch { /* ignore */ }

      // 3. Fallback: profiles.location
      try {
        const { data: profileRec } = await supabase
          .from("profiles")
          .select("location")
          .eq("id", user.id)
          .maybeSingle();

        if (profileRec?.location) {
          setLocation(profileRec.location);
          return;
        }
      } catch { /* ignore */ }

      // 4. Final fallback: user_metadata
      const metaLoc = user.user_metadata?.location || user.user_metadata?.city || "";
      if (metaLoc) {
        setLocation(metaLoc);
      }
    };
    fetchLocation();
  }, [user?.id]);

  // Load support tickets for history sub-page
  useEffect(() => {
    try {
      const saved = localStorage.getItem("screww_support_tickets");
      if (saved) {
        const all: SupportTicketItem[] = JSON.parse(saved);
        const userTickets = all.filter((t) =>
          user?.id ? t.user_id === user.id : t.user_email === user?.email
        );
        setMyTickets(userTickets);
      }
    } catch { /* ignore */ }
  }, [user]);

  const handleSavePersonalInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Please enter your name");
      return;
    }

    setIsSavingProfile(true);
    try {
      const cleanName = name.trim();
      const cleanLocation = location.trim();

      await supabase.auth.updateUser({
        data: {
          full_name: cleanName,
          location: cleanLocation,
          city: cleanLocation,
        },
      });

      if (user?.id) {
        const { error: profileError } = await supabase
          .from("profiles")
          .update({
            full_name: cleanName,
            location: cleanLocation,
          })
          .eq("id", user.id);
        if (profileError) throw profileError;
        // A contractor's business name is edited in the business profile form, never from here.
      }
      if (user) setAuthenticatedUser({ id: user.id, user_metadata: { full_name: cleanName, location: cleanLocation } }, role);

      toast.success("Profile updated successfully!");
      setSearchParams({});
    } catch (err: any) {
      toast.error(err.message || "Failed to save profile");
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSendSupportTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportSubject.trim()) {
      toast.error("Please enter a subject.");
      return;
    }
    if (!supportMessage.trim()) {
      toast.error("Please describe your issue.");
      return;
    }

    setIsSubmittingSupport(true);
    try {
      const newTicket: SupportTicketItem = {
        id: "TICK-" + Math.floor(100000 + Math.random() * 900000),
        user_id: user?.id,
        user_name: name || userDisplayName,
        user_email: email || user?.email || "",
        user_phone: phone || rawPhone || "",
        category: supportCategory,
        subject: supportSubject.trim(),
        message: supportMessage.trim(),
        status: "open",
        created_at: getNowIST(),
      };

      const existingRaw = localStorage.getItem("screww_support_tickets");
      const existing: SupportTicketItem[] = existingRaw ? JSON.parse(existingRaw) : [];
      const updated = [newTicket, ...existing];
      localStorage.setItem("screww_support_tickets", JSON.stringify(updated));

      // Also try to insert in Supabase support_tickets if table exists
      try {
        await supabase.from("support_tickets").insert({
          user_id: user?.id,
          user_name: newTicket.user_name,
          user_email: newTicket.user_email,
          user_phone: newTicket.user_phone,
          category: newTicket.category,
          subject: newTicket.subject,
          message: newTicket.message,
          status: "open",
        });
      } catch { /* ignore */ }

      setMyTickets((prev) => [newTicket, ...prev]);
      toast.success(`Support request submitted! Ref #${newTicket.id}`);
      setSupportSubject("");
      setSupportMessage("");
      setSearchParams({ section: "help-history" });
    } catch (err: any) {
      toast.error(err.message || "Failed to submit ticket.");
    } finally {
      setIsSubmittingSupport(false);
    }
  };

  const handleConfirmSignOut = async () => {
    setShowSignOutConfirm(false);
    await signOut();
    navigate("/");
  };

  if (loading) {
    return (
      <Layout>
        <div className="min-h-[60vh] flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-neutral-800" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="flex-1 flex flex-col bg-neutral-50/70 dark:bg-[#121212] py-4 sm:py-6 px-4 pb-2">
        <div className="max-w-xl mx-auto w-full flex-1 flex flex-col gap-3">

          {/* ======================================================== */}
          {/* SCREEN 1: MAIN PROFILE MENU PAGE                         */}
          {/* ======================================================== */}
          {!activeSection && (
            <div className="flex-1 flex flex-col justify-between gap-3 animate-in fade-in duration-200">
              {/* Header Title */}
              <div>
                <h1 className="text-2xl font-bold text-neutral-900 dark:text-white tracking-tight">
                  Profile
                </h1>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Manage your account, settings, and navigation
                </p>
              </div>

              {/* User Identity Card */}
              <div className="bg-white dark:bg-[#161618] rounded-2xl border border-neutral-200/80 dark:border-[#27272a] p-4 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex items-center gap-3.5">
                <span className="flex items-center justify-center h-12 w-12 rounded-full bg-neutral-900 text-white font-bold text-base shrink-0 select-none shadow-xs">
                  {userInitial}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-neutral-900 dark:text-white truncate">
                      {userDisplayName}
                    </h2>
                    {role === "contractor" && (
                      <span className="text-xs font-bold uppercase px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-800 border border-neutral-200 shrink-0">
                        Contractor
                      </span>
                    )}
                    {role === "admin" && (
                      <span className="text-xs font-bold uppercase px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                        Admin
                      </span>
                    )}
                  </div>
                  {user?.email && !isSyntheticEmail ? (
                    <p className="text-xs text-neutral-500 truncate pt-0.5">{user.email}</p>
                  ) : formattedPhone && userDisplayName !== formattedPhone ? (
                    <p className="text-xs text-neutral-500 truncate pt-0.5">{formattedPhone}</p>
                  ) : null}
                </div>
              </div>

              {/* Clean List of Titles / Other Pages */}
              <div className="bg-white dark:bg-[#161618] rounded-2xl border border-neutral-200/80 dark:border-[#27272a] shadow-[0_1px_3px_rgba(0,0,0,0.02)] overflow-hidden divide-y divide-neutral-100 dark:divide-[#242428] flex-1 flex flex-col justify-between">
                {/* Contractor Specific Titles */}
                {role === "contractor" && (
                  <>
                    <button
                      type="button"
                      onClick={() => navigate(`/contractor/${user?.id}`)}
                      className="w-full flex-1 min-h-[52px] sm:min-h-[58px] p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-neutral-50/80 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0">
                          <Eye className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-neutral-900 group-hover:text-black truncate">
                            View Public Profile
                          </p>
                          <p className="text-xs text-neutral-500 truncate pt-0.5">
                            See how clients view your portfolio & business
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsEditContractorOpen(true)}
                      className="w-full flex-1 min-h-[52px] sm:min-h-[58px] p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-neutral-50/80 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0">
                          <User className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-neutral-900 group-hover:text-black truncate">
                            Edit Contractor Profile
                          </p>
                          <p className="text-xs text-neutral-500 truncate pt-0.5">
                            Update trade category, experience & portfolio photos
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                    </button>
                  </>
                )}

                {/* Homeowner Specific Titles */}
                {!isContractorUser && role !== "admin" && (
                  <>
                    <button
                      type="button"
                      onClick={() => navigate("/homeowner-dashboard")}
                      className="w-full flex-1 min-h-[52px] sm:min-h-[58px] p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-neutral-50/80 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0">
                          <Briefcase className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-neutral-900 group-hover:text-black truncate">
                            My Projects
                          </p>
                          <p className="text-xs text-neutral-500 truncate pt-0.5">
                            View posted project requests and received quotes
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate("/saved-contractors")}
                      className="w-full flex-1 min-h-[52px] sm:min-h-[58px] p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-neutral-50/80 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0">
                          <Bookmark className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-neutral-900 group-hover:text-black truncate">
                            Saved Contractors
                          </p>
                          <p className="text-xs text-neutral-500 truncate pt-0.5">
                            Saved and bookmarked contractor profiles
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                    </button>

                    {/* Saved Feed Posts - Section below Saved Contractors */}
                    <button
                      type="button"
                      onClick={() => setSearchParams({ section: "saved-posts" })}
                      className="w-full flex-1 min-h-[52px] sm:min-h-[58px] p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-neutral-50/80 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0">
                          <BookmarkCheck className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-neutral-900 group-hover:text-black truncate">
                            Saved Posts
                          </p>
                          <p className="text-xs text-neutral-500 truncate pt-0.5">
                            Bookmarked contractor posts and project showcases
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                    </button>
                  </>
                )}

                {/* Admin Specific Title */}
                {role === "admin" && (
                  <button
                    type="button"
                    onClick={() => navigate("/admin")}
                    className="w-full flex-1 min-h-[52px] sm:min-h-[58px] p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-neutral-50/80 transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0">
                        <ShieldCheck className="h-4.5 w-4.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-neutral-900 group-hover:text-black truncate">
                          Admin Dashboard
                        </p>
                        <p className="text-xs text-neutral-500 truncate pt-0.5">
                          Platform verification, users & administration
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                  </button>
                )}

                {/* Edit Personal Info Sub-page */}
                <button
                  type="button"
                  onClick={() => setSearchParams({ section: "edit-info" })}
                  className="w-full flex-1 min-h-[52px] sm:min-h-[58px] p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-neutral-50/80 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0">
                      <User className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-neutral-900 group-hover:text-black truncate">
                        Personal Information
                      </p>
                      <p className="text-xs text-neutral-500 truncate pt-0.5">
                        Name, phone number, and location
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                </button>

                {/* Settings & Preferences */}
                <button
                  type="button"
                  onClick={() => navigate("/settings")}
                  className="w-full flex-1 min-h-[52px] sm:min-h-[58px] p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-neutral-50/80 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0">
                      <SettingsIcon className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-neutral-900 group-hover:text-black truncate">
                        Settings
                      </p>
                      <p className="text-xs text-neutral-500 truncate pt-0.5">
                        Account details & preferences
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                </button>

                {/* Contact Support Sub-page */}
                <button
                  type="button"
                  onClick={() => setSearchParams({ section: "support" })}
                  className="w-full flex-1 min-h-[52px] sm:min-h-[58px] p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-neutral-50/80 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0">
                      <Headphones className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-neutral-900 group-hover:text-black truncate">
                        Contact Support
                      </p>
                      <p className="text-xs text-neutral-500 truncate pt-0.5">
                        Send a message directly to the SCREWW support team
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                </button>

                {/* Help & History Sub-page */}
                <button
                  type="button"
                  onClick={() => setSearchParams({ section: "help-history" })}
                  className="w-full flex-1 min-h-[52px] sm:min-h-[58px] p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-neutral-50/80 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0">
                      <Clock className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-neutral-900 group-hover:text-black truncate">
                        Help & Support History
                      </p>
                      <p className="text-xs text-neutral-500 truncate pt-0.5">
                        View past inquiries and replies
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                </button>

                {/* Terms & Conditions */}
                <button
                  type="button"
                  onClick={() => navigate("/terms")}
                  className="w-full flex-1 min-h-[52px] sm:min-h-[58px] p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-neutral-50/80 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0">
                      <FileText className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-neutral-900 group-hover:text-black truncate">
                        Terms & Conditions
                      </p>
                      <p className="text-xs text-neutral-500 truncate pt-0.5">
                        Privacy policy, user agreement & guidelines
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                </button>

                {/* How SCREWW Works */}
                <button
                  type="button"
                  onClick={() => navigate("/how-it-works")}
                  className="w-full flex-1 min-h-[52px] sm:min-h-[58px] p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-neutral-50/80 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0">
                      <BookOpen className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-neutral-900 group-hover:text-black truncate">
                        How SCREWW Works
                      </p>
                      <p className="text-xs text-neutral-500 truncate pt-0.5">
                        Platform guide, verified quotes & project workflows
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                </button>

                {/* About SCREWW & Ecosystem */}
                <button
                  type="button"
                  onClick={() => navigate("/about")}
                  className="w-full flex-1 min-h-[52px] sm:min-h-[58px] p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-neutral-50/80 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-neutral-100 text-neutral-700 flex items-center justify-center shrink-0">
                      <Building2 className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-neutral-900 group-hover:text-black truncate">
                        About SCREWW & Ecosystem
                      </p>
                      <p className="text-xs text-neutral-500 truncate pt-0.5">
                        Our mission, leadership & verified construction network
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                </button>
              </div>

              {/* Sign Out Card */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowSignOutConfirm(true)}
                  className="w-full p-4 rounded-2xl bg-white dark:bg-[#161618] border border-red-200/80 dark:border-red-950/60 hover:bg-red-50/40 dark:hover:bg-red-950/20 text-red-600 dark:text-red-400 transition-colors flex items-center justify-center gap-2 font-bold text-sm shadow-[0_1px_3px_rgba(0,0,0,0.02)] cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* SCREEN 2: SUB-PAGE - PERSONAL INFORMATION                 */}
          {/* ======================================================== */}
          {activeSection === "edit-info" && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="pb-1">
                <h2 className="text-xl font-bold text-neutral-900 tracking-tight">
                  Personal Information
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Your registered contact details and account information
                </p>
              </div>

              <form onSubmit={handleSavePersonalInfo} className="space-y-4">
              <div className="bg-white rounded-2xl border border-neutral-200/80 divide-y divide-neutral-100 overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
                {/* Full Name */}
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-8 h-8 rounded-lg bg-neutral-100 text-neutral-600 flex items-center justify-center shrink-0">
                      <User className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <Label htmlFor="profile-full-name" className="text-[11px] font-medium text-neutral-500">Full Name</Label>
                      {isContractorUser ? (
                        <p className="text-sm font-bold text-neutral-900 truncate">
                          {name || userDisplayName || "—"}
                        </p>
                      ) : (
                        <Input
                          id="profile-full-name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          maxLength={80}
                          autoComplete="name"
                          placeholder="Your full name"
                          className="mt-1 h-10 rounded-xl border-neutral-200 text-sm font-semibold sm:max-w-sm"
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Mobile Phone */}
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-neutral-100 text-neutral-600 flex items-center justify-center shrink-0">
                      <Phone className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-neutral-500">Mobile Phone</p>
                      <p className="text-sm font-bold text-neutral-900">
                        {formattedPhone || rawPhone || "—"}
                      </p>
                    </div>
                  </div>

                </div>

                {/* Email Address */}
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-neutral-100 text-neutral-600 flex items-center justify-center shrink-0">
                      <Mail className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-neutral-500">Email Address</p>
                      <p className="text-sm font-bold text-neutral-900 truncate">
                        {user?.email && !isSyntheticEmail ? user.email : (email || "Not registered")}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Location */}
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-8 h-8 rounded-lg bg-neutral-100 text-neutral-600 flex items-center justify-center shrink-0">
                      <MapPin className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium text-neutral-500">City / Location</p>
                      {isContractorUser ? (
                        <p className="text-sm font-bold text-neutral-900">
                          {location || "Not specified"}
                        </p>
                      ) : (
                        <div className="mt-1 sm:max-w-sm">
                          <CityAutocomplete
                            value={location}
                            onChange={setLocation}
                            placeholder="Select your city"
                            inputClassName="h-10 rounded-xl border-neutral-200 text-sm font-semibold"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Account Type */}
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-neutral-100 text-neutral-600 flex items-center justify-center shrink-0">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-neutral-500">Account Type</p>
                      <p className="text-sm font-bold text-neutral-900 capitalize">
                        {role === "contractor" ? "Contractor / Professional" : role === "admin" ? "Platform Administrator" : "Homeowner"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {isContractorUser ? (
                <Button
                  type="button"
                  onClick={() => setIsEditContractorOpen(true)}
                  className="h-11 w-full rounded-xl bg-black text-white hover:bg-neutral-800 text-sm font-bold sm:w-auto sm:px-6"
                >
                  Edit business profile
                </Button>
              ) : (
                <Button
                  type="submit"
                  disabled={isSavingProfile}
                  className="h-11 w-full rounded-xl bg-black text-white hover:bg-neutral-800 text-sm font-bold sm:w-auto sm:px-6"
                >
                  {isSavingProfile ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                  Save changes
                </Button>
              )}
              </form>
            </div>
          )}

          {/* ======================================================== */}
          {/* SCREEN 3: SUB-PAGE - CONTACT SUPPORT                      */}
          {/* ======================================================== */}
          {activeSection === "support" && (
            <div className="space-y-4 animate-in fade-in duration-150">
              

              <div className="pb-1">
                <h2 className="text-xl font-bold text-neutral-900 tracking-tight">
                  Contact Support
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Our team typically replies within 2–4 hours
                </p>
              </div>

              <form onSubmit={handleSendSupportTicket} className="bg-white rounded-2xl border border-neutral-200/80 p-5 space-y-4 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-neutral-700">Category</Label>
                  <Select value={supportCategory} onValueChange={setSupportCategory}>
                    <SelectTrigger className="h-10 rounded-xl border-neutral-200 text-sm">
                      <SelectValue placeholder="Select topic" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="General Inquiry">General Inquiry</SelectItem>
                      <SelectItem value="Account & Login">Account & Login</SelectItem>
                      <SelectItem value="Contractor Profile">Contractor Profile</SelectItem>
                      <SelectItem value="Project & RFQ">Project & RFQ</SelectItem>
                      <SelectItem value="Billing & Pricing">Billing & Pricing</SelectItem>
                      <SelectItem value="Bug Report">Bug Report</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="supSubject" className="text-xs font-bold text-neutral-700">
                    Subject <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="supSubject"
                    value={supportSubject}
                    onChange={(e) => setSupportSubject(e.target.value)}
                    placeholder="Brief description of the issue"
                    className="h-10 text-sm rounded-xl border-neutral-200"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="supMsg" className="text-xs font-bold text-neutral-700">
                    Message <span className="text-red-500">*</span>
                  </Label>
                  <Textarea
                    id="supMsg"
                    value={supportMessage}
                    onChange={(e) => setSupportMessage(e.target.value)}
                    placeholder="Describe how we can assist you in detail..."
                    rows={4}
                    className="text-sm rounded-xl border-neutral-200 resize-none"
                    required
                  />
                </div>

                <div className="pt-2">
                  <Button
                    type="submit"
                    disabled={isSubmittingSupport}
                    className="w-full bg-neutral-900 text-white hover:bg-black font-bold h-10 rounded-xl cursor-pointer"
                  >
                    {isSubmittingSupport ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Sending...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4 mr-2" /> Send Message
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* ======================================================== */}
          {/* SCREEN 4: SUB-PAGE - HELP & HISTORY                       */}
          {/* ======================================================== */}
          {activeSection === "help-history" && (
            <div className="space-y-4 animate-in fade-in duration-150">
              

              <div className="flex items-center justify-between pb-1">
                <div>
                  <h2 className="text-xl font-bold text-neutral-900 tracking-tight">
                    Support History
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Your past inquiries and replies
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => setSearchParams({ section: "support" })}
                  className="bg-neutral-900 text-white hover:bg-black font-semibold text-xs h-8 px-3 rounded-lg"
                >
                  New Ticket
                </Button>
              </div>

              {myTickets.length === 0 ? (
                <div className="bg-white rounded-2xl border border-neutral-200/80 p-8 text-center space-y-3">
                  <div className="w-10 h-10 rounded-full bg-neutral-100 flex items-center justify-center mx-auto text-neutral-400">
                    <Clock className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-semibold text-neutral-900">No Inquiries Found</p>
                  <p className="text-xs text-neutral-500 max-w-xs mx-auto">
                    You haven't submitted any support requests yet.
                  </p>
                  <Button
                    size="sm"
                    onClick={() => setSearchParams({ section: "support" })}
                    className="bg-neutral-900 text-white hover:bg-black font-semibold text-xs h-9 px-4 rounded-xl mt-2"
                  >
                    Contact Support
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {myTickets.map((ticket) => (
                    <div
                      key={ticket.id}
                      className="bg-white rounded-2xl border border-neutral-200/80 p-4 space-y-2 shadow-[0_1px_3px_rgba(0,0,0,0.02)]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700">
                          {ticket.category}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                            ticket.status === "resolved"
                              ? "bg-emerald-100 text-emerald-800"
                              : ticket.status === "in_progress"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {ticket.status.replace("_", " ")}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-neutral-900">{ticket.subject}</h3>
                      <p className="text-xs text-neutral-600 whitespace-pre-wrap">{ticket.message}</p>
                      {ticket.admin_reply && (
                        <div className="mt-2 p-3 bg-neutral-50 rounded-xl border border-neutral-200/60">
                          <p className="text-[11px] font-bold text-neutral-900">Reply from SCREWW Support:</p>
                          <p className="text-xs text-neutral-700 mt-0.5">{ticket.admin_reply}</p>
                        </div>
                      )}
                      <p className="text-[10px] text-neutral-400 pt-1">
                        Submitted on {new Date(ticket.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ======================================================== */}
          {/* SCREEN 5: SUB-PAGE - SAVED POSTS                         */}
          {/* ======================================================== */}
          {activeSection === "saved-posts" && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="pb-1">
                <h2 className="text-xl font-bold text-neutral-900 tracking-tight">
                  Saved Posts
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Feed posts and project showcases you have bookmarked
                </p>
              </div>

              {savedPosts.length === 0 ? (
                <div className="bg-white rounded-2xl border border-neutral-200/80 p-8 text-center space-y-3 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
                  <div className="w-12 h-12 rounded-full bg-neutral-100 flex items-center justify-center mx-auto text-neutral-400">
                    <BookmarkCheck className="h-6 w-6 text-neutral-400" />
                  </div>
                  <h3 className="text-sm font-bold text-neutral-900">No Saved Posts Yet</h3>
                  <p className="text-xs text-neutral-500 max-w-xs mx-auto leading-relaxed">
                    When you find inspiring work or updates in the Feed, click the Save icon beside Share to bookmark them here.
                  </p>
                  <Button
                    size="sm"
                    onClick={() => navigate("/feed")}
                    className="bg-neutral-900 text-white hover:bg-black font-semibold text-xs h-9 px-4 rounded-xl mt-2 cursor-pointer shadow-xs"
                  >
                    <span>Browse Feed</span>
                    <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                  </Button>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {savedPosts.map((savedPost) => {
                    const firstMedia = savedPost.media && savedPost.media.length > 0 ? savedPost.media[0] : null;
                    return (
                      <div
                        key={savedPost.id}
                        className="bg-white rounded-2xl border border-neutral-200/80 p-4 shadow-[0_1px_3px_rgba(0,0,0,0.02)] hover:shadow-md transition-shadow flex flex-col gap-3 group"
                      >
                        {/* Contractor Header */}
                        <div className="flex items-center justify-between gap-2.5">
                          <Link
                            to={`/contractor/${savedPost.contractorId}`}
                            className="flex items-center gap-2.5 min-w-0 flex-1 group/author"
                          >
                            {savedPost.contractorAvatar ? (
                              <img
                                src={savedPost.contractorAvatar}
                                alt={savedPost.contractorName}
                                className="h-9 w-9 rounded-full object-cover border border-gray-200 shrink-0"
                                onError={(e) => {
                                  (e.currentTarget as HTMLElement).style.display = "none";
                                }}
                              />
                            ) : (
                              <div className="h-9 w-9 rounded-full bg-[#242424] text-white flex items-center justify-center font-bold text-xs shrink-0">
                                {(savedPost.contractorName || "C").charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-xs text-gray-900 group-hover/author:text-primary transition-colors truncate">
                                  {savedPost.contractorName}
                                </span>
                                {savedPost.isVerified && (
                                  <CheckCircle className="h-3.5 w-3.5 fill-black text-white shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-gray-500 truncate">
                                <span>{savedPost.trade || "Contractor"}</span>
                                {savedPost.location ? ` · ${savedPost.location}` : ""}
                              </p>
                            </div>
                          </Link>

                          {/* Remove button */}
                          <button
                            type="button"
                            onClick={() => {
                              removeSavedPost(savedPost.id, user?.id);
                              toast.info("Removed from saved posts");
                            }}
                            className="p-1.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            title="Remove from saved"
                            aria-label="Remove saved post"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        {/* Media Preview Thumbnail if any */}
                        {firstMedia && (
                          <div
                            onClick={() => navigate(`/feed?post=${encodeURIComponent(savedPost.id)}`)}
                            className="w-full h-44 sm:h-52 bg-neutral-950 rounded-xl overflow-hidden cursor-pointer relative group/media flex items-center justify-center"
                          >
                            {firstMedia.type === "video" ? (
                              <video
                                src={firstMedia.url}
                                className="w-full h-full object-cover"
                                preload="metadata"
                              />
                            ) : (
                              <img
                                src={firstMedia.url}
                                alt="Post media"
                                className="w-full h-full object-cover transition-transform duration-300 group-hover/media:scale-105"
                                loading="lazy"
                              />
                            )}
                            {savedPost.media && savedPost.media.length > 1 && (
                              <span className="absolute top-2 right-2 bg-black/70 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                                1/{savedPost.media.length}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Post Text Content */}
                        {savedPost.content && (
                          <p className="text-xs text-gray-800 line-clamp-3 leading-relaxed break-words">
                            {savedPost.content}
                          </p>
                        )}

                        {/* Footer info & View in Feed action */}
                        <div className="pt-1 flex items-center justify-between text-xs border-t border-neutral-100">
                          <span className="text-[10px] text-gray-400 font-medium">
                            Saved {formatRealtimeTimeAgo(savedPost.savedAt)}
                          </span>
                          <button
                            type="button"
                            onClick={() => navigate(`/feed?post=${encodeURIComponent(savedPost.id)}`)}
                            className="inline-flex items-center gap-1 font-bold text-xs text-neutral-900 hover:text-black cursor-pointer group/link"
                          >
                            <span>View in Feed</span>
                            <ArrowRight className="h-3 w-3 group-hover/link:translate-x-0.5 transition-transform" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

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

      {/* Contractor Edit Profile Modal */}
      {isContractorUser && (
        <ContractorEditProfileModal
          isOpen={isEditContractorOpen}
          onClose={() => setIsEditContractorOpen(false)}
        />
      )}
    </Layout>
  );
};

export default ProfilePage;
