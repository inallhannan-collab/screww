import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

type Post = { id: string; [key: string]: Json | undefined };

async function updateContractorPosts(
  userId: string,
  change: { kind: "publish"; post: Post; contractorId?: string } | { kind: "delete"; postId: string; contractorId: string },
) {
  const failureMessage = change.kind === "publish"
    ? "Could not confirm your post was published. Check the feed before trying again."
    : "Could not confirm your post was deleted. Check your posts before trying again.";
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: profile, error: readError } = await supabase
      .from("contractor_profiles")
      .select("id, reference_contacts, updated_at")
      .eq("user_id", userId)
      .maybeSingle();

    if (readError) {
      console.error("Could not load contractor posts:", readError);
      throw new Error("Could not load your posts. Check your connection and try again.");
    }
    if (!profile) {
      throw new Error("Your contractor profile could not be found. Please sign in again and try again.");
    }
    if (change.contractorId && profile.id !== change.contractorId && userId !== change.contractorId) {
      throw new Error("You can only change posts on your own profile.");
    }

    const refs = profile.reference_contacts;
    if (refs !== null && (typeof refs !== "object" || (Array.isArray(refs) && refs.length > 0))) {
      throw new Error("Your profile data could not be loaded safely. Please contact support.");
    }
    const currentRefs = refs && !Array.isArray(refs) ? refs : {};
    const existingPosts = currentRefs.social_posts;
    if (existingPosts !== undefined && !Array.isArray(existingPosts)) {
      throw new Error("Your existing posts could not be loaded safely. Please contact support.");
    }
    const hasPostId = (item: Json | undefined, id: string) =>
      item && typeof item === "object" && !Array.isArray(item) && item.id === id;
    const updatedPosts = change.kind === "publish"
      ? [{ ...change.post, contractorId: profile.id }, ...(existingPosts ?? [])]
      : (existingPosts ?? []).filter((item) => !hasPostId(item, change.postId));
    const nextUpdatedAt = new Date(Math.max(Date.now(), Date.parse(profile.updated_at) + 1)).toISOString();

    const { data: saved, error: saveError } = await supabase
      .from("contractor_profiles")
      .update({ reference_contacts: { ...currentRefs, social_posts: updatedPosts }, updated_at: nextUpdatedAt })
      .eq("id", profile.id)
      .eq("user_id", userId)
      .eq("updated_at", profile.updated_at)
      .select("id, reference_contacts")
      .maybeSingle();

    if (saveError) {
      console.error("Could not save contractor post:", saveError);
      throw new Error(failureMessage);
    }
    if (!saved) continue;
    const savedRefs = saved.reference_contacts;
    const savedPosts = savedRefs && typeof savedRefs === "object" && !Array.isArray(savedRefs)
      ? savedRefs.social_posts
      : null;
    if (!Array.isArray(savedPosts) || (change.kind === "publish"
      ? !savedPosts.some((item) => hasPostId(item, change.post.id))
      : savedPosts.some((item) => hasPostId(item, change.postId)))) {
      throw new Error(failureMessage);
    }

    return { contractorId: profile.id, posts: savedPosts };
  }
  throw new Error(failureMessage);
}

export function publishContractorPost(userId: string, post: Post, contractorId?: string) {
  return updateContractorPosts(userId, { kind: "publish", post, contractorId });
}

export function deleteContractorPost(userId: string, contractorId: string, postId: string) {
  return updateContractorPosts(userId, { kind: "delete", contractorId, postId });
}
