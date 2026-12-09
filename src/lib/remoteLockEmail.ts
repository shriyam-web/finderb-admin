import type { SupabaseClient } from "@supabase/supabase-js";

const LOGO_URL = "https://admin.finderb.com/fb-mark.png";
const OPEN_WINDOW_MS = 30 * 60 * 1000;

export type RemoteLockOutcome = "Locked" | "Signed out";

export type RemoteLockPanel = {
  id: string;
  where: string;
  address: string;
  opened: string;
  lastActive: string;
};

type LogRow = {
  id?: string;
  login_time?: string | null;
  last_seen_at?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  logout_at?: string | null;
};

function esc(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function formatLockTime(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return "Time not recorded";
  const clock = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
  return `${clock} IST`;
}

export function describeClient(userAgent: string | null | undefined) {
  const agent = String(userAgent || "");
  if (!agent) return "Unknown browser";
  let browser = "Browser";
  if (/Edg\//.test(agent)) browser = "Edge";
  else if (/OPR\//.test(agent) || /Opera/.test(agent)) browser = "Opera";
  else if (/Chrome\//.test(agent)) browser = "Chrome";
  else if (/Firefox\//.test(agent)) browser = "Firefox";
  else if (/Safari\//.test(agent)) browser = "Safari";
  let device = "device";
  if (/Windows/.test(agent)) device = "Windows";
  else if (/Android/.test(agent)) device = "Android";
  else if (/iPhone/.test(agent)) device = "iPhone";
  else if (/iPad/.test(agent)) device = "iPad";
  else if (/Mac OS/.test(agent)) device = "Mac";
  else if (/Linux/.test(agent)) device = "Linux";
  return `${browser} on ${device}`;
}

function seenAt(row: LogRow) {
  const stamp = Date.parse(String(row.last_seen_at || row.login_time || ""));
  return Number.isFinite(stamp) ? stamp : 0;
}

export async function openPanelsForLock(
  supabase: SupabaseClient,
  adminId: string,
  now = Date.now(),
): Promise<RemoteLockPanel[]> {
  const rich = await supabase
    .from("admin_login_logs")
    .select("id, login_time, last_seen_at, ip_address, user_agent, logout_at")
    .eq("admin_id", adminId)
    .is("logout_at", null)
    .order("login_time", { ascending: false })
    .limit(30);
  let rows: LogRow[] = [];
  if (rich.error && /logout_at|last_seen_at|ip_address|user_agent/i.test(rich.error.message || "")) {
    const basic = await supabase
      .from("admin_login_logs")
      .select("id, login_time")
      .eq("admin_id", adminId)
      .order("login_time", { ascending: false })
      .limit(30);
    rows = (basic.data || []) as LogRow[];
  } else if (!rich.error) {
    rows = (rich.data || []) as LogRow[];
  }
  return rows
    .filter((row) => row.id && !row.logout_at && now - seenAt(row) <= OPEN_WINDOW_MS && seenAt(row) > 0)
    .sort((left, right) => seenAt(right) - seenAt(left))
    .map((row) => ({
      id: String(row.id),
      where: describeClient(row.user_agent),
      address: String(row.ip_address || "").trim() || "Address not recorded",
      opened: formatLockTime(String(row.login_time || "")),
      lastActive: formatLockTime(String(row.last_seen_at || row.login_time || "")),
    }));
}

async function adminDisplayName(supabase: SupabaseClient, adminId: string, email: string) {
  const named = await supabase.from("admins").select("display_name").eq("id", adminId).maybeSingle();
  const display = !named.error ? String(named.data?.display_name || "").trim() : "";
  if (display) return display;
  return email.split("@")[0] || "there";
}

export function buildRemoteLockNotice(input: {
  name: string;
  email: string;
  outcome: RemoteLockOutcome;
  at: string;
  panels: RemoteLockPanel[];
  requestedFrom: string;
}) {
  const name = input.name.trim() || "there";
  const email = input.email.trim().toLowerCase();
  const when = formatLockTime(input.at);
  const outcome = input.outcome;
  const verb = outcome === "Locked" ? "have been locked" : "have been signed out";
  const subject =
    outcome === "Locked"
      ? "Your FinderB admin panels are locked"
      : "Your FinderB admin panels were signed out";
  const emptyNote =
    outcome === "Locked"
      ? "No panel was open when this link was used. Any panel still signed in on this account locks the next time it checks in."
      : "No panel was open when this link was used. Every saved login for this account was signed out.";
  const rows = input.panels.length
    ? input.panels
    : [
        {
          id: "none",
          where: "—",
          address: "—",
          opened: "—",
          lastActive: "—",
        },
      ];
  const textRows = rows
    .map((panel, index) => {
      const label = panel.id === "none" ? "No open panel" : `Panel ${index + 1}`;
      return `${label} | ${panel.where} | ${panel.address} | Opened ${panel.opened} | Last active ${panel.lastActive} | ${outcome}`;
    })
    .join("\n");
  const text = [
    "FinderB Admin",
    "",
    `Thank you, ${name}, for using FinderB Admin Security Wizard.`,
    "",
    `As per your request, your FinderB admin account associated with ${email}'s open panels ${verb}.`,
    "",
    "Here are the details of the action:",
    `Action time: ${when}`,
    "Method: Remote lock link",
    `Requested from: ${input.requestedFrom}`,
    "",
    "Panel | Where | Address | Opened | Last active | Action",
    textRows,
    "",
    input.panels.length ? "" : emptyNote,
    "",
    "Thanks & Regards",
    "FinderB Admin Team",
  ]
    .filter((line, index, all) => line !== "" || all[index - 1] !== "")
    .join("\n");

  const badge =
    outcome === "Locked"
      ? "background:#e7f3fc;color:#1d4e89;"
      : "background:#fef2f2;color:#9f1239;";
  const htmlRows = rows
    .map((panel, index) => {
      const label = panel.id === "none" ? "No open panel" : `Panel ${index + 1}`;
      const stripe = index % 2 === 0 ? "#ffffff" : "#f8fbfe";
      return `<tr style="background:${stripe};">
        <td style="padding:10px 12px;border-bottom:1px solid #e6eef6;color:#1c1917;font-weight:650;">${esc(label)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e6eef6;color:#44403c;">${esc(panel.where)}${panel.address === "—" ? "" : `<br/><span style="color:#78716c;">${esc(panel.address)}</span>`}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e6eef6;color:#44403c;">${esc(panel.opened)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e6eef6;color:#44403c;">${esc(panel.lastActive)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e6eef6;"><span style="display:inline-block;padding:3px 10px;border-radius:999px;font-weight:650;${badge}">${esc(outcome)}</span></td>
      </tr>`;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background:#f4f9fd;">
  <div style="display:none;max-height:0;overflow:hidden;">${esc(`Thank you, ${name}. Your open FinderB admin panels ${verb}.`)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f9fd;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="640" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;background:#ffffff;border:1px solid #d5e6f5;border-radius:16px;">
          <tr>
            <td style="padding:26px 28px 6px;font-family:Segoe UI,Helvetica,Arial,sans-serif;">
              <img src="${LOGO_URL}" width="46" height="46" alt="FinderB" style="display:inline-block;vertical-align:middle;border:0;border-radius:10px;" />
              <span style="display:inline-block;vertical-align:middle;padding-left:12px;color:#1e3a5f;font-size:20px;font-weight:700;letter-spacing:0.01em;">FinderB Admin</span>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 0;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#1c1917;font-size:15px;line-height:1.6;">
              <p style="margin:14px 0 0;">Thank you, <strong>${esc(name)}</strong>, for using FinderB Admin Security Wizard.</p>
              <p style="margin:12px 0 0;">As per your request, your FinderB admin account associated with <strong>${esc(email)}</strong>'s open panels ${verb}.</p>
              <p style="margin:16px 0 8px;">Here are the details of the action:</p>
              <p style="margin:0 0 14px;color:#57534e;font-size:13px;">Action time: ${esc(when)}<br/>Method: Remote lock link<br/>Requested from: ${esc(input.requestedFrom)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:0 20px 8px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #d5e6f5;border-radius:12px;border-collapse:separate;border-spacing:0;overflow:hidden;font-family:Segoe UI,Helvetica,Arial,sans-serif;font-size:13px;">
                <tr style="background:#e7f3fc;color:#1e3a5f;">
                  <th align="left" style="padding:10px 12px;font-weight:700;">Panel</th>
                  <th align="left" style="padding:10px 12px;font-weight:700;">Where</th>
                  <th align="left" style="padding:10px 12px;font-weight:700;">Opened</th>
                  <th align="left" style="padding:10px 12px;font-weight:700;">Last active</th>
                  <th align="left" style="padding:10px 12px;font-weight:700;">Action</th>
                </tr>
                ${htmlRows}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 26px;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#57534e;font-size:14px;line-height:1.6;">
              ${input.panels.length ? "" : `<p style="margin:8px 0 0;">${esc(emptyNote)}</p>`}
              <p style="margin:18px 0 0;color:#1c1917;">Thanks &amp; Regards<br/>FinderB Admin Team</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

export async function sendRemoteLockNotice(
  supabase: SupabaseClient,
  input: {
    adminId: string;
    email: string;
    outcome: RemoteLockOutcome;
    at: string;
    requestedFrom: string;
  },
) {
  try {
    const panels = await openPanelsForLock(supabase, input.adminId, Date.parse(input.at) || Date.now());
    if (input.outcome === "Signed out" && panels.length) {
      const closed = await supabase
        .from("admin_login_logs")
        .update({ logout_at: input.at, last_seen_at: input.at })
        .in("id", panels.map((panel) => panel.id))
        .is("logout_at", null);
      if (closed.error && !/logout_at|last_seen_at/i.test(closed.error.message || "")) {
        console.error("[remote-lock-email] could not close login rows", closed.error.message);
      }
    }
    const name = await adminDisplayName(supabase, input.adminId, input.email);
    const notice = buildRemoteLockNotice({
      name,
      email: input.email,
      outcome: input.outcome,
      at: input.at,
      panels,
      requestedFrom: input.requestedFrom,
    });
    const key = process.env.RESEND_API_KEY?.trim();
    const from = process.env.EMAIL_FROM?.trim() || "FinderB <support@finderb.com>";
    if (!key) {
      console.error("[remote-lock-email] RESEND_API_KEY is not set");
      return false;
    }
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.email],
        subject: notice.subject,
        text: notice.text,
        html: notice.html,
      }),
    });
    if (!response.ok) {
      console.error("[remote-lock-email] send failed", response.status);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[remote-lock-email] send failed", error instanceof Error ? error.message : "error");
    return false;
  }
}
