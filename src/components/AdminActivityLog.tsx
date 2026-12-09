"use client";

import { useEffect, useState } from "react";
import { fetchAdminAuditLogs, type AdminAuditEntry } from "../lib/adminAudit";

const RESOURCE_LABEL: Record<string, string> = {
  category_rankings: "Rankings",
  admin_tab_access: "Tab access",
  merchant_listing: "Listing",
  site_settings: "Settings",
  site_mode: "Website mode",
  business_promotion: "Promotion",
  lead: "Lead",
  ecosystem_health: "Ecosystem",
  broadcast_email: "Email",
};

function when(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function clip(value: unknown) {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  if (!text || text === "null" || text === "undefined") return "empty";
  return text.length > 80 ? `${text.slice(0, 79)}…` : text;
}

function changeLines(entry: AdminAuditEntry) {
  const before = entry.metadata?.before;
  const after = entry.metadata?.after;
  if (!before || !after || typeof before !== "object" || typeof after !== "object") return [];
  if (Array.isArray(before) || Array.isArray(after)) return [];
  const lines: string[] = [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of keys) {
    const from = (before as Record<string, unknown>)[key];
    const to = (after as Record<string, unknown>)[key];
    if (JSON.stringify(from) === JSON.stringify(to)) continue;
    lines.push(`${key}: ${clip(from)} → ${clip(to)}`);
    if (lines.length >= 6) break;
  }
  return lines;
}

export default function AdminActivityLog() {
  const [rows, setRows] = useState<AdminAuditEntry[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetchAdminAuditLogs(30)
      .then((next) => {
        if (!cancelled) setRows(next);
      })
      .catch(() => {
        if (!cancelled) setError("The activity log could not be loaded.");
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="admin-card p-4">
      <h2 className="admin-card-title">Activity log</h2>
      <p className="admin-card-description">
        Who changed rankings, tab access, a listing decision, or website settings, with the time and the before and after.
      </p>
      {!ready ? <p className="admin-card-description mt-3">Loading activity…</p> : null}
      {error ? <div className="admin-callout admin-callout-error mt-3">{error}</div> : null}
      {ready && !error && rows.length === 0 ? (
        <p className="admin-card-description mt-3">
          No admin actions recorded yet. The next ranking, tab grant, listing decision, or settings change will show here.
        </p>
      ) : null}
      <div className="mt-3 space-y-2">
        {rows.map((row) => {
          const lines = changeLines(row);
          const open = openId === row.id;
          return (
            <button
              key={row.id}
              type="button"
              className="admin-activity-row"
              onClick={() => setOpenId(open ? null : row.id)}
            >
              <span className="admin-activity-meta">
                <span>{RESOURCE_LABEL[row.resource_type] || row.resource_type}</span>
                <span>{when(row.created_at)}</span>
              </span>
              <span className="admin-activity-summary">{row.summary}</span>
              <span className="admin-activity-who">
                {row.admin_email} · {row.admin_role.replaceAll("_", " ")}
              </span>
              {open && lines.length > 0 ? (
                <span className="admin-activity-diff">
                  {lines.map((line) => (
                    <span key={line}>{line}</span>
                  ))}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </section>
  );
}
