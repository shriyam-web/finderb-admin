import { createClient } from "../../utils/supabase/client";

export type AdminAuditActor = {
  id?: string | null;
  email?: string | null;
  role?: string | null;
};

export type AdminAuditEntry = {
  id: string;
  admin_email: string;
  admin_role: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  summary: string;
  metadata: { before?: unknown; after?: unknown } | null;
  created_at: string;
};

const SENSITIVE = /password|pin|otp|secret|token|aadhar|pan|bank|upi/i;

function scrub(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(scrub);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SENSITIVE.test(key) ? "[redacted]" : scrub(nested);
    }
    return out;
  }
  return value;
}

/** Best-effort. A failed log must not block the save that just succeeded. */
export async function logAdminAudit(input: {
  actor: AdminAuditActor | null | undefined;
  action: "create" | "update" | "delete";
  resourceType: string;
  resourceId?: string | null;
  summary: string;
  before?: unknown;
  after?: unknown;
}): Promise<void> {
  if (!input.actor?.id) return;
  try {
    const supabase = createClient();
    const { error } = await supabase.from("admin_audit_logs").insert({
      admin_id: input.actor.id,
      admin_email: input.actor.email || "unknown",
      admin_role: input.actor.role || "admin",
      action: input.action,
      resource_type: input.resourceType,
      resource_id: input.resourceId || null,
      summary: input.summary.slice(0, 500),
      metadata: {
        before: scrub(input.before ?? null),
        after: scrub(input.after ?? null),
      },
    });
    if (error) console.warn("admin audit log failed:", error.message);
  } catch (error) {
    console.warn("admin audit log failed:", error);
  }
}

export async function fetchAdminAuditLogs(limit = 40): Promise<AdminAuditEntry[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("admin_audit_logs")
    .select("id, admin_email, admin_role, action, resource_type, resource_id, summary, metadata, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data || []) as AdminAuditEntry[];
}
