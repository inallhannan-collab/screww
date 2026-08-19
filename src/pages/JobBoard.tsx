import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { trades, indianCities } from "@/data/seedData";
import {
  MapPin, Clock, IndianRupee, HardHat, Plus, Search, Filter,
  CheckCircle, Flame, Calendar, Phone, User, Send, Briefcase,
  Star, X, ChevronDown, ChevronUp, Bell, Loader2, ArrowRight,
  ShieldCheck, Lock, CheckCircle2, Sparkles, AlertCircle
} from "lucide-react";
import Loading from "@/components/Loading";
import { Link } from "react-router-dom";

const fadeUp = {
  hidden: { opacity: 0, y: 0 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.35 } },
};

const urgencyColors: Record<string, string> = {
  "Immediate":  "bg-red-100 text-red-700 border-red-200",
  "This Week":  "bg-amber-100 text-amber-700 border-amber-200",
  "This Month": "bg-blue-100 text-blue-700 border-blue-200",
  "Flexible":   "bg-emerald-100 text-emerald-700 border-emerald-200",
};

const urgencyIcons: Record<string, React.ReactNode> = {
  "Immediate":  <Flame className="h-3 w-3" />,
  "This Week":  <Clock className="h-3 w-3" />,
  "This Month": <Calendar className="h-3 w-3" />,
  "Flexible":   <CheckCircle className="h-3 w-3" />,
};

const JobBoard = () => {
  const { user, role } = useAuth();
  const queryClient = useQueryClient();

  const isContractorOrSupplier = role === "contractor" || role === "supplier" || role === "admin";

  // Filters (for contractors browsing projects)
  const [filterTrade, setFilterTrade] = useState("All Trades");
  const [filterCity, setFilterCity] = useState("");
  const [filterSearch, setFilterSearch] = useState("");

  // Post form state
  const [showModalForm, setShowModalForm] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    trade_needed: "",
    city: "",
    budget_range: "",
    urgency: "Flexible",
    post_type: "contractor",
    homeowner_phone: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Expanded project card
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Track which projects this contractor already expressed interest in
  const [myInterests, setMyInterests] = useState<Set<string>>(new Set());

  // Fetch all open projects (only needed for contractors/suppliers/admins)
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
    enabled: isContractorOrSupplier,
  });

  // Fetch my posted projects (for homeowners)
  const { data: myPostedProjects, isLoading: isLoadingMine } = useQuery({
    queryKey: ["my-posted-projects", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("job_posts")
        .select("*")
        .eq("homeowner_id", user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!user && !isContractorOrSupplier,
  });

  // Fetch contractor's expressed interests
  useEffect(() => {
    const fetchMyInterests = async () => {
      if (!user || !isContractorOrSupplier) return;
      const { data } = await supabase
        .from("job_interests")
        .select("job_id")
        .eq("contractor_id", user.id);
      if (data) {
        setMyInterests(new Set(data.map((d: any) => d.job_id)));
      }
    };
    fetchMyInterests();
  }, [user, isContractorOrSupplier]);

  // Filter projects for contractor view
  const filtered = (allProjects || []).filter((job: any) => {
    const matchSearch =
      job.title.toLowerCase().includes(filterSearch.toLowerCase()) ||
      job.description?.toLowerCase().includes(filterSearch.toLowerCase()) ||
      job.trade_needed.toLowerCase().includes(filterSearch.toLowerCase());
    const matchTrade =
      filterTrade === "All Trades" ||
      job.trade_needed.toLowerCase() === filterTrade.toLowerCase();
    const matchCity =
      !filterCity ||
      filterCity === "All Cities" ||
      job.city.toLowerCase().includes(filterCity.toLowerCase());
    return matchSearch && matchTrade && matchCity;
  });

  // Submit a new project post
  const handlePostProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error("Please log in or sign up to post your project.");
      return;
    }
    if (!form.title || !form.trade_needed || !form.city) {
      toast.error("Please fill in project title, trade needed, and city.");
      return;
    }
    setIsSubmitting(true);
    try {
      const { error } = await supabase.from("job_posts").insert({
        homeowner_id: user.id,
        homeowner_name: user.user_metadata?.full_name || user.email || "",
        homeowner_phone: form.homeowner_phone,
        title: form.title,
        description: form.description,
        trade_needed: form.trade_needed,
        city: form.city,
        budget_range: form.budget_range,
        urgency: form.urgency,
        post_type: form.post_type,
        status: "open",
      });
      if (error) throw error;
      toast.success("Project posted successfully! Nearby verified professionals will be notified.");
      queryClient.invalidateQueries({ queryKey: ["my-posted-projects"] });
      queryClient.invalidateQueries({ queryKey: ["all-job-posts"] });
      setShowModalForm(false);
      setForm({
        title: "", description: "", trade_needed: "", city: "",
        budget_range: "", urgency: "Flexible", post_type: "contractor",
        homeowner_phone: "",
      });
    } catch (err: any) {
      toast.error(err.message || "Failed to post project. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Express interest (contractor only)
  const handleInterest = async (jobId: string) => {
    if (!user) {
      toast.error("Please log in as a contractor to express interest.");
      return;
    }
    if (myInterests.has(jobId)) {
      const { error } = await supabase
        .from("job_interests")
        .delete()
        .eq("job_id", jobId)
        .eq("contractor_id", user.id);
      if (!error) {
        setMyInterests((prev) => { const s = new Set(prev); s.delete(jobId); return s; });
        queryClient.invalidateQueries({ queryKey: ["all-job-posts"] });
        toast.info("Interest withdrawn.");
      }
    } else {
      const { error } = await supabase.from("job_interests").insert({
        job_id: jobId,
        contractor_id: user.id,
        message: "",
      });
      if (!error) {
        setMyInterests((prev) => new Set(prev).add(jobId));
        queryClient.invalidateQueries({ queryKey: ["all-job-posts"] });
        toast.success("Interest expressed! The client will see your profile.");
      } else if (error.code === "23505") {
        toast.info("You've already expressed interest in this project.");
      } else {
        toast.error("Failed to express interest.");
      }
    }
  };

  const timeAgo = (ts: string) => {
    const diff = Date.now() - new Date(ts).getTime();
    const h = Math.floor(diff / 3600000);
    if (h < 1) return "Just now";
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  };

  return (
    <Layout>
      {/* Hero Header */}
      <section className="relative overflow-hidden bg-primary py-12 md:py-16">
        <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary/95 to-[hsl(224,58%,18%)]" />
        <div
          className="absolute inset-0 opacity-10 pointer-events-none"
          style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg width='48' height='48' viewBox='0 0 48 48' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%2360a5fa' fill-opacity='0.4'%3E%3Cpath d='M0 0h24v24H0zM24 24h24v24H24z'/%3E%3Cpath d='M24 0h24v24H24zM0 24h24v24H0z' fill='%233b82f6' fill-opacity='0.2'/%3E%3C/g%3E%3C/svg%3E")`,
          }}
        />
        <div className="container relative z-10 text-center">
          <motion.div initial="hidden" animate="visible" variants={fadeUp}>
            {isContractorOrSupplier ? (
              <>
                <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-sm text-white mb-4 backdrop-blur-sm">
                  <Bell className="h-4 w-4 text-accent" /> Live Project Board — Contractor Opportunities
                </div>
                <h1 className="font-display text-3xl font-extrabold tracking-tight text-white md:text-5xl lg:text-6xl leading-[1.1]">
                  Browse Projects. Find <span className="text-accent">New Work.</span>
                </h1>
                <p className="mt-3 text-white/90 font-medium text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
                  Open projects posted by clients in your city. Express interest to connect with homeowners directly.
                </p>
                <div className="mt-6 flex justify-center">
                  <Button
                    onClick={() => setShowModalForm(true)}
                    className="bg-white text-primary hover:bg-white/90 font-bold px-8 h-12 text-base shadow-xl"
                  >
                    <Plus className="h-5 w-5 mr-2" /> Post a Subcontract Project
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-sm text-white mb-4 backdrop-blur-sm">
                  <Sparkles className="h-4 w-4 text-accent" /> Connect with Verified Professionals
                </div>
                <h1 className="font-display text-3xl font-extrabold tracking-tight text-white md:text-5xl lg:text-6xl leading-[1.1]">
                  Post Your Project. Get <span className="text-accent">Quick Responses.</span>
                </h1>
                <p className="mt-3 text-white/90 font-medium text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
                  Tell us what work you need done. Verified local contractors & suppliers in your area will see your requirement and respond.
                </p>
              </>
            )}
          </motion.div>
        </div>
      </section>

      {/* Main Content Area */}
      <div className="container py-10">
        {isContractorOrSupplier ? (
          /* =========================================================================
             CONTRACTOR & SUPPLIER VIEW: Browse Open Projects with Filters & Response
             ========================================================================= */
          <div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-foreground flex items-center gap-2">
                  <Briefcase className="h-6 w-6 text-primary" /> Open Client Projects
                </h2>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {filtered.length} open {filtered.length === 1 ? "project" : "projects"} available
                  {filterCity && filterCity !== "All Cities" ? ` in ${filterCity}` : " across India"}
                </p>
              </div>
              <Button
                onClick={() => setShowModalForm(true)}
                className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold shadow-md shadow-primary/25 shrink-0"
              >
                <Plus className="h-4 w-4 mr-1.5" /> Post a Project
              </Button>
            </div>

            {/* Filter Bar */}
            <div className="sticky top-16 z-20 bg-background/95 backdrop-blur-md border border-border/60 rounded-2xl p-3 mb-8 flex flex-wrap items-center gap-2 shadow-sm">
              <div className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground uppercase tracking-wider shrink-0">
                <Filter className="h-3.5 w-3.5 text-primary" /> Filter:
              </div>

              <div className="flex items-center gap-2 flex-1 min-w-[160px] bg-muted/40 rounded-xl px-3 h-9">
                <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <input
                  placeholder="Search projects..."
                  value={filterSearch}
                  onChange={(e) => setFilterSearch(e.target.value)}
                  className="bg-transparent border-0 outline-none text-xs font-medium w-full text-foreground placeholder:text-muted-foreground"
                />
              </div>

              <Select value={filterTrade} onValueChange={setFilterTrade}>
                <SelectTrigger className="h-9 w-[140px] rounded-xl text-xs font-semibold bg-muted/50 border-border">
                  <SelectValue placeholder="All Trades" />
                </SelectTrigger>
                <SelectContent>
                  {trades.map((t) => (
                    <SelectItem key={t} value={t} className="text-xs">{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={filterCity || "All Cities"} onValueChange={(v) => setFilterCity(v === "All Cities" ? "" : v)}>
                <SelectTrigger className="h-9 w-[140px] rounded-xl text-xs font-semibold bg-muted/50 border-border">
                  <SelectValue placeholder="All Cities" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All Cities" className="text-xs">All Cities</SelectItem>
                  {indianCities.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {(filterTrade !== "All Trades" || filterCity || filterSearch) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => { setFilterTrade("All Trades"); setFilterCity(""); setFilterSearch(""); }}
                  className="h-9 text-xs text-muted-foreground rounded-xl"
                >
                  Reset
                </Button>
              )}
            </div>

            {isLoadingAll ? (
              <Loading message="Loading open projects..." className="py-20" />
            ) : filtered.length === 0 ? (
              <div className="py-20 text-center space-y-3 bg-muted/20 rounded-3xl border border-dashed p-10">
                <Briefcase className="h-12 w-12 text-muted-foreground/30 mx-auto" />
                <p className="text-lg text-muted-foreground font-medium">No projects found matching your criteria.</p>
                <p className="text-sm text-muted-foreground">New project requirements will appear here as soon as clients post them.</p>
              </div>
            ) : (
              <motion.div
                initial="hidden"
                animate="visible"
                variants={{ visible: { transition: { staggerChildren: 0.07 } } }}
                className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
              >
                {filtered.map((job: any) => {
                  const isExpanded = expandedId === job.id;
                  const hasInterest = myInterests.has(job.id);
                  const isNew = Date.now() - new Date(job.created_at).getTime() < 48 * 3600000;

                  return (
                    <motion.div key={job.id} variants={fadeUp}>
                      <Card className="group overflow-hidden border shadow-sm hover:shadow-lg transition-all duration-300 bg-card flex flex-col h-full">
                        <div className={`h-1.5 w-full ${
                          job.urgency === "Immediate" ? "bg-red-500" :
                          job.urgency === "This Week" ? "bg-amber-500" :
                          "bg-primary"
                        }`} />

                        <CardContent className="p-5 flex-1 flex flex-col gap-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap mb-1">
                                <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-bold uppercase tracking-wider shrink-0">
                                  <HardHat className="h-2.5 w-2.5 mr-1" />
                                  {job.trade_needed}
                                </Badge>
                                {isNew && (
                                  <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 text-[10px] font-bold uppercase tracking-wider shrink-0">
                                    New
                                  </Badge>
                                )}
                              </div>
                              <h3 className="font-display font-bold text-foreground text-base leading-snug group-hover:text-primary transition-colors line-clamp-2">
                                {job.title}
                              </h3>
                            </div>
                            <span className="text-[10px] text-muted-foreground font-medium shrink-0 mt-1">
                              {timeAgo(job.created_at)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-lg border ${urgencyColors[job.urgency] || urgencyColors["Flexible"]}`}>
                              {urgencyIcons[job.urgency]} {job.urgency}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground font-medium bg-muted/50 px-2 py-1 rounded-lg">
                              <MapPin className="h-2.5 w-2.5 text-primary" /> {job.city}
                            </span>
                            {job.budget_range && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-primary font-bold bg-primary/5 px-2 py-1 rounded-lg border border-primary/10">
                                <IndianRupee className="h-2.5 w-2.5" /> {job.budget_range}
                              </span>
                            )}
                          </div>

                          {job.description && (
                            <div>
                              <p className={`text-xs text-muted-foreground leading-relaxed ${isExpanded ? "" : "line-clamp-2"}`}>
                                {job.description}
                              </p>
                              {job.description.length > 100 && (
                                <button
                                  onClick={() => setExpandedId(isExpanded ? null : job.id)}
                                  className="text-[10px] text-primary font-semibold hover:underline flex items-center gap-0.5 mt-1"
                                >
                                  {isExpanded ? <><ChevronUp className="h-3 w-3" /> Less</> : <><ChevronDown className="h-3 w-3" /> More</>}
                                </button>
                              )}
                            </div>
                          )}

                          <div className="flex items-center justify-between pt-2 border-t border-border/50 text-[11px] text-muted-foreground">
                            <span className="flex items-center gap-1 font-medium">
                              <User className="h-3 w-3 text-primary" />
                              {job.homeowner_name || "Client"}
                            </span>
                            <span className="flex items-center gap-1 font-medium">
                              <Star className="h-3 w-3 text-amber-500" />
                              {job.interested_count} interested
                            </span>
                          </div>

                          <Button
                            onClick={() => handleInterest(job.id)}
                            className={`w-full h-10 font-bold rounded-xl text-sm transition-all ${
                              hasInterest
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-red-50 hover:text-red-600 hover:border-red-300"
                                : "bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm shadow-primary/20"
                            }`}
                          >
                            {hasInterest ? (
                              <><CheckCircle className="h-4 w-4 mr-1.5" /> Interested — Tap to Withdraw</>
                            ) : (
                              <><Send className="h-4 w-4 mr-1.5" /> I'm Interested</>
                            )}
                          </Button>
                        </CardContent>
                      </Card>
                    </motion.div>
                  );
                })}
              </motion.div>
            )}
          </div>
        ) : (
          /* =========================================================================
             REGULAR USER & HOMEOWNER VIEW: Post Form + Private My Posted Projects
             ========================================================================= */
          <div className="max-w-3xl mx-auto space-y-12">
            {/* Embedded Post a Project Form Card */}
            <Card className="border shadow-xl rounded-3xl overflow-hidden bg-card">
              <div className="h-2 w-full bg-gradient-to-r from-primary via-blue-500 to-primary" />
              <CardHeader className="p-6 md:p-8 pb-4">
                <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-bold text-primary mb-2">
                  <Plus className="h-3.5 w-3.5" /> Project Posting Form
                </div>
                <CardTitle className="font-display text-2xl md:text-3xl font-extrabold text-foreground">
                  Describe Your Requirement
                </CardTitle>
                <CardDescription className="text-base text-muted-foreground">
                  Fill in the details below to notify verified professionals in your city.
                </CardDescription>
              </CardHeader>

              <CardContent className="p-6 md:p-8 pt-0">
                <form onSubmit={handlePostProject} className="space-y-5">
                  {/* Title */}
                  <div className="space-y-1.5">
                    <Label htmlFor="post-title" className="font-semibold text-foreground">Project Title *</Label>
                    <Input
                      id="post-title"
                      placeholder="e.g. Need licensed electrician for complete rewiring"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      required
                      className="h-12 text-sm rounded-xl"
                    />
                  </div>

                  {/* Trade Needed & City */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="font-semibold text-foreground">Trade / Specialist Needed *</Label>
                      <Select value={form.trade_needed} onValueChange={(v) => setForm({ ...form, trade_needed: v })}>
                        <SelectTrigger className="h-12 rounded-xl text-sm">
                          <SelectValue placeholder="Select trade..." />
                        </SelectTrigger>
                        <SelectContent>
                          {trades.filter(t => t !== "All Trades").map((t) => (
                            <SelectItem key={t} value={t} className="text-sm">{t}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="font-semibold text-foreground">Your City / Location *</Label>
                      <Select value={form.city} onValueChange={(v) => setForm({ ...form, city: v })}>
                        <SelectTrigger className="h-12 rounded-xl text-sm">
                          <SelectValue placeholder="Select city..." />
                        </SelectTrigger>
                        <SelectContent>
                          {indianCities.map((c) => (
                            <SelectItem key={c} value={c} className="text-sm">{c}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Description */}
                  <div className="space-y-1.5">
                    <Label htmlFor="post-desc" className="font-semibold text-foreground">Project Scope & Details</Label>
                    <Textarea
                      id="post-desc"
                      placeholder="Provide any details like room size, materials required, timeline, or specific preferences..."
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      className="min-h-[110px] resize-none text-sm rounded-xl"
                    />
                  </div>

                  {/* Budget Range & Urgency */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="font-semibold text-foreground">Estimated Budget</Label>
                      <Select value={form.budget_range} onValueChange={(v) => setForm({ ...form, budget_range: v })}>
                        <SelectTrigger className="h-12 rounded-xl text-sm">
                          <SelectValue placeholder="Select budget..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Under ₹10,000">Under ₹10,000</SelectItem>
                          <SelectItem value="₹10,000–₹50,000">₹10,000–₹50,000</SelectItem>
                          <SelectItem value="₹50,000–₹2,00,000">₹50k–₹2 Lakhs</SelectItem>
                          <SelectItem value="₹2,00,000+">₹2 Lakhs+</SelectItem>
                          <SelectItem value="Negotiable">Negotiable</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="font-semibold text-foreground">When Do You Need This Started?</Label>
                      <Select value={form.urgency} onValueChange={(v) => setForm({ ...form, urgency: v })}>
                        <SelectTrigger className="h-12 rounded-xl text-sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Immediate">🔥 Immediate (within 48h)</SelectItem>
                          <SelectItem value="This Week">⏰ This Week</SelectItem>
                          <SelectItem value="This Month">📅 This Month</SelectItem>
                          <SelectItem value="Flexible">✅ Flexible Timeline</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Contact Phone */}
                  <div className="space-y-1.5">
                    <Label htmlFor="post-phone" className="font-semibold text-foreground">Contact Phone (Optional)</Label>
                    <div className="relative">
                      <Phone className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="post-phone"
                        placeholder="+91 98765 43210"
                        value={form.homeowner_phone}
                        onChange={(e) => setForm({ ...form, homeowner_phone: e.target.value })}
                        className="pl-11 h-12 rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  {/* Looking for */}
                  <div className="space-y-2">
                    <Label className="font-semibold text-foreground">Looking For</Label>
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { id: "contractor", label: "Trade Contractor" },
                        { id: "supplier", label: "Material Supplier" },
                        { id: "both", label: "Both" },
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setForm({ ...form, post_type: t.id })}
                          className={`py-3 px-3 rounded-xl text-xs font-bold border-2 transition-all ${
                            form.post_type === t.id
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border text-muted-foreground hover:border-primary/40"
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Privacy notice */}
                  <div className="p-4 rounded-2xl bg-muted/40 border border-border flex items-start gap-3 text-xs text-muted-foreground">
                    <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-foreground">Privacy Protection:</span> Your requirement is only shared with verified professionals in your city. Other clients cannot see your postings.
                    </div>
                  </div>

                  {!user ? (
                    <div className="space-y-3 pt-2">
                      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-sm font-medium flex items-center gap-2">
                        <AlertCircle className="h-5 w-5 shrink-0" />
                        <span>Please log in to publish your project and connect with contractors.</span>
                      </div>
                      <Link to="/auth?mode=signup" className="block">
                        <Button className="w-full h-12 bg-primary text-primary-foreground hover:bg-primary/90 font-bold rounded-xl text-base shadow-md">
                          Sign Up / Log In to Post
                        </Button>
                      </Link>
                    </div>
                  ) : (
                    <Button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full h-12 bg-primary text-primary-foreground hover:bg-primary/90 font-bold text-base shadow-lg shadow-primary/25 rounded-xl mt-4"
                    >
                      {isSubmitting ? (
                        <><Loader2 className="h-5 w-5 mr-2 animate-spin" /> Publishing Project...</>
                      ) : (
                        <><Send className="h-5 w-5 mr-2" /> Post Project Now</>
                      )}
                    </Button>
                  )}
                </form>
              </CardContent>
            </Card>

            {/* My Posted Projects Section (For logged in homeowners) */}
            {user && (
              <div className="space-y-6 pt-4">
                <div className="flex items-center justify-between border-b pb-4">
                  <div>
                    <h3 className="font-display text-2xl font-bold text-foreground">
                      My Posted Projects
                    </h3>
                    <p className="text-sm text-muted-foreground mt-0.5">
                      Track responses from interested contractors & suppliers
                    </p>
                  </div>
                  <Badge variant="outline" className="px-3 py-1 font-bold text-primary border-primary/20 bg-primary/5">
                    {myPostedProjects?.length || 0} Posted
                  </Badge>
                </div>

                {isLoadingMine ? (
                  <Loading message="Loading your projects..." className="py-12" />
                ) : !myPostedProjects || myPostedProjects.length === 0 ? (
                  <Card className="border border-dashed p-10 text-center rounded-3xl bg-muted/20">
                    <Briefcase className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                    <p className="text-foreground font-semibold">You haven't posted any projects yet.</p>
                    <p className="text-xs text-muted-foreground mt-1">Use the form above to post your first project.</p>
                  </Card>
                ) : (
                  <div className="grid gap-4">
                    {myPostedProjects.map((proj: any) => (
                      <Card key={proj.id} className="border shadow-sm p-6 rounded-2xl bg-card hover:shadow-md transition-shadow">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-bold uppercase tracking-wider">
                              {proj.trade_needed}
                            </Badge>
                            <Badge variant="outline" className="text-[10px] uppercase font-semibold">
                              Status: {proj.status}
                            </Badge>
                            <span className="text-xs text-muted-foreground">
                              Posted {timeAgo(proj.created_at)}
                            </span>
                          </div>
                          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                            <CheckCircle2 className="h-4 w-4" />
                            {proj.interested_count} Contractor{proj.interested_count === 1 ? "" : "s"} Interested
                          </div>
                        </div>

                        <h4 className="font-bold text-foreground text-lg mb-1">{proj.title}</h4>
                        {proj.description && (
                          <p className="text-xs text-muted-foreground leading-relaxed mb-3">{proj.description}</p>
                        )}

                        <div className="flex flex-wrap items-center gap-3 text-xs pt-3 border-t border-border/50 text-muted-foreground">
                          <span className="flex items-center gap-1 font-medium">
                            <MapPin className="h-3.5 w-3.5 text-primary" /> {proj.city}
                          </span>
                          {proj.budget_range && (
                            <span className="flex items-center gap-1 font-bold text-primary">
                              <IndianRupee className="h-3.5 w-3.5" /> {proj.budget_range}
                            </span>
                          )}
                          <span className="flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" /> Urgency: {proj.urgency}
                          </span>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal for Contractor Subcontract Posting */}
      <AnimatePresence>
        {showModalForm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            onClick={(e) => { if (e.target === e.currentTarget) setShowModalForm(false); }}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="bg-card w-full max-w-xl rounded-2xl shadow-2xl border border-border overflow-y-auto max-h-[90vh]"
            >
              <div className="flex items-center justify-between p-6 border-b">
                <div>
                  <h2 className="font-display text-xl font-bold text-foreground">Post a Project Requirement</h2>
                  <p className="text-sm text-muted-foreground mt-0.5">Publish subcontract or material needs</p>
                </div>
                <button onClick={() => setShowModalForm(false)} className="p-2 rounded-lg hover:bg-muted text-muted-foreground">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handlePostProject} className="p-6 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="modal-title">Project Title *</Label>
                  <Input
                    id="modal-title"
                    placeholder="e.g. Need mason for wall tiling work"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    required
                    className="h-11"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Trade Needed *</Label>
                    <Select value={form.trade_needed} onValueChange={(v) => setForm({ ...form, trade_needed: v })}>
                      <SelectTrigger className="h-11">
                        <SelectValue placeholder="Select trade..." />
                      </SelectTrigger>
                      <SelectContent>
                        {trades.filter(t => t !== "All Trades").map((t) => (
                          <SelectItem key={t} value={t}>{t}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>City *</Label>
                    <Select value={form.city} onValueChange={(v) => setForm({ ...form, city: v })}>
                      <SelectTrigger className="h-11">
                        <SelectValue placeholder="Select city..." />
                      </SelectTrigger>
                      <SelectContent>
                        {indianCities.map((c) => (
                          <SelectItem key={c} value={c}>{c}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="modal-desc">Description</Label>
                  <Textarea
                    id="modal-desc"
                    placeholder="Describe scope, materials needed, requirements..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="min-h-[90px] resize-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Budget Range</Label>
                    <Select value={form.budget_range} onValueChange={(v) => setForm({ ...form, budget_range: v })}>
                      <SelectTrigger className="h-11">
                        <SelectValue placeholder="Budget..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Under ₹10,000">Under ₹10,000</SelectItem>
                        <SelectItem value="₹10,000–₹50,000">₹10,000–₹50,000</SelectItem>
                        <SelectItem value="₹50,000–₹2,00,000">₹50k–₹2 Lakhs</SelectItem>
                        <SelectItem value="₹2,00,000+">₹2 Lakhs+</SelectItem>
                        <SelectItem value="Negotiable">Negotiable</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Urgency</Label>
                    <Select value={form.urgency} onValueChange={(v) => setForm({ ...form, urgency: v })}>
                      <SelectTrigger className="h-11">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Immediate">🔥 Immediate</SelectItem>
                        <SelectItem value="This Week">⏰ This Week</SelectItem>
                        <SelectItem value="This Month">📅 This Month</SelectItem>
                        <SelectItem value="Flexible">✅ Flexible</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-12 bg-primary text-primary-foreground hover:bg-primary/90 font-bold text-base shadow-md rounded-xl mt-2"
                >
                  {isSubmitting ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Posting...</>
                  ) : (
                    <><Send className="h-4 w-4 mr-2" /> Post Project</>
                  )}
                </Button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Layout>
  );
};

export default JobBoard;
