import { useState, useEffect } from "react";
import { useAuth, isValidUUID } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useQueryClient } from "@tanstack/react-query";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import Layout from "@/components/Layout";
import { toast } from "sonner";
import { CheckCircle2, Clock, MessageSquare, Star, HardHat, ArrowRight, Loader2, ShieldCheck, LogOut, XCircle, Phone } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import StatusTracker from "@/components/StatusTracker";
import { getBriefApprovalState, handleApproveProjectRequest, handleRejectProjectRequest } from "@/lib/projectApprovals";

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
  const [requests, setRequests] = useState<RequestWithContractor[]>([]);
  const [inquiries, setInquiries] = useState<MaterialInquiry[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Review Dialog State
  const [isReviewDialogOpen, setIsReviewDialogOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<RequestWithContractor | null>(null);
  
  // Material Review Dialog State (Supplier)
  const [isMaterialReviewOpen, setIsMaterialReviewOpen] = useState(false);
  const [selectedInquiry, setSelectedInquiry] = useState<MaterialInquiry | null>(null);
  
  const [rating, setRating] = useState(5);
  const [feedback, setFeedback] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [expandedBriefId, setExpandedBriefId] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      fetchRequests();
    }
  }, [user]);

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
      role === "contractor" ||
      user?.user_metadata?.role === "contractor" ||
      user?.user_metadata?.account_type === "contractor" ||
      localStorage.getItem("screww_cached_role") === "contractor" ||
      (user?.id && localStorage.getItem(`screww_contractor_profile_${user.id}`)) ||
      localStorage.getItem("screww_contractor_profile")
    );
    if (isContractorUser) {
      toast.error("Contractor accounts cannot submit reviews. Only registered homeowners can rate contractors.");
      return;
    }

    console.log("Submitting review for request:", selectedRequest.id);
    setIsSubmitting(true);
    try {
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

      // Force refresh all ratings-related data
      await queryClient.invalidateQueries({ queryKey: ["project-requests"] });
      await queryClient.invalidateQueries({ queryKey: ["contractor-reviews"] });
      await queryClient.invalidateQueries({ queryKey: ["contractors-list"] });
      await queryClient.invalidateQueries({ queryKey: ["featured-contractors"] });
      
      toast.success("Review submitted! Thank you for your feedback.");
      setIsReviewDialogOpen(false);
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
    return (approval.isBothApproved || r.status === "in_progress" || r.status === "accepted") && r.status !== "completed" && r.status !== "rejected";
  });
  const pendingApprovalRequests = requests.filter(r => {
    const approval = getBriefApprovalState(r);
    return !approval.isBothApproved && !approval.isRejected && r.status === "pending";
  });
  const completedRequests = requests.filter(r => r.status === "completed");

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
      <div className="container max-w-6xl py-12 px-4">
        <header className="mb-10 flex items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-foreground">
              My Construction Projects
            </h1>
            <p className="text-muted-foreground mt-2 text-lg">
              Manage your active projects, review pending briefs, and track approvals.
            </p>
          </div>
        </header>

        <Tabs defaultValue={myProjects.length === 0 && pendingApprovalRequests.length > 0 ? "approvals" : "projects"} className="space-y-8">
          <TabsList className="bg-muted/50 p-1 flex flex-wrap gap-1">
            <TabsTrigger value="projects" className="px-6 font-bold text-xs sm:text-sm">
              <HardHat className="h-4 w-4 mr-2 text-primary" />
              My Projects ({myProjects.length})
            </TabsTrigger>
            <TabsTrigger value="approvals" className="px-6 font-bold text-xs sm:text-sm relative">
              <Clock className="h-4 w-4 mr-2 text-amber-500" />
              Pending Approvals ({pendingApprovalRequests.length})
              {pendingApprovalRequests.some(r => !getBriefApprovalState(r).homeownerApproved) && (
                <span className="ml-1.5 h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              )}
            </TabsTrigger>
            <TabsTrigger value="completed" className="px-6 font-bold text-xs sm:text-sm">
              <CheckCircle2 className="h-4 w-4 mr-2 text-emerald-600" />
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
                    <Card key={req.id} className="overflow-hidden border border-emerald-200/80 shadow-lg shadow-black/5 hover:shadow-xl transition-shadow bg-white">
                      <div className="h-1.5 w-full bg-emerald-600" />
                      <CardHeader>
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <Badge variant="outline" className="mb-2 capitalize text-xs">
                              {req.contractor_profiles?.category?.replace("_", " ") || "Contractor"}
                            </Badge>
                            <CardTitle className="text-xl font-bold">{req.contractor_profiles?.business_name || req.title}</CardTitle>
                          </div>
                          <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                            Both Approved • Active
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <StatusTracker status={req.status === "accepted" ? "in_progress" : req.status} />
                        <div className="pt-1 border-t border-dashed">
                          {(() => {
                            const descText = approval.cleanDescription || req.description || "";
                            const isExpanded = expandedBriefId === req.id;
                            const isLong = descText.length > 120 || descText.split("\n").length > 3;

                            return (
                              <div>
                                <p className={`text-sm text-gray-700 whitespace-pre-line ${isExpanded ? "" : "line-clamp-3"}`}>
                                  {descText}
                                </p>
                                {isLong && (
                                  <button
                                    type="button"
                                    onClick={() => setExpandedBriefId(isExpanded ? null : req.id)}
                                    className="text-xs font-bold text-emerald-700 hover:underline mt-1 flex items-center gap-1"
                                  >
                                    {isExpanded ? "Collapse Brief" : "Read Full Project Brief"}
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                        <div className="flex items-center text-xs text-gray-500 gap-4 pt-1">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-gray-400" /> Started {new Date(req.created_at).toLocaleDateString()}
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <EmptyState 
                title="No active projects in My Projects" 
                description={
                  pendingApprovalRequests.length > 0 
                    ? `You have ${pendingApprovalRequests.length} project brief(s) awaiting approval. Once both you and the contractor click "Project Approved", they will be active here in My Projects.`
                    : "When you and a contractor both approve a project brief, it will appear here in My Projects."
                }
              />
            )}
          </TabsContent>

          {/* TAB 2: PENDING APPROVALS (Contractor & Homeowner 2 Options) */}
          <TabsContent value="approvals" className="space-y-6">
            {pendingApprovalRequests.length > 0 ? (
              <div className="grid gap-6 md:grid-cols-2">
                {pendingApprovalRequests.map((req) => {
                  const approval = getBriefApprovalState(req);
                  return (
                    <Card key={req.id} className="overflow-hidden border border-amber-200/80 shadow-md shadow-black/5 hover:shadow-lg transition-shadow bg-white">
                      <div className={`h-1.5 w-full ${approval.contractorApproved ? "bg-emerald-500" : "bg-amber-500"}`} />
                      <CardHeader className="pb-3">
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <Badge variant="outline" className="mb-2 capitalize text-xs">
                              {req.contractor_profiles?.category?.replace("_", " ") || "Contractor"}
                            </Badge>
                            <CardTitle className="text-xl font-bold">{req.contractor_profiles?.business_name || req.title}</CardTitle>
                          </div>
                          <Badge className={`${approval.contractorApproved ? "bg-emerald-50 text-emerald-700 border-emerald-300" : "bg-amber-50 text-amber-700 border-amber-300"} text-xs font-semibold`}>
                            {approval.contractorApproved
                              ? "Contractor Approved! Action Needed"
                              : approval.homeownerApproved
                              ? "You Approved • Awaiting Contractor"
                              : "Pending Dual Approvals"}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="bg-gray-50/70 p-3 rounded-xl border border-gray-100">
                          {(() => {
                            const descText = approval.cleanDescription || req.description || "";
                            const isExpanded = expandedBriefId === req.id;
                            const isLong = descText.length > 120 || descText.split("\n").length > 3;

                            return (
                              <div>
                                <p className={`text-sm text-gray-700 whitespace-pre-line ${isExpanded ? "" : "line-clamp-3"}`}>
                                  {descText}
                                </p>
                                {isLong && (
                                  <button
                                    type="button"
                                    onClick={() => setExpandedBriefId(isExpanded ? null : req.id)}
                                    className="text-xs font-bold text-amber-700 hover:underline mt-1.5 flex items-center gap-1"
                                  >
                                    {isExpanded ? "Collapse Brief" : "Read Full Project Brief"}
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </div>

                        {/* Dual Approval Status Box */}
                        <div className="p-3 rounded-xl border border-gray-200 bg-gray-50/50 space-y-2 text-xs">
                          <div className="flex items-center justify-between font-bold text-gray-800">
                            <span>Approval Status:</span>
                            <span className={approval.contractorApproved && approval.homeownerApproved ? "text-emerald-600" : "text-amber-600"}>
                              {approval.contractorApproved && approval.homeownerApproved
                                ? "Both Approved ✓"
                                : approval.contractorApproved
                                ? "1 of 2 (Contractor Approved! Ready for you)"
                                : approval.homeownerApproved
                                ? "1 of 2 (You Approved • Waiting for Contractor)"
                                : "0 of 2 Approved"}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[11px] text-gray-600 pt-1 border-t border-gray-200">
                            <span className="flex items-center gap-1.5">
                              {approval.homeownerApproved ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                              ) : (
                                <Clock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                              )}
                              You (Client): {approval.homeownerApproved ? "Approved" : "Pending"}
                            </span>
                            <span className="flex items-center gap-1.5">
                              {approval.contractorApproved ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                              ) : (
                                <Clock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                              )}
                              Contractor: {approval.contractorApproved ? "Approved" : "Pending"}
                            </span>
                          </div>
                          <p className="text-[10px] text-gray-500 pt-1">
                            Once both you and the contractor click "Project Approved", this will move to <strong>My Projects</strong>.
                          </p>
                        </div>

                        {/* 2 Action Options: Project Approved & Rejected */}
                        <div className="grid grid-cols-2 gap-3 pt-1">
                          {approval.homeownerApproved ? (
                            <Button
                              disabled
                              className="bg-emerald-50 text-emerald-700 border border-emerald-300 font-bold text-xs h-10 cursor-default"
                            >
                              <CheckCircle2 className="h-4 w-4 mr-1.5 text-emerald-600" />
                              You Approved (Waiting)
                            </Button>
                          ) : (
                            <Button
                              onClick={() => handleApproveProjectRequest(req, "homeowner", fetchRequests)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs h-10 shadow-sm transition-all"
                            >
                              <CheckCircle2 className="h-4 w-4 mr-1.5" />
                              Project Approved
                            </Button>
                          )}

                          <Button
                            onClick={() => handleRejectProjectRequest(req.id, fetchRequests)}
                            variant="outline"
                            className="border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700 font-bold text-xs h-10 transition-colors"
                          >
                            <XCircle className="h-4 w-4 mr-1.5" />
                            Rejected
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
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

          <TabsContent value="completed" className="space-y-6">
            {completedRequests.length > 0 ? (
              <div className="grid gap-6 md:grid-cols-2">
                {completedRequests.map((req) => {
                  const hasReview = Array.isArray(req.contractor_reviews) 
                    ? req.contractor_reviews.length > 0 
                    : !!req.contractor_reviews;
                  const review = Array.isArray(req.contractor_reviews) 
                    ? req.contractor_reviews[0] 
                    : req.contractor_reviews;
                  
                  return (
                    <Card key={req.id} className="overflow-hidden border-none shadow-lg shadow-black/5">
                      <div className="h-1.5 w-full bg-primary" />
                      <CardHeader>
                        <div className="flex justify-between items-start">
                          <div>
                            <Badge variant="outline" className="mb-2 capitalize">
                              {req.contractor_profiles.category?.replace("_", " ")}
                            </Badge>
                            <CardTitle className="text-xl">{req.contractor_profiles.business_name}</CardTitle>
                          </div>
                          <Badge className="bg-primary/10 text-primary border-none">Completed</Badge>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm text-muted-foreground mb-6 line-clamp-2">{req.description}</p>
                        
                        {hasReview ? (
                          <div className="bg-primary/5 p-4 rounded-xl border border-primary/10">
                            <div className="flex items-center gap-1 mb-2 text-primary">
                              <CheckCircle2 className="h-4 w-4" />
                              <span className="text-xs font-bold uppercase tracking-wider">Feedback Submitted</span>
                            </div>
                            <div className="flex gap-0.5 mb-2">
                              {[...Array(5)].map((_, i) => (
                                <Star key={i} className={`h-3 w-3 ${i < (review as any).rating ? 'fill-emerald-500 text-primary' : 'text-primary/20'}`} />
                              ))}
                            </div>
                            <p className="text-sm text-primary italic">"{(review as any).feedback}"</p>
                          </div>
                        ) : (
                          <Button 
                            onClick={() => {
                              console.log("Rate button clicked for request:", req.id);
                              toast.info("Opening rating dialog...");
                              setSelectedRequest(req);
                              setIsReviewDialogOpen(true);
                            }}
                            className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-bold"
                          >
                            <Star className="h-4 w-4 mr-2" /> Rate & Review Professional
                          </Button>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <EmptyState 
                title="No completed projects yet" 
                description="Once a contractor marks your project as completed, you can leave a review here."
              />
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Review Dialog */}
      <Dialog open={isReviewDialogOpen} onOpenChange={setIsReviewDialogOpen}>
        <DialogContent className="sm:max-w-[425px] rounded-3xl p-0 overflow-hidden border-none shadow-2xl">
          <div className="bg-accent p-8 text-accent-foreground">
            <DialogHeader>
              <DialogTitle className="text-2xl font-display font-extrabold">Rate Your Experience</DialogTitle>
              <DialogDescription className="text-accent-foreground/70">
                How was your project with {selectedRequest?.contractor_profiles.business_name}?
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
    </Layout>
  );
};

const EmptyState = ({ title, description }: { title: string, description: string }) => (
  <div className="text-center py-20 bg-muted/30 rounded-3xl border-2 border-dashed border-muted">
    <HardHat className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
    <h3 className="text-xl font-bold text-foreground mb-2">{title}</h3>
    <p className="text-muted-foreground max-w-xs mx-auto">{description}</p>
  </div>
);

export default HomeownerDashboard;
