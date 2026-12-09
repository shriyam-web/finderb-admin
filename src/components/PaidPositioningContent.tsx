"use client";

import { useCallback, useEffect, useState } from "react";
import AdminContentLoader from "./AdminContentLoader";
import { useAdminToast } from "./AdminToast";

type Kind = "ranking" | "banner";
type Status = "new" | "contacted" | "closed";

type Row = {
  id: string;
  businessName: string;
  businessCategory: string;
  city: string;
  phone: string;
  kind: Kind;
  categoryName: string;
  surface: "home" | "results" | "both" | null;
  position: number | null;
  message: string;
  status: Status;
  adminNote: string;
  createdAt: string;
};

function when(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function place(row: Row) {
  if (row.kind !== "ranking") return "Category page carousel";
  const where = row.surface === "home" ? "Home screen" : row.surface === "both" ? "Home and search" : "Category and search";
  return row.position ? `${where} · position #${row.position}` : where;
}

export default function PaidPositioningContent({
  adminId,
  canManage,
}: {
  adminId: string;
  canManage: boolean;
}) {
  const { toast } = useAdminToast();
  const [kind, setKind] = useState<Kind>("ranking");
  const [rows, setRows] = useState<Row[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!adminId) {
      setReady(true);
      return;
    }
    try {
      const response = await fetch(
        `/api/admin/positioning-requests?adminId=${encodeURIComponent(adminId)}&kind=${kind}`,
        { cache: "no-store" },
      );
      const json = await response.json();
      if (!response.ok || json.error) {
        toast(json.error || "Could not load positioning enquiries.", "error");
        return;
      }
      const next = (json.requests || []) as Row[];
      setRows(next);
      setNotes(Object.fromEntries(next.map((row) => [row.id, row.adminNote || ""])));
    } catch {
      toast("Could not load positioning enquiries.", "error");
    } finally {
      setReady(true);
    }
  }, [adminId, kind, toast]);

  useEffect(() => {
    setReady(false);
    void load();
  }, [load]);

  async function save(row: Row, status: Status) {
    if (!canManage) return;
    setBusyId(row.id);
    try {
      const response = await fetch("/api/admin/positioning-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminId, id: row.id, status, adminNote: notes[row.id] || "" }),
      });
      const json = await response.json();
      if (!response.ok || json.error) {
        toast(json.error || "Could not update the enquiry.", "error");
        return;
      }
      toast(status === "contacted" ? "Marked as contacted." : status === "closed" ? "Enquiry closed." : "Moved back to new.");
      await load();
    } finally {
      setBusyId(null);
    }
  }

  if (!ready) return <AdminContentLoader label="Loading positioning enquiries" />;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Paid Positioning Requests</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
          Enquiries from businesses that want a sponsored ranking or a category banner. Nothing here goes live until an admin assigns it in Categories.
        </p>
      </div>
      <div className="flex gap-2">
        {([
          ["ranking", "Sponsored rankings"],
          ["banner", "Category banners"],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setKind(value)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${
              kind === value ? "bg-teal-700 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-400">
          No {kind === "ranking" ? "ranking" : "banner"} enquiries yet.
        </p>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => (
            <article key={row.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">{row.businessName}</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {[row.businessCategory, row.city, row.phone].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  {row.status}
                </span>
              </div>
              <p className="mt-3 text-sm font-medium text-teal-800">
                {row.categoryName} · {place(row)}
              </p>
              <p className="mt-1 text-xs text-slate-400">{when(row.createdAt)}</p>
              <p className="mt-2 text-sm leading-6 text-slate-700">{row.message}</p>
              <label className="mt-3 block text-xs font-medium text-slate-500">
                Note
                <textarea
                  value={notes[row.id] || ""}
                  onChange={(event) => setNotes((current) => ({ ...current, [row.id]: event.target.value }))}
                  rows={2}
                  disabled={!canManage}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800"
                />
              </label>
              {canManage ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {(["new", "contacted", "closed"] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      disabled={busyId === row.id || row.status === status}
                      onClick={() => void save(row, status)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold capitalize text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      {status}
                    </button>
                  ))}
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
