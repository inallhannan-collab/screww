import { useState, useEffect } from "react";
import { useAuth, isValidUUID } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useQueryClient } from "@tanstack/react-query";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import Layout from "@/components/Layout";
import { toast } from "sonner";
import { CheckCircle2, Clock, MessageSquare, Star, ArrowRight, Loader2, ShieldCheck, LogOut, XCircle, Phone, AlertTriangle, Edit, Users, Briefcase, Plus, Eye } from "lucide-react";
import ScrewwIcon from "@/components/ScrewwIcon";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate, useSearchParams } from "react-router-dom";
import StatusTracker from "@/components/StatusTracker";
import SupportModal from "@/components/SupportModal";
import ContractorResponsesModal from "@/components/ContractorResponsesModal";
import { parseJobBrief, formatRelativeTime } from "@/lib/projectBriefParser";
import {
  getBriefApprovalState,
  handleApproveProjectRequest,
  handleRejectProjectRequest,
  getProjectCompletionState,
  handleConfirmProjectCompletion,
  handleRaiseProjectConcern,
  handleAutoConfirmProjectCompletion,
} from "@/lib/projectApprovals";
import { createNotification } from "@/services/notificationService";
import { isGenericContractorName } from "@/lib/contractorUtils";

const getContractorDisplayName = (req: any): string => {
  const bName = req?.contractor_profiles?.business_name;
  if (bName && !isGenericContractorName(bName)) return bName.trim();
  return req?.title || "Contractor";
};

interface RequestWithContractor {
  id: string;
  title: string;
  description: string;
  status: string;
  created_at: string;
  contractor_id: string;
  contractor_profiles: {
    business_name: string;
    category: string;
  };
  contractor_reviews?: {
    id: string;
    rating: number;
    feedback: string;
  }[];
}

interface MaterialInquiry {
  id: string;
  supplier_id: string;
  type: string;
  status: string;
  message: string;
  created_at: string;
  supplier_profiles: {
    business_name: string;
  };
  supplier_reviews?: {
    id: string;
    rating: number;
    feedback: string;
  }[];
}

const HomeownerDashboard = () => {
  const { user, role, signOut } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const [postedJobs, setPostedJobs] = useState<any[]>([]);
  const [responsesProject, setResponsesProject] = useState<any | null>(null);
  const [requests, setRequests] = useState<RequestWithContractor[]>([]);
  const [inquiries, setInquiries] = useState<MaterialInquiry[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Review Dialog State
  const [isReviewDialogOpen, setIsReviewDialogOpen] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<RequestWithContractor | null>(null);
  
  // Material Review Dialog State (Supplier)
  const [isMaterialReviewOpen, setIsMaterialReviewOpen] = useState(false);
  const [selectedInquiry, setSelectedInquiry] = useState<MaterialInquiry | null>(null);
  
  const [rating, setRating] = useState(5);
  const [feedback, setFeedback] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [expandedBriefId, setExpandedBriefId] = useState<string | null>(null);

  // Concern / Snag List Dialog State
  const [concernRequest, setConcernRequest] = useState<any | null>(null);
  const [concernText, setConcernText] = useState("");
  const [isSubmittingConcern, setIsSubmittingConcern] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [declineTargetRequest, setDeclineTargetRequest] = useState<any | null>(null);
  const [homeownerDeclineReason, setHomeownerDeclineReason] = useState("");
  const [isSubmittingDecline, setIsSubmittingDecline] = useState(false);

  useEffect(() => {
    if (
      user && (
        role === "contractor" ||
        user?.user_metadata?.role === "contractor" ||
        Boolean(localStorage.getItem(`screww_contractor_profile_${user.id}`))
      )
    ) {
      navigate("/contractor-dashboard", { replace: true });
      return;
    }
    if (user) {
      fetchRequests();
    }
  }, [user, role, navigate]);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      if (!user?.id || !isValidUUID(user.id)) {
        setRequests([]);
        setInquiries([]);
        setLoading(false);
        return;
      }
      
      // Fetch contractor requests
      const { data: requestData, error: requestError } = await supabase
        .from("project_requests")
        .select(`
          *,
          contractor_profiles (
            business_name,
            category
          ),
          contractor_reviews (
            id,
            rating,
            feedback
          )
        `)
        .eq("homeowner_id", user?.id)
        .order("created_at", { ascending: false });

      if (requestError) throw requestError;
      setRequests(requestData as any);

      // Fetch material inquiries
      const { data: inquiryData, error: inquiryError } = await supabase
        .from("supplier_requests")
        .select(`
          *,
          supplier_profiles (
            business_name
          ),
          supplier_reviews (
            id,
            rating,
            feedback
          )
        `)
        .eq("customer_id", user?.id)
        .order("created_at", { ascending: false });

      if (inquiryError) throw inquiryError;
      setInquiries(inquiryData as any);

      // Fetch homeowner's posted projects and contractor responses
      const storedIds: string[] = (() => {
        try {
          return JSON.parse(localStorage.getItem("screww_my_posted_job_ids") || "[]");
        } catch {
          return [];
        }
      })();

      const orConditions: string[] = [];
      if (user?.id && isValidUUID(user.id)) {
        orConditions.push(`homeowner_id.eq.${user.id}`);
      }
      const cleanPhone = (user?.user_metadata?.phone || (user as any)?.phone || "").replace(/\D/g, "").slice(-10);
      if (cleanPhone && cleanPhone.length === 10) {
        orConditions.push(`homeowner_phone.eq.${cleanPhone}`);
      }
      if (storedIds.length > 0) {
        orConditions.push(`id.in.(${storedIds.join(",")})`);
      }

      let jobsList: any[] = [];
      if (orConditions.length > 0) {
        const { data: jobsData, error: jobsError } = await supabase
          .from("job_posts")
          .select("*")
          .or(orConditions.join(","))
          .neq("status", "cancelled")
          .neq("status", "removed")
          .order("created_at", { ascending: false });

        if (!jobsError && jobsData) {
          jobsList = jobsData;
        }
      }

      if (jobsList.length > 0) {
        const jobIds = jobsList.map((j) => j.id);
        const { data: interestsData } = await supabase
          .from("job_interests")
          .select("id, job_id, contractor_id, created_at")
          .in("job_id", jobIds);

        const countMap: Record<string, number> = {};
        if (interestsData) {
          interestsData.forEach((item: any) => {
            countMap[item.job_id] = (countMap[item.job_id] || 0) + 1;
          });
        }

        jobsList = jobsList.map((j) => {
          let localCount = 0;
          try {
            const local = JSON.parse(localStorage.getItem(`screww_job_interests_${j.id}`) || "[]");
            if (Array.isArray(local)) localCount = local.length;
          } catch {}
          const totalCount = Math.max(countMap[j.id] || 0, j.interested_count || 0, localCount);
          return { ...j, interested_count: totalCount };
        });
      }
      setPostedJobs(jobsList);

    } catch (error: any) {
      console.error("Error fetching homeowner data:", error);
      toast.error("Failed to load your data");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitReview = async () => {
    if (!selectedRequest || !user) return;
    
    const isContractorUser = Boolean(
      user && (
        role === "contractor" ||
        user?.user_metadata?.role === "contractor" ||
        user?.user_metadata?.account_type === "contractor" ||
        Boolean(localStorage.getItem(`screww_contractor_profile_${user.id}`))
      )
    );
    if (isContractorUser) {
      toast.error("Contractor accounts cannot submit reviews. Only registered homeowners can rate contractors.");
      return;
    }

    if (selectedRequest.status !== "completed") {
      toast.error("Reviews can only be submitted for verified, mutually completed projects.");
      return;
    }

    console.log("Submitting review for request:", selectedRequest.id);
    setIsSubmitting(true);
    try {
      const clientName = user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Client";

      if (editingReviewId) {
        // Update existing review
        const { error } = await supabase
          .from("contractor_reviews")
          .update({
            rating: rating,
            feedback: feedback
          })
          .eq("id", editingReviewId);

        if (error) {
          console.error("Update review error:", error);
          throw error;
        }

        // Notify contractor of updated review
        try {
          await createNotification({
            userId: selectedRequest.contractor_id,
            type: "review_updated",
            title: `Review Updated (${rating} Star${rating > 1 ? "s" : ""})`,
            message: `${clientName} updated their review on "${selectedRequest.title}": "${feedback.slice(0, 80)}${feedback.length > 80 ? "..." : ""}"`,
            link: "/contractor-dashboard?tab=reviews",
            data: {
              contractorId: selectedRequest.contractor_id,
              homeownerId: user.id,
              projectTitle: selectedRequest.title,
              rating,
              reviewId: editingReviewId,
              action: "update"
            }
          });
        } catch (e) {
          console.warn("Could not send review update notification:", e);
        }

        toast.success("Review updated successfully! Thank you.");
      } else {
        // Insert new review
        const { data, error } = await supabase
          .from("contractor_reviews")
          .insert({
            project_request_id: selectedRequest.id,
            contractor_id: selectedRequest.contractor_id,
            homeowner_id: user.id,
            rating: rating,
            feedback: feedback
          })
          .select();

        if (error) {
          console.error("Insert review error:", error);
          throw error;
        }

        // Notify contractor of new review
        try {
          await createNotification({
            userId: selectedRequest.contractor_id,
            type: "review",
            title: `New ${rating}-Star Review Received`,
            message: `${clientName} left a ${rating}-star review on "${selectedRequest.title}": "${feedback.slice(0, 80)}${feedback.length > 80 ? "..." : ""}"`,
            link: "/contractor-dashboard?tab=reviews",
            data: {
              contractorId: selectedRequest.contractor_id,
              homeownerId: user.id,
              projectTitle: selectedRequest.title,
              rating,
              action: "new"
            }
          });
        } catch (e) {
          console.warn("Could not send new review notification:", e);
        }

        toast.success("Review submitted! Thank you for your feedback.");
      }

      // Force refresh all ratings-related data
      await queryClient.invalidateQueries({ queryKey: ["project-requests"] });
      await queryClient.invalidateQueries({ queryKey: ["contractor-reviews"] });
      await queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
      await queryClient.invalidateQueries({ queryKey: ["featured-contractors"] });
      
      setIsReviewDialogOpen(false);
      setEditingReviewId(null);
      setRating(5);
      setFeedback("");
      setSelectedRequest(null);
      
      // Artificial delay to ensure DB consistency before refetch
      setTimeout(() => fetchRequests(), 500);
    } catch (error: any) {
      console.error("Error submitting review:", error);
      const errMsg = String(error?.message || "").toLowerCase();
      if (errMsg.includes("contractor_reviews_homeowner_id_fkey") || errMsg.includes("foreign key constraint")) {
        toast.error("Contractor accounts cannot submit reviews. Only registered homeowners can rate contractors.");
      } else {
        toast.error("Failed to submit review: " + (error?.message || "Please try again"));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitMaterialReview = async () => {
    if (!selectedInquiry || !user) return;
    
    setIsSubmitting(true);
    try {
      const { error } = await supabase
        .from("supplier_reviews")
        .insert({
          supplier_request_id: selectedInquiry.id,
          supplier_id: selectedInquiry.supplier_id,
          homeowner_id: user.id,
          rating: rating,
          feedback: feedback
        });

      if (error) throw error;

      // - **Supplier Review System (Unified):**
      // - Created the `supplier_reviews` database table and associated RLS policies.
      // - Implemented a "Rate & Review" dialog in the homeowner dashboard for completed inquiries.
      // - **Self-Healing IDs:** Refactored the profile page to fetch reviews across ALL profile records associated with the supplier's `user_id`, preventing "hidden" reviews due to duplicate profiles.
      // - Added a "Reviews" tab to `SupplierProfile.tsx` that fetches and displays star ratings and feedback.

      await queryClient.invalidateQueries({ queryKey: ["supplier-requests"] });
      await queryClient.invalidateQueries({ queryKey: ["supplier-reviews"] });
      
      toast.success("Review submitted! Thank you for your feedback.");
      setIsMaterialReviewOpen(false);
      setRating(5);
      setFeedback("");
      setSelectedInquiry(null);
      
      setTimeout(() => fetchRequests(), 500);
    } catch (error: any) {
      console.error("Error submitting material review:", error);
      toast.error("Failed to submit review: " + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const myProjects = requests.filter(r => {
    const approval = getBriefApprovalState(r);
    return (
      (approval.isBothApproved ||
        r.status === "in_progress" ||
        r.status === "accepted" ||
        r.status === "completion_requested" ||
        r.status === "concern_raised") &&
      r.status !== "completed" &&
      r.status !== "rejected"
    );
  });
  const pendingApprovalRequests = requests.filter(r => {
    const approval = getBriefApprovalState(r);
    return !approval.isBothApproved && !approval.isRejected && r.status === "pending";
  });
  const completedRequests = requests.filter(r => r.status === "completed");

  const totalContractorResponses = postedJobs.reduce(
    (acc, job) => acc + (job.interested_count || 0),
    0
  );

  const defaultTab =
    tabParam === "responses" || tabParam === "interests"
      ? "responses"
      : myProjects.length === 0 && pendingApprovalRequests.length > 0
      ? "approvals"
      : myProjects.length === 0 && totalContractorResponses > 0
      ? "responses"
      : "projects";

  const [dashboardTab, setDashboardTab] = useState(defaultTab);

  useEffect(() => {
    if (tabParam && ["projects", "responses", "interests", "approvals", "completed"].includes(tabParam)) {
      setDashboardTab(tabParam === "interests" ? "responses" : tabParam);
    }
  }, [tabParam]);

  if (loading) {
    return (
      <Layout>
        <div className="flex h-[80vh] items-center justify-center">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="container max-w-6xl py-6 sm:py-8 px-4 flex-1 flex flex-col justify-between">
        <header className="mb-8 flex items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-gray-900">
              My Projects
            </h1>
            <p className="text-gray-600 mt-1 text-xs sm:text-sm">
              Track your projects, review contractor interest, and manage next steps.
            </p>
          </div>
        </header>

        <Tabs value={dashboardTab} onValueChange={setDashboardTab} className="space-y-6">
          <TabsList className="w-full justify-start h-auto p-0 bg-transparent border-b border-gray-200 rounded-none gap-6 sm:gap-8 flex flex-wrap">
            <TabsTrigger
              value="projects"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-black data-[state=active]:text-gray-900 data-[state=active]:font-bold text-gray-500 font-medium text-sm pb-3 px-1 bg-transparent shadow-none hover:text-gray-900 transition-colors"
            >
              Active Projects ({myProjects.length})
            </TabsTrigger>
            <TabsTrigger
              value="responses"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-black data-[state=active]:text-gray-900 data-[state=active]:font-bold text-gray-500 font-medium text-sm pb-3 px-1 bg-transparent shadow-none hover:text-gray-900 transition-colors"
            >
              Contractor Interest ({totalContractorResponses})
            </TabsTrigger>
            <TabsTrigger
              value="approvals"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-black data-[state=active]:text-gray-900 data-[state=active]:font-bold text-gray-500 font-medium text-sm pb-3 px-1 bg-transparent shadow-none hover:text-gray-900 transition-colors relative"
            >
              Your Decision Needed ({pendingApprovalRequests.length})
              {pendingApprovalRequests.some(r => !getBriefApprovalState(r).homeownerApproved) && (
                <span className="ml-1.5 h-1.5 w-1.5 rounded-full bg-black inline-block align-middle" />
              )}
            </TabsTrigger>
            <TabsTrigger
              value="completed"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-black data-[state=active]:text-gray-900 data-[state=active]:font-bold text-gray-500 font-medium text-sm pb-3 px-1 bg-transparent shadow-none hover:text-gray-900 transition-colors"
            >
              Completed ({completedRequests.length})
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: MY PROJECTS (Approved by both Contractor & Homeowner) */}
          <TabsContent value="projects" className="space-y-6">
            {myProjects.length > 0 ? (
              <div className="grid gap-6 md:grid-cols-2">
                {myProjects.map((req) => {
                  const approval = getBriefApprovalState(req);
                  return (
                    <Card key={req.id} className="border border-gray-200 shadow-2xs hover:border-gray-300 transition-all bg-white rounded-xl overflow-hidden">
                      <CardHeader className="pb-3 pt-5 px-5">
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <CardTitle className="text-lg font-bold text-gray-900">{getContractorDisplayName(req)}</CardTitle>
                            <p className="text-xs text-gray-500 capitalize mt-0.5">
                              {req.contractor_profiles?.category?.replace("_", " ") || "Contractor"}
                            </p>
                          </div>
                          <span className="text-xs font-semibold px-2.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                            Active Contract
                          </span>
                        </div>
                      </CardHeader>
                      <CardContent className="px-5 pb-5 space-y-3">
                        <StatusTracker status={req.status === "accepted" ? "in_progress" : req.status} />
                        <div className="pt-2 border-t border-gray-100">
                          {(() => {
                            const isExpanded = expandedBriefId === req.id;
                            const descText = isExpanded
                              ? (approval.fullCleanBrief || approval.cleanDescription)
                              : approval.cleanDescription;
                            const isLong = Boolean(approval.fullCleanBrief && approval.fullCleanBrief !== approval.cleanDescription) || descText.length > 120 || descText.split("\n").length > 3;

                            return (
                              <div className="space-y-1.5">
                                {approval.specsSummary && !isExpanded && (
                                  <div className="text-xs font-semibold text-gray-800 bg-gray-50 border border-gray-100 px-2 py-1 rounded inline-block">
                                    {approval.specsSummary}
                                  </div>
                                )}
                                <p className={`text-sm text-gray-700 whitespace-pre-line leading-relaxed ${isExpanded ? "" : "line-clamp-3"}`}>
                                  {descText}
                                </p>
                                {isLong && (
                                  <button
                                    type="button"
                                    onClick={() => setExpandedBriefId(isExpanded ? null : req.id)}
                                    className="text-xs font-bold text-black hover:underline mt-1 flex items-center gap-1"
                                  >
                                    {isExpanded ? "Collapse Brief" : "Read Full Project Brief"}
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                        <div className="flex items-center justify-between text-xs text-gray-500 pt-1 flex-wrap gap-2">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-gray-400" /> Started {new Date(req.created_at).toLocaleDateString()}
                          </span>
                        </div>

                        {/* Mutual Completion Request & Concern Actions */}
                        {(() => {
                          const completionState = getProjectCompletionState(req);

                          if (completionState.isCompletionRequested) {
                            return (
                              <div className="p-4 bg-amber-50/95 border-2 border-amber-300 rounded-xl space-y-2.5 mt-2 animate-in fade-in duration-200">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-1.5 font-bold text-xs sm:text-sm text-amber-950">
                                    <Clock className="h-4 w-4 text-amber-700 animate-pulse shrink-0" />
                                    <span>Contractor Marked Work Complete</span>
                                  </div>
                                  {completionState.autoConfirmDaysRemaining !== null && (
                                    <span className="text-[10px] font-bold text-amber-900 bg-amber-200/80 px-2 py-0.5 rounded-full border border-amber-300">
                                      Auto-confirms in {completionState.autoConfirmDaysRemaining} days
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-amber-900 leading-relaxed">
                                  Please inspect the site to verify that all work meets your satisfaction. Confirm completion to finalize the project and leave a verified review, or raise any snag list concerns.
                                </p>
                                <div className="flex items-center gap-2 pt-1 flex-wrap">
                                  <Button
                                    onClick={() => handleConfirmProjectCompletion(req, () => fetchRequests())}
                                    size="sm"
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5 shadow-xs h-9"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Confirm Completion
                                  </Button>
                                  <Button
                                    onClick={() => {
                                      setConcernRequest(req);
                                      setConcernText("");
                                    }}
                                    size="sm"
                                    variant="outline"
                                    className="border-amber-400 bg-white hover:bg-amber-100/60 text-amber-950 font-bold text-xs gap-1.5 h-9"
                                  >
                                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                                    Raise a Concern
                                  </Button>
                                </div>
                              </div>
                            );
                          }

                          if (completionState.isConcernRaised) {
                            return (
                              <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl space-y-1.5 mt-2 text-xs">
                                <div className="flex items-center justify-between font-bold text-red-900">
                                  <span className="flex items-center gap-1.5">
                                    <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                                    Concern Raised with Contractor
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setIsSupportOpen(true)}
                                    className="text-red-700 underline text-[11px] font-semibold hover:text-red-900 cursor-pointer"
                                  >
                                    Escalate to Support
                                  </button>
                                </div>
                                <p className="text-xs text-red-800 italic bg-white/70 p-2 rounded-lg border border-red-100">
                                  "{completionState.concernNote || "Snag list reported to contractor."}"
                                </p>
                                <p className="text-[11px] text-red-600">
                                  The contractor has been notified to inspect and resolve your concerns before completion can be confirmed.
                                </p>
                              </div>
                            );
                          }

                          return null;
                        })()}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <EmptyState 
                title="No Active Projects Yet" 
                description={
                  pendingApprovalRequests.length > 0 
                    ? `You have ${pendingApprovalRequests.length} project brief(s) awaiting approval. Once both you and the contractor click "Project Approved", they will become active here.`
                    : "When you and a contractor both approve a project brief, it will appear here with live milestone tracking."
                }
              />
            )}
          </TabsContent>

          {/* TAB: CONTRACTOR INTEREST */}
          <TabsContent value="responses" className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  Contractor Responses
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Review contractors who have expressed interest in your project posts.
                </p>
              </div>
              <Button
                onClick={() => navigate("/projects?tab=post")}
                size="sm"
                className="bg-black hover:bg-neutral-800 text-white font-semibold text-xs gap-1.5 rounded-lg shrink-0"
              >
                <Plus className="h-3.5 w-3.5" /> Post a Project
              </Button>
            </div>

            {postedJobs.length === 0 ? (
              <div className="border border-dashed border-gray-200 p-10 flex flex-col items-center justify-center text-center bg-gray-50/50 rounded-2xl">
                <Users className="h-8 w-8 text-gray-400 mb-2" />
                <h4 className="font-bold text-base text-gray-900">No Contractor Responses Yet</h4>
                <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto leading-relaxed">
                  You haven't posted any projects yet. Post your construction or renovation requirements to receive quotes and interest from top local contractors.
                </p>
                <div className="pt-4">
                  <Button
                    onClick={() => navigate("/projects?tab=post")}
                    size="sm"
                    className="bg-black hover:bg-neutral-800 text-white text-xs font-semibold gap-1.5 rounded-lg shadow-xs"
                  >
                    <Plus className="h-3.5 w-3.5" /> Post a Project Now
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {postedJobs.map((job) => {
                  const parsed = parseJobBrief(job);
                  const responseCount = job.interested_count || 0;
                  const hasResponses = responseCount > 0;
                  const projectCode = `PROJECT #SCR-${(job.id || "1000").slice(0, 4).toUpperCase()}`;

                  return (
                    <div
                      key={job.id}
                      className="border border-gray-200 rounded-xl bg-white shadow-2xs hover:border-gray-300 transition-all p-5 flex flex-col justify-between space-y-3.5"
                    >
                      <div className="space-y-2">
                        {/* Project Title */}
                        <h3 className="font-display font-bold text-lg text-gray-900">
                          {job.title}
                        </h3>

                        {/* Location and Date */}
                        <p className="text-xs text-gray-500">
                          {job.city || "Site Location"}{job.state ? `, ${job.state}` : ""} · Posted {formatRelativeTime(job.created_at)}
                        </p>

                        {/* Tags & Status row */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span
                            className={`text-xs px-2.5 py-0.5 rounded border ${
                              hasResponses
                                ? "bg-black text-white border-black font-semibold"
                                : "bg-gray-50 text-gray-600 border-gray-200 font-medium"
                            }`}
                          >
                            {hasResponses
                              ? `${responseCount} response${responseCount > 1 ? "s" : ""}`
                              : "No responses yet"}
                          </span>

                          <span className="text-xs text-gray-600 bg-gray-50 px-2.5 py-0.5 rounded border border-gray-200">
                            {job.trade_needed || parsed.propertyType || "Renovation"}
                          </span>

                          {parsed.propertyType && (
                            <span className="text-xs text-gray-500">
                              · {parsed.propertyType}
                            </span>
                          )}
                        </div>

                        {/* Callout box */}
                        <div className="pt-1">
                          {hasResponses ? (
                            <div className="bg-black text-white rounded-lg p-3.5 shadow-xs">
                              <p className="text-xs font-bold text-white">
                                Contractor interest received
                              </p>
                              <p className="text-xs text-gray-300 mt-1 leading-relaxed">
                                {responseCount === 1
                                  ? "A contractor has expressed interest in your project."
                                  : `${responseCount} contractors have expressed interest in your project.`}
                              </p>
                            </div>
                          ) : (
                            <div className="bg-gray-50 border border-gray-100 rounded-lg p-3.5">
                              <p className="text-xs font-semibold text-gray-900">
                                Open for Contractors
                              </p>
                              <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
                                Waiting for verified local contractors to review and respond.
                              </p>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Subtle grey divider footer */}
                      <div className="border-t border-gray-100 pt-3 flex items-center justify-between text-xs">
                        <span className="text-gray-400">
                          Posted {formatRelativeTime(job.created_at)}
                        </span>

                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => navigate("/projects?tab=myposts")}
                            className="text-gray-500 hover:text-gray-800 text-xs font-medium"
                          >
                            Edit Project
                          </button>

                          <button
                            type="button"
                            onClick={() => setResponsesProject(job)}
                            className={`font-semibold flex items-center gap-1 transition-colors ${
                              hasResponses
                                ? "text-black hover:text-neutral-700 font-bold"
                                : "text-gray-700 hover:text-black"
                            }`}
                          >
                            <span>{hasResponses ? (responseCount === 1 ? "Review response" : "Review responses") : "View Responses"}</span>
                            <span className="text-sm font-bold">→</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* TAB 3: PENDING APPROVALS (Contractor & Homeowner 2 Options) */}
          <TabsContent value="approvals" className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Your Decision Needed</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Review project briefs and mutual agreements requiring your sign-off.
                </p>
              </div>
            </div>

            {pendingApprovalRequests.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2">
                {pendingApprovalRequests.map((req) => {
                  const approval = getBriefApprovalState(req);
                  const projectCode = `PROJECT #SCR-${(req.id || "1000").slice(0, 4).toUpperCase()}`;

                  return (
                    <div
                      key={req.id}
                      className="border border-neutral-200 rounded-2xl bg-white shadow-2xs hover:border-neutral-300 transition-all p-6 flex flex-col justify-between space-y-5"
                    >
                      <div className="space-y-4">
                        {/* Header: Project Title & Status Badge */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <h3 className="font-display font-bold text-lg text-neutral-900">
                              {getContractorDisplayName(req)}
                            </h3>
                            <p className="text-xs text-neutral-500 capitalize">
                              {req.contractor_profiles?.category?.replace("_", " ") || "Contractor"} · Mutual Brief Approval
                            </p>
                          </div>
                          <span className={`text-xs font-semibold px-2.5 py-1 rounded-md border shrink-0 ${
                            approval.contractorApproved
                              ? "bg-neutral-900 text-white border-neutral-900 font-bold"
                              : approval.homeownerApproved
                              ? "bg-neutral-100 text-neutral-800 border-neutral-300 font-semibold"
                              : "bg-neutral-100 text-neutral-800 border-neutral-300 font-semibold"
                          }`}>
                            {approval.contractorApproved
                              ? "Action Needed"
                              : approval.homeownerApproved
                              ? "Awaiting Contractor"
                              : "Pending Sign-off"}
                          </span>
                        </div>

                        {/* Brief Snippet */}
                        <div className="bg-neutral-50 p-4 rounded-xl border border-neutral-200">
                          {(() => {
                            const isExpanded = expandedBriefId === req.id;
                            const descText = isExpanded
                              ? (approval.fullCleanBrief || approval.cleanDescription)
                              : approval.cleanDescription;
                            const isLong = Boolean(approval.fullCleanBrief && approval.fullCleanBrief !== approval.cleanDescription) || descText.length > 120 || descText.split("\n").length > 3;

                            return (
                              <div className="space-y-2">
                                {approval.specsSummary && !isExpanded && (
                                  <div className="text-xs font-semibold text-neutral-900 bg-white border border-neutral-300 px-2.5 py-1 rounded-md inline-block">
                                    {approval.specsSummary}
                                  </div>
                                )}
                                <p className={`text-xs text-neutral-700 whitespace-pre-line leading-relaxed ${isExpanded ? "" : "line-clamp-3"}`}>
                                  {descText}
                                </p>
                                {isLong && (
                                  <button
                                    type="button"
                                    onClick={() => setExpandedBriefId(isExpanded ? null : req.id)}
                                    className="text-xs font-bold text-neutral-900 hover:underline mt-1 flex items-center gap-1"
                                  >
                                    {isExpanded ? "Collapse Brief" : "Read Full Project Brief"}
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </div>

                        {/* Dual Approval Status Box */}
                        <div className="p-3.5 rounded-xl border border-neutral-200 bg-neutral-50 space-y-2.5 text-xs">
                          <div className="flex items-center justify-between font-bold text-neutral-900">
                            <span>Dual Approval Status:</span>
                            <span className="text-neutral-900 font-bold">
                              {approval.contractorApproved && approval.homeownerApproved
                                ? "Both Approved ✓"
                                : approval.contractorApproved
                                ? "Contractor Approved • Ready for you"
                                : approval.homeownerApproved
                                ? "You Approved • Awaiting Contractor"
                                : "0 of 2 Approved"}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[11px] text-neutral-600 pt-2 border-t border-neutral-200">
                            <span className="flex items-center gap-1.5">
                              {approval.homeownerApproved ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-neutral-900 shrink-0" />
                              ) : (
                                <Clock className="h-3.5 w-3.5 text-neutral-500 shrink-0" />
                              )}
                              <span className={approval.homeownerApproved ? "font-bold text-neutral-900" : "text-neutral-600"}>
                                You: {approval.homeownerApproved ? "Approved" : "Pending"}
                              </span>
                            </span>
                            <span className="flex items-center gap-1.5">
                              {approval.contractorApproved ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-neutral-900 shrink-0" />
                              ) : (
                                <Clock className="h-3.5 w-3.5 text-neutral-500 shrink-0" />
                              )}
                              <span className={approval.contractorApproved ? "font-bold text-neutral-900" : "text-neutral-600"}>
                                Contractor: {approval.contractorApproved ? "Approved" : "Pending"}
                              </span>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* 2 Action Options with Subtle Divider */}
                      <div className="pt-3 border-t border-neutral-100 grid grid-cols-2 gap-3">
                        {approval.homeownerApproved ? (
                          <Button
                            disabled
                            className="bg-neutral-100 text-neutral-700 border border-neutral-300 font-bold text-xs h-10 rounded-xl cursor-default"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1.5 text-neutral-700" />
                            Approved (Waiting)
                          </Button>
                        ) : (
                          <Button
                            onClick={() => handleApproveProjectRequest(req, "homeowner", fetchRequests)}
                            className="bg-black hover:bg-neutral-800 text-white font-bold text-xs h-10 rounded-xl shadow-xs transition-all"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1.5 text-white" />
                            Approve Project
                          </Button>
                        )}

                        <Button
                          onClick={() => { setDeclineTargetRequest(req); setHomeownerDeclineReason(""); }}
                          variant="outline"
                          className="border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100 hover:text-black hover:border-neutral-400 font-bold text-xs h-10 rounded-xl transition-colors"
                        >
                          <XCircle className="h-3.5 w-3.5 mr-1.5 text-neutral-600" />
                          Decline Brief
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState 
                title="No pending briefs awaiting approval" 
                description="Project briefs sent between you and contractors will appear here for mutual approval."
              />
            )}
          </TabsContent>

          {/* TAB 4: COMPLETED */}
          <TabsContent value="completed" className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Completed Projects</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Mutually verified completed projects and your contractor reviews.
                </p>
              </div>
            </div>

            {completedRequests.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2">
                {completedRequests.map((req) => {
                  const hasReview = Array.isArray(req.contractor_reviews) 
                    ? req.contractor_reviews.length > 0 
                    : !!req.contractor_reviews;
                  const review = Array.isArray(req.contractor_reviews) 
                    ? req.contractor_reviews[0] 
                    : req.contractor_reviews;
                  const projectCode = `PROJECT #SCR-${(req.id || "1000").slice(0, 4).toUpperCase()}`;
                  
                  return (
                    <div
                      key={req.id}
                      className="border border-gray-200 rounded-xl bg-white shadow-2xs hover:border-gray-300 transition-all p-5 flex flex-col justify-between space-y-4"
                    >
                      <div className="space-y-3">
                        <div className="flex justify-between items-start gap-2">
                          <div className="space-y-1">
                            <h3 className="font-display font-bold text-lg text-gray-900">
                              {getContractorDisplayName(req)}
                            </h3>
                            <p className="text-xs text-gray-500 capitalize">
                              {req.contractor_profiles?.category?.replace("_", " ") || "Contractor"} · Completed Project
                            </p>
                          </div>
                          <span className="text-xs font-semibold px-2.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1 shrink-0">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Mutually Verified
                          </span>
                        </div>

                        {req.description && (
                          <p className="text-xs text-gray-600 line-clamp-2 leading-relaxed">
                            {req.description}
                          </p>
                        )}
                        
                        {hasReview && (
                          <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1 text-gray-700">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                <span className="text-[11px] font-bold uppercase tracking-wider">Your Review</span>
                              </div>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setSelectedRequest(req);
                                  setRating(Number((review as any).rating) || 5);
                                  setFeedback((review as any).feedback || "");
                                  setEditingReviewId((review as any).id);
                                  setIsReviewDialogOpen(true);
                                }}
                                className="h-6 text-[11px] font-semibold gap-1 border-gray-200 hover:bg-neutral-100 px-2"
                              >
                                <Edit className="h-3 w-3" /> Edit
                              </Button>
                            </div>
                            <div className="flex gap-0.5">
                              {[...Array(5)].map((_, i) => (
                                <Star key={i} className={`h-3 w-3 ${i < (review as any).rating ? 'fill-amber-400 text-amber-400' : 'text-gray-200 fill-gray-200'}`} />
                              ))}
                            </div>
                            <p className="text-xs text-gray-600 italic">"{(review as any).feedback}"</p>
                          </div>
                        )}
                      </div>

                      {!hasReview && (
                        <div className="pt-3 border-t border-gray-100">
                          <Button 
                            onClick={() => {
                              setSelectedRequest(req);
                              setIsReviewDialogOpen(true);
                            }}
                            className="w-full bg-black hover:bg-neutral-800 text-white font-semibold text-xs h-9 rounded-lg"
                          >
                            <Star className="h-3.5 w-3.5 mr-1.5" /> Rate & Review Professional
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState 
                title="No completed projects yet" 
                description="Once a project is completed and mutually confirmed, it will appear here for you to leave a review."
              />
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Review Dialog */}
      <Dialog
        open={isReviewDialogOpen}
        onOpenChange={(open) => {
          setIsReviewDialogOpen(open);
          if (!open) {
            setEditingReviewId(null);
            setRating(5);
            setFeedback("");
            setSelectedRequest(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[425px] rounded-3xl p-0 overflow-hidden border-none shadow-2xl">
          <div className="bg-accent p-8 text-accent-foreground">
            <DialogHeader>
              <DialogTitle className="text-2xl font-display font-extrabold">
                {editingReviewId ? "Edit Your Review" : "Rate Your Experience"}
              </DialogTitle>
              <DialogDescription className="text-accent-foreground/70">
                {editingReviewId
                  ? `Update your rating and feedback for ${getContractorDisplayName(selectedRequest)}:`
                  : `How was your project with ${getContractorDisplayName(selectedRequest)}?`}
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="p-8 space-y-6">
            <div className="flex flex-col items-center gap-4">
              <label className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Rating</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    onClick={() => setRating(star)}
                    className="transition-transform hover:scale-110 focus:outline-none"
                  >
                    <Star 
                      className={`h-10 w-10 ${star <= rating ? 'fill-amber-400 text-amber-400' : 'text-gray-300 hover:text-amber-300'}`} 
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Your Feedback</label>
              <Textarea 
                placeholder="Share your experience with this professional..." 
                className="min-h-[120px] rounded-2xl bg-secondary/50 border-none focus-visible:ring-accent"
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
              />
            </div>

            <Button 
              onClick={handleSubmitReview}
              disabled={isSubmitting}
              className="w-full h-14 bg-accent text-accent-foreground hover:bg-accent/90 font-bold text-lg rounded-2xl shadow-xl shadow-accent/20"
            >
              {isSubmitting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : editingReviewId ? (
                "Update Review"
              ) : (
                "Submit Review"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Supplier Review Dialog */}
      <Dialog open={isMaterialReviewOpen} onOpenChange={setIsMaterialReviewOpen}>
        <DialogContent className="sm:max-w-[425px] rounded-3xl p-0 overflow-hidden border-none shadow-2xl">
          <div className="bg-primary p-8 text-primary-foreground">
            <DialogHeader>
              <DialogTitle className="text-2xl font-display font-extrabold text-white">Rate Supplier</DialogTitle>
              <DialogDescription className="text-primary-foreground/70">
                How was your experience with {selectedInquiry?.supplier_profiles.business_name}?
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="p-8 space-y-6">
            <div className="flex flex-col items-center gap-4">
              <label className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Rating</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    onClick={() => setRating(star)}
                    className="transition-transform hover:scale-110 focus:outline-none"
                  >
                    <Star 
                      className={`h-10 w-10 ${star <= rating ? 'fill-primary text-primary' : 'text-muted-foreground/30 hover:text-primary/50'}`} 
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Your Feedback</label>
              <Textarea 
                placeholder="Share your experience with this supplier..." 
                className="min-h-[120px] rounded-2xl bg-secondary/50 border-none focus-visible:ring-primary"
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
              />
            </div>

            <Button 
              onClick={handleSubmitMaterialReview}
              disabled={isSubmitting}
              className="w-full h-14 bg-primary text-primary-foreground hover:bg-primary/90 font-bold text-lg rounded-2xl shadow-xl shadow-primary/20"
            >
              {isSubmitting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                "Submit Review"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Raise a Concern Modal Dialog */}
      <Dialog open={Boolean(concernRequest)} onOpenChange={(open) => !open && setConcernRequest(null)}>
        <DialogContent className="sm:max-w-[480px] rounded-2xl p-6 bg-white border border-gray-200 shadow-2xl">
          <DialogHeader>
            <div className="flex items-center gap-2 text-xs font-bold text-red-700 uppercase tracking-wider mb-1">
              <AlertTriangle className="h-4 w-4 text-red-600" /> Snag List / Project Concern
            </div>
            <DialogTitle className="text-lg font-display font-bold text-gray-900">
              Raise a Concern for "{concernRequest?.title || "Project"}"
            </DialogTitle>
            <DialogDescription className="text-xs text-gray-500 pt-1 leading-relaxed">
              If any deliverables are incomplete, defective, or not up to agreed standards, describe them below. The contractor will be notified to resolve them before completion is finalized.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-800">
                Describe the issue or pending work *
              </label>
              <Textarea
                placeholder="e.g. Living room wall paint finish is uneven, kitchen tap fittings need checking, etc."
                value={concernText}
                onChange={(e) => setConcernText(e.target.value)}
                className="min-h-[110px] text-xs rounded-xl"
              />
            </div>

            <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-600 space-y-1">
              <p className="font-bold text-gray-800">What happens next?</p>
              <p className="text-[11px] text-gray-500 leading-relaxed">
                The project status changes to "Concern Raised". The contractor must address these items before re-requesting completion. You can also escalate directly to SCREWW Support anytime.
              </p>
            </div>
          </div>

          <DialogFooter className="flex gap-2 sm:justify-end pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConcernRequest(null)}
              className="text-xs font-semibold"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!concernText.trim() || isSubmittingConcern}
              onClick={async () => {
                if (!concernRequest || !concernText.trim()) return;
                setIsSubmittingConcern(true);
                await handleRaiseProjectConcern(concernRequest, concernText.trim(), () => {
                  setConcernRequest(null);
                  setConcernText("");
                  fetchRequests();
                });
                setIsSubmittingConcern(false);
              }}
              className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs"
            >
              {isSubmittingConcern ? (
                <span className="flex items-center gap-1.5"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Submitting...</span>
              ) : (
                "Submit Concern to Contractor"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      
      {/* Decline / Cancel Project Modal */}
      <Dialog open={Boolean(declineTargetRequest)} onOpenChange={(open) => !open && setDeclineTargetRequest(null)}>
        <DialogContent className="max-w-md rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-gray-900">
              Decline & Cancel Brief
            </DialogTitle>
            <DialogDescription className="text-xs text-gray-500 pt-1">
              Please let the contractor know why you are cancelling or declining this project brief so they can adjust quotes or close their inquiry record.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-3">
            <div className="space-y-1.5">
              <label htmlFor="homeowner-decline-reason" className="text-xs font-bold text-neutral-800">
                Reason for Declining <span className="text-red-500">*</span>
              </label>
              <Textarea
                id="homeowner-decline-reason"
                placeholder="e.g. Budget out of range / Found another contractor / Postponed work / Plan revised..."
                rows={3}
                value={homeownerDeclineReason}
                onChange={(e) => setHomeownerDeclineReason(e.target.value)}
                className="text-xs"
              />
            </div>
            <p className="text-[11px] text-gray-500">
              The contractor will receive a notification with this reason and the brief will be archived.
            </p>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDeclineTargetRequest(null);
                setHomeownerDeclineReason("");
              }}
              disabled={isSubmittingDecline}
            >
              Back
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isSubmittingDecline || !homeownerDeclineReason.trim()}
              onClick={async () => {
                if (!declineTargetRequest) return;
                setIsSubmittingDecline(true);
                try {
                  const ok = await handleRejectProjectRequest(
                    declineTargetRequest,
                    "homeowner",
                    fetchRequests,
                    homeownerDeclineReason.trim()
                  );
                  if (ok) {
                    setDeclineTargetRequest(null);
                    setHomeownerDeclineReason("");
                  }
                } finally {
                  setIsSubmittingDecline(false);
                }
              }}
              className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs"
            >
              {isSubmittingDecline ? "Declining..." : "Confirm & Send Reason"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SupportModal
        isOpen={isSupportOpen}
        onClose={() => setIsSupportOpen(false)}
        defaultCategory="Verification & Admin Approval"
      />

      <ContractorResponsesModal
        project={responsesProject}
        isOpen={Boolean(responsesProject)}
        onClose={() => {
          setResponsesProject(null);
          fetchRequests();
        }}
      />
    </Layout>
  );
};

const EmptyState = ({ title, description }: { title: string, description: string }) => (
  <div className="text-center py-14 bg-gray-50/50 rounded-2xl border border-dashed border-gray-200 px-4">
    <ScrewwIcon className="h-10 w-10 mx-auto mb-3 opacity-60" />
    <h3 className="text-base font-bold text-gray-900 mb-1">{title}</h3>
    <p className="text-xs text-gray-500 max-w-sm mx-auto leading-relaxed">{description}</p>
  </div>
);

export default HomeownerDashboard;
