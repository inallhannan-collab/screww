/**
 * One way to upload user media (Phase 4).
 *
 * - Photos are re-encoded in the browser to WebP (JPEG where WebP encoding is missing) at a size that
 *   fits their use. A 4 MB phone photo becomes roughly 150-400 KB. Re-encoding also drops EXIF
 *   (GPS location, camera serial).
 * - Feed, portfolio and project photos also get a small `_thumb.webp` for lists (`thumbnailUrl()`).
 *   Supabase's image resizing is a paid feature; doing it here keeps us on the free plan.
 * - Files are named once and never overwritten, so they are cached for a year (less egress).
 * - Nothing is ever stored as base64 in the database. If an upload fails, the caller gets an error.
 */
import { supabase } from "@/integrations/supabase/client";

export const MEDIA_BUCKET = "contractor-uploads";

export type MediaKind =
  | "avatar"
  | "banner"
  | "logo"
  | "business-photo"
  | "portfolio"
  | "post"
  | "project"
  | "product"
  | "brief";

interface Preset {
  folder: string;
  maxDim: number;
  quality: number;
  /** Long edge of the list thumbnail, if one is made. */
  thumb?: number;
  /** Non-image types accepted for this kind. */
  extraTypes?: string[];
}

const PRESETS: Record<MediaKind, Preset> = {
  avatar: { folder: "avatars", maxDim: 512, quality: 0.82 },
  logo: { folder: "logos", maxDim: 512, quality: 0.85 },
  banner: { folder: "banners", maxDim: 1600, quality: 0.8 },
  "business-photo": { folder: "business", maxDim: 1600, quality: 0.8 },
  portfolio: { folder: "portfolio", maxDim: 1600, quality: 0.8, thumb: 480 },
  post: { folder: "posts", maxDim: 1600, quality: 0.8, thumb: 480, extraTypes: ["video/mp4", "video/webm", "video/quicktime", "application/pdf"] },
  project: { folder: "projects", maxDim: 1600, quality: 0.8, thumb: 480 },
  product: { folder: "products", maxDim: 1200, quality: 0.8, thumb: 400 },
  brief: { folder: "briefs", maxDim: 1600, quality: 0.8, thumb: 480, extraTypes: ["application/pdf"] },
};

/** Limits before compression. Must stay within the bucket limits in the storage migration. */
export const MAX_IMAGE_INPUT_BYTES = 25 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 20 * 1024 * 1024;
export const MAX_PDF_BYTES = 8 * 1024 * 1024;

export class UploadError extends Error {
  constructor(message: string, public code: "not_signed_in" | "type" | "too_large" | "quota" | "failed") {
    super(message);
  }
}

export interface UploadedMedia {
  path: string;
  url: string;
  thumbUrl: string | null;
  contentType: string;
}

const isImage = (f: Blob) => /^image\/(jpeg|png|webp|gif|avif|heic|heif)$/i.test(f.type) || f.type === "";

function randomName(): string {
  const rnd =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${Date.now()}_${rnd}`;
}

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      // Honour EXIF orientation so photos are not sideways once EXIF is gone.
      return await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
    } catch {
      /* fall through to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Resizes so the long edge is at most `maxDim` and re-encodes (WebP, else JPEG). */
export async function compressImage(file: Blob, maxDim: number, quality = 0.8): Promise<Blob> {
  const source = await decode(file);
  const w = "naturalWidth" in source ? source.naturalWidth : source.width;
  const h = "naturalHeight" in source ? source.naturalHeight : source.height;
  if (!w || !h) throw new UploadError("This image could not be read.", "type");
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new UploadError("This device cannot process images.", "failed");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source as CanvasImageSource, 0, 0, canvas.width, canvas.height);
  if ("close" in source && typeof source.close === "function") source.close();

  const webp = await canvasToBlob(canvas, "image/webp", quality);
  if (webp && webp.type === "image/webp") return webp;
  const jpeg = await canvasToBlob(canvas, "image/jpeg", quality);
  if (!jpeg) throw new UploadError("This image could not be processed.", "failed");
  return jpeg;
}

function extFor(type: string): string {
  if (type === "image/webp") return "webp";
  if (type === "image/jpeg") return "jpg";
  if (type === "image/gif") return "gif";
  if (type === "application/pdf") return "pdf";
  if (type === "video/mp4") return "mp4";
  if (type === "video/webm") return "webm";
  if (type === "video/quicktime") return "mov";
  return "bin";
}

function friendlyStorageError(message: string): UploadError {
  if (/quota|row-level security|policy/i.test(message)) {
    return new UploadError(
      "You have reached your storage limit. Delete some old photos or posts and try again.",
      "quota",
    );
  }
  if (/exceeded the maximum|too large|payload/i.test(message)) {
    return new UploadError("This file is too large.", "too_large");
  }
  if (/mime|type/i.test(message)) return new UploadError("This file type is not allowed.", "type");
  return new UploadError("Upload failed. Please check your connection and try again.", "failed");
}

async function put(path: string, body: Blob, contentType: string): Promise<string> {
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, body, {
    contentType,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw friendlyStorageError(error.message);
  return supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user?.id;
  if (!uid) throw new UploadError("Please sign in to upload.", "not_signed_in");
  return uid;
}

/** Validates, compresses and uploads one file into the signed-in user's own folder. */
export async function uploadMedia(file: File | Blob, kind: MediaKind): Promise<UploadedMedia> {
  const preset = PRESETS[kind];
  const uid = await currentUserId();
  const base = `${uid}/${preset.folder}/${randomName()}`;

  if (isImage(file) && file.type !== "image/gif") {
    if (file.size > MAX_IMAGE_INPUT_BYTES) throw new UploadError("Photos must be under 25 MB.", "too_large");
    let main: Blob;
    try {
      main = await compressImage(file, preset.maxDim, preset.quality);
    } catch (e) {
      if (e instanceof UploadError) throw e;
      // e.g. HEIC in a browser that cannot decode it
      throw new UploadError("This photo format is not supported. Please choose a JPG or PNG.", "type");
    }
    const path = `${base}.${extFor(main.type)}`;
    const url = await put(path, main, main.type);
    let thumbUrl: string | null = null;
    if (preset.thumb) {
      try {
        const thumb = await compressImage(main, preset.thumb, 0.72);
        thumbUrl = await put(`${base}_thumb.${extFor(thumb.type)}`, thumb, thumb.type);
      } catch {
        thumbUrl = null; // the full image is enough
      }
    }
    return { path, url, thumbUrl, contentType: main.type };
  }

  if (file.type === "image/gif") {
    if (file.size > 5 * 1024 * 1024) throw new UploadError("GIFs must be under 5 MB.", "too_large");
    const path = `${base}.gif`;
    return { path, url: await put(path, file, file.type), thumbUrl: null, contentType: file.type };
  }

  if (preset.extraTypes?.includes(file.type)) {
    const limit = file.type.startsWith("video/") ? MAX_VIDEO_BYTES : MAX_PDF_BYTES;
    if (file.size > limit) {
      throw new UploadError(
        file.type.startsWith("video/") ? "Videos must be under 20 MB." : "PDFs must be under 8 MB.",
        "too_large",
      );
    }
    const path = `${base}.${extFor(file.type)}`;
    return { path, url: await put(path, file, file.type), thumbUrl: null, contentType: file.type };
  }

  throw new UploadError("This file type is not allowed.", "type");
}

/** URL of the list thumbnail for an image uploaded by uploadMedia(); the original URL otherwise. */
export function thumbnailUrl(url: string | null | undefined): string {
  if (!url) return "";
  if (!url.includes(`/${MEDIA_BUCKET}/`) || /_thumb\.(webp|jpg)$/.test(url)) return url;
  const m = url.match(/^(.*\/\d{13}_[0-9a-z-]{8})\.(webp|jpg)$/i);
  return m ? `${m[1]}_thumb.${m[2]}` : url;
}

/** <img onError> helper: falls back to the full image when a thumbnail does not exist. */
export function fallbackToOriginal(original: string) {
  return (e: { currentTarget: HTMLImageElement }) => {
    const img = e.currentTarget;
    if (img.dataset.fallback !== "1" && original) {
      img.dataset.fallback = "1";
      img.removeAttribute("srcset");
      img.src = original;
    }
  };
}

/** Data URLs must never be saved to the database (they bloat the free 500 MB database). */
export function isDataUrl(value: unknown): boolean {
  return typeof value === "string" && /^data:/i.test(value.trim());
}
