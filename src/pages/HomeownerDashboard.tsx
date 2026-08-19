import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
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
import { CheckCircle2, Clock, MessageSquare, Star, HardHat, ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import StatusTracker from "@/components/StatusTracker";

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
  const { user } = useAuth();
  const queryClient = useQueryClient();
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

  useEffect(() => {
    if (user) {
      fetchRequests();
    }
  }, [user]);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      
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
      toast.error("Failed to submit review: " + error.message);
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

  const activeRequests = requests.filter(r => r.status !== "completed" && r.status !== "rejected");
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
        <header className="mb-10">
          <h1 className="font-display text-4xl font-extrabold tracking-tight text-foreground">
            My Construction Projects
          </h1>
          <p className="text-muted-foreground mt-2 text-lg">
            Track your requests and share feedback with professionals.
          </p>
        </header>

        <Tabs defaultValue="active" className="space-y-8">
          <TabsList className="bg-muted/50 p-1">
            <TabsTrigger value="active" className="px-8">Active Projects ({activeRequests.length})</TabsTrigger>
            <TabsTrigger value="inquiries" className="px-8">Material Inquiries ({inquiries.length})</TabsTrigger>
            <TabsTrigger value="completed" className="px-8">Completed ({completedRequests.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="active" className="space-y-6">
            {activeRequests.length > 0 ? (
              <div className="grid gap-6 md:grid-cols-2">
                {activeRequests.map((req) => (
                  <Card key={req.id} className="overflow-hidden border-none shadow-lg shadow-black/5 hover:shadow-xl transition-shadow">
                    <div className={`h-1.5 w-full ${req.status === 'pending' ? 'bg-primary/40' : 'bg-primary'}`} />
                    <CardHeader>
                      <div className="flex justify-between items-start">
                        <div>
                          <Badge variant="outline" className="mb-2 capitalize">
                            {req.contractor_profiles.category?.replace("_", " ")}
                          </Badge>
                          <CardTitle className="text-xl">{req.contractor_profiles.business_name}</CardTitle>
                        </div>
                        <Badge className={`${req.status === 'pending' ? 'bg-primary/10 text-primary' : 'bg-primary/10 text-primary'} border-none`}>
                          {req.status.replace("_", " ")}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <StatusTracker status={req.status} />
                      <p className="text-sm text-muted-foreground pt-1 border-t border-dashed line-clamp-2">{req.description}</p>
                      <div className="flex items-center text-xs text-muted-foreground gap-4">
                        <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> Requested {new Date(req.created_at).toLocaleDateString()}</span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <EmptyState 
                title="No active projects" 
                description="When you request quotes from contractors, they will appear here."
              />
            )}
          </TabsContent>

          <TabsContent value="inquiries" className="space-y-6">
            {inquiries.length > 0 ? (
              <div className="grid gap-6 md:grid-cols-2">
                {inquiries.map((inq) => {
                  const hasReview = Array.isArray(inq.supplier_reviews) 
                    ? inq.supplier_reviews.length > 0 
                    : !!inq.supplier_reviews;
                  const review = Array.isArray(inq.supplier_reviews) 
                    ? inq.supplier_reviews[0] 
                    : inq.supplier_reviews;

                  return (
                    <Card key={inq.id} className="overflow-hidden border-none shadow-lg shadow-black/5 hover:shadow-xl transition-shadow">
                      <div className={`h-1.5 w-full ${inq.status === 'pending' ? 'bg-primary/40' : 'bg-primary'}`} />
                      <CardHeader>
                        <div className="flex justify-between items-start">
                          <div>
                            <Badge variant="outline" className="mb-2">
                              {inq.type === 'bulk_quote' ? 'Bulk Quote Request' : 'Material Inquiry'}
                            </Badge>
                            <CardTitle className="text-xl">{inq.supplier_profiles?.business_name || "Supplier"}</CardTitle>
                          </div>
                          <Badge className={`${inq.status === 'pending' ? 'bg-primary/10 text-primary' : 'bg-primary/10 text-primary'} border-none`}>
                            {inq.status.replace("_", " ")}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <StatusTracker status={inq.status} />
                        <p className="text-sm text-muted-foreground pt-1 border-t border-dashed line-clamp-2">{inq.message}</p>
                        <div className="flex items-center text-xs text-muted-foreground gap-4 mb-2">
                          <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> Sent {new Date(inq.created_at).toLocaleDateString()}</span>
                        </div>

                        {inq.status !== 'pending' && (
                          hasReview ? (
                            <div className="bg-primary/5 p-4 rounded-xl border border-primary/10">
                              <div className="flex items-center gap-1 mb-2 text-primary">
                                <CheckCircle2 className="h-4 w-4" />
                                <span className="text-xs font-bold uppercase tracking-wider">Feedback Submitted</span>
                              </div>
                              <p className="text-sm text-primary italic">"{(review as any).feedback}"</p>
                            </div>
                          ) : (
                            <Button 
                              onClick={() => {
                                setSelectedInquiry(inq);
                                setIsMaterialReviewOpen(true);
                              }}
                              className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-bold"
                            >
                              <Star className="h-4 w-4 mr-2" /> Rate & Review Supplier
                            </Button>
                          )
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <EmptyState 
                title="No material inquiries" 
                description="When you reach out to suppliers, your inquiries will appear here."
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
                      className={`h-10 w-10 ${star <= rating ? 'fill-accent text-accent' : 'text-muted-foreground/30 hover:text-accent/50'}`} 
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
