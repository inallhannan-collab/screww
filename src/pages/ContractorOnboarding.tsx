import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { indianCities } from "@/data/seedData";
import {
  Wrench, Briefcase, Camera, ShieldCheck, ArrowRight, ArrowLeft,
  Upload, Plus, X, CheckCircle2, Building2, MapPin, IndianRupee
} from "lucide-react";

const CATEGORIES = [
  { value: "mason", label: "Mason" },
  { value: "carpenter", label: "Carpenter" },
  { value: "painter", label: "Painter" },
  { value: "electrician", label: "Electrician" },
  { value: "plumber", label: "Plumber" },
  { value: "interior_designer", label: "Interior Designer" },
  { value: "architect", label: "Architect" },
  { value: "welder", label: "Welder" },
  { value: "tiler", label: "Tiler" },
  { value: "roofer", label: "Roofer" },
  { value: "general", label: "General Contractor" },
];

const STEPS = [
  { icon: Briefcase, label: "Basic Info" },
  { icon: Wrench, label: "Experience" },
  { icon: Camera, label: "Portfolio" },
  { icon: ShieldCheck, label: "Verification" },
];

const ContractorOnboarding = () => {
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  // Step 1
  const [businessName, setBusinessName] = useState("");
  const [category, setCategory] = useState("general");
  const [phone, setPhone] = useState("");
  const [bio, setBio] = useState("");

  // Step 2
  const [yearsExperience, setYearsExperience] = useState("");
  const [areasServed, setAreasServed] = useState("");
  const [pricingMin, setPricingMin] = useState("");
  const [pricingMax, setPricingMax] = useState("");

  // Step 3
  const [portfolioFiles, setPortfolioFiles] = useState<File[]>([]);
  const [portfolioPreviews, setPortfolioPreviews] = useState<string[]>([]);

  // Step 4
  const [govtIdFile, setGovtIdFile] = useState<File | null>(null);
  const [businessRegFile, setBusinessRegFile] = useState<File | null>(null);
  const [ref1, setRef1] = useState({ name: "", phone: "" });
  const [ref2, setRef2] = useState({ name: "", phone: "" });

  const progress = ((currentStep + 1) / STEPS.length) * 100;

  const handlePortfolioAdd = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    setPortfolioFiles((prev) => [...prev, ...files]);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => setPortfolioPreviews((prev) => [...prev, reader.result as string]);
      reader.readAsDataURL(file);
    });
  };

  const removePortfolioItem = (index: number) => {
    setPortfolioFiles((prev) => prev.filter((_, i) => i !== index));
    setPortfolioPreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const uploadFile = async (file: File, folder: string) => {
    const ext = file.name.split(".").pop();
    const path = `${user!.id}/${folder}/${Date.now()}.${ext}`;
    const { data, error } = await supabase.storage.from("contractor-uploads").upload(path, file);
    if (error) throw error;
    const { data: urlData } = supabase.storage.from("contractor-uploads").getPublicUrl(data.path);
    return urlData.publicUrl;
  };

  const handleComplete = async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      // Upload govt ID
      let govtIdUrl = "";
      if (govtIdFile) {
        govtIdUrl = await uploadFile(govtIdFile, "verification");
      }
      let businessRegUrl = "";
      if (businessRegFile) {
        businessRegUrl = await uploadFile(businessRegFile, "verification");
      }

      // Upsert contractor profile (trigger already created the row on signup)
      const { data: contractorProfile, error: profileError } = await supabase
        .from("contractor_profiles")
        .upsert({
          user_id: user.id,
          business_name: businessName,
          category: category as any,
          years_experience: parseInt(yearsExperience) || 0,
          areas_served: areasServed.split(",").map((s) => s.trim()).filter(Boolean),
          pricing_min: parseFloat(pricingMin) || 0,
          pricing_max: parseFloat(pricingMax) || 0,
          bio,
          govt_id_url: govtIdUrl,
          business_registration_url: businessRegUrl,
          reference_contacts: [ref1, ref2].filter((r) => r.name && r.phone),
          verification_level: govtIdFile ? 2 : 1,
          onboarding_completed: true,
          approval_status: 'approved',
        }, { onConflict: 'user_id' })
        .select()
        .single();


      if (profileError) throw profileError;

      // Upload portfolio images
      for (const file of portfolioFiles) {
        const imageUrl = await uploadFile(file, "portfolio");
        await supabase.from("contractor_portfolio").insert({
          contractor_id: contractorProfile.id,
          title: file.name.split(".")[0],
          image_url: imageUrl,
        });
      }

      // Update phone in profile
      await supabase.from("profiles").update({ phone }).eq("id", user.id);

      // Init trust score
      await supabase.from("trust_score_components").insert({
        contractor_id: contractorProfile.id,
        identity_verification: govtIdFile ? 50 : 20,
        portfolio_quality: portfolioFiles.length > 0 ? 30 : 0,
        calculated_score: govtIdFile ? 25 : 10,
      });

      toast.success("Profile created! Welcome to SCREWW.");
      navigate("/dashboard");
    } catch (error: any) {
      toast.error(error.message || "Something went wrong");
    }
    setIsLoading(false);
  };

  const canProceed = () => {
    if (currentStep === 0) return businessName && category;
    if (currentStep === 1) {
      if (!yearsExperience) return false;
      const min = parseFloat(pricingMin);
      const max = parseFloat(pricingMax);
      if (!isNaN(min) && !isNaN(max) && max <= min) {
        return false;
      }
      return true;
    }
    if (currentStep === 2) {
      return portfolioFiles.length >= 3;
    }
    return true;
  };

  const fadeVariants = {
    initial: { opacity: 0, x: 30 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -30 },
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border/50 bg-card/90 backdrop-blur-xl">
        <div className="container flex h-16 items-center justify-between">
          <div className="flex items-center gap-2">
            <img src="/screww-logo.png" alt="SCREWW Logo" className="h-10 w-auto object-contain" />
            <span className="font-display text-xl font-extrabold tracking-tight">SCREWW</span>
          </div>
          <span className="text-sm text-muted-foreground">Step {currentStep + 1} of {STEPS.length}</span>
        </div>
      </header>

      <div className="container max-w-2xl py-8 px-4">
        {/* Progress */}
        <div className="mb-8">
          <Progress value={progress} className="h-2 mb-4" />
          <div className="flex justify-between">
            {STEPS.map((s, i) => (
              <div key={s.label} className={`flex items-center gap-2 text-xs font-medium ${i <= currentStep ? "text-primary" : "text-muted-foreground"}`}>
                <div className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                  i < currentStep ? "bg-primary text-primary-foreground" : i === currentStep ? "bg-primary/10 text-primary border-2 border-primary" : "bg-muted text-muted-foreground"
                }`}>
                  {i < currentStep ? <CheckCircle2 className="h-4 w-4" /> : <s.icon className="h-4 w-4" />}
                </div>
                <span className="hidden sm:inline">{s.label}</span>
              </div>
            ))}
          </div>
        </div>

        <AnimatePresence mode="wait">
          {currentStep === 0 && (
            <motion.div key="step0" {...fadeVariants} transition={{ duration: 0.2 }} className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold">Tell us about your business</h2>
                <p className="text-muted-foreground mt-1">Basic information to set up your profile</p>
              </div>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Business Name</Label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input placeholder="e.g. Sharma Construction" className="pl-10" value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Category</Label>
                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => (
                        <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Phone Number</Label>
                  <Input 
                    placeholder="9876543210" 
                    value={phone} 
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, "").slice(0, 10);
                      setPhone(val);
                    }} 
                  />
                </div>

                <div className="space-y-2">
                  <Label>Bio / Description</Label>
                  <Textarea placeholder="Describe your services and specialties..." value={bio} onChange={(e) => setBio(e.target.value)} rows={3} />
                </div>
              </div>
            </motion.div>
          )}

          {currentStep === 1 && (
            <motion.div key="step1" {...fadeVariants} transition={{ duration: 0.2 }} className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold">Your experience</h2>
                <p className="text-muted-foreground mt-1">Help customers understand your expertise</p>
              </div>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Years of Experience</Label>
                  <Input type="number" placeholder="e.g. 8" value={yearsExperience} onChange={(e) => setYearsExperience(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Preferred Service City</Label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-3 h-4 w-4 text-muted-foreground z-10" />
                    <Select value={areasServed} onValueChange={setAreasServed}>
                      <SelectTrigger className="pl-10">
                        <SelectValue placeholder="Select a city" />
                      </SelectTrigger>
                      <SelectContent>
                        {indianCities.map((city) => (
                          <SelectItem key={city} value={city}>{city}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Min Price (₹)</Label>
                      <div className="relative">
                        <IndianRupee className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input type="number" placeholder="5,000" className="pl-10" value={pricingMin} onChange={(e) => setPricingMin(e.target.value)} />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Max Price (₹)</Label>
                      <div className="relative">
                        <IndianRupee className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input type="number" placeholder="50,000" className="pl-10" value={pricingMax} onChange={(e) => setPricingMax(e.target.value)} />
                      </div>
                    </div>
                  </div>
                  {pricingMin && pricingMax && parseFloat(pricingMax) <= parseFloat(pricingMin) && (
                    <p className="text-destructive text-xs font-semibold animate-in fade-in slide-in-from-top-1 duration-200">
                      Max price must be greater than min price.
                    </p>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {currentStep === 2 && (
            <motion.div key="step2" {...fadeVariants} transition={{ duration: 0.2 }} className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold">Portfolio Showcase (Required)</h2>
                <p className="text-muted-foreground mt-1">
                  A minimum of <strong>3 project photos</strong> is required to set your profile live. (Before/After photo pairs recommended).
                </p>
                <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 bg-amber-500/10 text-amber-700 border border-amber-500/20 rounded-full text-xs font-bold">
                  {portfolioFiles.length >= 3 ? (
                    <span className="text-emerald-600 flex items-center gap-1">✓ Required 3 photos uploaded! ({portfolioFiles.length})</span>
                  ) : (
                    <span>⚠️ {3 - portfolioFiles.length} more photo(s) required to proceed</span>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {portfolioPreviews.map((src, i) => (
                  <div key={i} className="relative aspect-square rounded-xl overflow-hidden border border-border group">
                    <img src={src} alt="Portfolio" className="h-full w-full object-cover" />
                    <span className="absolute bottom-2 left-2 text-[10px] font-extrabold uppercase bg-black/60 text-white px-2 py-0.5 rounded">
                      {i % 2 === 0 ? "Before / Work" : "After / Finish"}
                    </span>
                    <button
                      onClick={() => removePortfolioItem(i)}
                      className="absolute top-2 right-2 h-7 w-7 bg-destructive text-destructive-foreground rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                <label className="aspect-square rounded-xl border-2 border-dashed border-border hover:border-primary flex flex-col items-center justify-center cursor-pointer transition-colors">
                  <Plus className="h-8 w-8 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground mt-1 font-semibold">Add Photo</span>
                  <input type="file" accept="image/*" multiple className="hidden" onChange={handlePortfolioAdd} />
                </label>
              </div>
            </motion.div>
          )}

          {currentStep === 3 && (
            <motion.div key="step3" {...fadeVariants} transition={{ duration: 0.2 }} className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold">Self-Serve Verification</h2>
                <p className="text-muted-foreground mt-1">Upload official credentials for verification badge</p>
              </div>

              {/* SLA Target Banner */}
              <div className="p-4 bg-primary/10 border border-primary/20 rounded-2xl flex items-start gap-3">
                <ShieldCheck className="h-6 w-6 text-primary shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <h4 className="font-extrabold text-foreground">SLA Verification Guarantee: Usually Verified Within 24 Hours</h4>
                  <p className="text-muted-foreground">
                    Upon completing setup, your profile will immediately show <strong>"Pending Review"</strong> status. Our admin team will verify your documents within 24 business hours.
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-xl border border-border p-4 space-y-3">
                  <Label className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary" /> Government ID (Aadhar / PAN)
                  </Label>
                  <label className="flex items-center gap-3 px-4 py-3 rounded-lg bg-muted/50 cursor-pointer hover:bg-muted transition-colors">
                    <Upload className="h-5 w-5 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">
                      {govtIdFile ? govtIdFile.name : "Choose ID document..."}
                    </span>
                    <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => setGovtIdFile(e.target.files?.[0] || null)} />
                  </label>
                </div>

                <div className="rounded-xl border border-border p-4 space-y-3">
                  <Label>Business License / Registration (Optional)</Label>
                  <label className="flex items-center gap-3 px-4 py-3 rounded-lg bg-muted/50 cursor-pointer hover:bg-muted transition-colors">
                    <Upload className="h-5 w-5 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">
                      {businessRegFile ? businessRegFile.name : "Choose registration file..."}
                    </span>
                    <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => setBusinessRegFile(e.target.files?.[0] || null)} />
                  </label>
                </div>

                <div className="rounded-xl border border-border p-4 space-y-4">
                  <Label>Reference Contacts (Optional)</Label>
                  <div className="grid grid-cols-2 gap-3">
                    <Input placeholder="Client 1 Name" value={ref1.name} onChange={(e) => setRef1({ ...ref1, name: e.target.value })} />
                    <Input placeholder="Client 1 Phone" value={ref1.phone} onChange={(e) => setRef1({ ...ref1, phone: e.target.value })} />
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Navigation buttons */}
        <div className="flex justify-between mt-8">
          <Button
            variant="ghost"
            onClick={() => setCurrentStep((s) => s - 1)}
            disabled={currentStep === 0}
          >
            <ArrowLeft className="mr-2 h-4 w-4" /> Back
          </Button>
          {currentStep < STEPS.length - 1 ? (
            <Button
              onClick={() => setCurrentStep((s) => s + 1)}
              disabled={!canProceed()}
              className="bg-accent text-accent-foreground hover:bg-accent/90 font-semibold"
            >
              Continue <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          ) : (
            <Button
              onClick={handleComplete}
              disabled={isLoading}
              className="bg-accent text-accent-foreground hover:bg-accent/90 font-semibold"
            >
              {isLoading ? "Setting up..." : "Complete Setup"} <CheckCircle2 className="ml-2 h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ContractorOnboarding;
