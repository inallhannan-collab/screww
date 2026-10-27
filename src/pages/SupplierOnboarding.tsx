import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { indianCities } from "@/data/seedData";
import { createNotification } from "@/services/notificationService";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Briefcase, ShieldCheck, ArrowRight, ArrowLeft,
  Upload, CheckCircle2, Building2, MapPin, Package,
  Image as ImageIcon, Camera
} from "lucide-react";

const STEPS = [
  { icon: Briefcase, label: "Business Details" },
  { icon: ShieldCheck, label: "Verification" },
];

const SupplierOnboarding = () => {
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  // Step 1
  const [businessName, setBusinessName] = useState("");
  const [location, setLocation] = useState("");
  const [phone, setPhone] = useState("");
  const [deliveryTime, setDeliveryTime] = useState("");

  // Step 2
  const [verificationDoc, setVerificationDoc] = useState<File | null>(null);
  const [businessPhoto, setBusinessPhoto] = useState<File | null>(null);
  
  // New branding fields
  const [brandLogo, setBrandLogo] = useState<File | null>(null);
  const [brandLogoUrl, setBrandLogoUrl] = useState("");
  const [useBrandLogoUrl, setUseBrandLogoUrl] = useState(false);
  
  const [displayPhoto, setDisplayPhoto] = useState<File | null>(null);
  const [displayPhotoUrl, setDisplayPhotoUrl] = useState("");
  const [useDisplayPhotoUrl, setUseDisplayPhotoUrl] = useState(false);

  const [previews, setPreviews] = useState<{ 
    businessPhoto: string | null,
    brandLogo: string | null,
    displayPhoto: string | null
  }>({ 
    businessPhoto: null,
    brandLogo: null,
    displayPhoto: null
  });

  const progress = ((currentStep + 1) / STEPS.length) * 100;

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
      // 1. Upload Verification Document
      let docUrl = "";
      if (verificationDoc) {
        docUrl = await uploadFile(verificationDoc, "supplier-verification");
      }

      // 2. Upload Business Photo
      let businessPhotoUrl = "";
      if (businessPhoto) {
        businessPhotoUrl = await uploadFile(businessPhoto, "supplier-business-photos");
      }

      // 3. Handle Brand Logo
      let finalBrandLogoUrl = "";
      if (useBrandLogoUrl) {
        finalBrandLogoUrl = brandLogoUrl;
      } else if (brandLogo) {
        finalBrandLogoUrl = await uploadFile(brandLogo, "supplier-branding");
      }

      // 4. Handle Display Photo (DP)
      let finalDisplayPhotoUrl = "";
      if (useDisplayPhotoUrl) {
        finalDisplayPhotoUrl = displayPhotoUrl;
      } else if (displayPhoto) {
        finalDisplayPhotoUrl = await uploadFile(displayPhoto, "supplier-branding");
      }

      // Upsert supplier profile
      const { error: profileError } = await supabase
        .from("supplier_profiles")
        .upsert({
          user_id: user.id,
          business_name: businessName,
          phone: phone,
          location: location,
          delivery_time: deliveryTime,
          verification_docs_url: docUrl,
          business_photo_url: businessPhotoUrl,
          logo_url: finalBrandLogoUrl,
          display_photo_url: finalDisplayPhotoUrl,
          approval_status: "approved",
          onboarding_completed: true,
        }, { onConflict: "user_id" });

      if (profileError) throw profileError;

      // Update phone in main profile
      await supabase.from("profiles").update({ phone, location }).eq("id", user.id);

      // Create in-app notification thanking the user for setting up their account
      try {
        await createNotification({
          userId: user.id,
          type: "general",
          title: "Welcome to SCREWW!",
          message: "Thank you for setting up your account! Your supplier profile is now active.",
          link: "/supplier-dashboard",
          data: { type: "supplier_setup_complete" },
        });
      } catch (e) {
        console.warn("Could not create welcome notification:", e);
      }

      toast.success("Thank you for setting up your account! Welcome to SCREWW Suppliers.");
      navigate("/supplier-dashboard");
    } catch (error: any) {
      toast.error(error.message || "Something went wrong saving your profile.");
    }
    setIsLoading(false);
  };

  const canProceed = () => {
    if (currentStep === 0) return businessName && phone && location;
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
            <img src="/screww-logo-original.png" alt="SCREWW Logo" className="h-11 w-auto object-contain" />
            <span className="font-display text-xl font-extrabold tracking-tight">Suppliers</span>
          </div>
          <span className="text-sm text-muted-foreground">Step {currentStep + 1} of {STEPS.length}</span>
        </div>
      </header>

      <div className="container max-w-2xl py-12 px-4">
        {/* Progress */}
        <div className="mb-10">
          <Progress value={progress} className="h-2 mb-6" />
          <div className="flex justify-between">
            {STEPS.map((s, i) => (
              <div key={s.label} className={`flex items-center gap-2 text-xs font-medium ${i <= currentStep ? "text-primary" : "text-muted-foreground"}`}>
                <div className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                  i < currentStep ? "bg-primary text-white" : i === currentStep ? "bg-primary/10 text-primary border-2 border-primary" : "bg-muted text-muted-foreground"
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
                <h2 className="font-display text-2xl font-bold">Supplier Information</h2>
                <p className="text-muted-foreground mt-1">Set up your material supply business profile</p>
              </div>
              <div className="space-y-5">
                <div className="space-y-2">
                  <Label>Business Name</Label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input placeholder="e.g. UltraTech Distributors" className="pl-10 h-12" value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Primary Service City</Label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-3 h-4 w-4 text-muted-foreground z-10" />
                    <Select value={location} onValueChange={setLocation}>
                      <SelectTrigger className="pl-10 h-12">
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
                  <Label htmlFor="phone">Business Contact Number</Label>
                  <Input 
                    id="phone" 
                    placeholder="9876543210" 
                    className="h-12"
                    value={phone} 
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, "").slice(0, 10);
                      setPhone(val);
                    }} 
                    required 
                  />
                </div>
                <div className="space-y-2">
                  <Label>Typical Delivery Time</Label>
                  <Select value={deliveryTime} onValueChange={setDeliveryTime}>
                    <SelectTrigger className="h-12">
                      <SelectValue placeholder="Select delivery estimate" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Same Day">Same Day</SelectItem>
                      <SelectItem value="24-48 Hours">24-48 Hours</SelectItem>
                      <SelectItem value="3-5 Days">3-5 Days</SelectItem>
                      <SelectItem value="1 Week+">1 Week+</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </motion.div>
          )}

          {currentStep === 1 && (
            <motion.div key="step1" {...fadeVariants} transition={{ duration: 0.2 }} className="space-y-6">
              <div>
                <h2 className="font-display text-3xl font-bold">Verification Documents</h2>
                <p className="text-muted-foreground mt-2 text-lg">
                  To maintain a high-quality marketplace, all suppliers must be manually verified before actively listing products.
                </p>
              </div>
              <div className="space-y-6">
                <div className="space-y-2">
                  <Label>Business Registration / GST Certificate</Label>
                  <div className="rounded-xl border-2 border-dashed border-border p-6 bg-muted/20 text-center hover:bg-muted/50 transition-colors cursor-pointer relative">
                    <Upload className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                    <h3 className="font-semibold mb-1">Upload Certificate</h3>
                    <p className="text-xs text-muted-foreground mb-3">Required for manual verification</p>
                    <input type="file" accept="image/*,.pdf" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" onChange={(e) => setVerificationDoc(e.target.files?.[0] || null)} />
                    <Button variant="outline" size="sm" className="relative pointer-events-none">
                      {verificationDoc ? verificationDoc.name : "Select File"}
                    </Button>
                  </div>
                </div>

                <div className="space-y-4">
                  <Label className="text-foreground font-bold flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-primary" /> Business Photo (Storefront/Office)
                  </Label>
                  <div className="flex items-center gap-6">
                    <div className="h-32 w-48 rounded-xl border-2 border-dashed border-border overflow-hidden flex items-center justify-center bg-muted/30">
                      {previews.businessPhoto ? (
                        <img src={previews.businessPhoto} alt="Business preview" className="h-full w-full object-cover" />
                      ) : (
                        <div className="text-center p-4">
                          <Building2 className="h-8 w-8 text-muted-foreground mx-auto mb-1" />
                          <p className="text-[10px] text-muted-foreground">Storefront Image</p>
                        </div>
                      ) }
                    </div>
                    <label className="cursor-pointer">
                      <div className="bg-primary/10 text-primary px-4 py-2 rounded-lg text-sm font-semibold hover:bg-primary/20 transition-colors flex items-center gap-2 border border-primary/20">
                        <Upload className="h-4 w-4" /> Upload Business Photo
                      </div>
                      <input 
                        type="file" 
                        className="hidden" 
                        accept="image/*" 
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            setBusinessPhoto(file);
                            const reader = new FileReader();
                            reader.onloadend = () => setPreviews(prev => ({ ...prev, businessPhoto: reader.result as string }));
                            reader.readAsDataURL(file);
                          }
                        }} 
                      />
                    </label>
                  </div>
                </div>

                {/* Company Logo Section */}
                <div className="space-y-4 pt-4 border-t border-border/50">
                  <div className="flex items-center justify-between">
                    <Label className="text-foreground font-bold flex items-center gap-2">
                      <ImageIcon className="h-4 w-4 text-primary" /> Company Logo
                    </Label>
                    <div className="flex items-center gap-2 bg-muted/50 p-1 rounded-lg">
                      <button 
                        onClick={() => setUseBrandLogoUrl(false)}
                        className={`text-[10px] px-2 py-1 rounded-md transition-all ${!useBrandLogoUrl ? "bg-white shadow-sm font-bold" : "text-muted-foreground"}`}
                      >
                        Upload
                      </button>
                      <button 
                        onClick={() => setUseBrandLogoUrl(true)}
                        className={`text-[10px] px-2 py-1 rounded-md transition-all ${useBrandLogoUrl ? "bg-white shadow-sm font-bold" : "text-muted-foreground"}`}
                      >
                        URL
                      </button>
                    </div>
                  </div>

                  {useBrandLogoUrl ? (
                    <div className="space-y-2">
                      <Input 
                        placeholder="https://example.com/logo.png" 
                        value={brandLogoUrl} 
                        onChange={(e) => setBrandLogoUrl(e.target.value)}
                        className="h-12"
                      />
                      <p className="text-[10px] text-muted-foreground">Enter a direct image URL for your company logo</p>
                    </div>
                  ) : (
                    <div className="flex items-center gap-6">
                      <div className="h-24 w-24 rounded-xl border-2 border-dashed border-border overflow-hidden flex items-center justify-center bg-muted/30">
                        {previews.brandLogo ? (
                          <img src={previews.brandLogo} alt="Logo preview" className="h-full w-full object-contain p-2" />
                        ) : (
                          <ImageIcon className="h-6 w-6 text-muted-foreground/40" />
                        ) }
                      </div>
                      <label className="cursor-pointer">
                        <div className="bg-muted hover:bg-muted/80 px-4 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-2 border border-border">
                          <Upload className="h-3.5 w-3.5" /> Select Logo
                        </div>
                        <input 
                          type="file" 
                          className="hidden" 
                          accept="image/*" 
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              setBrandLogo(file);
                              const reader = new FileReader();
                              reader.onloadend = () => setPreviews(prev => ({ ...prev, brandLogo: reader.result as string }));
                              reader.readAsDataURL(file);
                            }
                          }} 
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Profile Photo (DP) Section */}
                <div className="space-y-4 pt-4 border-t border-border/50">
                  <div className="flex items-center justify-between">
                    <Label className="text-foreground font-bold flex items-center gap-2">
                      <Camera className="h-4 w-4 text-primary" /> Company Profile Photo (DP)
                    </Label>
                    <div className="flex items-center gap-2 bg-muted/50 p-1 rounded-lg">
                      <button 
                        onClick={() => setUseDisplayPhotoUrl(false)}
                        className={`text-[10px] px-2 py-1 rounded-md transition-all ${!useDisplayPhotoUrl ? "bg-white shadow-sm font-bold" : "text-muted-foreground"}`}
                      >
                        Upload
                      </button>
                      <button 
                        onClick={() => setUseDisplayPhotoUrl(true)}
                        className={`text-[10px] px-2 py-1 rounded-md transition-all ${useDisplayPhotoUrl ? "bg-white shadow-sm font-bold" : "text-muted-foreground"}`}
                      >
                        URL
                      </button>
                    </div>
                  </div>

                  {useDisplayPhotoUrl ? (
                    <div className="space-y-2">
                      <Input 
                        placeholder="https://example.com/profile.jpg" 
                        value={displayPhotoUrl} 
                        onChange={(e) => setDisplayPhotoUrl(e.target.value)}
                        className="h-12"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-6">
                      <div className="h-24 w-24 rounded-full border-2 border-dashed border-border overflow-hidden flex items-center justify-center bg-muted/30">
                        {previews.displayPhoto ? (
                          <img src={previews.displayPhoto} alt="DP preview" className="h-full w-full object-cover" />
                        ) : (
                          <Camera className="h-6 w-6 text-muted-foreground/40" />
                        ) }
                      </div>
                      <label className="cursor-pointer">
                        <div className="bg-muted hover:bg-muted/80 px-4 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-2 border border-border">
                          <Upload className="h-3.5 w-3.5" /> Select Photo
                        </div>
                        <input 
                          type="file" 
                          className="hidden" 
                          accept="image/*" 
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              setDisplayPhoto(file);
                              const reader = new FileReader();
                              reader.onloadend = () => setPreviews(prev => ({ ...prev, displayPhoto: reader.result as string }));
                              reader.readAsDataURL(file);
                            }
                          }} 
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Navigation buttons */}
        <div className="flex justify-between mt-12 pt-6 border-t border-border">
          <Button
            variant="ghost"
            onClick={() => setCurrentStep((s) => s - 1)}
            disabled={currentStep === 0}
            className="text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="mr-2 h-4 w-4" /> Back
          </Button>
          {currentStep < STEPS.length - 1 ? (
            <Button
              onClick={() => setCurrentStep((s) => s + 1)}
              disabled={!canProceed()}
              className="bg-primary text-white hover:bg-primary/90 font-semibold px-8"
              size="lg"
            >
              Continue <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          ) : (
            <Button
              onClick={handleComplete}
              disabled={isLoading || !verificationDoc || !businessPhoto}
              className="bg-primary text-white hover:bg-primary/90 font-semibold px-8 shadow-lg shadow-primary/20"
              size="lg"
            >
              {isLoading ? "Submitting..." : "Submit for Verification"} <CheckCircle2 className="ml-2 h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default SupplierOnboarding;
