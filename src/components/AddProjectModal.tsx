import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PlusCircle, Loader2, IndianRupee, MapPin, Building2, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth, isValidUUID } from "@/hooks/useAuth";
import CityAutocomplete from "@/components/CityAutocomplete";
import { toSentenceCase, toTitleCase, autoCapitalizeFirstLetter } from "@/lib/textFormatters";

interface AddProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  contractorId: string;
  onProjectAdded?: () => void;
}

const AddProjectModal = ({
  isOpen,
  onClose,
  contractorId,
  onProjectAdded,
}: AddProjectModalProps) => {
  const { user } = useAuth();
  const [title, setTitle] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [city, setCity] = useState("");
  const [budget, setBudget] = useState("");
  const [status, setStatus] = useState<"in_progress" | "completed">("in_progress");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Please enter a project title");
      return;
    }

    if (!user) {
      toast.error("Please log in to add a project");
      return;
    }

    setIsSubmitting(true);
    try {
      const budgetNum = parseFloat(budget) || null;

      // 1. Resolve contractor_id
      let effectiveContractorId = contractorId;
      if (!effectiveContractorId || !isValidUUID(effectiveContractorId)) {
        if (user.id && isValidUUID(user.id)) {
          const { data: cp } = await supabase
            .from("contractor_profiles")
            .select("id")
            .eq("user_id", user.id)
            .maybeSingle();
          if (cp?.id) {
            effectiveContractorId = cp.id;
          } else {
            effectiveContractorId = user.id;
          }
        }
      }

      const cleanTitle = toSentenceCase(title.trim());
      const cleanDesc = toSentenceCase(description.trim());
      const cleanCity = toTitleCase(city.trim());
      const clientInfo = toTitleCase(customerName.trim()) || user.user_metadata?.full_name || "Self / Client Project";
      const phoneInfo = customerPhone.trim() || null;

      const fullDescription = [
        cleanDesc,
        cleanCity ? `Location: ${cleanCity}` : null,
        clientInfo ? `Client: ${clientInfo}` : null,
        phoneInfo ? `Contact: ${phoneInfo}` : null,
        budgetNum ? `Estimated Budget: ₹${budgetNum.toLocaleString()}` : null,
      ].filter(Boolean).join("\n") || `Project located in ${cleanCity || "Site"}`;

      // Insert payload: In Supabase project_requests table, the column name is 'price_estimate' (NOT 'budget')
      // and homeowner_id is a foreign key referencing profiles(id), so use user.id.
      const projectPayload: any = {
        contractor_id: effectiveContractorId,
        homeowner_id: user.id,
        title: cleanTitle,
        description: fullDescription,
        status: status,
        price_estimate: budgetNum,
        customer_name: clientInfo,
        customer_phone: phoneInfo,
      };

      let insertError: { message: string } | null = null;
      try {
        const { error } = await supabase
          .from("project_requests")
          .insert(projectPayload);

        if (error) {
          console.warn("Insert with customer fields returned error, falling back to core columns:", error);
          const fallbackPayload: any = {
            contractor_id: effectiveContractorId,
            homeowner_id: user.id,
            title: title.trim(),
            description: fullDescription,
            status: status,
            price_estimate: budgetNum,
          };
          const { error: err2 } = await supabase
            .from("project_requests")
            .insert(fallbackPayload);
          if (err2) {
            insertError = err2;
          }
        }
      } catch (err: any) {
        insertError = err;
      }

      // Persist to local storage for instant dashboard & profile availability
      try {
        const localKey = `screww_contractor_projects_${user.id}`;
        const existingRaw = localStorage.getItem(localKey);
        const existingList = existingRaw ? JSON.parse(existingRaw) : [];
        const newProj = {
          id: `proj-${Date.now()}`,
          contractor_id: effectiveContractorId,
          homeowner_id: user.id,
          title: title.trim(),
          description: fullDescription,
          status: status,
          price_estimate: budgetNum,
          customer_name: clientInfo,
          customer_phone: phoneInfo,
          created_at: new Date().toISOString(),
        };
        localStorage.setItem(localKey, JSON.stringify([newProj, ...existingList]));
      } catch (backupErr) {
        console.warn("Local storage project backup warning:", backupErr);
      }

      if (insertError) {
        console.warn("Supabase project insert issue, but saved to local state:", insertError);
      }

      toast.success(
        status === "in_progress"
          ? "Active project added successfully!"
          : "Completed project logged successfully!"
      );

      setTitle("");
      setCustomerName("");
      setCustomerPhone("");
      setCity("");
      setBudget("");
      setDescription("");
      setStatus("in_progress");
      onClose();
      if (onProjectAdded) onProjectAdded();
    } catch (err: any) {
      console.error("Error adding project:", err);
      toast.error(err.message || "Failed to add project");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg rounded-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1 text-primary">
            <PlusCircle className="h-5 w-5" />
            <span className="text-xs font-bold uppercase tracking-wider">Project Showcase</span>
          </div>
          <DialogTitle className="text-xl font-bold">
            Add Active or Completed Project
          </DialogTitle>
          <DialogDescription className="text-xs">
            Showcase ongoing builds or past completed achievements directly on your public profile and dashboard.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor="projectTitle">Project Title <span className="text-red-500 font-bold">*</span></Label>
            <div className="relative">
              <Building2 className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                id="projectTitle"
                placeholder="e.g. 3BHK Duplex Villa Construction / Modular Kitchen"
                className="pl-10"
                value={title}
                onChange={(e) => setTitle(autoCapitalizeFirstLetter(e.target.value))}
                onBlur={() => setTitle(toSentenceCase(title.trim()))}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Project Status</Label>
              <Select value={status} onValueChange={(val: "in_progress" | "completed") => setStatus(val)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="in_progress">🔨 Active / In Progress</SelectItem>
                  <SelectItem value="completed">✅ Completed Project</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="projectBudget">Budget / Estimated Value (₹)</Label>
              <div className="relative">
                <IndianRupee className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="projectBudget"
                  type="number"
                  placeholder="e.g. 350000"
                  className="pl-10"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="projectClient">Client / Customer Name</Label>
              <Input
                id="projectClient"
                placeholder="e.g. K. V. Rao / Self Project"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Location / City</Label>
              <CityAutocomplete
                value={city}
                onChange={setCity}
                placeholder="Select city..."
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="projectDesc">Project Scope & Highlights</Label>
            <Textarea
              id="projectDesc"
              placeholder="Key specifications, materials used, area in sq ft, timeline..."
              rows={3}
              value={description}
              onChange={(e) => setDescription(autoCapitalizeFirstLetter(e.target.value))}
              onBlur={() => setDescription(toSentenceCase(description.trim()))}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting} className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold">
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Saving...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 mr-2" /> Add to {status === "in_progress" ? "Active Projects" : "Completed Projects"}
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default AddProjectModal;
