import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "@/components/Layout";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import {
  Bookmark,
  Star,
  MapPin,
  ArrowLeft,
  Trash2,
  CheckCircle,
} from "lucide-react";
import {
  getSavedContractors,
  removeSavedContractor,
  saveContractor,
  SavedContractor,
  SAVED_CONTRACTORS_UPDATED_EVENT,
} from "@/services/savedContractorsService";
import { toast } from "sonner";

export const SavedContractors: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [savedList, setSavedList] = useState<SavedContractor[]>(() =>
    getSavedContractors(user?.id)
  );

  useEffect(() => {
    const loadSaved = () => {
      setSavedList(getSavedContractors(user?.id));
    };
    loadSaved();

    window.addEventListener(SAVED_CONTRACTORS_UPDATED_EVENT, loadSaved);
    window.addEventListener("storage", loadSaved);
    return () => {
      window.removeEventListener(SAVED_CONTRACTORS_UPDATED_EVENT, loadSaved);
      window.removeEventListener("storage", loadSaved);
    };
  }, [user?.id]);

  // Sync any followed contractors from feed or Supabase
  useEffect(() => {
    const followedKeys = [
      user?.id ? `screww_followed_contractors_${user.id}` : null,
      "screww_followed_contractors",
    ].filter(Boolean) as string[];

    const followedIds: string[] = [];
    followedKeys.forEach((k) => {
      try {
        const raw = localStorage.getItem(k);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            parsed.forEach((id) => id && followedIds.push(String(id)));
          }
        }
      } catch {}
    });

    if (followedIds.length > 0) {
      const missingIds = followedIds.filter((id) => !savedList.some((s) => String(s.id) === id));
      if (missingIds.length > 0) {
        supabase
          .from("contractor_profiles")
          .select("id, user_id, business_name, category, city, years_experience, is_verified, reference_contacts")
          .or(`id.in.(${missingIds.join(",")}),user_id.in.(${missingIds.join(",")})`)
          .then(({ data }) => {
            if (data && data.length > 0) {
              data.forEach((p: any) => {
                let avatarUrl = "";
                if (p.reference_contacts && typeof p.reference_contacts === "object") {
                  avatarUrl = (p.reference_contacts as any).avatar_url || "";
                }
                saveContractor(
                  {
                    id: p.id,
                    userId: p.user_id,
                    name: p.business_name || "Contractor",
                    trade: p.category || "General Construction",
                    location: p.city || "India",
                    experience: p.years_experience ? `${p.years_experience}+ Years` : "Verified",
                    avatarImage: avatarUrl,
                    verified: p.is_verified ?? true,
                  },
                  user?.id
                );
              });
              setSavedList(getSavedContractors(user?.id));
            }
          });
      }
    }
  }, [user?.id, savedList]);

  const handleRemove = (contractorId: string, name: string) => {
    removeSavedContractor(contractorId, user?.id);
    toast.info(`Removed ${name}`);
  };

  return (
    <Layout>
      <div className="flex-1 flex flex-col bg-neutral-50/70 py-4 sm:py-6 px-4 pb-2">
        <div className="max-w-2xl mx-auto w-full flex-1 flex flex-col gap-4">

          {/* Clean Header */}
          <div className="flex items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-bold text-neutral-900 tracking-tight">
              Saved Contractors
            </h1>
          </div>

          {/* Contractors Cards List */}
          {savedList.length > 0 ? (
            <div className="flex-1 flex flex-col justify-start gap-3 animate-in fade-in duration-200">
              {savedList.map((c) => (
                <div
                  key={c.id}
                  onClick={() => navigate(`/contractor/${c.id}`)}
                  className="bg-white rounded-2xl border border-neutral-200/80 p-4 sm:p-5 shadow-xs hover:shadow-md hover:border-neutral-300 transition-all cursor-pointer flex items-center justify-between gap-4 group"
                >
                  <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1">
                    {/* Avatar */}
                    {c.avatarImage ? (
                      <img
                        src={c.avatarImage}
                        alt={c.name}
                        className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl object-cover border border-neutral-200 shadow-2xs shrink-0"
                      />
                    ) : (
                      <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl bg-neutral-900 text-white flex items-center justify-center font-bold text-lg border border-neutral-200 shadow-2xs shrink-0">
                        {(c.name || "C").charAt(0).toUpperCase()}
                      </div>
                    )}

                    {/* Info */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h2 className="font-bold text-sm sm:text-base text-neutral-900 group-hover:text-black truncate">
                          {c.name}
                        </h2>
                        {c.verified && (
                          <CheckCircle className="h-3.5 w-3.5 fill-black text-white shrink-0" />
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 text-xs text-neutral-500 font-medium mt-1 flex-wrap">
                        <span className="text-[11px] font-semibold text-neutral-700 bg-neutral-100 px-2 py-0.5 rounded-md">
                          {c.trade}
                        </span>
                        {c.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-neutral-400" />
                            <span>{c.location}</span>
                          </span>
                        )}
                        {c.rating !== undefined && (
                          <span className="flex items-center gap-1 font-bold text-neutral-900">
                            <Star className="h-3 w-3 fill-black text-black" />
                            <span>{c.rating}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Remove Button */}
                  <div className="flex items-center shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemove(c.id, c.name);
                      }}
                      className="p-2 rounded-xl text-neutral-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      title="Remove"
                      aria-label="Remove from saved"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* Clean Empty State */
            <div className="bg-white rounded-2xl border border-dashed border-neutral-200 py-16 px-6 text-center space-y-3">
              <div className="h-12 w-12 rounded-xl bg-neutral-100 text-neutral-600 flex items-center justify-center mx-auto">
                <Bookmark className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-neutral-800">
                No Saved Contractors
              </p>
            </div>
          )}

        </div>
      </div>
    </Layout>
  );
};

export default SavedContractors;
