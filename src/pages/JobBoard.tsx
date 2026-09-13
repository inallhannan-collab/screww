import { useState, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth, isValidUUID } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { trades, indianCities } from "@/data/seedData";
import {
  MapPin, Clock, IndianRupee, HardHat, Search,
  CheckCircle, Flame, Calendar, Phone, User, Send, Briefcase,
  Star, ChevronDown, ChevronUp, CheckCircle2,
  UploadCloud, ShieldCheck, Headphones, Crosshair, Lock, FileText, X
} from "lucide-react";
import Loading from "@/components/Loading";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import SupportModal from "@/components/SupportModal";

const fadeUp = {
  hidden: { opacity: 0, y: 15 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.35 } },
};

const serviceChips = [
  "Construction",
  "Renovation",
  "Interior Work",
  "Electrical",
  "Plumbing",
  "Painting",
  "Carpentry",
  "Other"
];

const indianStates = [
  "Andhra Pradesh",
  "Telangana",
  "Karnataka",
  "Tamil Nadu",
  "Maharashtra",
  "Kerala",
  "Gujarat",
  "Delhi",
  "Rajasthan",
  "Uttar Pradesh"
];

const JobBoard = () => {
  const { user, role } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");

  const isContractor = role === "contractor" || role === "admin";
  const [activeTab, setActiveTab] = useState<"post" | "browse">(() => {
    if (tabParam === "post") return "post";
    if (tabParam === "browse") return "browse";
    return isContractor ? "browse" : "post";
  });

  // Keep state in sync with URL ?tab parameter
  useEffect(() => {
    if (tabParam === "post") setActiveTab("post");
    else if (tabParam === "browse") setActiveTab("browse");
  }, [tabParam]);

  const switchTab = (tab: "post" | "browse") => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  // Post form state matching 3.png
  const [projectTitle, setProjectTitle] = useState("");
  const [projectType, setProjectType] = useState("");
  const [selectedServices, setSelectedServices] = useState<string[]>(["Construction"]);
  const [projectDescription, setProjectDescription] = useState("");
  const [fullAddress, setFullAddress] = useState("");
  const [city, setCity] = useState("Visakhapatnam");
  const [state, setState] = useState("Andhra Pradesh");
  const [pincode, setPincode] = useState("");
  const [useCurrentLoc, setUseCurrentLoc] = useState(false);

  // Specifications
  const [propertyType, setPropertyType] = useState("Independent House");
  const [totalArea, setTotalArea] = useState("");
  const [areaUnit, setAreaUnit] = useState("Sq Ft");
  const [floors, setFloors] = useState("2 Floors");
  const [bedrooms, setBedrooms] = useState("3 BHK");
  const [bathrooms, setBathrooms] = useState("3");
  const [startDate, setStartDate] = useState("");
  const [completionDate, setCompletionDate] = useState("");
  const [budgetRange, setBudgetRange] = useState("₹1,500 - ₹1,900 / sq.ft");

  // Contact Info
  const [contactName, setContactName] = useState(user?.user_metadata?.full_name || "");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState(
    user?.email && !user.email.endsWith("@screww.in") ? user.email : ""
  );
  const [hideContact, setHideContact] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [postedProjectSummary, setPostedProjectSummary] = useState<any>(null);
  const [isSupportModalOpen, setIsSupportModalOpen] = useState(false);

  // File uploads
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadedFiles, setUploadedFiles] = useState<{ name: string; size: number; file: File }[]>([]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      setUploadedFiles((prev) => [...prev, ...files.map(f => ({ name: f.name, size: f.size, file: f }))].slice(0, 10));
      toast.success(`${files.length} file(s) selected`);
    }
  };

  const removeUploadedFile = (idx: number) => {
    setUploadedFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  // Filters for contractors browsing
  const [filterTrade, setFilterTrade] = useState("All Trades");
  const [filterCity, setFilterCity] = useState("");
  const [filterSearch, setFilterSearch] = useState("");
  const [myInterests, setMyInterests] = useState<Set<string>>(new Set());

  // Fetch open projects for browsing
  const { data: allProjects, isLoading: isLoadingAll } = useQuery({
    queryKey: ["all-job-posts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("job_posts")
        .select("*")
        .eq("status", "open")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const toggleServiceChip = (service: string) => {
    setSelectedServices((prev) =>
      prev.includes(service)
        ? prev.filter((s) => s !== service)
        : [...prev, service]
    );
  };

  const handlePostProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error("Please log in to post a project.");
      navigate("/auth?mode=login");
      return;
    }

    if (!projectTitle.trim()) {
      toast.error("Please enter a Project Title *");
      document.getElementById("step-1")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    if (!projectType) {
      toast.error("Please select a Project Type *");
      document.getElementById("step-1")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    if (selectedServices.length === 0) {
      toast.error("Please select at least one service needed under 'What do you need help with?' *");
      document.getElementById("step-1")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    if (!projectDescription.trim()) {
      toast.error("Please enter a detailed Project Description *");
      document.getElementById("step-1")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    if (!fullAddress.trim()) {
      toast.error("Please enter the Full Address *");
      document.getElementById("step-2")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    if (!city) {
      toast.error("Please select a City *");
      document.getElementById("step-2")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    if (!state) {
      toast.error("Please select a State *");
      document.getElementById("step-2")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    if (!pincode.trim()) {
      toast.error("Please enter the Pincode *");
      document.getElementById("step-2")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    if (!propertyType) {
      toast.error("Please select a Property Type *");
      document.getElementById("step-3")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    if (!budgetRange) {
      toast.error("Please select a Budget Range *");
      document.getElementById("step-3")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    if (!contactName.trim()) {
      toast.error("Please enter Your Name *");
      return;
    }

    const cleanPhone = (contactPhone || "").replace(/\D/g, "");
    if (cleanPhone.length !== 10) {
      toast.error("Mobile number must be exactly 10 digits *");
      return;
    }

    setIsSubmitting(true);

    try {
      const authUser = (await supabase.auth.getUser())?.data?.user;
      const activeUser = authUser || user;
      let effectiveUserId: string | null = null;
      if (authUser?.id && isValidUUID(authUser.id)) {
        effectiveUserId = authUser.id;
      } else if (user?.id && isValidUUID(user.id)) {
        effectiveUserId = user.id;
      }

      if (!effectiveUserId) {
        const cleanPhone = (activeUser?.user_metadata?.phone || (activeUser as any)?.phone || String(activeUser?.id || "").replace(/\D/g, "")).slice(-10);
        if (cleanPhone.length === 10) {
          const { data } = await supabase.from("profiles").select("id").eq("phone", cleanPhone).order("created_at", { ascending: false }).limit(1);
          if (data && data[0]?.id && isValidUUID(data[0].id)) {
            effectiveUserId = data[0].id;
          }
        }
      }

      const newPost: any = {
        title: projectTitle.trim(),
        description: projectDescription.trim() || `Services needed: ${selectedServices.join(", ")}. Property: ${propertyType}, ${totalArea} ${areaUnit}.`,
        trade_needed: selectedServices[0] || "Builder",
        city: city || "Visakhapatnam",
        budget_range: budgetRange,
        urgency: "Flexible",
        post_type: "contractor",
        homeowner_name: contactName || activeUser?.user_metadata?.full_name || "Homeowner",
        homeowner_phone: contactPhone || "",
        homeowner_id: effectiveUserId,
        user_id: effectiveUserId,
        status: "open",
      };

      const { data, error } = await supabase.from("job_posts").insert([newPost]).select().single();

      if (error) {
        if (error.message?.includes("violates row-level security policy")) {
          throw new Error("Permission error (RLS): Please run the updated SQL in fix_rls_security.sql in your Supabase SQL Editor to allow posting projects.");
        }
        throw error;
      }

      queryClient.invalidateQueries({ queryKey: ["all-job-posts"] });
      setPostedProjectSummary(data || newPost);
      setIsSuccess(true);
      toast.success("Project posted successfully!");
    } catch (err: any) {
      console.error("Error posting project:", err);
      toast.error(err.message || "Failed to post project.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInterest = async (jobId: string) => {
    if (!user) {
      toast.error("Please log in as a contractor to express interest.");
      navigate("/auth?mode=login");
      return;
    }

    const targetJob = allProjects?.find((j: any) => j.id === jobId);
    if (targetJob && targetJob.homeowner_id === user.id) {
      toast.error("You cannot send a quote or express interest in your own posted project.");
      return;
    }

    const already = myInterests.has(jobId);
    const newSet = new Set(myInterests);

    if (already) {
      newSet.delete(jobId);
      setMyInterests(newSet);
      toast.info("Interest withdrawn.");
    } else {
      newSet.add(jobId);
      setMyInterests(newSet);
      toast.success("Interest submitted! The client will review your profile.");
    }
  };

  const filteredJobs = (allProjects || []).filter((job) => {
    const matchesTrade = filterTrade === "All Trades" || job.trade_needed?.toLowerCase() === filterTrade.toLowerCase();
    const matchesCity = !filterCity || filterCity === "All Cities" || job.city?.toLowerCase().includes(filterCity.toLowerCase());
    const matchesSearch = !filterSearch ||
      job.title?.toLowerCase().includes(filterSearch.toLowerCase()) ||
      job.description?.toLowerCase().includes(filterSearch.toLowerCase());
    return matchesTrade && matchesCity && matchesSearch;
  });

  return (
    <Layout>
      {/* ── Hero Banner (Reference: 18.png) ── */}
      <section
        className="relative overflow-hidden py-12 md:py-16 text-white"
        style={{
          backgroundImage: "url('/screww/18.png')",
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
        }}
      >
        <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" />

        <div className="container relative z-10">
          <motion.div initial="hidden" animate="visible" variants={fadeUp}>
            <h1 className="font-display text-3xl md:text-5xl font-extrabold tracking-tight text-white mb-2">
              {isSuccess ? "Project Posted Successfully!" : activeTab === "post" ? "Post a Project" : "Browse Open Projects"}
            </h1>
            <p className="text-sm md:text-base text-white/85 max-w-2xl mb-6">
              {isSuccess
                ? "Thank you for posting your project. Contractors will review your requirements and send you their quotes soon."
                : activeTab === "post"
                ? "Tell us about your project and get competitive quotes from trusted contractors."
                : "Explore verified construction and renovation projects looking for professionals."}
            </p>

            {!isSuccess && (
              <div className="flex flex-wrap items-center gap-6 text-sm font-medium text-white/90">
                <span className="flex items-center gap-1.5">It's Free</span>
                <span className="flex items-center gap-1.5">Verified Contractors</span>
                <span className="flex items-center gap-1.5">Multiple Quotes</span>
              </div>
            )}

            {!isSuccess && (
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => switchTab("post")}
                  className={`rounded-lg font-bold text-xs transition-all shadow-xs ${
                    activeTab === "post"
                      ? "bg-amber-500 hover:bg-amber-600 text-white"
                      : "bg-white/20 hover:bg-white/30 text-white border border-white/30"
                  }`}
                >
                  <FileText className="mr-1.5 h-4 w-4" />
                  Post a Project
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => switchTab("browse")}
                  className={`rounded-lg font-bold text-xs transition-all shadow-xs ${
                    activeTab === "browse"
                      ? "bg-amber-500 hover:bg-amber-600 text-white"
                      : "bg-white/20 hover:bg-white/30 text-white border border-white/30"
                  }`}
                >
                  <Search className="mr-1.5 h-4 w-4" />
                  Browse Open Projects
                </Button>
              </div>
            )}
          </motion.div>
        </div>
      </section>

      {/* ── Main Body ── */}
      <div className="bg-[#f8f9fa] min-h-screen py-10">
        <div className="container">
          {/* Post Project Success View (Reference: 4.png) */}
          {isSuccess ? (
            <div className="max-w-3xl mx-auto space-y-8">
              <div className="bg-white rounded-2xl p-8 border border-gray-200 shadow-sm text-center">
                <div className="h-16 w-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 className="h-10 w-10" />
                </div>
                <h2 className="font-display text-2xl font-bold text-gray-900 mb-2">
                  Project Posted Successfully!
                </h2>
                <p className="text-sm text-gray-600 max-w-md mx-auto mb-8">
                  Verified contractors in {city} have been notified and will send quotes shortly.
                </p>

                {/* What Happens Next Card */}
                <div className="bg-gray-50 rounded-xl p-6 border border-gray-100 text-left mb-8">
                  <h3 className="font-bold text-sm text-gray-800 mb-4 text-center">What happens next?</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
                    <div className="space-y-1">
                      <div className="h-8 w-8 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center mx-auto">1</div>
                      <p className="text-xs text-gray-600">We'll notify verified contractors</p>
                    </div>
                    <div className="space-y-1">
                      <div className="h-8 w-8 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center mx-auto">2</div>
                      <p className="text-xs text-gray-600">Contractors send their quotes</p>
                    </div>
                    <div className="space-y-1">
                      <div className="h-8 w-8 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center mx-auto">3</div>
                      <p className="text-xs text-gray-600">Compare quotes & reviews</p>
                    </div>
                    <div className="space-y-1">
                      <div className="h-8 w-8 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center mx-auto">4</div>
                      <p className="text-xs text-gray-600">Choose contractor & build</p>
                    </div>
                  </div>
                </div>

                <div className="flex justify-center gap-3">
                  <Button
                    onClick={() => { setIsSuccess(false); setProjectTitle(""); setProjectDescription(""); }}
                    className="bg-[#17253d] hover:bg-[#223554] text-white font-bold px-6"
                  >
                    Post Another Project
                  </Button>
                  <Link to="/contractors">
                    <Button variant="outline" className="font-bold">
                      Browse Contractors
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          ) : activeTab === "browse" ? (
            /* ── Browse Projects for Contractors ── */
            <div className="space-y-6">
              <div className="bg-white p-4 rounded-xl border border-gray-200 flex flex-col md:flex-row gap-3 items-center justify-between">
                <div className="flex items-center gap-2 flex-1 w-full">
                  <Search className="h-4 w-4 text-gray-400" />
                  <Input
                    placeholder="Search projects..."
                    value={filterSearch}
                    onChange={(e) => setFilterSearch(e.target.value)}
                    className="border-0 shadow-none text-xs"
                  />
                </div>
                <div className="flex gap-2 w-full md:w-auto">
                  <Select value={filterTrade} onValueChange={setFilterTrade}>
                    <SelectTrigger className="w-40 text-xs">
                      <SelectValue placeholder="Trade" />
                    </SelectTrigger>
                    <SelectContent>
                      {trades.map((t) => (
                        <SelectItem key={t} value={t} className="text-xs">{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {isLoadingAll ? (
                <Loading message="Loading open projects..." className="py-20" />
              ) : filteredJobs.length === 0 ? (
                <div className="bg-white p-12 rounded-xl text-center border border-gray-200 text-gray-500">
                  No open projects matching your search.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {filteredJobs.map((job) => {
                    const hasInterest = myInterests.has(job.id);
                    return (
                      <Card key={job.id} className="border border-gray-200 shadow-xs hover:shadow-md transition-shadow">
                        <CardHeader className="p-5 pb-2">
                          <div className="flex items-start justify-between gap-2">
                            <CardTitle className="text-base font-bold text-gray-900">{job.title}</CardTitle>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                              {job.trade_needed}
                            </span>
                          </div>
                        </CardHeader>
                        <CardContent className="p-5 pt-0 space-y-3">
                          <p className="text-xs text-gray-600 line-clamp-2">{job.description}</p>
                          <div className="flex items-center justify-between text-xs text-gray-500 pt-2 border-t border-gray-100">
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-gray-400" /> {job.city}
                            </span>
                            <span className="font-bold text-gray-800">{job.budget_range}</span>
                          </div>
                          <Button
                            size="sm"
                            onClick={() => handleInterest(job.id)}
                            className={`w-full font-bold text-xs h-9 ${hasInterest ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "bg-[#17253d] hover:bg-[#223554] text-white"}`}
                          >
                            {hasInterest ? "✓ Interest Expressed" : "Send Quote / Express Interest"}
                          </Button>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* ── Post a Project Layout ── */
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* ── Left Column: Multi-Step Single Form (2 Cols) ── */}
              <div className="lg:col-span-2 space-y-6">

                {/* Step Progress / Quick Navigator */}
                <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-xs flex items-center justify-between text-xs font-bold overflow-x-auto gap-2">
                  {[
                    { step: "1", title: "Basic Info", id: "step-1" },
                    { step: "2", title: "Location", id: "step-2" },
                    { step: "3", title: "Specifications & Budget", id: "step-3" },
                    { step: "4", title: "Photos & Contact", id: "step-4" },
                  ].map((s) => (
                    <a
                      key={s.step}
                      href={`#${s.id}`}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-50 hover:bg-gray-100 text-gray-700 whitespace-nowrap transition-colors"
                    >
                      <span className="flex h-5 w-5 rounded-full bg-[#17253d] text-white text-[10px] items-center justify-center font-black">
                        {s.step}
                      </span>
                      <span>{s.title}</span>
                    </a>
                  ))}
                </div>

                <form onSubmit={handlePostProject} className="space-y-6">

                  {/* Section 1: Basic Project Information */}
                  <div id="step-1" className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-4">
                    <h2 className="font-display text-base font-bold text-gray-900 pb-2 border-b border-gray-100 flex items-center justify-between">
                      <span>1. Basic Project Information</span>
                      <span className="text-xs font-semibold text-gray-400">Step 1 of 4</span>
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">Project Title <span className="text-red-500">*</span></Label>
                        <Input
                          placeholder="E.g. 3BHK House Construction"
                          value={projectTitle}
                          onChange={(e) => setProjectTitle(e.target.value)}
                          required
                          className="h-10 text-xs rounded-lg"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">Project Type <span className="text-red-500">*</span></Label>
                        <Select value={projectType} onValueChange={setProjectType}>
                          <SelectTrigger className="h-10 text-xs rounded-lg">
                            <SelectValue placeholder="Select Project Type" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="house-construction">House Construction</SelectItem>
                            <SelectItem value="villa-construction">Villa Construction</SelectItem>
                            <SelectItem value="commercial">Commercial Building</SelectItem>
                            <SelectItem value="renovation">Renovation</SelectItem>
                            <SelectItem value="interior-design">Interior Design</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Service Chips */}
                    <div className="space-y-2 pt-2">
                      <Label className="text-xs font-semibold text-gray-700">
                        What do you need help with? (Select all that apply) <span className="text-red-500">*</span>
                      </Label>
                      <div className="flex flex-wrap gap-2">
                        {serviceChips.map((chip) => {
                          const isSelected = selectedServices.includes(chip);
                          return (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => toggleServiceChip(chip)}
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                                isSelected
                                  ? "bg-gray-900 border-gray-900 text-white font-bold"
                                  : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                              }`}
                            >
                              {chip}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Description */}
                    <div className="space-y-1.5 pt-2">
                      <Label className="text-xs font-semibold text-gray-700">Project Description <span className="text-red-500">*</span></Label>
                      <Textarea
                        placeholder="Describe your project in detail. Include your requirements, preferences, and any specific instructions for contractors."
                        value={projectDescription}
                        onChange={(e) => setProjectDescription(e.target.value)}
                        maxLength={1000}
                        className="min-h-[100px] text-xs resize-none rounded-lg"
                      />
                      <div className="text-right text-[10px] text-gray-400">
                        {projectDescription.length}/1000 characters
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Location Details */}
                  <div id="step-2" className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-4">
                    <h2 className="font-display text-base font-bold text-gray-900 pb-2 border-b border-gray-100 flex items-center justify-between">
                      <span>2. Location Details</span>
                      <span className="text-xs font-semibold text-gray-400">Step 2 of 4</span>
                    </h2>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-gray-700">Full Address <span className="text-red-500">*</span></Label>
                      <Input
                        placeholder="Enter your complete address"
                        value={fullAddress}
                        onChange={(e) => setFullAddress(e.target.value)}
                        className="h-10 text-xs rounded-lg"
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">City <span className="text-red-500">*</span></Label>
                        <Select value={city} onValueChange={setCity}>
                          <SelectTrigger className="h-10 text-xs rounded-lg">
                            <SelectValue placeholder="Select City" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Visakhapatnam">Visakhapatnam</SelectItem>
                            <SelectItem value="Vijayawada">Vijayawada</SelectItem>
                            <SelectItem value="Hyderabad">Hyderabad</SelectItem>
                            <SelectItem value="Bangalore">Bangalore</SelectItem>
                            <SelectItem value="Mysore">Mysore</SelectItem>
                            <SelectItem value="Indore">Indore</SelectItem>
                            <SelectItem value="Bhopal">Bhopal</SelectItem>
                            <SelectItem value="Nagpur">Nagpur</SelectItem>
                            <SelectItem value="Pune">Pune</SelectItem>
                            <SelectItem value="Surat">Surat</SelectItem>
                            <SelectItem value="Gurugram">Gurugram</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">State <span className="text-red-500">*</span></Label>
                        <Select value={state} onValueChange={setState}>
                          <SelectTrigger className="h-10 text-xs rounded-lg">
                            <SelectValue placeholder="Select state" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Andhra Pradesh">Andhra Pradesh</SelectItem>
                            <SelectItem value="Telangana">Telangana</SelectItem>
                            <SelectItem value="Karnataka">Karnataka</SelectItem>
                            <SelectItem value="Madhya Pradesh">Madhya Pradesh</SelectItem>
                            <SelectItem value="Maharashtra">Maharashtra</SelectItem>
                            <SelectItem value="Gujarat">Gujarat</SelectItem>
                            <SelectItem value="Haryana">Haryana</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">Pincode <span className="text-red-500">*</span></Label>
                        <Input
                          placeholder="Enter pincode"
                          value={pincode}
                          onChange={(e) => setPincode(e.target.value)}
                          className="h-10 text-xs rounded-lg"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 3: Project Specifications */}
                  <div id="step-3" className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-4">
                    <h2 className="font-display text-base font-bold text-gray-900 pb-2 border-b border-gray-100 flex items-center justify-between">
                      <span>3. Project Specifications & Budget</span>
                      <span className="text-xs font-semibold text-gray-400">Step 3 of 4</span>
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">Property Type <span className="text-red-500">*</span></Label>
                        <Select value={propertyType} onValueChange={setPropertyType}>
                          <SelectTrigger className="h-10 text-xs rounded-lg">
                            <SelectValue placeholder="Select Property Type" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Independent House">Independent House</SelectItem>
                            <SelectItem value="Apartment">Apartment</SelectItem>
                            <SelectItem value="Villa">Villa</SelectItem>
                            <SelectItem value="Commercial">Commercial</SelectItem>
                            <SelectItem value="Plot">Plot / Land</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">Total Area</Label>
                        <div className="flex gap-2">
                          <Input
                            placeholder="Enter area"
                            value={totalArea}
                            onChange={(e) => setTotalArea(e.target.value)}
                            className="h-10 text-xs rounded-lg flex-1"
                          />
                          <Select value={areaUnit} onValueChange={setAreaUnit}>
                            <SelectTrigger className="w-24 h-10 text-xs rounded-lg">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Sq Ft">Sq Ft</SelectItem>
                              <SelectItem value="Sq Yards">Sq Yards</SelectItem>
                              <SelectItem value="Acres">Acres</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">Floors</Label>
                        <Select value={floors} onValueChange={setFloors}>
                          <SelectTrigger className="h-10 text-xs rounded-lg">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1 Floor">1 Floor</SelectItem>
                            <SelectItem value="2 Floors">2 Floors</SelectItem>
                            <SelectItem value="3 Floors">3 Floors</SelectItem>
                            <SelectItem value="4+ Floors">4+ Floors</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">Bedrooms</Label>
                        <Select value={bedrooms} onValueChange={setBedrooms}>
                          <SelectTrigger className="h-10 text-xs rounded-lg">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1 BHK">1 BHK</SelectItem>
                            <SelectItem value="2 BHK">2 BHK</SelectItem>
                            <SelectItem value="3 BHK">3 BHK</SelectItem>
                            <SelectItem value="4 BHK">4 BHK</SelectItem>
                            <SelectItem value="5+ BHK">5+ BHK</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">Bathrooms</Label>
                        <Select value={bathrooms} onValueChange={setBathrooms}>
                          <SelectTrigger className="h-10 text-xs rounded-lg">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">1</SelectItem>
                            <SelectItem value="2">2</SelectItem>
                            <SelectItem value="3">3</SelectItem>
                            <SelectItem value="4">4</SelectItem>
                            <SelectItem value="5+">5+</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">Expected Start Date</Label>
                        <Input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          className="h-10 text-xs rounded-lg"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">Expected Completion Date</Label>
                        <Input
                          type="date"
                          value={completionDate}
                          onChange={(e) => setCompletionDate(e.target.value)}
                          className="h-10 text-xs rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-gray-700">Budget Range (Per Metric)</Label>
                      <Select value={budgetRange} onValueChange={setBudgetRange}>
                        <SelectTrigger className="h-10 text-xs rounded-lg">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="₹350 - ₹550 / sq.ft">₹350 - ₹550 / sq.ft (Labor only)</SelectItem>
                          <SelectItem value="₹1,500 - ₹1,900 / sq.ft">₹1,500 - ₹1,900 / sq.ft (Standard Civil / Structure)</SelectItem>
                          <SelectItem value="₹2,000 - ₹2,800 / sq.ft">₹2,000 - ₹2,800 / sq.ft (Turnkey — Materials + Labor)</SelectItem>
                          <SelectItem value="₹2,800 - ₹4,000+ / sq.ft">₹2,800 - ₹4,000+ / sq.ft (Premium & Custom Architecture)</SelectItem>
                          <SelectItem value="Below ₹5 Lakhs">Below ₹5 Lakhs (Small works / repairs)</SelectItem>
                          <SelectItem value="₹5L - ₹15L">₹5 Lakhs - ₹15 Lakhs</SelectItem>
                          <SelectItem value="₹15L - ₹50L">₹15 Lakhs - ₹50 Lakhs</SelectItem>
                          <SelectItem value="₹50L+">₹50 Lakhs+ (Large project)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Section 4: Add Photos & Documents */}
                  <div id="step-4" className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                      <h2 className="font-display text-base font-bold text-gray-900">
                        4. Add Photos & Documents (Optional)
                      </h2>
                      {uploadedFiles.length > 0 && (
                        <span className="text-xs font-semibold text-emerald-600">
                          {uploadedFiles.length} file{uploadedFiles.length > 1 ? "s" : ""} selected
                        </span>
                      )}
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/*,.pdf,.doc,.docx"
                      onChange={handleFileUpload}
                      className="hidden"
                    />

                    <div
                      onClick={() => fileInputRef.current?.click()}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const files = Array.from(e.dataTransfer.files);
                        if (files.length > 0) {
                          setUploadedFiles((prev) => [...prev, ...files.map(f => ({ name: f.name, size: f.size, file: f }))].slice(0, 10));
                          toast.success(`${files.length} file(s) added`);
                        }
                      }}
                      className="border-2 border-dashed border-gray-300 hover:border-gray-500 rounded-xl p-8 text-center bg-gray-50/50 hover:bg-gray-100/50 transition-all cursor-pointer group"
                    >
                      <UploadCloud className="h-9 w-9 text-gray-400 group-hover:text-gray-700 mx-auto mb-2 transition-colors" />
                      <p className="text-xs font-bold text-gray-800">
                        Drag & drop files here or <span className="text-blue-600 underline">click to upload</span>
                      </p>
                      <p className="text-[11px] text-gray-500 mt-1">
                        You can upload images, floor plans, drawings, or documents (Max 10 files, 10MB each)
                      </p>
                    </div>

                    {uploadedFiles.length > 0 && (
                      <div className="space-y-2 pt-2">
                        <p className="text-xs font-bold text-gray-700">Selected Files:</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {uploadedFiles.map((file, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between p-2.5 rounded-lg border border-gray-200 bg-gray-50/80 text-xs"
                            >
                              <div className="flex items-center gap-2 truncate pr-2">
                                <FileText className="h-4 w-4 text-gray-500 shrink-0" />
                                <div className="truncate">
                                  <p className="font-semibold text-gray-800 truncate">{file.name}</p>
                                  <p className="text-[10px] text-gray-400">{(file.size / (1024 * 1024)).toFixed(2)} MB</p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeUploadedFile(idx);
                                }}
                                className="p-1 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Section 5: Your Contact Information */}
                  <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-4">
                    <h2 className="font-display text-base font-bold text-gray-900 pb-2 border-b border-gray-100">
                      5. Your Contact Information
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">Your Name <span className="text-red-500">*</span></Label>
                        <Input
                          placeholder="Enter your name"
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          required
                          className="h-10 text-xs rounded-lg"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs font-semibold text-gray-700">
                            Mobile Number <span className="text-red-500">*</span>
                          </Label>
                          <span
                            className={`text-[10px] ${
                              contactPhone.replace(/\D/g, "").length === 10
                                ? "text-emerald-600 font-bold"
                                : "text-gray-400"
                            }`}
                          >
                            {contactPhone.replace(/\D/g, "").length}/10 digits
                          </span>
                        </div>
                        <div className="flex gap-1.5">
                          <span className="h-10 px-2.5 bg-gray-100 border border-gray-200 rounded-lg flex items-center text-xs font-semibold text-gray-700">
                            +91
                          </span>
                          <Input
                            type="tel"
                            placeholder="Enter 10-digit mobile number"
                            value={contactPhone}
                            onChange={(e) => {
                              const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 10);
                              setContactPhone(digitsOnly);
                            }}
                            maxLength={10}
                            pattern="[0-9]{10}"
                            required
                            className="h-10 text-xs rounded-lg flex-1 font-mono tracking-wider"
                          />
                        </div>
                        {contactPhone.length > 0 && contactPhone.replace(/\D/g, "").length < 10 && (
                          <p className="text-[10px] text-amber-600 font-medium">
                            Mobile number must be exactly 10 digits ({10 - contactPhone.replace(/\D/g, "").length} more needed)
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-gray-700">Email (Optional)</Label>
                        <Input
                          type="email"
                          placeholder="Enter your email"
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          className="h-10 text-xs rounded-lg"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 cursor-pointer pt-1 text-xs text-gray-600">
                      <input
                        type="checkbox"
                        checked={hideContact}
                        onChange={(e) => setHideContact(e.target.checked)}
                        className="rounded border-gray-300 text-[#2b2b2b]"
                      />
                      <span>I prefer to hide my contact details and let contractors contact me through Screww</span>
                    </label>
                  </div>

                  {/* Form Footer Action Buttons */}
                  <div className="flex items-center justify-between pt-2">
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => navigate("/")}
                      className="text-xs font-semibold text-gray-500"
                    >
                      Cancel
                    </Button>
                    <div className="flex gap-3">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => toast.info("Draft saved locally.")}
                        className="text-xs font-bold h-10 px-5 rounded-lg border-gray-300 text-gray-700"
                      >
                        Save Draft
                      </Button>
                      <Button
                        type="submit"
                        disabled={isSubmitting}
                        className="bg-[#2b2b2b] hover:bg-[#1a1a1a] text-white text-xs font-bold h-10 px-7 rounded-lg shadow-sm transition-colors"
                      >
                        {isSubmitting ? "Posting..." : "Post Project"}
                      </Button>
                    </div>
                  </div>

                  <div className="text-center text-xs text-gray-400 pt-2">
                    Your information is safe and secure with us.
                  </div>

                </form>
              </div>

              {/* ── Right Sidebar: Benefits & Tips Cards (Reference: 3.png) ── */}
              <div className="space-y-6">

                {/* Card 1: Project Posting Benefits */}
                <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-4">
                  <h3 className="font-display font-bold text-sm text-gray-900">Project Posting Benefits</h3>
                  <div className="space-y-4 text-xs">
                    <div>
                      <p className="font-bold text-gray-900">Receive Multiple Quotes</p>
                      <p className="text-gray-500 mt-0.5">Get competitive quotes from interested contractors</p>
                    </div>

                    <div>
                      <p className="font-bold text-gray-900">Verified Professionals</p>
                      <p className="text-gray-500 mt-0.5">Only verified and experienced contractors will contact you</p>
                    </div>

                    <div>
                      <p className="font-bold text-gray-900">Save Time & Effort</p>
                      <p className="text-gray-500 mt-0.5">Let contractors come to you, save time in searching</p>
                    </div>

                    <div>
                      <p className="font-bold text-gray-900">100% Free Service</p>
                      <p className="text-gray-500 mt-0.5">Posting a project is completely free with no hidden charges</p>
                    </div>
                  </div>
                </div>

                {/* Card 2: Tips for Better Responses */}
                <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-3">
                  <h3 className="font-display font-bold text-sm text-gray-900">Tips for Better Responses</h3>
                  <div className="space-y-2 text-xs text-gray-600">
                    <p>Provide clear project details</p>
                    <p>Add accurate measurements</p>
                    <p>Mention your budget range</p>
                    <p>Share reference photos</p>
                    <p>Be specific about requirements</p>
                  </div>
                </div>

                {/* Card 3: What happens next? */}
                <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-3">
                  <h3 className="font-display font-bold text-sm text-gray-900">What happens next?</h3>
                  <div className="space-y-2 text-xs text-gray-600">
                    <p>1. You post your project details</p>
                    <p>2. Interested contractors will send their quotes</p>
                    <p>3. Compare quotes, reviews & ratings</p>
                    <p>4. Choose the best contractor and start your project</p>
                  </div>
                </div>

                {/* Card 4: Need Help? */}
                <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-xs space-y-3">
                  <h3 className="font-display font-bold text-sm text-gray-900">Need Help?</h3>
                  <p className="text-xs text-gray-500">
                    Our support team is here to assist you with any questions.
                  </p>
                  <Button 
                    variant="outline" 
                    onClick={() => setIsSupportModalOpen(true)}
                    className="w-full text-xs font-semibold gap-2 border-gray-200 hover:bg-gray-50"
                  >
                    <Headphones className="h-3.5 w-3.5 text-gray-500" /> Contact Support
                  </Button>
                </div>

              </div>
            </div>
          )}
        </div>
      </div>

      <SupportModal
        isOpen={isSupportModalOpen}
        onClose={() => setIsSupportModalOpen(false)}
        defaultCategory="Project & Quotes Help"
      />
    </Layout>
  );
};

export default JobBoard;
