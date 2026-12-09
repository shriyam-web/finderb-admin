import type { SupabaseClient } from "@supabase/supabase-js";

/** Rows that point at a business and are not set to remove themselves. */
const CHILD_TABLES = [
  "job_applications",
  "jobs",
  "job_reports",
  "leads",
  "ownership_requests",
  "business_change_requests",
  "review_moderation",
  "review_reports",
  "merchant_notifications",
  "tourist_place_merchants",
  "business_team_members",
  "business_user_links",
  "profile_views",
  "user_push_tokens",
  "promotion_audit",
  "promotion_orders",
  "promotion_custom_requests",
  "business_verifications",
  "merchant_payments",
  "support_login_tokens",
] as const;

function ignorable(message: string) {
  return /does not exist|schema cache|could not find the table|column .* does not exist|invalid input syntax/i.test(
    message,
  );
}

async function dropChildRows(supabase: SupabaseClient, table: string, id: string) {
  const { error } = await supabase.from(table).delete().eq("business_id", id);
  if (error && !ignorable(error.message)) return error.message;
  return null;
}

export type MerchantDeleteProgress = {
  done: number;
  total: number;
  label: string;
};

const STEP_LABELS: Record<string, string> = {
  job_applications: "Removing job applications",
  jobs: "Removing jobs",
  job_reports: "Removing job reports",
  leads: "Removing leads",
  ownership_requests: "Removing ownership requests",
  business_change_requests: "Removing change requests",
  review_moderation: "Removing review decisions",
  review_reports: "Removing review reports",
  merchant_notifications: "Removing notifications",
  tourist_place_merchants: "Removing place links",
  business_team_members: "Removing team members",
  business_user_links: "Removing account links",
  profile_views: "Removing profile views",
  user_push_tokens: "Removing push tokens",
  promotion_audit: "Removing promotion history",
  promotion_orders: "Removing promotion orders",
  promotion_custom_requests: "Removing promotion requests",
  business_verifications: "Removing verification records",
  merchant_payments: "Removing payment records",
  support_login_tokens: "Removing support logins",
};

/** Deletes the listing after the rows that reference it, so the database can accept the delete. */
export async function deleteMerchantProfile(
  supabase: SupabaseClient,
  id: string,
  onProgress?: (progress: MerchantDeleteProgress) => void,
): Promise<{ error: string | null }> {
  const steps: { label: string; run: () => Promise<string | null> }[] = [];

  for (const slot of [1, 2, 3, 4, 5]) {
    const column = `position_${slot}_business_id`;
    steps.push({
      label: `Clearing category slot ${slot} of 5`,
      run: async () => {
        const { error } = await supabase.from("categories").update({ [column]: null }).eq(column, id);
        if (error && !ignorable(error.message)) return error.message;
        return null;
      },
    });
  }

  for (const table of CHILD_TABLES) {
    steps.push({
      label: STEP_LABELS[table] || `Removing ${table.replace(/_/g, " ")}`,
      run: () => dropChildRows(supabase, table, id),
    });
  }

  steps.push({
    label: "Removing the listing",
    run: async () => {
      const { error } = await supabase.from("Business").delete().eq("id", id);
      return error?.message ?? null;
    },
  });

  const total = steps.length;
  onProgress?.({ done: 0, total, label: "Starting delete" });

  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index];
    onProgress?.({ done: index, total, label: step.label });
    const error = await step.run();
    if (error) return { error };
    onProgress?.({ done: index + 1, total, label: step.label });
  }

  return { error: null };
}
