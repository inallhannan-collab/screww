/**
 * Private identity / verification documents (Phase 4).
 *
 * Stored in the PRIVATE `kyc-docs` bucket under `<user id>/<kind>/...`. The database
 * stores the object PATH, never a public URL. Viewing uses a short-lived signed URL
 * (owner or admin only, enforced by storage RLS).
 */
import { supabase } from "@/integrations/supabase/client";

export const KYC_BUCKET = "kyc-docs";
const SIGNED_URL_SECONDS = 300;

export type KycDocKind = "govt-id" | "business-registration" | "supplier-verification";

export async function uploadKycDocument(file: File, kind: KycDocKind): Promise<string> {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("Please sign in to upload documents.");
  const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${uid}/${kind}/${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const { error } = await supabase.storage.from(KYC_BUCKET).upload(path, file, { upsert: false, contentType: file.type });
  if (error) throw new Error(error.message || "Could not upload the document.");
  return path;
}

/**
 * Returns a viewable URL for a stored document reference. Legacy rows may still
 * hold a full URL (until scripts/storage/move-kyc-files.mjs has run); those are returned as-is.
 */
export async function getKycDocumentUrl(pathOrUrl: string | null | undefined): Promise<string | null> {
  if (!pathOrUrl) return null;
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const { data, error } = await supabase.storage.from(KYC_BUCKET).createSignedUrl(pathOrUrl, SIGNED_URL_SECONDS);
  if (error) return null;
  return data.signedUrl;
}
