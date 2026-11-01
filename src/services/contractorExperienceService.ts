import { supabase } from "@/integrations/supabase/client";
import { isValidUUID } from "@/hooks/useAuth";
import { compressImage } from "@/lib/utils";

export interface ProjectExperience {
  id: string;
  contractor_id: string;
  project_title: string;
  project_type: string;
  description?: string | null;
  start_month: number;
  start_year: number;
  end_month?: number | null;
  end_year?: number | null;
  is_ongoing: boolean;
  client_name?: string | null;
  client_phone?: string | null;
  project_location?: string | null;
  project_budget?: number | null;
  project_images?: string[];
  created_at?: string;
  updated_at?: string;
}

export const PROJECT_TYPES = [
  "Residential Construction",
  "Commercial Construction",
  "Home Renovation",
  "Interior Design",
  "Modular Kitchen & Wardrobe",
  "Electrical Work",
  "Plumbing & Sanitation",
  "Painting & Waterproofing",
  "Carpentry & Woodwork",
  "Flooring & Tiling",
  "Civil & Masonry",
  "Architectural Planning & Drawing",
  "Structural & Fabrication",
  "Other Construction Trade",
] as const;

export const MONTHS = [
  { value: 1, label: "January", short: "Jan" },
  { value: 2, label: "February", short: "Feb" },
  { value: 3, label: "March", short: "Mar" },
  { value: 4, label: "April", short: "Apr" },
  { value: 5, label: "May", short: "May" },
  { value: 6, label: "June", short: "Jun" },
  { value: 7, label: "July", short: "Jul" },
  { value: 8, label: "August", short: "Aug" },
  { value: 9, label: "September", short: "Sep" },
  { value: 10, label: "October", short: "Oct" },
  { value: 11, label: "November", short: "Nov" },
  { value: 12, label: "December", short: "Dec" },
] as const;

export const PROJECT_EXPERIENCE_UPDATED_EVENT = "screww_project_experiences_updated";

/**
 * Format month & year range e.g. "Mar 2023 – Oct 2024" or "Jan 2024 – Present"
 */
export function formatProjectDateRange(
  start_month: number,
  start_year: number,
  end_month?: number | null,
  end_year?: number | null,
  is_ongoing: boolean = false
): string {
  const startMonthName = MONTHS.find((m) => m.value === start_month)?.short || `M${start_month}`;
  const startStr = `${startMonthName} ${start_year}`;

  if (is_ongoing) {
    return `${startStr} – Present`;
  }

  if (end_year && end_month) {
    const endMonthName = MONTHS.find((m) => m.value === end_month)?.short || `M${end_month}`;
    return `${startStr} – ${endMonthName} ${end_year}`;
  }

  if (end_year) {
    return `${startStr} – ${end_year}`;
  }

  return startStr;
}

/**
 * Chronologically sort projects: Ongoing first, then latest completed projects descending
 */
export function sortProjectsChronologically(projects: ProjectExperience[]): ProjectExperience[] {
  return [...projects].sort((a, b) => {
    // 1. Ongoing projects at the top
    if (a.is_ongoing && !b.is_ongoing) return -1;
    if (!a.is_ongoing && b.is_ongoing) return 1;

    if (a.is_ongoing && b.is_ongoing) {
      // Both ongoing: sort by start date descending
      if (a.start_year !== b.start_year) return b.start_year - a.start_year;
      return b.start_month - a.start_month;
    }

    // Both completed: sort by end date descending
    const aEndYear = a.end_year ?? a.start_year;
    const bEndYear = b.end_year ?? b.start_year;
    if (aEndYear !== bEndYear) return bEndYear - aEndYear;

    const aEndMonth = a.end_month ?? a.start_month;
    const bEndMonth = b.end_month ?? b.start_month;
    if (aEndMonth !== bEndMonth) return bEndMonth - aEndMonth;

    // Secondary: start date descending
    if (a.start_year !== b.start_year) return b.start_year - a.start_year;
    return b.start_month - a.start_month;
  });
}

/**
 * Comprehensive Validation according to specification
 */
export function validateProjectExperience(data: Partial<ProjectExperience>): {
  isValid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1; // 1-12

  // 1. Project Title cannot be empty
  if (!data.project_title || !data.project_title.trim()) {
    errors.project_title = "Project title is required";
  } else if (data.project_title.trim().length > 150) {
    errors.project_title = "Project title must be under 150 characters";
  }

  // 2. Project Type cannot be empty
  if (!data.project_type || !data.project_type.trim()) {
    errors.project_type = "Please select a project type";
  }

  // 3. Start Month validation
  if (!data.start_month || data.start_month < 1 || data.start_month > 12) {
    errors.start_month = "Valid start month (1-12) is required";
  }

  // 4. Start Year validation & Future check
  if (!data.start_year || data.start_year < 1950 || data.start_year > currentYear + 1) {
    errors.start_year = "Valid start year is required";
  } else if (
    data.start_year > currentYear ||
    (data.start_year === currentYear && data.start_month && data.start_month > currentMonth)
  ) {
    errors.start_year = "Start date cannot be in the future";
  }

  // 5. Ongoing vs Completed validation
  if (data.is_ongoing) {
    // Ongoing projects must not have end dates
    if (data.end_month || data.end_year) {
      errors.end_date = "Ongoing projects cannot have an end date";
    }
  } else {
    // Completed projects must have a valid end date
    if (!data.end_year) {
      errors.end_year = "End year is required for completed projects";
    } else if (data.end_year < 1950 || data.end_year > currentYear + 2) {
      errors.end_year = "Valid end year is required";
    }

    if (!data.end_month || data.end_month < 1 || data.end_month > 12) {
      errors.end_month = "End month is required for completed projects";
    }

    // End date cannot be earlier than start date
    if (data.start_year && data.start_month && data.end_year && data.end_month) {
      const startVal = data.start_year * 100 + data.start_month;
      const endVal = data.end_year * 100 + data.end_month;
      if (endVal < startVal) {
        errors.end_date = "End date cannot be earlier than start date";
      }
    }
  }

  // 6. Client phone number validation (if provided)
  if (data.client_phone && data.client_phone.trim()) {
    const digits = data.client_phone.replace(/\D/g, "");
    if (digits.length !== 10) {
      errors.client_phone = "Please enter a valid 10-digit mobile number";
    }
  }

  // 7. Budget validation (if provided)
  if (data.project_budget !== undefined && data.project_budget !== null && !isNaN(Number(data.project_budget))) {
    if (Number(data.project_budget) < 0) {
      errors.project_budget = "Project budget cannot be negative";
    }
  }

  // 8. Description length limit
  if (data.description && data.description.length > 2500) {
    errors.description = "Description must be under 2,500 characters";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Fetch projects for a contractor.
 * PRIVACY GUARD: When isOwner is false, client_phone is NEVER selected or returned.
 */
export async function fetchContractorProjects(
  contractorId: string,
  isOwner: boolean = false,
  altContractorId?: string
): Promise<ProjectExperience[]> {
  if (!contractorId && !altContractorId) return [];

  // Gather all possible IDs (profile UUID, user UUID)
  const candidateIds = Array.from(new Set([contractorId, altContractorId].filter(Boolean))) as string[];

  // 1. Check local storage across all candidate keys
  let localProjects: ProjectExperience[] = [];
  for (const cid of candidateIds) {
    try {
      const raw = localStorage.getItem(`screww_contractor_experiences_${cid}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          localProjects = parsed;
          break;
        }
      }
    } catch (err) {
      console.warn("Error reading local project experiences:", err);
    }
  }

  // Also check if experiences were stored inside contractor profile cache
  if (localProjects.length === 0) {
    for (const cid of candidateIds) {
      try {
        const profileRaw = localStorage.getItem(`screww_contractor_profile_${cid}`);
        if (profileRaw) {
          const profileObj = JSON.parse(profileRaw);
          if (Array.isArray(profileObj?.project_experiences) && profileObj.project_experiences.length > 0) {
            localProjects = profileObj.project_experiences;
            break;
          }
        }
      } catch {}
    }
  }

  try {
    // For public visitors, strictly select safe public columns (NEVER select client_phone!)
    const selectColumns = isOwner
      ? "*"
      : "id, contractor_id, project_title, project_type, description, start_month, start_year, end_month, end_year, is_ongoing, client_name, project_location, project_budget, project_images, created_at, updated_at";

    let query = supabase
      .from("contractor_project_experiences")
      .select(selectColumns as any);

    if (candidateIds.length > 1) {
      query = query.or(candidateIds.map((id) => `contractor_id.eq.${id}`).join(","));
    } else {
      query = query.eq("contractor_id", candidateIds[0]);
    }

    const { data, error } = await query;

    if (error) {
      console.warn("Supabase fetch contractor_project_experiences note:", error.message);
      // Fallback to local storage
      return sortProjectsChronologically(
        isOwner ? localProjects : localProjects.map((p) => ({ ...p, client_phone: null }))
      );
    }

    if (data && Array.isArray(data)) {
      // Merge with any freshly added local projects that might not be synced yet
      const dbIds = new Set(data.map((d: any) => d.id));
      const unsyncedLocal = localProjects.filter((lp) => !dbIds.has(lp.id));
      const combined = [...data, ...unsyncedLocal] as ProjectExperience[];

      // Always strip client_phone if viewer is not the profile owner
      const sanitized = isOwner
        ? combined
        : combined.map((p) => ({ ...p, client_phone: null }));

      return sortProjectsChronologically(sanitized);
    }
  } catch (err) {
    console.warn("Exception fetching project experiences:", err);
  }

  return sortProjectsChronologically(
    isOwner ? localProjects : localProjects.map((p) => ({ ...p, client_phone: null }))
  );
}

/**
 * Save (create or update) a contractor project experience
 */
export async function saveContractorProject(
  projectData: Partial<ProjectExperience>,
  contractorId: string,
  userId?: string
): Promise<{ success: boolean; data?: ProjectExperience; error?: string }> {
  if (!contractorId) {
    return { success: false, error: "Contractor ID is required" };
  }

  const validation = validateProjectExperience(projectData);
  if (!validation.isValid) {
    const firstError = Object.values(validation.errors)[0];
    return { success: false, error: firstError };
  }

  const cleanPhone = projectData.client_phone ? projectData.client_phone.replace(/\D/g, "").slice(-10) : null;
  const rawBudget = projectData.project_budget as unknown;
  const budgetNum =
    rawBudget !== undefined && rawBudget !== null && String(rawBudget).trim() !== "" && !isNaN(Number(rawBudget))
      ? Number(rawBudget)
      : null;

  const nowIso = new Date().toISOString();
  const isExisting = Boolean(projectData.id && isValidUUID(projectData.id));
  const recordId = isExisting ? (projectData.id as string) : crypto.randomUUID();

  const recordPayload: ProjectExperience = {
    id: recordId,
    contractor_id: contractorId,
    project_title: projectData.project_title!.trim(),
    project_type: projectData.project_type!.trim(),
    description: projectData.description?.trim() || null,
    start_month: Number(projectData.start_month),
    start_year: Number(projectData.start_year),
    end_month: projectData.is_ongoing ? null : (projectData.end_month ? Number(projectData.end_month) : null),
    end_year: projectData.is_ongoing ? null : (projectData.end_year ? Number(projectData.end_year) : null),
    is_ongoing: Boolean(projectData.is_ongoing),
    client_name: projectData.client_name?.trim() || null,
    client_phone: cleanPhone,
    project_location: projectData.project_location?.trim() || null,
    project_budget: budgetNum,
    project_images: projectData.project_images || [],
    created_at: projectData.created_at || nowIso,
    updated_at: nowIso,
  };

  // 1. Try upserting to Supabase
  try {
    const { data, error } = await supabase
      .from("contractor_project_experiences")
      .upsert(recordPayload as any, { onConflict: "id" })
      .select()
      .maybeSingle();

    if (error) {
      console.warn("Supabase upsert contractor_project_experiences notice:", error.message);
    } else if (data) {
      // Use DB returned record if available
      Object.assign(recordPayload, data);
    }
  } catch (err) {
    console.warn("Supabase network warning on save project:", err);
  }

  // 2. Persist to local storage for instant availability & multi-tab sync
  try {
    const localKey = `screww_contractor_experiences_${contractorId}`;
    const raw = localStorage.getItem(localKey);
    const existingList: ProjectExperience[] = raw ? JSON.parse(raw) : [];
    const index = existingList.findIndex((p) => p.id === recordPayload.id);

    if (index >= 0) {
      existingList[index] = recordPayload;
    } else {
      existingList.unshift(recordPayload);
    }

    localStorage.setItem(localKey, JSON.stringify(existingList));

    // Also mirror to user-scoped key if available
    if (userId && userId !== contractorId) {
      localStorage.setItem(`screww_contractor_experiences_${userId}`, JSON.stringify(existingList));
    }
  } catch (storageErr) {
    console.warn("LocalStorage save error:", storageErr);
  }

  // Dispatch global broadcast event so components re-render immediately
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(PROJECT_EXPERIENCE_UPDATED_EVENT, { detail: recordPayload }));
  }

  return { success: true, data: recordPayload };
}

/**
 * Delete a contractor project experience
 */
export async function deleteContractorProject(
  projectId: string,
  contractorId: string,
  userId?: string
): Promise<{ success: boolean; error?: string }> {
  if (!projectId || !contractorId) {
    return { success: false, error: "Project and contractor IDs required" };
  }

  // 1. Delete from Supabase
  try {
    const { error } = await supabase
      .from("contractor_project_experiences")
      .delete()
      .eq("id", projectId)
      .eq("contractor_id", contractorId);

    if (error) {
      console.warn("Supabase delete notice:", error.message);
    }
  } catch (err) {
    console.warn("Supabase network error on delete:", err);
  }

  // 2. Update local storage
  try {
    const localKey = `screww_contractor_experiences_${contractorId}`;
    const raw = localStorage.getItem(localKey);
    if (raw) {
      const existingList: ProjectExperience[] = JSON.parse(raw);
      const filtered = existingList.filter((p) => p.id !== projectId);
      localStorage.setItem(localKey, JSON.stringify(filtered));

      if (userId && userId !== contractorId) {
        localStorage.setItem(`screww_contractor_experiences_${userId}`, JSON.stringify(filtered));
      }
    }
  } catch (err) {
    console.warn("LocalStorage delete error:", err);
  }

  // Dispatch global broadcast event
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(PROJECT_EXPERIENCE_UPDATED_EVENT, { detail: { deletedId: projectId } }));
  }

  return { success: true };
}

/**
 * Upload multiple project images to Supabase storage bucket `contractor-uploads`
 */
export async function uploadProjectImages(
  files: File[],
  contractorId: string
): Promise<{ urls: string[]; errors: string[] }> {
  const urls: string[] = [];
  const errors: string[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];

    // File type validation
    if (!file.type.startsWith("image/")) {
      errors.push(`"${file.name}" is not a supported image file.`);
      continue;
    }

    // Size limit: 8MB max
    if (file.size > 8 * 1024 * 1024) {
      errors.push(`"${file.name}" exceeds the 8MB size limit.`);
      continue;
    }

    try {
      // Compress before upload: compressImage returns a base64 Data URL (string)
      let uploadFile: File | Blob = file;
      let compressedDataUrl = "";
      try {
        compressedDataUrl = await compressImage(file, 1600, 1200, 0.85);
        if (compressedDataUrl && compressedDataUrl.startsWith("data:")) {
          const res = await fetch(compressedDataUrl);
          const blob = await res.blob();
          uploadFile = new File([blob], file.name, { type: blob.type || file.type });
        }
      } catch {
        uploadFile = file;
      }

      const cleanFileName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const filePath = `projects/${contractorId}/${Date.now()}_${i}_${cleanFileName}`;

      const { data, error } = await supabase.storage
        .from("contractor-uploads")
        .upload(filePath, uploadFile, { upsert: true });

      if (error) {
        console.warn("Storage upload error:", error);
        // Fallback: use compressed base64 preview URL so contractor never loses their upload
        if (compressedDataUrl) {
          urls.push(compressedDataUrl);
        } else {
          const reader = new FileReader();
          const base64Url = await new Promise<string>((resolve) => {
            reader.onload = () => resolve(reader.result as string);
            reader.readAsDataURL(file);
          });
          urls.push(base64Url);
        }
      } else if (data) {
        const { data: urlData } = supabase.storage
          .from("contractor-uploads")
          .getPublicUrl(data.path);
        urls.push(urlData.publicUrl);
      }
    } catch (err: any) {
      errors.push(`Failed to upload "${file.name}": ${err.message || "Unknown error"}`);
    }
  }

  return { urls, errors };
}

