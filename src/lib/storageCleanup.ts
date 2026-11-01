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

/**
 * Recursively lists all file paths inside a Supabase storage bucket.
 */
export const listAllFilesRecursively = async (
  bucket: string,
  prefix: string = ""
): Promise<string[]> => {
  const filePaths: string[] = [];
  try {
    const { data, error } = await supabase.storage.from(bucket).list(prefix, {
      limit: 1000,
    });
    if (error || !data) return filePaths;

    for (const item of data) {
      const itemPath = prefix ? `${prefix}/${item.name}` : item.name;
      // If item has no id or metadata is null, it represents a folder
      if (!item.id || item.metadata === null) {
        const subFiles = await listAllFilesRecursively(bucket, itemPath);
        filePaths.push(...subFiles);
      } else {
        filePaths.push(itemPath);
      }
    }
  } catch (e) {
    console.warn(`[storageCleanup] Error listing files in ${bucket}/${prefix}:`, e);
  }
  return filePaths;
};

/**
 * Purges all storage files from the specified buckets via the official Supabase Storage API.
 * Recursively retrieves all files and removes them in batches.
 * Used during Admin "Reset Launch Data".
 */
export const purgeAllStorageBuckets = async (
  bucketNames: string[] = ["contractor-uploads"]
): Promise<{ success: boolean; totalFilesRemoved: number }> => {
  let totalFilesRemoved = 0;

  for (const bucket of bucketNames) {
    try {
      const filePaths = await listAllFilesRecursively(bucket);
      if (filePaths.length > 0) {
        console.log(`[storageCleanup] Removing ${filePaths.length} files from bucket "${bucket}"...`);
        // Batch remove in chunks of 100
        for (let i = 0; i < filePaths.length; i += 100) {
          const chunk = filePaths.slice(i, i + 100);
          const { error: removeErr } = await supabase.storage.from(bucket).remove(chunk);
          if (removeErr) {
            console.warn(`[storageCleanup] Batch remove warning on "${bucket}":`, removeErr.message);
          } else {
            totalFilesRemoved += chunk.length;
          }
        }
      }
    } catch (clientEx) {
      console.warn(`[storageCleanup] Storage API purge warning on bucket "${bucket}":`, clientEx);
    }
  }

  return {
    success: true,
    totalFilesRemoved,
  };
};
