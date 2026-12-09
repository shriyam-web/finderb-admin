import { createClient } from "@supabase/supabase-js";

export type LockAccount =
  | { status: "invalid" }
  | { status: "unavailable" }
  | { status: "missing" }
  | { status: "disabled"; id: string; sessionEpoch: number }
  | { status: "ready"; id: string; sessionEpoch: number };

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  });
}

export function lockEmail(value: string) {
  const raw = String(value || "").trim();
  try {
    return decodeURIComponent(raw).trim().toLowerCase();
  } catch {
    return raw.toLowerCase();
  }
}

export async function findLockAccount(email: string): Promise<LockAccount> {
  if (!email.includes("@") || /\s/.test(email) || email.length > 180) {
    return { status: "invalid" };
  }
  const supabase = database();
  if (!supabase) return { status: "unavailable" };
  const { data, error } = await supabase
    .from("admins")
    .select("id, is_disabled, session_epoch")
    .ilike("email", email.replace(/[%_\\]/g, "\\$&"))
    .maybeSingle();
  if (error || !data?.id) {
    return error ? { status: "unavailable" } : { status: "missing" };
  }
  const account = {
    id: String(data.id),
    sessionEpoch: Number(data.session_epoch || 0),
  };
  if (data.is_disabled) return { status: "disabled", ...account };
  return { status: "ready", ...account };
}
