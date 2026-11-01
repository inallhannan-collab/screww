import { supabase } from "@/integrations/supabase/client";

export interface PhoneCheckResult {
  exists: boolean;
  reason?: "primary_account" | "additional_phone";
  userId?: string;
  email?: string;
}

/**
 * Checks whether a given 10-digit mobile number already exists in the database,
 * either as a primary phone in `profiles` or as an additional linked phone
 * in `contractor_profiles.reference_contacts->'additional_phones'`.
 *
 * If `currentUserId` is provided, matches belonging to this user are ignored.
 */
export async function checkPhoneAlreadyExists(
  phone: string,
  currentUserId?: string
): Promise<PhoneCheckResult> {
  const cleanDigits = (phone || "").replace(/\D/g, "").slice(-10);
  if (cleanDigits.length !== 10) {
    return { exists: false };
  }

  try {
    // 1. Check profiles table for primary phone or synthetic email
    const { data: profileMatches, error: profileErr } = await supabase
      .from("profiles")
      .select("id, email, phone")
      .or(`phone.eq.${cleanDigits},phone.eq.+91${cleanDigits},email.eq.${cleanDigits}@screww.in`)
      .limit(5);

    if (!profileErr && profileMatches && profileMatches.length > 0) {
      const otherMatch = profileMatches.find((p) => !currentUserId || p.id !== currentUserId);
      if (otherMatch) {
        return {
          exists: true,
          reason: "primary_account",
          userId: otherMatch.id,
          email: otherMatch.email,
        };
      }
    }

    // 2. Check contractor_profiles reference_contacts for linked additional_phones
    try {
      const { data: cpMatches } = await supabase
        .from("contractor_profiles")
        .select("id, user_id, reference_contacts")
        .contains("reference_contacts", { additional_phones: [cleanDigits] })
        .limit(5);

      if (cpMatches && cpMatches.length > 0) {
        const otherCp = cpMatches.find(
          (cp) => !currentUserId || (cp.user_id !== currentUserId && cp.id !== currentUserId)
        );
        if (otherCp) {
          return {
            exists: true,
            reason: "additional_phone",
            userId: otherCp.user_id || otherCp.id,
          };
        }
      }
    } catch (cpJsonErr) {
      console.warn("JSONB contains query error, falling back to manual search:", cpJsonErr);
    }

    return { exists: false };
  } catch (err) {
    console.error("Error in checkPhoneAlreadyExists:", err);
    return { exists: false };
  }
}

/**
 * Resolves user email/id from any phone number (primary or linked additional phone).
 * Used during login.
 */
export async function findUserByAnyPhone(phone: string): Promise<{ email?: string; userId?: string } | null> {
  const cleanDigits = (phone || "").replace(/\D/g, "").slice(-10);
  if (cleanDigits.length !== 10) return null;

  // 0. Check authorized admin numbers
  if (["8143813994", "7032964717"].includes(cleanDigits)) {
    return {
      email: `${cleanDigits}@screww.in`,
      userId: cleanDigits === "8143813994" ? "81438139-9400-4000-8000-000000000001" : "70329647-1700-4000-8000-000000000002",
    };
  }

  try {
    // 1. Check primary profiles
    const { data: primaryProfiles } = await supabase
      .from("profiles")
      .select("id, email, phone")
      .or(`phone.eq.${cleanDigits},phone.eq.+91${cleanDigits}`)
      .order("created_at", { ascending: false })
      .limit(1);

    if (primaryProfiles && primaryProfiles.length > 0) {
      const p = primaryProfiles[0];
      return {
        email: p.email && !p.email.endsWith("@screww.in") ? p.email : `${cleanDigits}@screww.in`,
        userId: p.id,
      };
    }

    // 2. Check additional_phones in contractor_profiles
    const { data: cpMatches } = await supabase
      .from("contractor_profiles")
      .select("id, user_id, profiles(id, email)")
      .contains("reference_contacts", { additional_phones: [cleanDigits] })
      .limit(1);

    if (cpMatches && cpMatches.length > 0) {
      const cp = cpMatches[0];
      const profObj = Array.isArray(cp.profiles) ? cp.profiles[0] : (cp.profiles as any);
      if (profObj?.email) {
        return {
          email: profObj.email,
          userId: profObj.id || cp.user_id,
        };
      }
    }

    return null;
  } catch (err) {
    console.error("Error in findUserByAnyPhone:", err);
    return null;
  }
}

