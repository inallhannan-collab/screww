import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Star, Loader2, CheckCircle, MessageSquare, LogIn, Edit, AlertCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth, isValidUUID } from "@/hooks/useAuth";
import { createNotification } from "@/services/notificationService";
import { toSentenceCase, autoCapitalizeFirstLetter } from "@/lib/textFormatters";

interface WriteReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  contractorId: string;
  contractorName: string;
  contractorUserId?: string;
  contractorEmail?: string;
  contractorPhone?: string;
  projectRequestId?: string;
  existingReview?: {
    id: string;
    rating: number;
    feedback: string | null;
  } | null;
  onReviewSubmitted?: () => void;
}

const WriteReviewModal = ({
  isOpen,
  onClose,
  contractorId,
  contractorName,
  contractorUserId,
  contractorEmail,
  contractorPhone,
  projectRequestId,
  existingReview,
  onReviewSubmitted,
}: WriteReviewModalProps) => {
  const { user, role, openAuthModal } = useAuth();
  const navigate = useNavigate();
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [feedback, setFeedback] = useState("");
  const [clientName, setClientName] = useState(user?.user_metadata?.full_name || "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isContractorAccount, setIsContractorAccount] = useState(false);

  const isContractorUser = Boolean(
    user && (
      role === "contractor" ||
      user?.user_metadata?.role === "contractor" ||
      user?.user_metadata?.account_type === "contractor" ||
      Boolean(localStorage.getItem(`screww_contractor_profile_${user.id}`))
    )
  );

  const isSelf = Boolean(
    user && (
      user.id === contractorId || 
      (contractorUserId && user.id === contractorUserId) ||
      (user.email && contractorEmail && user.email.toLowerCase() === contractorEmail.toLowerCase()) ||
      (user.phone && contractorPhone && user.phone.slice(-10) === contractorPhone.slice(-10)) ||
      (user.user_metadata?.phone && contractorPhone && String(user.user_metadata.phone).slice(-10) === contractorPhone.slice(-10))
    )
  );

  useEffect(() => {
    let isMounted = true;
    const checkContractorStatus = async () => {
      if (!user?.id || !isValidUUID(user.id)) return;
      if (isContractorUser) {
        if (isMounted) setIsContractorAccount(true);
        return;
      }
      try {
        const { data } = await supabase
          .from("contractor_profiles")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle();
        if (isMounted && data) {
          setIsContractorAccount(true);
        }
      } catch {
        // ignore
      }
    };
    if (isOpen && user) {
      checkContractorStatus();
    }
    return () => {
      isMounted = false;
    };
  }, [isOpen, user, isContractorUser]);

  const cannotReviewAsContractor = isContractorUser || isContractorAccount;

  const isEditing = Boolean(existingReview?.id);

  useEffect(() => {
    if (isOpen) {
      if (existingReview) {
        setRating(existingReview.rating || 0);
        setFeedback(existingReview.feedback || "");
      } else {
        setRating(0);
        setFeedback("");
      }
      if (user?.user_metadata?.full_name) {
        setClientName(user.user_metadata.full_name);
      }
    }
  }, [isOpen, existingReview, user]);

  const submitReview = async (overrideUser?: any) => {
    const activeUser = overrideUser || (await supabase.auth.getUser()).data.user || user;
    if (!activeUser) {
      toast.error("Please login to review");
      return;
    }

    if (cannotReviewAsContractor) {
      toast.error("Contractor accounts cannot review other contractors. Only homeowners and clients can submit reviews.");
      return;
    }

    setIsSubmitting(true);
    try {
      // Async verify contractor status to guarantee contractors cannot insert review
      if (activeUser?.id && isValidUUID(activeUser.id)) {
        const { data: contractorRow } = await supabase
          .from("contractor_profiles")
          .select("id")
          .eq("user_id", activeUser.id)
          .maybeSingle();

        if (contractorRow) {
          setIsContractorAccount(true);
          toast.error("Contractor accounts cannot review other contractors. Only homeowners and clients can submit reviews.");
          setIsSubmitting(false);
          return;
        }
      }

      let homeownerId = activeUser.id;
      if (!isValidUUID(homeownerId)) {
        const cleanPhone = (activeUser?.user_metadata?.phone || (activeUser as any)?.phone || String(homeownerId).replace(/\D/g, "")).slice(-10);
        if (cleanPhone.length === 10) {
          const { data } = await supabase.from("profiles").select("id").eq("phone", cleanPhone).order("created_at", { ascending: false }).limit(1);
          if (data && data[0]?.id) {
            homeownerId = data[0].id;
          }
        }
      }

      // Verify that reviews can only be submitted for verified, completed projects
      if (projectRequestId) {
        const { data: prData } = await supabase
          .from("project_requests")
          .select("status")
          .eq("id", projectRequestId)
          .maybeSingle();

        if (prData && prData.status !== "completed") {
          toast.error("Reviews can only be submitted for verified, mutually completed projects.");
          setIsSubmitting(false);
          return;
        }
      }

      // Check if user already reviewed this contractor previously
      const { data: existingReviews } = await supabase
        .from("contractor_reviews")
        .select("id")
        .eq("contractor_id", contractorId)
        .eq("homeowner_id", homeownerId)
        .order("created_at", { ascending: false });

      const targetReviewId = existingReview?.id || (existingReviews && existingReviews.length > 0 ? existingReviews[0].id : null);

      if (targetReviewId) {
        // User can rate at most once: always update the existing review
        const cleanFeedback = toSentenceCase(feedback.trim());
        const { error } = await supabase
          .from("contractor_reviews")
          .update({
            rating,
            feedback: cleanFeedback,
          })
          .eq("id", targetReviewId);

        if (error) throw error;

        // Clean up any extra duplicates if they exist from before
        if (existingReviews && existingReviews.length > 1) {
          for (let i = 1; i < existingReviews.length; i++) {
            if (existingReviews[i].id !== targetReviewId) {
              await supabase.from("contractor_reviews").delete().eq("id", existingReviews[i].id);
            }
          }
        }

        // Notify contractor of updated review
        try {
          const clientName = activeUser?.user_metadata?.full_name || activeUser?.email?.split("@")[0] || "A client";
          await createNotification({
            userId: contractorUserId || contractorId,
            type: "review_updated",
            title: `Review Updated (${rating} Star${rating > 1 ? "s" : ""})`,
            message: `${clientName} updated their review: "${cleanFeedback.slice(0, 80)}${cleanFeedback.length > 80 ? "..." : ""}"`,
            link: "/contractor-dashboard?tab=reviews",
            data: {
              contractorId,
              contractorUserId,
              homeownerId,
              rating,
              reviewId: targetReviewId,
              action: "update"
            }
          });
        } catch (e) {
          console.warn("Could not send review update notification:", e);
        }

        toast.success("Your review has been updated successfully!");
      } else {
        const cleanFeedback = toSentenceCase(feedback.trim());
        // Insert single new review
        const { error } = await supabase.from("contractor_reviews").insert({
          contractor_id: contractorId,
          homeowner_id: homeownerId,
          rating,
          feedback: cleanFeedback,
          project_request_id: projectRequestId || null,
        });

        if (error) throw error;

        // Notify contractor of new review
        try {
          const clientName = activeUser?.user_metadata?.full_name || activeUser?.email?.split("@")[0] || "A client";
          await createNotification({
            userId: contractorUserId || contractorId,
            type: "review",
            title: `New ${rating}-Star Review Received`,
            message: `${clientName} left a ${rating}-star review: "${feedback.trim().slice(0, 80)}${feedback.trim().length > 80 ? "..." : ""}"`,
            link: "/contractor-dashboard?tab=reviews",
            data: {
              contractorId,
              contractorUserId,
              homeownerId,
              rating,
              action: "new"
            }
          });
        } catch (e) {
          console.warn("Could not send new review notification:", e);
        }

        toast.success("Review and rating submitted successfully!");
      }

      onClose();
      if (onReviewSubmitted) onReviewSubmitted();
    } catch (err: any) {
      console.error("Error submitting review:", err);
      const errMsg = String(err?.message || "").toLowerCase();
      if (
        errMsg.includes("contractor_reviews_homeowner_id_fkey") ||
        errMsg.includes("foreign key constraint")
      ) {
        toast.error("Contractor accounts cannot review other contractors. Only registered homeowners and clients can submit reviews.");
      } else if (errMsg.includes("row-level security")) {
        toast.error("Database RLS permission: Please run the SQL in fix_rls_security.sql in Supabase SQL editor to allow reviews.");
      } else {
        toast.error(err.message || "Failed to submit review. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSelf) {
      toast.error("You cannot rate or review your own profile.");
      return;
    }

    if (cannotReviewAsContractor) {
      toast.error("Contractor accounts cannot review other contractors. Only homeowners and clients can submit reviews.");
      return;
    }

    if (!rating) {
      toast.error("Please select a star rating (1-5 stars)");
      return;
    }
    if (!feedback.trim()) {
      toast.error("Please write a short review or feedback");
      return;
    }

    const activeUser = (await supabase.auth.getUser()).data.user || user;
    if (!activeUser) {
      openAuthModal({
        title: "Sign In to Submit Review",
        description: "Your review details and rating are saved! Sign in to publish your review.",
        initialMode: "login",
        roleHint: "homeowner",
        onSuccess: () => {
          submitReview();
        },
      });
      return;
    }

    await submitReview(activeUser);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md rounded-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1 text-accent">
            {isEditing ? <Edit className="h-5 w-5" /> : <MessageSquare className="h-5 w-5" />}
            <span className="text-xs font-bold uppercase tracking-wider">
              {isEditing ? "Edit Client Review" : "Client Feedback"}
            </span>
          </div>
          <DialogTitle className="text-xl font-bold">
            {isEditing ? `Edit Your Review for ${contractorName}` : `Rate & Review ${contractorName}`}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {isEditing 
              ? "Update your rating and feedback for this professional." 
              : "Share your experience with this professional. Your rating directly reflects on their profile."}
          </DialogDescription>
        </DialogHeader>

        {isSelf ? (
          <div className="py-6 text-center space-y-3 bg-neutral-100 rounded-xl border border-neutral-300 p-4">
            <AlertCircle className="h-8 w-8 text-neutral-800 mx-auto" />
            <p className="text-sm font-bold text-neutral-950">
              You cannot review your own profile.
            </p>
            <p className="text-xs text-neutral-600">
              Reviews can only be submitted by clients and customers.
            </p>
            <Button type="button" variant="outline" onClick={onClose} className="mt-2">
              Close
            </Button>
          </div>
        ) : cannotReviewAsContractor ? (
          <div className="py-6 text-center space-y-3 bg-red-50 dark:bg-red-950/30 rounded-xl border border-red-200 dark:border-red-900/50 p-5">
            <AlertCircle className="h-9 w-9 text-red-600 dark:text-red-400 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-red-900 dark:text-red-200">
                You cannot give reviews as a contractor
              </p>
              <p className="text-xs text-red-700 dark:text-red-300 max-w-sm mx-auto">
                Contractor accounts cannot review or rate other contractors. Reviews and ratings can only be submitted by registered homeowners and clients.
              </p>
            </div>
            <div className="pt-2">
              <Button type="button" variant="destructive" onClick={onClose} className="font-semibold text-xs px-6">
                Close
              </Button>
            </div>
          </div>
        ) : !user ? (
          <div className="py-8 text-center space-y-4">
            <p className="text-sm font-semibold text-gray-700">
              Please login to review and rate this professional.
            </p>
            <div className="flex gap-3 justify-center pt-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button
                onClick={() => {
                  openAuthModal({
                    title: "Sign In to Review",
                    description: "Please sign in or register to rate and review this contractor.",
                    initialMode: "login",
                    roleHint: "homeowner",
                  });
                }}
                className="bg-primary text-primary-foreground font-bold px-6 h-10 rounded-xl"
              >
                <LogIn className="h-4 w-4 mr-2" /> Log In to Review
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            {/* Star Rating Selector */}
            <div className="space-y-2 text-center py-2 bg-muted/40 rounded-xl border">
              <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                Overall Rating <span className="text-red-500 font-bold">*</span>
              </Label>
              <div className="flex justify-center items-center gap-2 py-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    type="button"
                    key={star}
                    onClick={() => setRating(star)}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    className="p-1 transition-transform hover:scale-110 focus:outline-none"
                  >
                    <Star
                      className={`h-7 w-7 transition-colors ${
                        star <= (hoverRating || rating)
                          ? "fill-black text-black"
                          : "text-muted-foreground/30"
                      }`}
                    />
                  </button>
                ))}
              </div>
              <span className="text-xs font-extrabold text-black">
                {rating === 5 && "Excellent (5/5)"}
                {rating === 4 && "Very Good (4/5)"}
                {rating === 3 && "Good (3/5)"}
                {rating === 2 && "Fair (2/5)"}
                {rating === 1 && "Poor (1/5)"}
              </span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="clientName" className="text-xs font-semibold">Your Name</Label>
              <Input
                id="clientName"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Your full name"
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reviewFeedback" className="text-xs font-semibold">
                Your Review / Experience <span className="text-red-500">*</span>
              </Label>
              <Textarea
                id="reviewFeedback"
                rows={4}
                placeholder="Describe project quality, timeliness, communication, and professionalism..."
                className="text-xs resize-none"
                value={feedback}
                onChange={(e) => setFeedback(autoCapitalizeFirstLetter(e.target.value))}
                onBlur={() => setFeedback(toSentenceCase(feedback.trim()))}
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-3">
              <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting} className="bg-accent text-accent-foreground hover:bg-accent/90 font-bold">
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" /> {isEditing ? "Updating..." : "Submitting..."}
                  </>
                ) : (
                  <>
                    <CheckCircle className="h-4 w-4 mr-2" /> {isEditing ? "Update Review" : "Submit Review"}
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default WriteReviewModal;
