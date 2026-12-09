import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { readAdminSession } from "../../../../lib/adminSessionToken";
import {
  ECOSYSTEM,
  checksRemaining,
  ecosystemDetail,
  ecosystemLanded,
  ecosystemMeter,
  ecosystemState,
  istDayStartIso,
} from "../../../../lib/ecosystemHealth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const TIMEOUT_MS = 8000;

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function probe(url: string): Promise<{ status: number; ms: number; finalUrl: string }> {
  const started = Date.now();
  const response = await fetch(url, {
    method: "GET",
    redirect: "follow",
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "user-agent": "FinderB-Admin-Health/1" },
  });
  await response.body?.cancel().catch(() => undefined);
  return { status: response.status, ms: Date.now() - started, finalUrl: response.url || url };
}

async function checksUsedToday(
  supabase: NonNullable<ReturnType<typeof database>>,
  adminId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from("admin_audit_logs")
    .select("id", { count: "exact", head: true })
    .eq("admin_id", adminId)
    .eq("resource_type", "ecosystem_health")
    .gte("created_at", istDayStartIso());
  if (error) throw new Error(error.message);
  return count || 0;
}

export async function GET(request: Request) {
  let session: ReturnType<typeof readAdminSession> = null;
  try {
    session = readAdminSession(request.headers.get("x-admin-session") || "");
  } catch {
    session = null;
  }
  if (!session) {
    return NextResponse.json({ error: "Sign in again to check the ecosystem." }, { status: 401 });
  }

  const manual = new URL(request.url).searchParams.get("manual") === "1";
  const supabase = database();
  let used = 0;
  let counted = false;
  let admin: { id: string; email?: string | null; role?: string | null } | null = null;

  if (supabase) {
    const { data, error } = await supabase
      .from("admins")
      .select("id, email, role, is_disabled")
      .eq("id", session.adminId)
      .maybeSingle();
    if (error || !data || data.is_disabled) {
      return NextResponse.json({ error: "Sign in again to check the ecosystem." }, { status: 401 });
    }
    admin = data;
    try {
      used = await checksUsedToday(supabase, session.adminId);
      counted = true;
    } catch (error) {
      console.warn("[ecosystem-health] could not count today's checks", error);
    }
  }

  if (manual && !supabase) {
    return NextResponse.json(
      { error: "Could not record the check, so it was not run.", checksLeft: 0 },
      { status: 503 },
    );
  }
  if (manual && !counted) {
    return NextResponse.json(
      { error: "Could not record the check, so it was not run.", checksLeft: 0 },
      { status: 503 },
    );
  }
  if (manual && checksRemaining(used) === 0) {
    return NextResponse.json(
      { error: "Both checks for today are used.", checksLeft: 0, checksLimit: 2 },
      { status: 429 },
    );
  }

  const products = await Promise.all(
    ECOSYSTEM.map(async (product) => {
      try {
        const result = await probe(product.url);
        const state = ecosystemState(result.status, result.ms);
        const landed = ecosystemLanded(product.url, result.finalUrl);
        return {
          id: product.id,
          name: product.name,
          url: product.url,
          place: product.place,
          state,
          ms: result.ms,
          status: result.status,
          landed,
          meter: ecosystemMeter(state, result.ms),
          detail: ecosystemDetail(state, result.status),
        };
      } catch {
        return {
          id: product.id,
          name: product.name,
          url: product.url,
          place: product.place,
          state: "down" as const,
          ms: null,
          status: null,
          landed: null,
          meter: ecosystemMeter("down", null),
          detail: "No answer",
        };
      }
    }),
  );

  let checksLeft = counted ? checksRemaining(used) : null;
  if (manual && supabase && admin && counted) {
    const up = products.filter((product) => product.state === "up").length;
    const slow = products.filter((product) => product.state === "slow").length;
    const down = products.filter((product) => product.state === "down").length;
    const { error } = await supabase.from("admin_audit_logs").insert({
      admin_id: admin.id,
      admin_email: admin.email || "unknown",
      admin_role: admin.role || "admin",
      action: "update",
      resource_type: "ecosystem_health",
      resource_id: null,
      summary: "Checked the FinderB ecosystem",
      metadata: { before: null, after: { up, slow, down } },
    });
    if (error) console.warn("[ecosystem-health] audit failed", error.message);
    else checksLeft = checksRemaining(used + 1);
  }

  return NextResponse.json({
    checkedAt: new Date().toISOString(),
    checksLeft,
    checksLimit: 2,
    products,
  });
}
