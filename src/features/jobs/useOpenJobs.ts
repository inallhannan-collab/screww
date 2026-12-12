import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { JOB_POST_COLUMNS, attachJobContacts } from "@/lib/privateData";

/**
 * Open job posts for the job board (latest 60). homeowner_phone is attached only
 * for jobs the viewer may see it for (owner, admin, interested contractor).
 * Extracted from src/pages/JobBoard.tsx (same query key and behaviour).
 */
export function useOpenJobs(enabled: boolean) {
  return useQuery({
    queryKey: ["all-job-posts"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("job_posts")
        .select(JOB_POST_COLUMNS)
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(60);
      if (error) throw error;
      return attachJobContacts(data || []);
    },
  });
}
