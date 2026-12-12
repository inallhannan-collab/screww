import { supabase } from "@/integrations/supabase/client";

/**
 * Removes an uploaded file from Supabase storage bucket by parsing its URL or relative path.
 * Ensures orphaned, outdated, or replaced images (avatars, banners, portfolio) do not linger in storage.
 *
 * @param url The public URL or path of the file to remove.
 * @param bucket The storage bucket name (defaults to "contractor-uploads").
 * @returns boolean indicating whether removal succeeded.
 */
export const deleteStorageFileByUrl = async (
  url: string | null | undefined,
  bucket: string = "contractor-uploads"
): Promise<boolean> => {
  if (!url || typeof url !== "string") return false;

  const cleanUrl = url.trim();
  if (!cleanUrl) return false;

  // Skip data URLs, blob URLs, root-relative local paths, and external third-party images
  if (
    cleanUrl.startsWith("data:") ||
    cleanUrl.startsWith("blob:") ||
    cleanUrl.startsWith("/") ||
    cleanUrl.includes("unsplash.com") ||
    cleanUrl.includes("placeholder")
  ) {
    return false;
  }

  try {
    const bucketMarker = `/${bucket}/`;
    let filePath = "";

    if (cleanUrl.includes(bucketMarker)) {
      filePath = cleanUrl.split(bucketMarker)[1]?.split("?")[0] || "";
    } else if (!cleanUrl.startsWith("http://") && !cleanUrl.startsWith("https://")) {
      // It might be a relative storage path (e.g. "userId/avatar/xyz.png")
      filePath = cleanUrl.split("?")[0];
    }

    if (!filePath) return false;

    const decodedPath = decodeURIComponent(filePath);
    const { error } = await supabase.storage.from(bucket).remove([decodedPath]);

    if (error) {
      console.warn(`[storageCleanup] Failed to delete file "${decodedPath}" from "${bucket}":`, error.message);
      return false;
    }

    console.log(`[storageCleanup] Successfully deleted old file "${decodedPath}" from "${bucket}"`);
    return true;
  } catch (err) {
    console.warn("[storageCleanup] Exception deleting file from storage:", err);
    return false;
  }
};
