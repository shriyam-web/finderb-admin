import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isDeveloperRole } from "../../../../lib/adminTabAccess";
import { readAdminSession } from "../../../../lib/adminSessionToken";
import { sendRemoteLockNotice } from "../../../../lib/remoteLockEmail";

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function POST(request: Request) {
  const session = readAdminSession(request.headers.get("x-admin-session") || "");
  if (!session) {
    return NextResponse.json({ error: "Sign in again to continue." }, { status: 401 });
  }
  const supabase = database();
  if (!supabase) {
    return NextResponse.json({ error: "This action is not available right now." }, { status: 503 });
  }

  const actor = await supabase
    .from("admins")
    .select("id, email, role, is_disabled, session_epoch")
    .eq("id", session.adminId)
    .maybeSingle();
  if (actor.error || !actor.data || actor.data.is_disabled) {
    return NextResponse.json({ error: "Sign in again to continue.", logout: true }, { status: 401 });
  }
  if (Number(actor.data.session_epoch || 0) !== session.epoch) {
    return NextResponse.json({ error: "Sign in again to continue.", logout: true }, { status: 401 });
  }
  if (!isDeveloperRole(actor.data.role)) {
    return NextResponse.json({ error: "Only a developer can do this." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as {
    action?: string;
    adminId?: string;
  } | null;
  const action = body?.action === "lock" ? "lock" : body?.action === "end" ? "end" : "";
  const adminId = String(body?.adminId || "").trim();
  if (!action || !adminId) {
    return NextResponse.json({ error: "Choose an admin and an action." }, { status: 400 });
  }

  const target = await supabase
    .from("admins")
    .select("id, email, session_epoch")
    .eq("id", adminId)
    .maybeSingle();
  if (target.error || !target.data) {
    return NextResponse.json({ error: "That admin account was not found." }, { status: 404 });
  }

  const now = new Date().toISOString();
  const email = String(target.data.email || "");

  if (action === "end") {
    const bumped = await supabase
      .from("admins")
      .update({ session_epoch: Number(target.data.session_epoch || 0) + 1 })
      .eq("id", adminId);
    if (bumped.error) {
      return NextResponse.json({ error: "Could not end that session." }, { status: 500 });
    }
    await supabase
      .from("admin_login_logs")
      .update({ logout_at: now, last_seen_at: now })
      .eq("admin_id", adminId)
      .is("logout_at", null);
    await sendRemoteLockNotice(supabase, {
      adminId,
      email,
      outcome: "Signed out",
      at: now,
      requestedFrom: `FinderB Admin · ${actor.data.email || "developer"}`,
    }).catch(() => false);
    return NextResponse.json({ success: true, ended: true, self: adminId === session.adminId });
  }

  const pin = await supabase
    .from("admin_panel_pins")
    .select("admin_id")
    .eq("admin_id", adminId)
    .maybeSingle();
  if (pin.error || !pin.data) {
    return NextResponse.json(
      { error: "This admin has no panel PIN yet, so the panel cannot be locked from here." },
      { status: 400 },
    );
  }
  const saved = await supabase
    .from("admin_panel_pins")
    .update({ remote_lock_at: now, fail_count: 0, updated_at: now })
    .eq("admin_id", adminId);
  if (saved.error) {
    return NextResponse.json({ error: "Could not lock that panel." }, { status: 500 });
  }
  await sendRemoteLockNotice(supabase, {
    adminId,
    email,
    outcome: "Locked",
    at: now,
    requestedFrom: `FinderB Admin · ${actor.data.email || "developer"}`,
  }).catch(() => false);
  return NextResponse.json({ success: true, locked: true, self: adminId === session.adminId });
}
