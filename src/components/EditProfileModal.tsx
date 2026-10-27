import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { User, MapPin, Loader2, Phone, Mail, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth, isValidUUID } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toTitleCase, autoCapitalizeFirstLetter } from "@/lib/textFormatters";

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const POPULAR_CITIES = [
  "Visakhapatnam",
  "Hyderabad",
  "Bangalore",
  "Vijayawada",
  "Chennai",
  "Mumbai",
  "Delhi",
];

const EditProfileModal = ({ isOpen, onClose }: EditProfileModalProps) => {
  const { user, role, setAuthenticatedUser } = useAuth();
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !user) return;

    // Initialize from metadata/custom user
    const initialName = user.user_metadata?.full_name || (user as any)?.name || "";
    const initialLocation = user.user_metadata?.location || user.user_metadata?.city || (user as any)?.location || "";
    setName(initialName);
    setLocation(initialLocation);

    // Fetch latest profile from database
    const fetchLatestProfile = async () => {
      try {
        setIsLoading(true);
        let effectiveUserId: string | null = null;
        if (user.id && isValidUUID(user.id)) {
          effectiveUserId = user.id;
        }

        if (!effectiveUserId) {
          const cleanPhone = (user.user_metadata?.phone || (user as any)?.phone || String(user.id || "").replace(/\D/g, "")).slice(-10);
          if (cleanPhone.length === 10) {
            const { data } = await supabase.from("profiles").select("id, full_name, location").eq("phone", cleanPhone).order("created_at", { ascending: false }).limit(1);
            if (data && data[0]?.id && isValidUUID(data[0].id)) {
              effectiveUserId = data[0].id;
              if (data[0].full_name) setName(data[0].full_name);
              if (data[0].location) setLocation(data[0].location);
              return;
            }
          }
        }

        if (effectiveUserId) {
          const { data, error } = await supabase
            .from("profiles")
            .select("full_name, location")
            .eq("id", effectiveUserId)
            .maybeSingle();

          if (!error && data) {
            if (data.full_name) setName(data.full_name);
            if (data.location) setLocation(data.location);
          }
        }
      } catch (err) {
        console.warn("Could not fetch profile details", err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchLatestProfile();
  }, [isOpen, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast.error("Please enter your name");
      return;
    }

    if (!location.trim()) {
      toast.error("Please enter your location or city");
      return;
    }

    setIsSaving(true);
    try {
      const cleanName = toTitleCase(name.trim());
      const cleanLocation = toTitleCase(location.trim());

      // 1. Update Supabase Auth user metadata
      try {
        await supabase.auth.updateUser({
          data: {
            full_name: cleanName,
            location: cleanLocation,
            city: cleanLocation,
          },
        });
      } catch (err) {
        console.warn("Could not update auth metadata", err);
      }

      // 2. Resolve effective user ID
      let effectiveUserId: string | null = null;
      if (user?.id && isValidUUID(user.id)) {
        effectiveUserId = user.id;
      }

      if (!effectiveUserId && user) {
        const cleanPhone = (user.user_metadata?.phone || (user as any)?.phone || String(user.id || "").replace(/\D/g, "")).slice(-10);
        if (cleanPhone.length === 10) {
          const { data } = await supabase.from("profiles").select("id").eq("phone", cleanPhone).order("created_at", { ascending: false }).limit(1);
          if (data && data[0]?.id && isValidUUID(data[0].id)) {
            effectiveUserId = data[0].id;
          }
        }
      }

      // 3. Upsert into public.profiles
      if (effectiveUserId) {
        const { error: profileError } = await supabase.from("profiles").upsert({
          id: effectiveUserId,
          full_name: cleanName,
          location: cleanLocation,
          updated_at: new Date().toISOString(),
        });
        if (profileError) {
          console.warn("Error updating profiles table:", profileError);
        }

        // If contractor, also update business_name & areas_served in contractor_profiles
        if (role === "contractor") {
          await supabase
            .from("contractor_profiles")
            .update({
              business_name: cleanName,
              areas_served: [cleanLocation],
            })
            .or(`id.eq.${effectiveUserId},user_id.eq.${effectiveUserId}`);
        }
      }

      // 4. Update localStorage and AuthContext
      try {
        const stored = localStorage.getItem("screww_custom_user");
        if (stored) {
          const parsed = JSON.parse(stored);
          if (!parsed.user_metadata) parsed.user_metadata = {};
          parsed.user_metadata.full_name = cleanName;
          parsed.user_metadata.location = cleanLocation;
          parsed.user_metadata.city = cleanLocation;
          parsed.full_name = cleanName;
          parsed.location = cleanLocation;
          localStorage.setItem("screww_custom_user", JSON.stringify(parsed));
        }
      } catch (e) { }

      if (user) {
        const updatedUser = {
          ...user,
          user_metadata: {
            ...(user.user_metadata || {}),
            full_name: cleanName,
            location: cleanLocation,
            city: cleanLocation,
          },
        };
        setAuthenticatedUser(updatedUser as any, role);
      }

      toast.success("Profile updated successfully!");
      onClose();
    } catch (err: any) {
      console.error("Error saving profile:", err);
      toast.error(err.message || "Failed to update profile");
    } finally {
      setIsSaving(false);
    }
  };

  const isSyntheticEmail = Boolean(user?.email && user.email.endsWith("@screww.in"));
  const rawPhone = user?.user_metadata?.phone || (user as any)?.phone || (isSyntheticEmail ? user?.email?.split("@")[0] : "");
  const formattedPhone = rawPhone && rawPhone.length >= 10 ? `+91 ${rawPhone.slice(-10)}` : "";

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[440px] rounded-3xl p-0 overflow-hidden border-none shadow-2xl">
        <div className="bg-black p-6 text-white relative">
          <div className="flex items-center gap-2 text-xs font-bold text-neutral-400 uppercase tracking-widest mb-1">
            <User className="h-4 w-4" /> User Account
          </div>
          <DialogTitle className="text-2xl font-display font-extrabold text-white">
            Edit Profile
          </DialogTitle>
          <DialogDescription className="text-gray-300 text-xs mt-1">
            Update your full name and primary location across SCREWW.
          </DialogDescription>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Account Identifier Card */}
          <div className="p-3 bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl space-y-2 text-xs">
            {formattedPhone && (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Phone className="h-3.5 w-3.5 text-neutral-800" />
                  <span className="font-semibold text-gray-800 dark:text-gray-200">{formattedPhone}</span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-800 border border-neutral-300 flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3 text-neutral-800" /> Linked
                </span>
              </div>
            )}
            {user?.email && !isSyntheticEmail && (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Mail className="h-3.5 w-3.5 text-neutral-800" />
                  <span className="font-semibold text-gray-800 dark:text-gray-200 truncate max-w-[200px]">{user.email}</span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-800 border border-neutral-300 flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3 text-neutral-800" /> Verified
                </span>
              </div>
            )}
            {!formattedPhone && (!user?.email || isSyntheticEmail) && (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Account Verified</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-800 border border-neutral-300 flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3 text-neutral-800" /> Active
                </span>
              </div>
            )}
          </div>

          {/* Full Name */}
          <div className="space-y-1.5">
            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 text-primary" /> Full Name <span className="text-red-500 font-bold">*</span>
            </Label>
            <Input
              type="text"
              placeholder="e.g. Rahul Sharma"
              value={name}
              onChange={(e) => setName(autoCapitalizeFirstLetter(e.target.value))}
              onBlur={() => setName(toTitleCase(name.trim()))}
              className="h-11 rounded-xl font-medium border-border/80"
              disabled={isLoading || isSaving}
              required
            />
          </div>

          {/* Location / City */}
          <div className="space-y-1.5">
            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-primary" /> Location / City <span className="text-red-500 font-bold">*</span>
            </Label>
            <Input
              type="text"
              placeholder="e.g. Visakhapatnam, Andhra Pradesh"
              value={location}
              onChange={(e) => setLocation(autoCapitalizeFirstLetter(e.target.value))}
              onBlur={() => setLocation(toTitleCase(location.trim()))}
              className="h-11 rounded-xl font-medium border-border/80"
              disabled={isLoading || isSaving}
              required
            />

            {/* Quick city suggestions */}
            <div className="pt-1.5">
              <p className="text-[11px] text-muted-foreground font-medium mb-1.5">Quick Select City:</p>
              <div className="flex flex-wrap gap-1.5">
                {POPULAR_CITIES.map((city) => (
                  <button
                    key={city}
                    type="button"
                    onClick={() => setLocation(city)}
                    className={`text-[11px] px-2.5 py-1 rounded-lg border transition-all ${location.toLowerCase().includes(city.toLowerCase())
                      ? "bg-primary text-primary-foreground border-primary font-bold shadow-xs"
                      : "bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-zinc-700 hover:bg-gray-200 font-medium"
                      }`}
                  >
                    {city}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter className="pt-3 gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-xl h-11"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSaving || !name.trim() || !location.trim()}
              className="rounded-xl h-11 px-6 bg-primary font-bold shadow-md"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default EditProfileModal;
