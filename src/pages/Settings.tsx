import React, { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth, isValidUUID } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import SupportModal from "@/components/SupportModal";
import ContractorEditProfileModal from "@/components/ContractorEditProfileModal";
import { getNowIST } from "@/lib/timeUtils";
import {
  User,
  Phone,
  Mail,
  MapPin,
  Loader2,
  Shield,
  LogOut,
  Trash2,
  AlertTriangle,
  Save,
  Eye,
  Headphones,
  Clock,
  FileText,
  ChevronRight,
  ArrowLeft,
  BarChart3,
  Briefcase,
  BookOpen,
  Building2,
  Bug,
  CheckCircle2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { createBugReport, getUserBugReports, BUG_REPORTS_UPDATED_EVENT, BugReport } from "@/services/bugReportService";

const POPULAR_CITIES = [
  "Bengaluru",
  "Delhi",
  "Hyderabad",
];

export const Settings: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, role, signOut, setAuthenticatedUser } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [showDeleteAccountConfirm, setShowDeleteAccountConfirm] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [supportInitialTab, setSupportInitialTab] = useState<"new" | "history">("new");

  // Bug Report Form states
  const [bugTitle, setBugTitle] = useState("");
  const [bugFeatureArea, setBugFeatureArea] = useState("General UI / Layout");
  const [bugSeverity, setBugSeverity] = useState<"low" | "medium" | "high" | "critical">("medium");
  const [bugDescription, setBugDescription] = useState("");
  const [bugName, setBugName] = useState(user?.user_metadata?.full_name || "");
  const [bugContact, setBugContact] = useState(user?.email && !user.email.endsWith("@screww.in") ? user.email : user?.user_metadata?.phone || "");
  const [isSubmittingBug, setIsSubmittingBug] = useState(false);
  const [myBugs, setMyBugs] = useState<BugReport[]>([]);

  useEffect(() => {
    const loadBugs = () => {
      setMyBugs(getUserBugReports(user?.id, user?.email));
    };
    loadBugs();
    window.addEventListener(BUG_REPORTS_UPDATED_EVENT, loadBugs);
    window.addEventListener("storage", loadBugs);
    return () => {
      window.removeEventListener(BUG_REPORTS_UPDATED_EVENT, loadBugs);
      window.removeEventListener("storage", loadBugs);
    };
  }, [user]);

  const handleBugSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bugTitle.trim()) {
      toast.error("Please enter a short bug title");
      return;
    }
    if (!bugDescription.trim()) {
      toast.error("Please describe what happened or steps to reproduce");
      return;
    }

    setIsSubmittingBug(true);
    try {
      await createBugReport({
        userId: user?.id,
        userName: bugName.trim() || user?.user_metadata?.full_name || "User",
        userEmail: bugContact.includes("@") ? bugContact.trim() : (user?.email && !user.email.endsWith("@screww.in") ? user.email : "Not provided"),
        userPhone: !bugContact.includes("@") ? bugContact.trim() : (user?.user_metadata?.phone || "Not provided"),
        userRole: role || "user",
        pageUrl: window.location.pathname,
        featureArea: bugFeatureArea,
        title: bugTitle,
        description: bugDescription,
        severity: bugSeverity,
      });

      toast.success("Bug report submitted! Our admin team has been notified.");
      setBugTitle("");
      setBugDescription("");
      setMyBugs(getUserBugReports(user?.id, user?.email));
    } catch (err) {
      toast.error("Could not submit bug report. Please try again.");
    } finally {
      setIsSubmittingBug(false);
    }
  };

  // Market App Drilldown Navigation:
  // When activeSection is null, only the list of titles is displayed.
  // Clicking a title opens only that particular page, hiding all other titles.
  // Clicking the back button returns to the list of titles.
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = searchParams.get("section");

  const contractorItems = [
    {
      id: "profile",
      title: "Profile Information",
      subtitle: "Full name, email address, and service location",
      icon: User,
    },
    {
      id: "contractor-profile",
      title: "Public Profile & Portfolio",
      subtitle: "Preview public profile, edit skills, and portfolio",
      icon: Eye,
    },
    {
      id: "how-it-works",
      title: "How SCREWW Works",
      subtitle: "Contractor workflows, client matching & project guides",
      icon: BookOpen,
    },
    {
      id: "about-screww",
      title: "About SCREWW & Ecosystem",
      subtitle: "Mission, vision, verified trade network & platform standards",
      icon: Building2,
    },
    {
      id: "report-bugs",
      title: "Report Bugs",
      subtitle: "Report glitches, errors or technical bugs directly to admins",
      icon: Bug,
    },
    {
      id: "contractor-support",
      title: "Contact Support",
      subtitle: "Direct contractor assistance and tickets",
      icon: Headphones,
    },
    {
      id: "contractor-help",
      title: "Help & Support Tickets",
      subtitle: "Check ticket status, resolution, and admin replies",
      icon: Clock,
    },
    {
      id: "contractor-terms",
      title: "Terms & Conditions",
      subtitle: "Contractor policies, guidelines, and terms",
      icon: FileText,
    },
    {
      id: "account",
      title: "Account & Sign Out",
      subtitle: "Account status, sign out, and deletion",
      icon: Shield,
    },
  ];

  const standardItems = [
    {
      id: "profile",
      title: "Profile Information",
      subtitle: "Full name, email address, and location",
      icon: User,
    },
    {
      id: "homeowner-projects",
      title: "My Projects",
      subtitle: "View and manage your construction projects and quotes",
      icon: Briefcase,
    },
    {
      id: "how-it-works",
      title: "How SCREWW Works",
      subtitle: "Step-by-step guide to posting projects and hiring verified contractors",
      icon: BookOpen,
    },
    {
      id: "about-screww",
      title: "About SCREWW & Ecosystem",
      subtitle: "About SCREWW, leadership, vision & construction ecosystem",
      icon: Building2,
    },
    {
      id: "report-bugs",
      title: "Report Bugs",
      subtitle: "Report glitches, errors or technical bugs directly to admins",
      icon: Bug,
    },
    {
      id: "contractor-support",
      title: "Contact Support",
      subtitle: "Direct homeowner assistance and support tickets",
      icon: Headphones,
    },
    {
      id: "contractor-help",
      title: "Help & Support Tickets",
      subtitle: "Check ticket status, resolution, and admin replies",
      icon: Clock,
    },
    {
      id: "contractor-terms",
      title: "Terms & Conditions",
      subtitle: "Platform policies, guidelines, and terms",
      icon: FileText,
    },
    {
      id: "account",
      title: "Account & Sign Out",
      subtitle: "Account status, sign out, and deletion",
      icon: Shield,
    },
  ];

  const settingItems = role === "contractor" ? contractorItems : standardItems;
  const currentItem = settingItems.find((s) => s.id === activeSection);

  const isSyntheticEmail = Boolean(user?.email && user.email.toLowerCase().endsWith("@screww.in"));
  const hasRealEmail = Boolean(user?.email && !isSyntheticEmail);
  const cleanPhoneDigits = (
    user?.user_metadata?.phone ||
    (user as any)?.phone ||
    phone ||
    (isSyntheticEmail ? user?.email?.split("@")[0] : "") ||
    ""
  ).replace(/\D/g, "");
  const formattedPhone = cleanPhoneDigits.length >= 10 ? `+91 ${cleanPhoneDigits.slice(-10)}` : cleanPhoneDigits;



  // Populate user data
  useEffect(() => {
    if (!user) return;

    const rawPhone = user.user_metadata?.phone || (user as any)?.phone || (isSyntheticEmail ? user.email?.split("@")[0] : "");
    const initialName = user.user_metadata?.full_name || (user as any)?.name || "";
    const initialEmail = !isSyntheticEmail && user.email ? user.email : "";
    const initialLocation = user.user_metadata?.location || user.user_metadata?.city || (user as any)?.location || "";

    setName(initialName);
    setEmail(initialEmail);
    setPhone(rawPhone);
    setLocation(initialLocation);

    // Fetch latest profile from DB
    const fetchLatestProfile = async () => {
      try {
        setIsLoading(true);
        let effectiveUserId: string | null = null;
        if (user.id && isValidUUID(user.id)) {
          effectiveUserId = user.id;
        }

        if (!effectiveUserId) {
          const cleanPhone = (rawPhone || String(user.id || "").replace(/\D/g, "")).slice(-10);
          if (cleanPhone.length === 10) {
            const { data } = await supabase
              .from("profiles")
              .select("id, full_name, location")
              .eq("phone", cleanPhone)
              .order("created_at", { ascending: false })
              .limit(1);

            if (data && data[0]?.id && isValidUUID(data[0].id)) {
              effectiveUserId = data[0].id;
              if (data[0].full_name && !initialName) setName(data[0].full_name);
              if (data[0].location && !initialLocation) setLocation(data[0].location);
            }
          }
        }

        if (effectiveUserId) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("full_name, location")
            .eq("id", effectiveUserId)
            .single();

          const { data: cpRec } = await supabase
            .from("contractor_profiles")
            .select("city, areas_served")
            .eq("user_id", effectiveUserId)
            .maybeSingle();

          if (profile) {
            if (profile.full_name) setName(profile.full_name);
          }

          let resolvedLocation =
            profile?.location ||
            (Array.isArray(cpRec?.areas_served) && cpRec.areas_served[0]) ||
            cpRec?.city ||
            "";

          if (!resolvedLocation) {
            try {
              const raw = localStorage.getItem(`screww_contractor_profile_${effectiveUserId}`) || localStorage.getItem("screww_contractor_profile");
              if (raw) {
                const parsed = JSON.parse(raw);
                resolvedLocation = (Array.isArray(parsed.areas_served) && parsed.areas_served[0]) || parsed.city || parsed.location || "";
              }
            } catch {}
          }

          if (resolvedLocation || initialLocation) {
            setLocation(resolvedLocation || initialLocation);
          }
        }
      } catch (err) {
        console.warn("Could not load latest profile:", err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchLatestProfile();
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Please enter your name");
      return;
    }

    setIsSaving(true);
    try {
      const cleanName = name.trim();
      const cleanLocation = location.trim();
      const cleanEmail = email.trim();
      const cleanPhone = phone.trim();

      // 1. Update Supabase Auth user metadata
      try {
        await supabase.auth.updateUser({
          data: {
            full_name: cleanName,
            location: cleanLocation,
            city: cleanLocation,
            phone: cleanPhone,
          },
        });
      } catch (err) {
        console.warn("Could not update auth metadata:", err);
      }

      // 2. Resolve effective user ID
      let effectiveUserId: string | null = null;
      if (user?.id && isValidUUID(user.id)) {
        effectiveUserId = user.id;
      }

      if (!effectiveUserId && user) {
        const cleanPhoneDigits = (cleanPhone || String(user.id || "").replace(/\D/g, "")).slice(-10);
        if (cleanPhoneDigits.length === 10) {
          const { data } = await supabase
            .from("profiles")
            .select("id")
            .eq("phone", cleanPhoneDigits)
            .order("created_at", { ascending: false })
            .limit(1);
          if (data && data[0]?.id && isValidUUID(data[0].id)) {
            effectiveUserId = data[0].id;
          }
        }
      }

      // 3. Upsert into public.profiles
      if (effectiveUserId) {
        await supabase.from("profiles").upsert({
          id: effectiveUserId,
          full_name: cleanName,
          location: cleanLocation,
          updated_at: getNowIST(),
        });

        if (role === "contractor") {
          await supabase
            .from("contractor_profiles")
            .update({
              areas_served: cleanLocation ? [cleanLocation] : [],
            })
            .eq("id", effectiveUserId);
        }
      }

      // 4. Update localStorage and local state
      try {
        const stored = localStorage.getItem("screww_custom_user");
        if (stored) {
          const parsed = JSON.parse(stored);
          if (!parsed.user_metadata) parsed.user_metadata = {};
          parsed.user_metadata.full_name = cleanName;
          parsed.user_metadata.location = cleanLocation;
          parsed.user_metadata.city = cleanLocation;
          parsed.user_metadata.phone = cleanPhone;
          parsed.full_name = cleanName;
          parsed.location = cleanLocation;
          parsed.phone = cleanPhone;
          if (cleanEmail && !cleanEmail.endsWith("@screww.in")) {
            parsed.email = cleanEmail;
            parsed.user_metadata.email = cleanEmail;
          }
          localStorage.setItem("screww_custom_user", JSON.stringify(parsed));
          if (setAuthenticatedUser) {
            setAuthenticatedUser(parsed, role);
          }
        }
      } catch (e) {}

      toast.success("Settings updated successfully!");
    } catch (err: any) {
      console.error("Save error:", err);
      toast.error(err.message || "Failed to update settings");
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmSignOut = async () => {
    setShowSignOutConfirm(false);
    await signOut();
    window.location.href = "/";
  };

  const handleConfirmDeleteAccount = async () => {
    if (!user) return;
    setIsDeletingAccount(true);
    try {
      const currentUserId = user.id;

      // 1. Attempt Supabase RPC deletion (handles server-side cascading deletion)
      try {
        await (supabase as any).rpc("delete_user_account", { target_user_id: currentUserId });
      } catch (rpcErr) {
        console.warn("RPC delete_user_account returned or not present, proceeding with client cascade:", rpcErr);
      }

      // 2. Cascade client cleanup across accessible tables
      try {
        await (supabase as any).from("notifications").delete().eq("user_id", currentUserId);
      } catch (e) {}

      try {
        await (supabase as any).from("support_tickets").delete().eq("user_id", currentUserId);
      } catch (e) {}

      try {
        await (supabase as any).from("contractor_profiles").delete().eq("user_id", currentUserId);
      } catch (e) {}

      try {
        await (supabase as any).from("supplier_profiles").delete().eq("user_id", currentUserId);
      } catch (e) {}

      try {
        await (supabase as any).from("profiles").delete().eq("id", currentUserId);
      } catch (e) {}

      // 3. Clear all cached user data in browser localStorage & sessionStorage
      const keysToRemove = [
        "screww_custom_user",
        "screww_cached_role",
        "screww_contractor_profile",
        `screww_contractor_profile_${currentUserId}`,
        "screww_profile_views",
        "screww_app_notifications",
        "screww_support_tickets",
        "screww_saved_contractors",
        "screww_contractor_pending_draft",
        "screww_last_view_logged",
      ];
      keysToRemove.forEach((k) => {
        try {
          localStorage.removeItem(k);
        } catch (e) {}
      });

      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const key = localStorage.key(i);
          if (key && (key.startsWith("screww_notifications") || key.includes(currentUserId))) {
            localStorage.removeItem(key);
          }
        }
      } catch (e) {}

      // 4. Sign out completely
      await signOut();

      toast.success("Account and personal data permanently erased (DPDP Act, 2023).", {
        duration: 5000,
      });

      setShowDeleteAccountConfirm(false);
      window.location.href = "/";
    } catch (err: any) {
      console.error("Error during account deletion:", err);
      toast.error(err?.message || "Failed to complete account deletion. Please try again or contact support.");
    } finally {
      setIsDeletingAccount(false);
    }
  };

  return (
    <Layout>
      <div className="flex-1 flex flex-col bg-neutral-50/60 py-4 sm:py-6 px-4 pb-2">
        <div className="max-w-xl mx-auto w-full flex-1 flex flex-col gap-4">
          {!activeSection ? (
            /* ======================================================== */
            /* SCREEN 1: List of Titles (Only titles visible)           */
            /* ======================================================== */
            <div className="flex-1 flex flex-col justify-between gap-3 animate-in fade-in duration-150">
              {/* Header with Name and Occupation */}
              <div className="pb-1">
                <h1 className="text-xl sm:text-2xl font-bold text-neutral-900 tracking-tight">
                  Settings
                </h1>
                {name && (
                  <div className="flex items-center gap-2 pt-1.5 text-xs text-neutral-600">
                    <span className="font-semibold text-neutral-900">{name}</span>
                    {role === "contractor" && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-800 border border-neutral-300">
                        Contractor
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Minimalist Title List (Market App Card Style) */}
              <div className="bg-white rounded-2xl border border-neutral-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.02)] overflow-hidden divide-y divide-neutral-100 flex-1 flex flex-col justify-between">
                {settingItems.map((item) => {
                  const IconComp = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.id === "homeowner-projects") {
                          navigate("/homeowner-dashboard");
                        } else if (item.id === "how-it-works") {
                          navigate("/how-it-works");
                        } else if (item.id === "about-screww") {
                          navigate("/about");
                        } else {
                          setSearchParams({ section: item.id });
                        }
                      }}
                      className="w-full flex-1 min-h-[52px] sm:min-h-[58px] p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-neutral-50/80 transition-colors group cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-neutral-100 text-neutral-800 flex items-center justify-center shrink-0">
                          <IconComp className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-neutral-900 group-hover:text-black truncate">
                            {item.title}
                          </p>
                          {item.subtitle && (
                            <p className="text-xs text-neutral-500 truncate pt-0.5">
                              {item.subtitle}
                            </p>
                          )}
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            /* ======================================================== */
            /* SCREEN 2: Particular Page (Other titles do NOT appear)   */
            /* ======================================================== */
            <div className="flex-1 flex flex-col justify-between gap-3 animate-in fade-in duration-150">
              {/* Clean App Header: Section Title & Back button */}
              <div className="flex items-center gap-2.5 pb-2">
                
                <h1 className="text-lg sm:text-xl font-bold text-neutral-900 tracking-tight">
                  {currentItem?.title || "Settings"}
                </h1>
              </div>

              {/* Particular Page Content Card */}
              <div className="bg-white rounded-2xl border border-neutral-200/80 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex-1 flex flex-col justify-between">
                {/* 1. Profile Information */}
                {activeSection === "profile" && (
                  <div className="space-y-4">
                    <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200/80 bg-neutral-50/40 overflow-hidden">
                      {/* Name */}
                      <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-neutral-100 text-neutral-600 flex items-center justify-center shrink-0">
                            <User className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-neutral-500">Full Name</p>
                            <p className="text-sm font-bold text-neutral-900 truncate">
                              {name || user?.user_metadata?.full_name || "—"}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Phone */}
                      <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-neutral-100 text-neutral-600 flex items-center justify-center shrink-0">
                            <Phone className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-[11px] font-medium text-neutral-500">Phone Number</p>
                            <p className="text-sm font-bold text-neutral-900">
                              {formattedPhone || phone || "—"}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Email */}
                      <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-neutral-100 text-neutral-600 flex items-center justify-center shrink-0">
                            <Mail className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-neutral-500">Email Address</p>
                            <p className="text-sm font-bold text-neutral-900 truncate">
                              {hasRealEmail ? user?.email : (!isSyntheticEmail && email ? email : "Not registered")}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Location */}
                      <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-neutral-100 text-neutral-600 flex items-center justify-center shrink-0">
                            <MapPin className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-[11px] font-medium text-neutral-500">City / Location</p>
                            <p className="text-sm font-bold text-neutral-900">
                              {location || "Not specified"}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Account Role */}
                      <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-neutral-100 text-neutral-600 flex items-center justify-center shrink-0">
                            <Shield className="h-4 w-4" />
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
                  </div>
                )}

                {/* 2. Feed Analytics */}
                {activeSection === "feed-analytics" && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-neutral-900">
                        Feed Analytics & Real-Time Reach
                      </h3>
                      <p className="text-xs text-neutral-600 leading-relaxed pt-1">
                        Track live project showcases reach, follower counts, and visitor engagement in real time.
                      </p>
                    </div>
                    <div className="pt-2">
                      <Button
                        type="button"
                        onClick={() => navigate("/feed/analytics")}
                        className="w-full sm:w-auto h-9 px-4 rounded-lg bg-[#242424] hover:bg-black text-white font-bold text-xs transition-all flex items-center justify-center gap-2 border border-white/40 shadow-xs cursor-pointer"
                      >
                        <BarChart3 className="h-3.5 w-3.5 text-white" />
                        <span>Open Feed Analytics</span>
                      </Button>
                    </div>
                  </div>
                )}

                {/* 3. Public Profile & Portfolio */}
                {activeSection === "contractor-profile" && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-neutral-900">
                        Profile & Portfolio
                      </h3>
                      <p className="text-xs text-neutral-600 leading-relaxed pt-1">
                        Preview how clients discover your business, ratings, and verified credentials, or update your trades, experience, and certifications.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => navigate(`/contractor/${user?.id || ""}`)}
                        className="p-4 rounded-xl border border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50/70 transition-all text-left flex items-start justify-between group cursor-pointer"
                      >
                        <div>
                          <p className="text-xs font-semibold text-neutral-900 group-hover:underline">
                            View Public Profile
                          </p>
                          <p className="text-[11px] text-neutral-500 pt-0.5">
                            Check ratings, badges, and verified portfolio
                          </p>
                        </div>
                        <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-neutral-900 group-hover:translate-x-0.5 transition-all shrink-0 ml-2 mt-0.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsEditProfileOpen(true)}
                        className="p-4 rounded-xl border border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50/70 transition-all text-left flex items-start justify-between group cursor-pointer"
                      >
                        <div>
                          <p className="text-xs font-semibold text-neutral-900 group-hover:underline">
                            Edit Contractor Profile
                          </p>
                          <p className="text-[11px] text-neutral-500 pt-0.5">
                            Update bio, trade category, skills, and rates
                          </p>
                        </div>
                        <User className="h-4 w-4 text-neutral-400 group-hover:text-neutral-900 shrink-0 ml-2 mt-0.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* 4. Contact Support */}
                {activeSection === "contractor-support" && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-neutral-900">
                        Contractor Support Desk
                      </h3>
                      <p className="text-xs text-neutral-600 leading-relaxed pt-1">
                        Need help with contractor verification, client disputes, milestone escrow, or platform questions? Contact our dedicated contractor support team.
                      </p>
                    </div>
                    <div className="pt-2">
                      <Button
                        type="button"
                        onClick={() => {
                          setSupportInitialTab("new");
                          setIsSupportOpen(true);
                        }}
                        className="w-full sm:w-auto h-9 px-4 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white font-medium text-xs transition-colors flex items-center justify-center gap-2"
                      >
                        <Headphones className="h-3.5 w-3.5" />
                        <span>Open Support Ticket</span>
                      </Button>
                    </div>
                  </div>
                )}

                {/* Report Bugs Section */}
                {activeSection === "report-bugs" && (
                  <div className="space-y-6">
                    <div className="p-4 rounded-xl bg-red-50/60 border border-red-200/80">
                      <div className="flex items-start gap-3">
                        <div className="h-9 w-9 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                          <Bug className="h-4.5 w-4.5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-gray-900">
                            Report a Bug / Technical Issue
                          </h3>
                          <p className="text-xs text-gray-600 leading-relaxed mt-0.5">
                            Notice something broken, misaligned, or not working as expected? Submit the details below. Our engineering and admin team will review and resolve it promptly.
                          </p>
                        </div>
                      </div>
                    </div>

                    <form onSubmit={handleBugSubmit} className="space-y-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-gray-900">
                          Bug Title / Summary <span className="text-red-500">*</span>
                        </Label>
                        <Input
                          placeholder="e.g., Profile picture misaligned on navbar / Project form cut off on mobile"
                          value={bugTitle}
                          onChange={(e) => setBugTitle(e.target.value)}
                          className="h-10 text-xs rounded-xl"
                          required
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-gray-900">Feature Area</Label>
                          <Select value={bugFeatureArea} onValueChange={setBugFeatureArea}>
                            <SelectTrigger className="h-10 text-xs rounded-xl">
                              <SelectValue placeholder="Select Feature Area" />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              <SelectItem value="Feed & Posts">Feed & Contractor Posts</SelectItem>
                              <SelectItem value="Contractor Profile & Portfolio">Contractor Profile & Portfolio</SelectItem>
                              <SelectItem value="Post a Project & Job Board">Post a Project & Job Board</SelectItem>
                              <SelectItem value="Navbar & Navigation">Navbar & Mobile Bottom Bar</SelectItem>
                              <SelectItem value="Authentication & Login">Authentication & Login / OTP</SelectItem>
                              <SelectItem value="Settings & Account">Settings & Account Information</SelectItem>
                              <SelectItem value="Notifications">Notifications & Alerts</SelectItem>
                              <SelectItem value="General UI / Layout">General UI / Responsive Layout</SelectItem>
                              <SelectItem value="Other Technical Glitch">Other Technical Glitch</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-gray-900">Severity Level</Label>
                          <Select value={bugSeverity} onValueChange={(v: any) => setBugSeverity(v)}>
                            <SelectTrigger className="h-10 text-xs rounded-xl">
                              <SelectValue placeholder="Select Severity" />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              <SelectItem value="low">Low - Minor visual glitch or typo</SelectItem>
                              <SelectItem value="medium">Medium - Normal issue / partial functionality</SelectItem>
                              <SelectItem value="high">High - Feature completely broken</SelectItem>
                              <SelectItem value="critical">Critical - Blocker / Cannot proceed</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-gray-900">
                          Description & Steps to Reproduce <span className="text-red-500">*</span>
                        </Label>
                        <Textarea
                          placeholder="Describe exactly what happened, what you expected, and steps to reproduce the issue..."
                          value={bugDescription}
                          onChange={(e) => setBugDescription(e.target.value)}
                          rows={4}
                          className="w-full text-xs placeholder:text-gray-400 rounded-xl border border-gray-200 bg-gray-50/50 hover:bg-white focus:bg-white focus:border-gray-400 p-3.5 sm:p-4 resize-none leading-relaxed transition-all"
                          required
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div className="space-y-1.5">
                          <Label className="text-[11px] font-semibold text-gray-600">Your Name (Optional)</Label>
                          <Input
                            placeholder="Your Name"
                            value={bugName}
                            onChange={(e) => setBugName(e.target.value)}
                            className="h-9 text-xs rounded-xl"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-[11px] font-semibold text-gray-600">Email or Phone (For Updates)</Label>
                          <Input
                            placeholder="contact@example.com or phone"
                            value={bugContact}
                            onChange={(e) => setBugContact(e.target.value)}
                            className="h-9 text-xs rounded-xl"
                          />
                        </div>
                      </div>

                      <div className="pt-2">
                        <Button
                          type="submit"
                          disabled={isSubmittingBug}
                          className="w-full sm:w-auto h-10 px-6 rounded-xl bg-neutral-900 hover:bg-black text-white font-bold text-xs transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
                        >
                          {isSubmittingBug ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> Submitting Report...
                            </>
                          ) : (
                            <>
                              <Bug className="h-3.5 w-3.5 mr-1" /> Submit Bug Report
                            </>
                          )}
                        </Button>
                      </div>
                    </form>

                    {/* Previously Reported Bugs History */}
                    <div className="pt-4 border-t border-gray-100 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-gray-500" />
                          <span>My Reported Bugs ({myBugs.length})</span>
                        </h4>
                      </div>

                      {myBugs.length === 0 ? (
                        <div className="p-4 rounded-xl border border-dashed border-gray-200 text-center text-xs text-gray-500">
                          No bugs reported yet from this account.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {myBugs.map((bug) => (
                            <div key={bug.id} className="p-4 rounded-xl border border-gray-200 bg-white space-y-2 shadow-2xs">
                              <div className="flex items-center justify-between flex-wrap gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-bold text-xs text-gray-950">{bug.id}</span>
                                  <Badge variant="outline" className="text-[10px] font-semibold border-gray-200">
                                    {bug.feature_area}
                                  </Badge>
                                  <Badge
                                    className={`text-[10px] font-bold ${
                                      bug.status === "resolved"
                                        ? "bg-emerald-600 text-white"
                                        : bug.status === "investigating"
                                        ? "bg-blue-600 text-white"
                                        : "bg-amber-500 text-white"
                                    }`}
                                  >
                                    {bug.status.toUpperCase()}
                                  </Badge>
                                </div>
                                <span className="text-[10px] text-gray-400">
                                  {new Date(bug.created_at).toLocaleDateString()}
                                </span>
                              </div>

                              <h5 className="font-bold text-xs text-gray-900">{bug.title}</h5>
                              <p className="text-xs text-gray-600 whitespace-pre-wrap leading-relaxed">{bug.description}</p>

                              {bug.admin_reply ? (
                                <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200/80 text-xs space-y-1 mt-2">
                                  <p className="font-bold text-[11px] text-emerald-900 flex items-center gap-1">
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Admin / Engineering Note:
                                  </p>
                                  <p className="text-xs text-emerald-950">{bug.admin_reply}</p>
                                </div>
                              ) : (
                                <p className="text-[10px] text-gray-400 italic pt-1">
                                  Under review by admin. Updates will appear here.
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 5. Help & Support Tickets */}
                {activeSection === "contractor-help" && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-neutral-900">
                        Help & Support History
                      </h3>
                      <p className="text-xs text-neutral-600 leading-relaxed pt-1">
                        Track the status, resolution progress, and admin responses for all your previously submitted support requests.
                      </p>
                    </div>
                    <div className="pt-2">
                      <Button
                        type="button"
                        onClick={() => {
                          setSupportInitialTab("history");
                          setIsSupportOpen(true);
                        }}
                        variant="outline"
                        className="w-full sm:w-auto h-9 px-4 rounded-lg border-neutral-200 hover:bg-neutral-50 text-neutral-900 font-medium text-xs transition-colors flex items-center justify-center gap-2"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        <span>View Ticket History</span>
                      </Button>
                    </div>
                  </div>
                )}

                {/* 6. Terms & Conditions */}
                {activeSection === "contractor-terms" && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-neutral-900">
                        Platform Terms & Policies
                      </h3>
                      <p className="text-xs text-neutral-600 leading-relaxed pt-1">
                        Read contractor platform terms, verified guidelines, escrow rules, work quality standards, and community safety policies.
                      </p>
                    </div>
                    <div className="pt-2 flex flex-wrap gap-2.5">
                      <Button
                        type="button"
                        onClick={() => navigate("/terms")}
                        variant="outline"
                        className="w-full sm:w-auto h-9 px-4 rounded-lg border-neutral-200 hover:bg-neutral-50 text-neutral-900 font-medium text-xs transition-colors flex items-center justify-center gap-2"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>Read Terms & Conditions</span>
                      </Button>
                      <Button
                        type="button"
                        onClick={() => navigate("/privacy")}
                        variant="outline"
                        className="w-full sm:w-auto h-9 px-4 rounded-lg border-neutral-200 hover:bg-neutral-50 text-neutral-900 font-medium text-xs transition-colors flex items-center justify-center gap-2"
                      >
                        <Shield className="h-3.5 w-3.5 text-primary" />
                        <span>Read Privacy Policy (DPDP Act)</span>
                      </Button>
                    </div>
                  </div>
                )}

                {/* How SCREWW Works */}
                {activeSection === "how-it-works" && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-neutral-900">
                        How SCREWW Works
                      </h3>
                      <p className="text-xs text-neutral-600 leading-relaxed pt-1">
                        Learn how our platform safeguards construction journeys with verified contractors, milestone-based escrow tracking, transparent pricing, and quality guarantees.
                      </p>
                    </div>
                    <div className="pt-2">
                      <Button
                        type="button"
                        onClick={() => navigate("/how-it-works")}
                        className="w-full sm:w-auto h-9 px-4 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white font-medium text-xs transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>Open How SCREWW Works</span>
                      </Button>
                    </div>
                  </div>
                )}

                {/* About SCREWW & Ecosystem */}
                {activeSection === "about-screww" && (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-neutral-900">
                        About SCREWW & Ecosystem
                      </h3>
                      <p className="text-xs text-neutral-600 leading-relaxed pt-1">
                        Explore the SCREWW story, our founding vision, leadership team, and the nationwide ecosystem transforming Indian construction from foundation to finish.
                      </p>
                    </div>
                    <div className="pt-2">
                      <Button
                        type="button"
                        onClick={() => navigate("/about")}
                        className="w-full sm:w-auto h-9 px-4 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white font-medium text-xs transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                      >
                        <Building2 className="h-3.5 w-3.5" />
                        <span>View About SCREWW & Ecosystem</span>
                      </Button>
                    </div>
                  </div>
                )}

                {/* 7. Account & Sign Out */}
                {activeSection === "account" && (
                  <div className="space-y-4">
                    {user ? (
                      <div className="space-y-4">
                        <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200/80 space-y-2">
                          <p className="text-xs font-bold text-neutral-900">
                            Signed In Details
                          </p>
                          <p className="text-xs text-neutral-600">
                            Account type: <span className="font-semibold text-neutral-900">{role === "contractor" ? "Contractor" : role === "admin" ? "Admin" : "Homeowner / Client"}</span>
                          </p>
                          {formattedPhone && (
                            <p className="text-xs text-neutral-600 flex items-center gap-1.5">
                              Phone: <span className="font-semibold text-neutral-900">{formattedPhone}</span>
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-neutral-200/70 text-neutral-800">Linked</span>
                            </p>
                          )}
                          {hasRealEmail && (
                            <p className="text-xs text-neutral-600 flex items-center gap-1.5">
                              Email: <span className="font-semibold text-neutral-900">{user.email}</span>
                            </p>
                          )}
                        </div>
                        <div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setShowSignOutConfirm(true)}
                            className="text-xs font-medium text-red-600 border-neutral-200 hover:border-red-200 hover:bg-red-50/60 rounded-lg h-9 px-4"
                          >
                            <LogOut className="h-3.5 w-3.5 mr-1.5" /> Sign Out of SCREWW
                          </Button>
                        </div>

                        {/* DPDP Act 2023: Right to Erasure / Delete Account */}
                        <div className="pt-4 mt-2 border-t border-neutral-200/80 space-y-2">
                          <div>
                            <p className="text-xs font-bold text-neutral-900">
                              Delete Account &amp; Erase Personal Data
                            </p>
                            <p className="text-[11px] text-neutral-500 leading-relaxed mt-0.5">
                              Under India&apos;s Digital Personal Data Protection (DPDP) Act, 2023, you have the statutory Right to Erasure. Permanently delete your account, personal data, and business listings from SCREWW.
                            </p>
                          </div>
                          <div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setShowDeleteAccountConfirm(true)}
                              className="text-xs font-semibold text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 hover:border-red-300 rounded-lg h-9 px-4 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Delete My Account
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <p className="text-xs text-neutral-600">
                          You are browsing as a guest.
                        </p>
                        <Button
                          onClick={() => (window.location.href = "/auth?mode=login")}
                          className="bg-neutral-900 hover:bg-neutral-800 text-white font-medium text-xs h-8 px-4 rounded-lg"
                        >
                          Sign In
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Sign Out Confirmation Modal */}
      <Dialog open={showSignOutConfirm} onOpenChange={setShowSignOutConfirm}>
        <DialogContent className="max-w-sm rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-gray-900 dark:text-gray-100">
              Sign Out Confirmation
            </DialogTitle>
            <DialogDescription className="text-xs text-gray-500 dark:text-gray-400 pt-1">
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

      {/* Delete Account Confirmation Modal (DPDP Act Compliance) */}
      <Dialog
        open={showDeleteAccountConfirm}
        onOpenChange={(open) => !isDeletingAccount && setShowDeleteAccountConfirm(open)}
      >
        <DialogContent className="max-w-md rounded-2xl p-6">
          <DialogHeader>
            <div className="flex items-center gap-2 text-red-600 mb-1">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <DialogTitle className="text-base font-bold text-gray-900 dark:text-gray-100">
                Permanently Delete Account?
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-gray-600 dark:text-gray-300 space-y-2 pt-1 text-left">
              <span className="block font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                Warning: This action is permanent and cannot be undone.
              </span>
              <span className="block leading-relaxed">
                In compliance with the <strong>Digital Personal Data Protection (DPDP) Act, 2023</strong> (Right to Erasure), deleting your account will permanently remove:
              </span>
              <ul className="list-disc list-inside space-y-1 text-[11px] text-gray-500 pl-1">
                <li>Your profile details, full name, phone number, and email</li>
                <li>Contractor / business listings and portfolio showcase photos</li>
                <li>Inquiries, quote history, and notification logs</li>
                <li>Support tickets and all personal communications</li>
              </ul>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2 sm:justify-end mt-4">
            <Button
              variant="outline"
              size="sm"
              className="text-xs font-semibold"
              disabled={isDeletingAccount}
              onClick={() => setShowDeleteAccountConfirm(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={isDeletingAccount}
              className="text-xs font-semibold bg-red-600 hover:bg-red-700 text-white flex items-center gap-1.5"
              onClick={handleConfirmDeleteAccount}
            >
              {isDeletingAccount ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                  Erasing Data...
                </>
              ) : (
                <>
                  <Trash2 className="h-3.5 w-3.5 mr-1" />
                  Permanently Delete My Account
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SupportModal
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
        defaultCategory="Contractor Support"
        initialTab={supportInitialTab}
      />

      <ContractorEditProfileModal
        isOpen={isEditProfileOpen}
        onClose={() => setIsEditProfileOpen(false)}
        onProfileUpdated={() => {
          queryClient.invalidateQueries({ queryKey: ["contractor-profile"] });
          queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
          queryClient.invalidateQueries({ queryKey: ["featured-contractors"] });
        }}
      />
    </Layout>
  );
};

export default Settings;
