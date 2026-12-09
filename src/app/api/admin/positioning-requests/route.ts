import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { canAccessTab, canEditTab } from "../../../../lib/adminTabAccess";

const TAB = "Paid Positioning Requests";

type AdminRow = {
  id: string;
  role?: string | null;
  is_disabled?: boolean | null;
  allowed_tabs?: string[] | null;
  allowed_tab_modes?: Record<string, "none" | "read" | "edit"> | null;
};

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase environment variables.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function loadAdmin(adminId: string) {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("admins")
    .select("id, role, is_disabled, allowed_tabs, allowed_tab_modes")
    .eq("id", adminId)
    .maybeSingle();
  if (error || !data || data.is_disabled) return null;
  return data as AdminRow;
}

function sessionFrom(admin: AdminRow) {
  return {
    role: admin.role,
    allowed_tabs: admin.allowed_tabs,
    allowed_tab_modes: admin.allowed_tab_modes,
  };
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const adminId = String(url.searchParams.get("adminId") || "").trim();
    const admin = await loadAdmin(adminId);
    if (!admin || !canAccessTab(sessionFrom(admin), TAB)) {
      return NextResponse.json({ success: false, error: "No permission for Paid Positioning Requests." }, { status: 403 });
    }
    const kind = url.searchParams.get("kind");
    const supabase = getSupabase();
    let query = supabase
      .from("positioning_requests")
      .select("id, business_id, kind, category_name, surface, position, message, contact_phone, status, admin_note, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (kind === "ranking" || kind === "banner") query = query.eq("kind", kind);
    const { data, error } = await query;
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    const rows = data ?? [];
    const ids = [...new Set(rows.map((row) => row.business_id).filter(Boolean))];
    const businesses = ids.length
      ? await supabase.from("Business").select("id, displayName, businessName, city, publicPhone, mobile, category").in("id", ids)
      : { data: [] };
    const byId = new Map(
      ((businesses.data ?? []) as Array<Record<string, string | null>>).map((business) => [business.id, business]),
    );
    return NextResponse.json({
      success: true,
      requests: rows.map((row) => {
        const business = byId.get(row.business_id);
        return {
          id: row.id,
          businessId: row.business_id,
          businessName: business?.displayName || business?.businessName || "Business",
          businessCategory: business?.category || "",
          city: business?.city || "",
          phone: row.contact_phone || business?.publicPhone || business?.mobile || "",
          kind: row.kind,
          categoryName: row.category_name,
          surface: row.surface,
          position: row.position,
          message: row.message,
          status: row.status,
          adminNote: row.admin_note || "",
          createdAt: row.created_at,
        };
      }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load enquiries.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      adminId?: string;
      id?: string;
      status?: string;
      adminNote?: string;
    };
    const admin = await loadAdmin(String(body.adminId || "").trim());
    if (!admin || !canEditTab(sessionFrom(admin), TAB)) {
      return NextResponse.json({ success: false, error: "No permission to update this enquiry." }, { status: 403 });
    }
    if (body.status !== "new" && body.status !== "contacted" && body.status !== "closed") {
      return NextResponse.json({ success: false, error: "Choose a valid status." }, { status: 400 });
    }
    const { error } = await getSupabase()
      .from("positioning_requests")
      .update({
        status: body.status,
        admin_note: String(body.adminNote || "").trim().slice(0, 500) || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", String(body.id || ""));
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update the enquiry.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
