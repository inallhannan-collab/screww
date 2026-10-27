import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Package, ShieldAlert, BarChart3, TrendingUp, Building2, Plus, Trash2, Loader2, AlertCircle, Mail, MessageSquare, Check, X, ShoppingBag, Edit, Upload, Lock, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import Layout from "@/components/Layout";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription, 
  DialogFooter,
  DialogTrigger
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { indianCities } from "@/data/seedData";
import StatusTracker from "@/components/StatusTracker";
import { validatePasswordStrength } from "@/pages/Auth";

const POSSIBLE_MATERIALS = [
  { name: "Cement (OPC/PPC)", category: "Cement & Concrete" },
  { name: "Steel Bars (TMT)", category: "Steel & Iron" },
  { name: "Bricks & Blocks", category: "Cement & Concrete" },
  { name: "Sand & Aggregates", category: "Cement & Concrete" },
  { name: "Ready-Mix Concrete", category: "Cement & Concrete" },
  { name: "Roofing Sheets", category: "Roofing" },
  { name: "Tiles & Ceramics", category: "Tiles & Flooring" },
  { name: "Paint & Coatings", category: "Paints & Finishes" },
  { name: "Plumbing Supplies", category: "Plumbing" },
  { name: "Electrical Wiring", category: "Electrical" },
  { name: "Wood & Timber", category: "Wood & Timber" },
  { name: "Glass & Glazing", category: "Paints & Finishes" }
];

export default function SupplierDashboard() {
  const { user, role, loading, updatePassword } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<any>(null);
  const [materials, setMaterials] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [isLoadingMaterials, setIsLoadingMaterials] = useState(true);
  const [isLoadingRequests, setIsLoadingRequests] = useState(true);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [selectedMaterial, setSelectedMaterial] = useState("");
  const [isAddingMaterial, setIsAddingMaterial] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileData, setProfileData] = useState({
    business_name: "",
    phone: "",
    location: "",
    areas_served: [] as string[],
    bio: "",
    avatar_url: "",
    logo_url: "",
    display_photo_url: "",
    portfolio_images: [] as string[]
  });
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingPortfolio, setIsUploadingPortfolio] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [reviews, setReviews] = useState<any[]>([]);
  const [isLoadingReviews, setIsLoadingReviews] = useState(true);

  useEffect(() => {
    if (!loading && !user) {
      navigate("/");
    } else if (!loading && role !== "supplier") {
      navigate("/");
    }
  }, [user, role, loading, navigate]);

  // Redirect unauthenticated users to prevent infinite spinner
  useEffect(() => {
    if (!loading && !user) {
      navigate("/auth");
    }
  }, [user, loading, navigate]);

  useEffect(() => {
    const fetchAllData = async () => {
      if (!user) return;

      try {
        setIsLoadingProfile(true);
        setIsLoadingMaterials(true);
        setIsLoadingRequests(true);

        // 1. Fetch Profile
        const { data: profileData, error: profileError } = await supabase
          .from("supplier_profiles")
          .select("*, profiles(avatar_url)")
          .eq("user_id", user.id)
          .maybeSingle();

        if (profileError && profileError.code !== "PGRST116") {
          console.error("Error fetching supplier profile:", profileError);
        }

        if (profileData) {
          setProfile(profileData);
          setProfileData({
            business_name: profileData.business_name || "",
            phone: profileData.phone || "",
            location: profileData.location || "",
            areas_served: profileData.areas_served || [],
            bio: profileData.bio || "",
            avatar_url: (Array.isArray(profileData.profiles) ? profileData.profiles[0]?.avatar_url : (profileData.profiles as any)?.avatar_url) || "",
            logo_url: profileData.logo_url || "",
            display_photo_url: profileData.display_photo_url || "",
            portfolio_images: profileData.portfolio_images || []
          });

          // 2. Fetch Materials, Requests, and Reviews in parallel
          const [materialsRes, requestsRes, reviewsRes] = await Promise.all([
            supabase
              .from("supplier_materials")
              .select("*")
              .eq("supplier_id", profileData.id)
              .order("created_at", { ascending: false }),
            supabase
              .from("supplier_requests")
              .select("*")
              .eq("supplier_id", profileData.id)
              .order("created_at", { ascending: false }),
            supabase
              .from("supplier_reviews")
              .select("*, homeowner:homeowner_id(full_name, avatar_url)")
              .eq("supplier_id", profileData.id)
              .order("created_at", { ascending: false })
          ]);

          if (materialsRes.error) console.error("Error fetching materials:", materialsRes.error);
          else setMaterials(materialsRes.data || []);

          if (requestsRes.error) console.error("Error fetching requests:", requestsRes.error);
          else setRequests(requestsRes.data || []);
          
          if (reviewsRes.error) console.error("Error fetching reviews:", reviewsRes.error);
          else setReviews(reviewsRes.data || []);
        }
      } catch (err) {
        console.error("Dashboard data fetch error:", err);
      } finally {
        setIsLoadingProfile(false);
        setIsLoadingMaterials(false);
        setIsLoadingRequests(false);
        setIsLoadingReviews(false);
      }
    };

    if (user) {
      fetchAllData();
    }
  }, [user]);


  const handleAddMaterial = async () => {
    if (!selectedMaterial || !profile) return;
    
    setIsAddingMaterial(true);
    const materialInfo = POSSIBLE_MATERIALS.find(m => m.name === selectedMaterial);
    
    const { data, error } = await supabase
      .from("supplier_materials")
      .insert({
        supplier_id: profile.id,
        name: selectedMaterial,
        category: materialInfo?.category || "Building Materials",
        is_out_of_stock: false
      })
      .select()
      .single();

    if (error) {
      console.error("Error adding material:", error);
      toast.error("Failed to add material");
    } else {
      setMaterials([data, ...materials]);
      setIsAddDialogOpen(false);
      setSelectedMaterial("");
      toast.success(`${selectedMaterial} added to your inventory`);
    }
    setIsAddingMaterial(false);
  };

  const handleToggleStock = async (id: string, currentStatus: boolean) => {
    const { error } = await supabase
      .from("supplier_materials")
      .update({ is_out_of_stock: !currentStatus })
      .eq("id", id);

    if (error) {
      console.error("Error updating stock:", error);
      toast.error("Failed to update stock status");
    } else {
      setMaterials(materials.map(m => m.id === id ? { ...m, is_out_of_stock: !currentStatus } : m));
      toast.success("Stock status updated");
    }
  };

  const handleDeleteMaterial = async (id: string, name: string) => {
    // Enforce at least one material rule
    if (materials.length <= 1) {
      toast.error("You must have at least one material in your inventory.");
      return;
    }

    const { error } = await supabase
      .from("supplier_materials")
      .delete()
      .eq("id", id);

    if (error) {
      console.error("Error deleting material:", error);
      toast.error("Failed to delete material");
    } else {
      setMaterials(materials.filter(m => m.id !== id));
      toast.success(`${name} removed from your inventory`);
    }
  };

  const handleUpdateStatus = async (requestId: string, newStatus: string) => {
    const { error } = await supabase
      .from("supplier_requests")
      .update({ status: newStatus })
      .eq("id", requestId);

    if (error) {
      console.error("Error updating request status:", error);
      toast.error("Failed to update status");
    } else {
      setRequests(requests.map(r => r.id === requestId ? { ...r, status: newStatus } : r));
      toast.success(`Request marked as ${newStatus}`);
    }
  };

  const uploadFile = async (file: File, folder: string) => {
    if (!user) throw new Error("Not authenticated");
    const ext = file.name.split(".").pop();
    const fileName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${ext}`;
    const path = `${user.id}/${folder}/${fileName}`;
    
    const { data, error } = await supabase.storage
      .from("contractor-uploads")
      .upload(path, file);
      
    if (error) throw error;
    
    const { data: urlData } = supabase.storage
      .from("contractor-uploads")
      .getPublicUrl(data.path);
      
    return urlData.publicUrl;
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploadingAvatar(true);
      const publicUrl = await uploadFile(file, "avatar");
      setProfileData(prev => ({ ...prev, avatar_url: publicUrl, logo_url: publicUrl }));
      toast.success("Company logo uploaded!");
    } catch (error: any) {
      console.error("Avatar upload error:", error);
      toast.error("Failed to upload logo: " + error.message);
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handlePortfolioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    try {
      setIsUploadingPortfolio(true);
      const uploadPromises = files.map(file => uploadFile(file, "portfolio"));
      const newUrls = await Promise.all(uploadPromises);
      
      setProfileData(prev => ({
        ...prev,
        portfolio_images: [...prev.portfolio_images, ...newUrls]
      }));
      toast.success(`Uploaded ${files.length} gallery photos!`);
    } catch (error: any) {
      console.error("Portfolio upload error:", error);
      toast.error("Failed to upload some photos: " + error.message);
    } finally {
      setIsUploadingPortfolio(false);
    }
  };

  const saveProfile = async () => {
    if (!user || !profile) return;
    try {
      const { error: profileError } = await supabase
        .from("profiles")
        .update({ 
          avatar_url: profileData.avatar_url,
          phone: profileData.phone,
          location: profileData.location
        })
        .eq("id", user.id);

      if (profileError) throw profileError;

      const { error: supplierError } = await supabase
        .from("supplier_profiles")
        .update({
          business_name: profileData.business_name,
          phone: profileData.phone,
          location: profileData.location,
          areas_served: profileData.areas_served,
          bio: profileData.bio,
          logo_url: profileData.logo_url,
          display_photo_url: profileData.display_photo_url,
          portfolio_images: profileData.portfolio_images
        })
        .eq("user_id", user.id);

      if (supplierError) throw supplierError;

      toast.success("Profile updated successfully");
      setEditingProfile(false);
      
      setProfile({
        ...profile,
        business_name: profileData.business_name,
        phone: profileData.phone,
        location: profileData.location,
        areas_served: profileData.areas_served,
        bio: profileData.bio,
        logo_url: profileData.logo_url,
        display_photo_url: profileData.display_photo_url,
        portfolio_images: profileData.portfolio_images
      });
    } catch (e: any) {
      toast.error("Failed to update profile: " + e.message);
    }
  };

  const removePortfolioImage = (index: number) => {
    setProfileData(prev => ({
      ...prev,
      portfolio_images: prev.portfolio_images.filter((_, i) => i !== index)
    }));
  };

  const handleUpdatePassword = async () => {
    const pwdCheck = validatePasswordStrength(newPassword);
    if (!pwdCheck.isValid) {
      toast.error(pwdCheck.message);
      return;
    }
    
    setIsUpdatingPassword(true);
    const { error } = await updatePassword(newPassword);
    setIsUpdatingPassword(false);
    
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Password updated successfully!");
      setNewPassword("");
    }
  };

  if (loading || isLoadingProfile) {
    return (
      <Layout>
        <div className="flex h-[60vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
        </div>
      </Layout>
    );
  }

  if (!profile) {
    return (
      <Layout>
        <div className="container max-w-4xl py-12 px-4 text-center">
          <h1 className="font-display text-3xl font-bold mb-4">Welcome to SCREWW Suppliers</h1>
          <p className="text-muted-foreground mb-8">It looks like you haven't completed your onboarding yet.</p>
          <Button onClick={() => navigate("/supplier-onboarding")} className="bg-primary hover:bg-primary/90">
            Complete Profile Setup
          </Button>
        </div>
      </Layout>
    );
  }

  if (profile.approval_status !== "approved") {
    const isBlocked = profile.approval_status === "blocked";
    const isRejected = profile.approval_status === "rejected";
    const cardBg = (isBlocked || isRejected) ? "border-primary/30 bg-primary/5 border-dashed" : "border-primary/20 bg-primary/5";
    const iconBg = (isBlocked || isRejected) ? "bg-primary/10" : "bg-primary/10";
    const iconColor = (isBlocked || isRejected) ? "text-primary" : "text-primary";
    const statusBg = (isBlocked || isRejected) ? "text-primary bg-primary/10" : "text-primary bg-primary/10";

    return (
      <Layout>
        <div className="container max-w-4xl py-16 px-4">
          <Card className={`border-2 ${cardBg}`}>
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <div className={`rounded-full ${iconBg} p-4 mb-6`}>
                <ShieldAlert className={`h-12 w-12 ${iconColor}`} />
              </div>
              <h2 className="font-display text-2xl font-bold text-foreground mb-2">
                {isBlocked
                  ? "Account Suspended"
                  : isRejected
                  ? "Application Not Approved"
                  : "Account Under Review"}
              </h2>
              <p className="text-muted-foreground max-w-md mx-auto mb-6">
                {isBlocked
                  ? <>Your supplier account for <strong>{profile.business_name}</strong> has been <strong>suspended</strong> by an administrator. Please contact support for assistance.</>
                  : isRejected
                  ? <>Your supplier application for <strong>{profile.business_name}</strong> was <strong>not approved</strong>. Please contact support if you believe this is an error.</>
                  : <>Your supplier application for <strong>{profile.business_name}</strong> is under review by our team. You will receive an email once your account is fully activated.</>}
              </p>
              <div className={`flex items-center gap-2 text-sm font-medium ${statusBg} px-4 py-2 rounded-full`}>
                Status: {profile.approval_status.charAt(0).toUpperCase() + profile.approval_status.slice(1)}
              </div>
            </CardContent>
          </Card>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="container max-w-6xl py-8 px-4">
        <div className="relative overflow-hidden rounded-3xl bg-primary p-8 md:p-10 mb-8 shadow-2xl text-primary-foreground border border-primary-foreground/10">
          <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary to-[hsl(224,58%,22%)]" />
          <div className="absolute inset-0 opacity-[0.04]" style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg width='40' height='40' viewBox='0 0 40 40' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%23ffffff' fill-opacity='1'%3E%3Cpath d='M20 20h20v20H20zM0 0h20v20H0z'/%3E%3C/g%3E%3C/svg%3E")`,
          }} />
          <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-4 py-1 text-sm text-primary-foreground/80 mb-3 backdrop-blur-sm">
                <Package className="h-4 w-4 text-accent" /> Supplier Portal
              </div>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-primary-foreground md:text-4xl">
                Supplier <span className="text-accent">Dashboard</span>
              </h1>
              <p className="text-primary-foreground/80 mt-1 text-lg">
                Welcome back, <span className="font-semibold text-white">{profile.business_name}</span>
              </p>
            </div>
            
            <div className="flex flex-wrap gap-3">
              <Button 
                variant="outline" 
                onClick={() => setEditingProfile(true)}
                className="h-12 rounded-xl border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 px-6 font-bold backdrop-blur-sm"
              >
                <Edit className="mr-2 h-5 w-5" /> Edit Profile
              </Button>
              <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                <DialogTrigger asChild>
                  <Button className="bg-accent text-accent-foreground hover:bg-accent/90 shadow-lg shadow-accent/25 px-6 h-12 rounded-xl font-bold">
                    <Plus className="mr-2 h-5 w-5" /> Add New Product
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md bg-white border-2">
                  <DialogHeader>
                    <DialogTitle className="text-2xl font-bold mb-2">Add New Material</DialogTitle>
                    <DialogDescription className="text-muted-foreground">
                      Select a construction material to add to your inventory list.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="py-6">
                    <Label htmlFor="material-select" className="text-sm font-bold mb-3 block">Construction Material</Label>
                    <Select value={selectedMaterial} onValueChange={setSelectedMaterial}>
                      <SelectTrigger id="material-select" className="w-full h-12 border-2 rounded-xl focus:ring-primary">
                        <SelectValue placeholder="Choose a material..." />
                      </SelectTrigger>
                      <SelectContent className="bg-white border-2">
                        {POSSIBLE_MATERIALS.filter(m => !materials.some(exist => exist.name === m.name)).map((m) => (
                          <SelectItem key={m.name} value={m.name} className="hover:bg-primary/10 cursor-pointer py-3 px-4">
                            {m.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {materials.length >= POSSIBLE_MATERIALS.length && (
                      <p className="text-xs text-primary mt-2 font-medium">All common materials are already in your list.</p>
                    )}
                  </div>
                  <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={() => setIsAddDialogOpen(false)} className="h-12 rounded-xl">Cancel</Button>
                    <Button 
                      onClick={handleAddMaterial} 
                      disabled={!selectedMaterial || isAddingMaterial}
                      className="bg-primary hover:bg-primary/90 text-white font-bold h-12 px-8 rounded-xl shadow-lg shadow-primary/20"
                    >
                      {isAddingMaterial ? <Loader2 className="h-5 w-5 animate-spin mr-2" /> : null}
                      Add to Inventory
                    </Button>
                  </DialogFooter>
                </DialogContent>
            </Dialog>
          </div>
        </div>
      </div>

        <div className="grid gap-6 md:grid-cols-2 mb-8">
          <Card className="hover:shadow-md transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Listed Products</CardTitle>
              <Package className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{materials.length}</div>
              <p className="text-xs text-muted-foreground mt-1">In your catalog</p>
            </CardContent>
          </Card>

          <Card className="hover:shadow-md transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Average Rating</CardTitle>
              <Star className="h-4 w-4 text-primary fill-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {reviews.length > 0 
                  ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
                  : "New"}
              </div>
              <p className="text-xs text-muted-foreground mt-1">From {reviews.length} customer reviews</p>
            </CardContent>
          </Card>
        </div>


        <div className="grid gap-6 md:grid-cols-12 mb-8">
          <Card className="md:col-span-8 shadow-md border-none overflow-hidden">
            <CardHeader className="bg-muted/30 border-b">
              <CardTitle className="flex items-center gap-2 text-xl">
                <Package className="h-5 w-5 text-primary" /> Material Inventory
              </CardTitle>
              <CardDescription>Manage your available construction supplies and stock status</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {isLoadingMaterials ? (
                <div className="py-20 text-center">
                  <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">Loading...</p>
                </div>
              ) : materials.length > 0 ? (
                <div className="divide-y">
                  {materials.map((m) => (
                    <div key={m.id} className="p-4 md:p-6 flex items-center justify-between group hover:bg-muted/20 transition-colors">
                      <div className="flex items-center gap-4">
                        <div className={`p-3 rounded-2xl ${m.is_out_of_stock ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary'}`}>
                          <Package className="h-6 w-6" />
                        </div>
                        <div>
                          <h4 className="font-bold text-foreground text-lg">{m.name}</h4>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge variant={m.is_out_of_stock ? "secondary" : "outline"} className={m.is_out_of_stock ? "" : "text-primary bg-primary/10 border-primary/20"}>
                              {m.is_out_of_stock ? "Out of Stock" : "In Stock"}
                            </Badge>
                            <span className="text-xs text-muted-foreground">Updated {new Date(m.updated_at).toLocaleDateString()}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2 hidden md:flex">
                          <Label htmlFor={`stock-${m.id}`} className="text-xs font-bold cursor-pointer">Available</Label>
                          <Switch 
                            id={`stock-${m.id}`} 
                            checked={!m.is_out_of_stock} 
                            onCheckedChange={() => handleToggleStock(m.id, m.is_out_of_stock)}
                            className="data-[state=checked]:bg-primary"
                          />
                        </div>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          onClick={() => handleDeleteMaterial(m.id, m.name)}
                          className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-xl"
                        >
                          <Trash2 className="h-5 w-5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-20 text-center">
                  <div className="bg-muted w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Package className="h-8 w-8 text-muted-foreground/50" />
                  </div>
                  <h3 className="text-lg font-bold mb-1">Your inventory is empty</h3>
                  <div className="bg-primary/10 border border-primary/20 rounded-xl p-3 mb-4 max-w-xs mx-auto">
                    <p className="text-xs text-primary font-bold flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      Profiles with zero materials are hidden from the marketplace.
                    </p>
                  </div>
                  <p className="text-muted-foreground max-w-xs mx-auto mb-6 text-sm">
                    Add your construction materials so contractors can find and order from you.
                  </p>
                  <Button 
                    variant="outline" 
                    onClick={() => setIsAddDialogOpen(true)}
                    className="border-primary text-primary hover:bg-primary/10 rounded-xl font-bold"
                  >
                    Add Your First Product
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
          
          <div className="md:col-span-4 space-y-6">
            <Card className="border-none shadow-md">
              <CardHeader className="border-b bg-primary/10/50">
                <CardTitle className="text-lg">Inventory Summary</CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-4">
                <div className="flex justify-between items-center py-2 border-b border-dashed">
                  <span className="text-sm font-medium text-muted-foreground">Total Materials</span>
                  <span className="font-bold text-lg">{materials.length}</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-dashed">
                  <span className="text-sm font-medium text-primary">Available</span>
                  <span className="font-bold text-lg text-primary">{materials.filter(m => !m.is_out_of_stock).length}</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-dashed">
                  <span className="text-sm font-medium text-primary">Out of Stock</span>
                  <span className="font-bold text-lg text-primary">{materials.filter(m => m.is_out_of_stock).length}</span>
                </div>
                
                {materials.filter(m => m.is_out_of_stock).length > 0 && (
                  <div className="mt-4 p-4 bg-primary/10 rounded-xl border border-amber-100 flex items-start gap-4">
                    <AlertCircle className="h-5 w-5 text-primary mt-0.5" />
                    <div className="text-xs leading-relaxed text-primary">
                      <strong>Restock Reminder:</strong> {materials.filter(m => m.is_out_of_stock).length} products are marked as out of stock. Update status once back in inventory.
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card className="col-span-1 border-none shadow-md bg-white">
            <CardHeader className="bg-muted/30 border-b">
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-primary" /> Business Profile
              </CardTitle>
              <CardDescription>Your registered business details</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 p-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Business Name</p>
                  <p className="font-medium">{profile.business_name}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Status</p>
                  <Badge variant="outline" className="capitalize text-primary border-primary/30">
                    {profile.approval_status}
                  </Badge>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Phone</p>
                  <p className="font-medium">{profile.phone || "Not provided"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Location</p>
                  <p className="font-medium">{profile.location || "Not provided"}</p>
                </div>
              </div>
              {profile.verification_docs_url && (
                <div className="pt-2">
                  <p className="text-sm text-muted-foreground mb-1">Verification Documents</p>
                  <a 
                    href={profile.verification_docs_url} 
                    target="_blank" 
                    rel="noreferrer" 
                    className="text-sm text-primary underline hover:text-primary"
                  >
                    View Uploaded Document
                  </a>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-md border-none overflow-hidden h-full">
            <CardHeader className="bg-muted/30 border-b">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-xl">
                    <Mail className="h-5 w-5 text-primary" /> Recent Requests & Inquiries
                  </CardTitle>
                  <CardDescription>Messages from contractors and homeowners looking for supplies</CardDescription>
                </div>
                <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">
                  {requests.filter(r => r.status === 'pending').length} New
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {isLoadingRequests ? (
                <div className="py-20 text-center">
                  <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">Loading...</p>
                </div>
              ) : requests.length > 0 ? (
                <div className="divide-y">
                  {requests.map((request) => (
                    <div key={request.id} className={`p-4 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${request.status === 'pending' ? 'bg-primary/10/30' : 'hover:bg-muted/10'}`}>
                      <div className="flex items-start gap-4">
                        <div className={`p-3 rounded-2xl ${request.type === 'bulk_quote' ? 'bg-primary/10 text-primary' : 'bg-primary/5 text-primary'}`}>
                          {request.type === 'bulk_quote' ? <ShoppingBag className="h-6 w-6" /> : <MessageSquare className="h-6 w-6" />}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-foreground text-lg">{request.customer_name}</h4>
                            <Badge variant="outline" className="capitalize text-[10px] px-1.5 h-4">
                              {request.type.replace('_', ' ')}
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {request.customer_email && !request.customer_email.toLowerCase().endsWith("@screww.in") && request.customer_email}
                            {request.customer_phone && (
                              <span className="font-medium text-primary">
                                {request.customer_email && !request.customer_email.toLowerCase().endsWith("@screww.in") ? " • " : ""}
                                {request.customer_phone}
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1 italic">
                            Sent {new Date(request.created_at).toLocaleDateString()} at {new Date(request.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                          <div className="mt-2 max-w-sm">
                            <StatusTracker status={request.status} />
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-3 self-end md:self-center">
                        {request.status === 'pending' ? (
                          <>
                            <Button 
                              size="sm" 
                              variant="outline" 
                              className="border-primary text-primary hover:bg-primary/5 rounded-lg h-9"
                              onClick={() => handleUpdateStatus(request.id, 'responded')}
                            >
                              <Check className="h-4 w-4 mr-1.5" /> Mark Responded
                            </Button>
                            <Button 
                              size="sm" 
                              variant="ghost" 
                              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg h-9"
                              onClick={() => handleUpdateStatus(request.id, 'ignored')}
                            >
                              <X className="h-4 w-4 mr-1.5" /> Dismiss
                            </Button>
                          </>
                        ) : (
                          <Badge variant="outline" className={`capitalize ${request.status === 'responded' ? 'bg-primary/10 text-primary border-primary/25' : 'bg-muted text-muted-foreground'}`}>
                            {request.status}
                          </Badge>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-20 text-center">
                  <div className="bg-muted w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Mail className="h-8 w-8 text-muted-foreground/50" />
                  </div>
                  <h3 className="text-lg font-bold mb-1">No requests yet</h3>
                  <p className="text-muted-foreground max-w-xs mx-auto text-sm">
                    Inquiries from interested buyers will appear here.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Customer Reviews Section */}
        <div className="mt-8">
          <Card className="shadow-md border-none overflow-hidden">
            <CardHeader className="bg-muted/30 border-b">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-xl">
                    <Star className="h-5 w-5 text-primary fill-primary" /> Recent Customer Reviews
                  </CardTitle>
                  <CardDescription>What contractors and homeowners are saying about your service</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {reviews.length > 0 ? (
                <div className="divide-y">
                  {reviews.map((review) => (
                    <div key={review.id} className="p-6 hover:bg-muted/10 transition-colors">
                      <div className="flex justify-between items-start mb-4">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold overflow-hidden border">
                            {(review as any).homeowner?.avatar_url ? (
                              <img src={(review as any).homeowner.avatar_url} alt={(review as any).homeowner.full_name} className="h-full w-full object-cover" />
                            ) : (
                                (review as any).homeowner?.full_name?.charAt(0) || "C"
                            )}
                          </div>
                          <div>
                            <h4 className="font-bold text-foreground text-sm">{(review as any).homeowner?.full_name || "A Verified Client"}</h4>
                            <div className="flex gap-0.5 mt-0.5">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star key={i} className={`h-3 w-3 ${i < review.rating ? 'fill-primary text-primary' : 'text-muted-foreground/20'}`} />
                              ))}
                            </div>
                          </div>
                        </div>
                        <span className="text-xs text-muted-foreground">{new Date(review.created_at).toLocaleDateString()}</span>
                      </div>
                      <p className="text-sm text-foreground/80 italic leading-relaxed">"{review.feedback || "No feedback left."}"</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-20 text-center">
                  <div className="bg-muted w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Star className="h-8 w-8 text-muted-foreground/30" />
                  </div>
                  <h3 className="text-lg font-bold mb-1">No reviews yet</h3>
                  <p className="text-muted-foreground max-w-xs mx-auto text-sm">
                    Complete orders and provide great service to receive ratings from your customers.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Edit Profile Dialog */}
      <Dialog open={editingProfile} onOpenChange={setEditingProfile}>
        <DialogContent className="sm:max-w-[500px] bg-white border-2">
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold">Edit Supplier Profile</DialogTitle>
          </DialogHeader>
          <div className="grid gap-6 py-4 max-h-[70vh] overflow-y-auto pr-2">
            <div className="space-y-4">
              <div className="grid gap-2">
                <Label htmlFor="avatarUpload" className="font-bold">Company Logo</Label>
                <div className="flex gap-4 items-center">
                  <div className="h-20 w-20 rounded-2xl overflow-hidden bg-muted border-2 border-primary/10 shrink-0 relative group">
                    {profileData.avatar_url ? (
                      <img src={profileData.avatar_url} alt="Logo" className="h-full w-full object-cover" />
                    ) : (
                      <ShoppingBag className="h-full w-full p-4 text-muted-foreground" />
                    )}
                    {isUploadingAvatar && (
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        <Loader2 className="h-6 w-6 text-white animate-spin" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <label 
                      htmlFor="avatarUpload" 
                      className={`flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-primary/30 hover:border-primary/60 cursor-pointer transition-all text-sm font-bold text-primary hover:bg-primary/10 ${isUploadingAvatar ? 'opacity-50 pointer-events-none' : ''}`}
                    >
                      <Upload className="h-4 w-4" /> 
                      {profileData.avatar_url ? "Change Logo" : "Upload Logo"}
                    </label>
                    <input 
                      type="file" 
                      id="avatarUpload" 
                      accept="image/*" 
                      className="hidden" 
                      onChange={handleAvatarUpload}
                      disabled={isUploadingAvatar}
                    />
                  </div>
                </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="businessName" className="font-bold">Business Name</Label>
                <Input 
                  id="businessName" 
                  value={profileData.business_name}
                  onChange={(e) => setProfileData({...profileData, business_name: e.target.value})}
                  className="border-2 rounded-xl h-12"
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="phone" className="font-bold">Business Phone Number</Label>
                <Input 
                  id="phone" 
                  value={profileData.phone}
                  onChange={(e) => setProfileData({...profileData, phone: e.target.value})}
                  placeholder="e.g. +91 9876543210"
                  className="border-2 rounded-xl h-12"
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="location" className="font-bold">Location / City</Label>
                <Input 
                  id="location" 
                  value={profileData.location}
                  onChange={(e) => setProfileData({...profileData, location: e.target.value})}
                  className="border-2 rounded-xl h-12"
                />
              </div>

              <div className="grid gap-2">
                <div className="flex justify-between items-center">
                  <Label htmlFor="areas_served" className="font-bold">Service Areas (Cities)</Label>
                  <span className="text-[10px] text-muted-foreground">{profileData.areas_served.length} cities selected</span>
                </div>
                <Select onValueChange={(city) => {
                  if (city && !profileData.areas_served.includes(city)) {
                    setProfileData({...profileData, areas_served: [...profileData.areas_served, city]});
                  }
                }}>
                  <SelectTrigger className="border-2 rounded-xl h-12 bg-white">
                    <SelectValue placeholder="Add a city you serve..." />
                  </SelectTrigger>
                  <SelectContent className="max-h-[250px]">
                    {indianCities.filter(city => !profileData.areas_served.includes(city)).map((city) => (
                      <SelectItem key={city} value={city}>{city}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                
                <div className="flex flex-wrap gap-2 mt-2 p-3 bg-muted/30 rounded-xl border border-dashed">
                  {profileData.areas_served.length > 0 ? (
                    profileData.areas_served.map((city) => (
                      <Badge 
                        key={city} 
                        variant="secondary" 
                        className="bg-white border text-primary font-bold pl-3 pr-1 py-1 rounded-lg animate-in fade-in zoom-in duration-300"
                      >
                        {city}
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-5 w-5 ml-1 hover:bg-destructive/10 hover:text-destructive p-0 rounded-full"
                          onClick={() => setProfileData({
                            ...profileData, 
                            areas_served: profileData.areas_served.filter(c => c !== city)
                          })}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </Badge>
                    ))
                  ) : (
                    <p className="text-[10px] text-muted-foreground w-full text-center py-2">No specific cities added. Your primary location will be used.</p>
                  )}
                </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="bio" className="font-bold">Business Bio</Label>
                <Textarea 
                  id="bio" 
                  value={profileData.bio}
                  onChange={(e) => setProfileData({...profileData, bio: e.target.value})}
                  placeholder="Describe your products and services..."
                  className="border-2 rounded-xl min-h-[120px] resize-none"
                />
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="font-bold">Business Gallery (Showcase Photos)</Label>
                  <label 
                    htmlFor="portfolioUpload" 
                    className={`text-xs font-bold text-primary flex items-center gap-1 cursor-pointer hover:underline ${isUploadingPortfolio ? 'opacity-50 pointer-events-none' : ''}`}
                  >
                    <Plus className="h-3 w-3" /> Add Photos
                  </label>
                  <input 
                    type="file" 
                    id="portfolioUpload" 
                    accept="image/*" 
                    multiple 
                    className="hidden" 
                    onChange={handlePortfolioUpload}
                    disabled={isUploadingPortfolio}
                  />
                </div>
                
                {isUploadingPortfolio && (
                  <div className="flex items-center gap-2 text-xs font-bold text-primary animate-pulse py-2">
                    <Loader2 className="h-3 w-3 animate-spin" /> Uploading gallery photos...
                  </div>
                )}
                
                <div className="grid grid-cols-3 gap-2 mt-2">
                  {profileData.portfolio_images.map((img, idx) => (
                    <div key={idx} className="relative group aspect-square rounded-lg overflow-hidden border">
                      <img src={img} alt={`Gallery ${idx}`} className="h-full w-full object-cover" />
                      <button 
                        onClick={() => removePortfolioImage(idx)}
                        className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                        type="button"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  {profileData.portfolio_images.length === 0 && (
                    <div className="col-span-3 py-8 text-center text-xs text-muted-foreground border-2 border-dashed rounded-xl bg-muted/20">
                      No gallery images added yet.
                    </div>
                  )}
                </div>
              </div>
              <div className="pt-6 border-t mt-4">
                <h3 className="font-bold flex items-center gap-2 mb-4">
                  <Lock className="h-4 w-4 text-primary" /> Security & Password
                </h3>
                <div className="space-y-4 bg-muted/30 p-4 rounded-xl">
                  <div className="grid gap-2">
                    <Label htmlFor="changePassword">New Password</Label>
                    <div className="flex gap-2">
                      <Input 
                        id="changePassword" 
                        type="password" 
                        placeholder="Min 6 characters" 
                        className="border-2 rounded-xl h-11"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                      />
                      <Button 
                        onClick={handleUpdatePassword}
                        disabled={isUpdatingPassword || !newPassword}
                        variant="secondary"
                        className="rounded-xl h-11 px-4 font-bold border-2"
                      >
                        {isUpdatingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : "Update"}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2 pt-4">
            <Button variant="outline" onClick={() => setEditingProfile(false)} className="h-12 rounded-xl border-2">Cancel</Button>
            <Button onClick={saveProfile} className="bg-primary hover:bg-primary/90 text-white font-bold h-12 rounded-xl px-8 shadow-lg shadow-primary/20">Save Profile</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
