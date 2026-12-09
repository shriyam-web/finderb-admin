import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verifyPassword } from "../../../../lib/merchantPassword";

const PIN_LENGTH = 4;
const MAX_FAILS = 6;
const attempts = new Map<string, number[]>();

function allow(key: string, limit: number) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const stamps = (attempts.get(key) || []).filter((time) => now - time < windowMs);
  if (stamps.length >= limit) {
    attempts.set(key, stamps);
    return false;
  }
  stamps.push(now);
  attempts.set(key, stamps);
  return true;
}

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function digits(value: unknown): string {
  return String(value || "").replace(/\D/g, "").slice(0, PIN_LENGTH);
}

function clientKey(request: Request, email: string) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  return `${forwarded}:${email}`;
}

export async function POST(request: Request) {
  const supabase = database();
  if (!supabase) {
    return NextResponse.json({ error: "The panel lock is not available right now." }, { status: 503 });
  }
  const body = (await request.json().catch(() => null)) as { email?: string; pin?: string } | null;
  const email = String(body?.email || "").trim().toLowerCase();
  const pin = digits(body?.pin);
  if (!email.includes("@") || pin.length !== PIN_LENGTH) {
    return NextResponse.json({ error: "Enter the 4-digit PIN." }, { status: 400 });
  }
  if (!allow(clientKey(request, email), 12)) {
    return NextResponse.json({ error: "Too many attempts. Wait a few minutes and try again." }, { status: 429 });
  }

  const { data: admin } = await supabase
    .from("admins")
    .select("id, is_disabled, session_epoch")
    .ilike("email", email.replace(/[%_\\]/g, "\\$&"))
    .maybeSingle();
  if (!admin || admin.is_disabled) {
    return NextResponse.json({ error: "That PIN is not right." }, { status: 401 });
  }

  const { data: pinRow } = await supabase
    .from("admin_panel_pins")
    .select("pin_hash, fail_count")
    .eq("admin_id", admin.id)
    .maybeSingle();
  if (!pinRow?.pin_hash) {
    return NextResponse.json(
      { error: "This account has no panel PIN, so it cannot be locked from a link." },
      { status: 400 },
    );
  }

  const checked = await verifyPassword(pin, String(pinRow.pin_hash));
  if (!checked.valid) {
    const fails = Number(pinRow.fail_count || 0) + 1;
    if (fails > 5) {
      await supabase
        .from("admins")
        .update({ session_epoch: Number(admin.session_epoch || 0) + 1 })
        .eq("id", admin.id);
      await supabase
        .from("admin_panel_pins")
        .update({ fail_count: 0, updated_at: new Date().toISOString() })
        .eq("admin_id", admin.id);
      return NextResponse.json({
        logout: true,
        error: "Too many wrong PINs. Every open session was signed out.",
      });
    }
    await supabase
      .from("admin_panel_pins")
      .update({ fail_count: fails, updated_at: new Date().toISOString() })
      .eq("admin_id", admin.id);
    return NextResponse.json({
      error: "That PIN is not right.",
      triesLeft: MAX_FAILS - fails,
    }, { status: 401 });
  }

  const stamp = new Date().toISOString();
  const saved = await supabase
    .from("admin_panel_pins")
    .update({ remote_lock_at: stamp, fail_count: 0, updated_at: stamp })
    .eq("admin_id", admin.id);
  if (saved.error) {
    await supabase
      .from("admins")
      .update({ session_epoch: Number(admin.session_epoch || 0) + 1 })
      .eq("id", admin.id);
    return NextResponse.json({ success: true, loggedOut: true });
  }
  return NextResponse.json({ success: true, locked: true });
}
