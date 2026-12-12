"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { createClient } from "../../utils/supabase/client";
import { logAdminAudit } from "../lib/adminAudit";
import {
  adminNavTabNames,
  adminTabLabel,
  grantableAdminTabs,
} from "../lib/adminTabCatalog";
import {
  allowedTabsFromModes,
  canManageAdmins,
  checkAssignedTabAccess,
  draftGrantableModes,
  normalizeAccessFields,
  onlyGrantableModes,
  type TabAccessCheck,
  type TabAccessMode,
} from "../lib/adminTabAccess";
import {
  DEFAULT_LOCK_MODAL_COPY,
  LOCK_MODAL_ROW_ID,
  clampLockoutSeconds,
  lockModalCopyFromRow,
  normalizeLockModalCopy,
  type LockModalCopy,
} from "../lib/lockModal";
import AdminOverlay, { AdminPortal } from "./AdminOverlay";

export type AdminProfile = {
  id: string;
  email: string;
  password?: string;
  role: string;
  is_disabled: boolean;
  login_enabled?: boolean | null;
  allowed_tabs: string[] | null;
  allowed_tab_modes?: Record<string, TabAccessMode> | null;
  avatar_url?: string | null;
  created_at: string;
};

type AdminSession = {
  id: string;
  email: string;
  role: string;
};

type OpenAdminSession = {
  id: string;
  admin_id: string;
  login_time?: string | null;
  last_seen_at?: string | null;
};

const OPEN_SESSION_MS = 30 * 60 * 1000;

function currentAdminToken() {
  try {
    const raw = window.localStorage.getItem("admin_session");
    if (!raw) return "";
    return String((JSON.parse(raw) as { token?: string }).token || "");
  } catch {
    return "";
  }
}

function sessionSeenAt(row: OpenAdminSession) {
  const stamp = Date.parse(String(row.last_seen_at || row.login_time || ""));
  return Number.isFinite(stamp) ? stamp : 0;
}

function sessionSeenLabel(row: OpenAdminSession) {
  const stamp = sessionSeenAt(row);
  if (!stamp) return "";
  return new Date(stamp).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function SessionControls({
  open,
  seenLabel,
  busy,
  onEnd,
  onLock,
}: {
  open: boolean;
  seenLabel: string;
  busy: boolean;
  onEnd: () => void;
  onLock: () => void;
}) {
  return (
    <div className="space-y-1.5 min-w-[148px]">
      <p className={`text-xs font-medium ${open ? "text-emerald-700" : "text-slate-500"}`}>
        <span
          className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full ${
            open ? "bg-emerald-500" : "bg-slate-300"
          }`}
        />
        {open ? "Session open" : "No open session"}
      </p>
      {open && seenLabel ? (
        <p className="text-[11px] text-slate-400">Seen {seenLabel}</p>
      ) : null}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={onEnd}
          className="admin-btn-secondary !px-2 !py-1 !text-[11px] disabled:opacity-40"
        >
          End session
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onLock}
          className="admin-btn-secondary !px-2 !py-1 !text-[11px] disabled:opacity-40"
        >
          Lock panel
        </button>
      </div>
    </div>
  );
}

type TabListFilter = "all" | "edit" | "read" | "none";

const TAB_SWITCH: { value: TabAccessMode; label: string }[] = [
  { value: "none", label: "Not allowed" },
  { value: "read", label: "Read only" },
  { value: "edit", label: "Allowed" },
];

type Props = {
  admins: AdminProfile[];
  setAdmins: Dispatch<SetStateAction<AdminProfile[]>>;
  adminSession: AdminSession | null;
};

type RoleFilter = "all" | "developer" | "controller" | "super_admin" | "admin";

function roleLabel(role: string) {
  return role.replace(/_/g, " ");
}

function roleBadgeClass(role: string) {
  if (role === "developer")
    return "admin-badge bg-teal-700 text-white border-teal-800";
  if (role === "controller")
    return "admin-badge bg-slate-900 text-white border-slate-900";
  if (role === "super_admin")
    return "admin-badge bg-primary/10 text-primary border-primary/20";
  return "admin-badge bg-slate-50 text-slate-600 border-slate-200";
}

function initials(email: string) {
  const local = email.split("@")[0] || email;
  return local.slice(0, 2).toUpperCase();
}

function photoUrl(value: string | null | undefined) {
  const url = value?.trim() || "";
  return /^https:\/\//i.test(url) ? url : "";
}

function AdminFace({ email, avatarUrl }: { email: string; avatarUrl?: string | null }) {
  const photo = photoUrl(avatarUrl);
  const [failed, setFailed] = useState(false);
  if (photo && !failed) {
    return (
      <img
        src={photo}
        alt=""
        className="admin-avatar object-cover p-0"
        onError={() => setFailed(true)}
      />
    );
  }
  return <div className="admin-avatar">{initials(email)}</div>;
}

function formatJoined(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function AccessReport({ report }: { report: TabAccessCheck }) {
  if (report.developerSeesEverything) {
    return (
      <div className="tab-access-report is-warn">
        <p className="tab-access-report-title">Not a match</p>
        <p>This account can open every tab, so this assignment list does not limit what they see.</p>
      </div>
    );
  }
  if (report.ok) {
    return (
      <div className="tab-access-report is-ok">
        <p className="tab-access-report-title">100% match</p>
        <p>
          {report.assigned.length === 0
            ? "They will not see any tabs. That matches this empty assignment."
            : `They will see exactly the ${report.assigned.length} tab${report.assigned.length === 1 ? "" : "s"} you assigned, with the same Read or Edit right.`}
        </p>
        {report.visible.length > 0 ? (
          <ul className="tab-access-report-pills">
            {report.visible.map((item) => (
              <li key={item.tab}>
                {adminTabLabel(item.tab)} · {item.mode === "edit" ? "Allowed" : "Read only"}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  }
  return (
    <div className="tab-access-report is-bad">
      <p className="tab-access-report-title">Not a match</p>
      {report.assignedButHidden.length > 0 ? (
        <p>Assigned, but they cannot open: {report.assignedButHidden.map(adminTabLabel).join(", ")}.</p>
      ) : null}
      {report.visibleButNotAssigned.length > 0 ? (
        <p>They can open, but you did not assign: {report.visibleButNotAssigned.map(adminTabLabel).join(", ")}.</p>
      ) : null}
      {report.modeMismatch.length > 0 ? (
        <p>
          Right does not match: {report.modeMismatch.map((item) => `${adminTabLabel(item.tab)} is set to ${item.assigned}, they would have ${item.actual}`).join("; ")}.
        </p>
      ) : null}
    </div>
  );
}

function TabAccessRow({
  tab,
  mode,
  onChange,
}: {
  tab: string;
  mode: TabAccessMode;
  onChange: (mode: TabAccessMode) => void;
}) {
  return (
    <div className={`tab-access-row is-${mode}`}>
      <span className="tab-access-name">{adminTabLabel(tab)}</span>
      <div className="tab-access-switch" role="group" aria-label={adminTabLabel(tab)}>
        {TAB_SWITCH.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => onChange(value)}
            className={`tab-access-choice is-${value}${mode === value ? " is-on" : ""}`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function ManageAdminsContent({
  admins,
  setAdmins,
  adminSession,
}: Props) {
  const canManage = canManageAdmins(adminSession?.role);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [showCreate, setShowCreate] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [permissionsAdmin, setPermissionsAdmin] = useState<AdminProfile | null>(
    null,
  );
  const [draftModes, setDraftModes] = useState<Record<string, TabAccessMode>>(
    {},
  );
  const [accessReport, setAccessReport] = useState<TabAccessCheck | null>(null);
  const [savingTabs, setSavingTabs] = useState(false);
  const [tabFilter, setTabFilter] = useState<TabListFilter>("all");
  const [tabQuery, setTabQuery] = useState("");
  const [visiblePasswords, setVisiblePasswords] = useState<
    Record<string, boolean>
  >({});
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [lockCopy, setLockCopy] = useState<LockModalCopy>(DEFAULT_LOCK_MODAL_COPY);
  const [lockDraft, setLockDraft] = useState<LockModalCopy>(DEFAULT_LOCK_MODAL_COPY);
  const [lockSaving, setLockSaving] = useState(false);
  const [lockSectionOpen, setLockSectionOpen] = useState(false);
  const [openSessions, setOpenSessions] = useState<OpenAdminSession[]>([]);
  const [sessionBusyId, setSessionBusyId] = useState<string | null>(null);

  const flash = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    if (!canManage) return;
    let cancelled = false;
    const load = async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from("admin_lock_modal")
        .select("eyebrow, title, body, footer, logout_seconds")
        .eq("id", LOCK_MODAL_ROW_ID)
        .maybeSingle();
      if (cancelled) return;
      const copy = lockModalCopyFromRow(data);
      setLockCopy(copy);
      setLockDraft(copy);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [canManage]);

  useEffect(() => {
    if (!permissionsAdmin) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPermissionsAdmin(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [permissionsAdmin]);

  const stats = useMemo(() => {
    const active = admins.filter((a) => !a.is_disabled).length;
    const disabled = admins.filter((a) => a.is_disabled).length;
    const developers = admins.filter((a) => a.role === "developer").length;
    const controllers = admins.filter((a) => a.role === "controller").length;
    const loginLocked = admins.filter(
      (a) => a.role !== "developer" && a.login_enabled !== true,
    ).length;
    return { total: admins.length, active, disabled, developers, controllers, loginLocked };
  }, [admins]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return admins
      .filter((a) => {
        if (roleFilter !== "all" && a.role !== roleFilter) return false;
        if (!q) return true;
        return (
          a.email.toLowerCase().includes(q) || a.role.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const rank = (r: string) =>
          r === "developer" ? 0 : r === "controller" ? 1 : r === "super_admin" ? 2 : 3;
        const byRole = rank(a.role) - rank(b.role);
        if (byRole !== 0) return byRole;
        return a.email.localeCompare(b.email);
      });
  }, [admins, search, roleFilter]);

  const handleSaveLockCopy = async () => {
    if (!canManage) return;
    const next = normalizeLockModalCopy(lockDraft);
    setLockSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("admin_lock_modal").upsert(
        {
          id: LOCK_MODAL_ROW_ID,
          eyebrow: next.eyebrow,
          title: next.title,
          body: next.body,
          footer: next.footer,
          logout_seconds: next.logoutSeconds,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" },
      );
      if (error) flash(error.message);
      else {
        setLockCopy(next);
        setLockDraft(next);
        flash("Lock screen message saved");
      }
    } finally {
      setLockSaving(false);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail || !newPassword) return;
    setIsLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("admins")
        .insert([
          {
            email: newEmail.toLowerCase().trim(),
            password: newPassword,
            role: "admin",
            login_enabled: false,
          },
        ])
        .select();

      if (error) {
        flash("Could not create admin: " + error.message);
      } else if (data?.[0]) {
        setAdmins((prev) => [...prev, data[0]]);
        setNewEmail("");
        setNewPassword("");
        setShowCreate(false);
        flash("Admin created");
      }
    } catch {
      flash("Could not create admin.");
    } finally {
      setIsLoading(false);
    }
  };

  const handlePromoteToSuperAdmin = async (admin: AdminProfile) => {
    if (!canManage) return flash("Only Developer can perform this action.");
    if (!confirm(`Promote ${admin.email} to super admin?`)) return;
    setActionBusyId(admin.id);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("admins")
        .update({ role: "super_admin" })
        .eq("id", admin.id)
        .select();
      if (error) flash(error.message);
      else if (data?.[0]) {
        setAdmins((prev) =>
          prev.map((a) =>
            a.id === admin.id ? { ...a, role: "super_admin" } : a,
          ),
        );
        flash("Promoted to super admin");
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDemoteToAdmin = async (admin: AdminProfile) => {
    if (!canManage) return flash("Only Developer can perform this action.");
    if (!confirm(`Demote ${admin.email} to admin?`)) return;
    setActionBusyId(admin.id);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("admins")
        .update({ role: "admin" })
        .eq("id", admin.id)
        .select();
      if (error) flash(error.message);
      else if (data?.[0]) {
        setAdmins((prev) =>
          prev.map((a) => (a.id === admin.id ? { ...a, role: "admin" } : a)),
        );
        flash("Demoted to admin");
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleToggleDisable = async (admin: AdminProfile) => {
    if (!canManage) return flash("Only Developer can perform this action.");
    const action = admin.is_disabled ? "enable" : "disable";
    if (!confirm(`Are you sure you want to ${action} ${admin.email}?`)) return;
    setActionBusyId(admin.id);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("admins")
        .update({ is_disabled: !admin.is_disabled })
        .eq("id", admin.id)
        .select();
      if (error) flash(error.message);
      else if (data?.[0]) {
        setAdmins((prev) =>
          prev.map((a) =>
            a.id === admin.id ? { ...a, is_disabled: !admin.is_disabled } : a,
          ),
        );
        flash(`Admin ${action}d`);
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleToggleLoginEnabled = async (admin: AdminProfile) => {
    if (!canManage) return flash("Only Developer can perform this action.");
    if (admin.role === "developer") return;
    const enable = admin.login_enabled !== true;
    if (
      !enable &&
      !confirm(
        `Lock login for ${admin.email}? They will be auto logged out 30 seconds after signing in.`,
      )
    ) {
      return;
    }
    setActionBusyId(admin.id);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("admins")
        .update({ login_enabled: enable })
        .eq("id", admin.id)
        .select();
      if (error) flash(error.message);
      else if (data?.[0]) {
        setAdmins((prev) =>
          prev.map((a) =>
            a.id === admin.id ? { ...a, login_enabled: enable } : a,
          ),
        );
        flash(enable ? "Login enabled" : "Login locked");
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const openPermissions = (admin: AdminProfile) => {
    setAccessReport(null);
    setTabFilter("all");
    setTabQuery("");
    setPermissionsAdmin(admin);
    setDraftModes(draftGrantableModes(admin));
  };

  const handleSaveTabs = async () => {
    if (!canManage || !permissionsAdmin) return;
    setSavingTabs(true);
    try {
      // Strict allow-list: locked and unknown tabs are dropped. Empty = zero tabs.
      const allowed_tab_modes = onlyGrantableModes(draftModes);
      const allowed_tabs = allowedTabsFromModes(allowed_tab_modes);
      const previousModes = permissionsAdmin.allowed_tab_modes || {};
      const supabase = createClient();
      const { data, error } = await supabase
        .from("admins")
        .update({
          allowed_tabs,
          allowed_tab_modes,
        })
        .eq("id", permissionsAdmin.id)
        .select("id, allowed_tabs, allowed_tab_modes");
      if (error) flash(error.message);
      else if (data?.[0]) {
        const saved = normalizeAccessFields(
          data[0].allowed_tabs,
          data[0].allowed_tab_modes,
        );
        setAdmins((prev) =>
          prev.map((a) =>
            a.id === permissionsAdmin.id
              ? {
                  ...a,
                  allowed_tabs: saved.allowed_tabs,
                  allowed_tab_modes: saved.allowed_tab_modes,
                }
              : a,
          ),
        );
        setPermissionsAdmin(null);
        void logAdminAudit({
          actor: adminSession,
          action: "update",
          resourceType: "admin_tab_access",
          resourceId: permissionsAdmin.id,
          summary: `Updated tab access for ${permissionsAdmin.email}`,
          before: previousModes,
          after: saved.allowed_tab_modes || {},
        });
        flash(
          saved.allowed_tabs.length
            ? `Tab access updated (${saved.allowed_tabs.length} tab${saved.allowed_tabs.length === 1 ? "" : "s"})`
            : "Tab access cleared — this admin cannot open any tabs",
        );
      } else {
        flash("Could not save tab access. Please try again.");
      }
    } finally {
      setSavingTabs(false);
    }
  };

  const handleDeleteAdmin = async (admin: AdminProfile) => {
    if (admin.role === "developer" || admin.id === adminSession?.id) {
      flash("The developer account cannot be deleted.");
      return;
    }
    if (!confirm(`Delete admin ${admin.email}? This cannot be undone.`)) return;
    setActionBusyId(admin.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("admins")
        .delete()
        .eq("id", admin.id);
      if (error) flash(error.message);
      else {
        setAdmins((prev) => prev.filter((a) => a.id !== admin.id));
        flash("Admin deleted");
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const setEveryTabMode = (mode: TabAccessMode) => {
    setAccessReport(null);
    if (mode === "none") {
      setDraftModes({});
      return;
    }
    setDraftModes(Object.fromEntries(grantableAdminTabs().map((tab) => [tab, mode])));
  };

  const setDraftTabMode = (tab: string, mode: TabAccessMode) => {
    setAccessReport(null);
    setDraftModes((prev) => {
      const next = { ...prev };
      if (mode === "none") delete next[tab];
      else next[tab] = mode;
      return next;
    });
  };

  const assignableTabs = grantableAdminTabs();
  const totalTabCount = assignableTabs.length;
  const editCount = assignableTabs.filter((tab) => draftModes[tab] === "edit").length;
  const readCount = assignableTabs.filter((tab) => draftModes[tab] === "read").length;
  const hiddenCount = totalTabCount - editCount - readCount;
  const tabQueryText = tabQuery.trim().toLowerCase();
  const tabMatches = (tab: string) =>
    !tabQueryText || adminTabLabel(tab).toLowerCase().includes(tabQueryText);
  const tabMode = (tab: string): TabAccessMode =>
    draftModes[tab] === "edit" || draftModes[tab] === "read" ? draftModes[tab] : "none";
  const allowedTabRows = assignableTabs.filter((tab) => {
    const mode = tabMode(tab);
    if (mode === "none" || !tabMatches(tab)) return false;
    if (tabFilter === "edit") return mode === "edit";
    if (tabFilter === "read") return mode === "read";
    if (tabFilter === "none") return false;
    return true;
  });
  const hiddenTabRows = assignableTabs.filter(
    (tab) => tabMode(tab) === "none" && tabMatches(tab) && (tabFilter === "all" || tabFilter === "none"),
  );
  const allowedEditRows = allowedTabRows.filter((tab) => tabMode(tab) === "edit");
  const allowedReadRows = allowedTabRows.filter((tab) => tabMode(tab) === "read");

  const loadOpenSessions = useCallback(async () => {
    if (!canManage) {
      setOpenSessions([]);
      return;
    }
    const supabase = createClient();
    const { data, error } = await supabase
      .from("admin_login_logs")
      .select("id, admin_id, login_time, last_seen_at")
      .is("logout_at", null)
      .order("login_time", { ascending: false })
      .limit(300);
    if (error) return;
    const cutoff = Date.now() - OPEN_SESSION_MS;
    setOpenSessions(
      ((data || []) as OpenAdminSession[]).filter((row) => sessionSeenAt(row) >= cutoff),
    );
  }, [canManage]);

  useEffect(() => {
    void loadOpenSessions();
    if (!canManage) return;
    const timer = window.setInterval(() => void loadOpenSessions(), 20000);
    return () => window.clearInterval(timer);
  }, [canManage, loadOpenSessions]);

  const openSessionByAdmin = useMemo(() => {
    const map = new Map<string, OpenAdminSession>();
    for (const row of openSessions) {
      const current = map.get(row.admin_id);
      if (!current || sessionSeenAt(row) > sessionSeenAt(current)) map.set(row.admin_id, row);
    }
    return map;
  }, [openSessions]);

  const handleRemoteSession = async (admin: AdminProfile, action: "end" | "lock") => {
    const self = admin.email.toLowerCase() === adminSession?.email?.toLowerCase();
    const prompt =
      action === "end"
        ? `End the session for ${admin.email}? They will have to sign in again.${
            self ? " This signs you out of this browser too." : ""
          }`
        : `Lock the panel for ${admin.email}? The account stays signed in, and the PIN is required to continue.`;
    if (!window.confirm(prompt)) return;
    const token = currentAdminToken();
    if (!token) {
      flash("Your admin session is missing. Sign in again.");
      return;
    }
    setSessionBusyId(admin.id);
    try {
      const response = await fetch("/api/admin/manage-session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-session": token,
        },
        body: JSON.stringify({ action, adminId: admin.id }),
      });
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        flash(body?.error || "Could not update that session.");
        return;
      }
      void logAdminAudit({
        actor: adminSession,
        action: "update",
        resourceType: action === "end" ? "admin_session" : "admin_panel_lock",
        resourceId: admin.id,
        summary:
          action === "end"
            ? `Ended the session for ${admin.email}`
            : `Locked the panel for ${admin.email}`,
      });
      flash(
        action === "end"
          ? `Session ended for ${admin.email}.`
          : `Panel locked for ${admin.email}.`,
      );
      await loadOpenSessions();
    } catch {
      flash("Could not reach the session service.");
    } finally {
      setSessionBusyId(null);
    }
  };

  const colSpan = canManage ? 9 : 4;

  return (
    <div className="space-y-4">
      {toast && (
        <AdminPortal>
          <div className="pointer-events-none fixed bottom-5 left-1/2 z-[210] -translate-x-1/2">
            <div className="pointer-events-auto rounded-md bg-slate-900 px-4 py-2 text-[12px] font-medium text-white">
              {toast}
            </div>
          </div>
        </AdminPortal>
      )}

      <div className="admin-platform-hero">
        <div className="admin-page-header !mb-0">
          <div>
            <h1 className="admin-page-title">Admin management</h1>
            <p className="admin-page-subtitle">
              Create operators, change roles, and control which tabs each admin
              can open.
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="admin-btn-primary self-start"
            >
              {showCreate ? "Close" : "Add admin"}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <span className="admin-metric-chip">
          Total <strong>{stats.total}</strong>
        </span>
        <span className="admin-metric-chip">
          Active <strong>{stats.active}</strong>
        </span>
        <span className="admin-metric-chip">
          Disabled <strong>{stats.disabled}</strong>
        </span>
        <span className="admin-metric-chip">
          Developers <strong>{stats.developers}</strong>
        </span>
        <span className="admin-metric-chip">
          Controllers <strong>{stats.controllers}</strong>
        </span>
        <span className="admin-metric-chip">
          Login locked <strong>{stats.loginLocked}</strong>
        </span>
        {canManage && (
          <span className="admin-metric-chip">
            Open sessions <strong>{openSessionByAdmin.size}</strong>
          </span>
        )}
      </div>

      {showCreate && canManage && (
        <form onSubmit={handleCreateAdmin} className="admin-card">
          <div className="admin-card-header">
            <div>
              <h2 className="admin-card-title">Create admin</h2>
              <p className="admin-card-description">
                New accounts start as admin. Assign tabs after creation.
              </p>
            </div>
          </div>
          <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Email
              </label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="admin-input"
                placeholder="ops@finderb.com"
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Password
              </label>
              <div className="relative">
                <input
                  type={showNewPassword ? "text" : "password"}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="admin-input pr-14"
                  placeholder="Min. 6 characters"
                  minLength={6}
                />
                <button
                  type="button"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-primary"
                  onClick={() => setShowNewPassword((v) => !v)}
                >
                  {showNewPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>
          </div>
          <div className="px-4 sm:px-5 pb-4 sm:pb-5 flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={isLoading}
              className="admin-btn-primary"
            >
              {isLoading ? "Creating…" : "Create admin"}
            </button>
            <button
              type="button"
              className="admin-btn-secondary"
              onClick={() => {
                setShowCreate(false);
                setNewEmail("");
                setNewPassword("");
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="admin-card p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <svg
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search email or role…"
            className="admin-search w-full"
          />
        </div>
        <div className="admin-segmented overflow-x-auto max-w-full">
          {(
            [
              ["all", "All"],
              ["developer", "Developer"],
              ["controller", "Controller"],
              ["super_admin", "Super"],
              ["admin", "Admin"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setRoleFilter(value)}
              className={`admin-segmented-btn whitespace-nowrap ${
                roleFilter === value ? "admin-segmented-btn-active" : ""
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Desktop */}
      <div className="hidden lg:block admin-card">
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Admin</th>
                <th>Role</th>
                {canManage && <th>Password</th>}
                {canManage && <th>Access</th>}
                {canManage && <th>Login</th>}
                <th>Status</th>
                {canManage && <th>Session</th>}
                <th>Joined</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((admin) => {
                const busy = actionBusyId === admin.id;
                const canMutate = canManage && admin.role !== "developer";
                const canChangeOperatorRole =
                  canMutate &&
                  (admin.role === "admin" || admin.role === "super_admin");
                const isYou = adminSession?.email === admin.email;
                return (
                  <tr
                    key={admin.id}
                    className={admin.is_disabled ? "opacity-60" : undefined}
                  >
                    <td>
                      <div className="flex items-center gap-3 min-w-[200px]">
                        <AdminFace email={admin.email} avatarUrl={admin.avatar_url} />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {admin.email}
                          </p>
                          {isYou && (
                            <p className="text-[11px] text-primary font-medium">
                              You
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="space-y-1">
                        <span className={roleBadgeClass(admin.role)}>
                          {roleLabel(admin.role)}
                        </span>
                        {canChangeOperatorRole && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              admin.role === "super_admin"
                                ? handleDemoteToAdmin(admin)
                                : handlePromoteToSuperAdmin(admin)
                            }
                            className="block text-[11px] font-medium text-primary hover:underline disabled:opacity-40"
                          >
                            {admin.role === "super_admin"
                              ? "Demote"
                              : "Promote"}
                          </button>
                        )}
                      </div>
                    </td>
                    {canManage && (
                      <td>
                        <div className="flex items-center gap-2">
                          <span className="admin-mono text-[11px] bg-slate-50 border border-slate-200 rounded px-2 py-1 min-w-[76px]">
                            {visiblePasswords[admin.id]
                              ? admin.password || "—"
                              : "••••••••"}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setVisiblePasswords((p) => ({
                                ...p,
                                [admin.id]: !p[admin.id],
                              }))
                            }
                            className="text-[11px] font-medium text-slate-500 hover:text-primary"
                          >
                            {visiblePasswords[admin.id] ? "Hide" : "Show"}
                          </button>
                        </div>
                      </td>
                    )}
                    {canManage && (
                      <td>
                        {admin.role === "developer" ? (
                          <span className="text-xs text-slate-500">
                            Full access
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openPermissions(admin)}
                            className="text-[12px] font-medium text-primary hover:underline"
                          >
                            {admin.role === "controller" &&
                            admin.allowed_tab_modes == null
                              ? "All tabs"
                              : `${normalizeAccessFields(admin.allowed_tabs, admin.allowed_tab_modes).allowed_tabs.length} tabs`}
                          </button>
                        )}
                      </td>
                    )}
                    {canManage && (
                      <td>
                        {admin.role === "developer" ? (
                          <span className="text-xs text-slate-500">
                            Always on
                          </span>
                        ) : (
                          <div className="space-y-1">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                                admin.login_enabled
                                  ? "text-emerald-700"
                                  : "text-rose-700"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  admin.login_enabled
                                    ? "bg-emerald-500"
                                    : "bg-rose-500"
                                }`}
                              />
                              {admin.login_enabled ? "Enabled" : "Locked"}
                            </span>
                            {canMutate && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleToggleLoginEnabled(admin)}
                                className={`block text-[11px] font-semibold disabled:opacity-40 ${
                                  admin.login_enabled
                                    ? "text-slate-500 hover:text-rose-700"
                                    : "text-primary hover:underline"
                                }`}
                              >
                                {admin.login_enabled
                                  ? "Lock login"
                                  : "Enable login"}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    )}
                    <td>
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                            admin.is_disabled
                              ? "text-rose-700"
                              : "text-emerald-700"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              admin.is_disabled
                                ? "bg-rose-500"
                                : "bg-emerald-500"
                            }`}
                          />
                          {admin.is_disabled ? "Disabled" : "Active"}
                        </span>
                        {canMutate && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleDisable(admin)}
                            className="text-[11px] font-medium text-slate-500 hover:text-primary disabled:opacity-40"
                          >
                            {admin.is_disabled ? "Enable" : "Disable"}
                          </button>
                        )}
                      </div>
                    </td>
                    {canManage && (
                      <td>
                        <SessionControls
                          open={openSessionByAdmin.has(admin.id)}
                          seenLabel={
                            openSessionByAdmin.get(admin.id)
                              ? sessionSeenLabel(openSessionByAdmin.get(admin.id)!)
                              : ""
                          }
                          busy={sessionBusyId === admin.id}
                          onEnd={() => void handleRemoteSession(admin, "end")}
                          onLock={() => void handleRemoteSession(admin, "lock")}
                        />
                      </td>
                    )}
                    <td>
                      <span className="text-sm text-slate-600 tabular-nums whitespace-nowrap">
                        {formatJoined(admin.created_at)}
                      </span>
                    </td>
                    <td className="text-right">
                      {canMutate && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteAdmin(admin)}
                          className="admin-icon-btn-danger disabled:opacity-40"
                          title="Delete"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2"
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                            />
                          </svg>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={colSpan} className="admin-empty">
                    {admins.length === 0
                      ? "No admins yet"
                      : "No admins match your filters"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile */}
      <div className="lg:hidden space-y-2">
        {filtered.map((admin) => {
          const busy = actionBusyId === admin.id;
          const canMutate = canManage && admin.role !== "developer";
          const canChangeOperatorRole =
            canMutate &&
            (admin.role === "admin" || admin.role === "super_admin");
          return (
            <article
              key={admin.id}
              className={`admin-card p-3.5 space-y-3 ${admin.is_disabled ? "opacity-60" : ""}`}
            >
              <div className="flex items-start gap-3">
                <AdminFace email={admin.email} avatarUrl={admin.avatar_url} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 break-all">
                    {admin.email}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className={roleBadgeClass(admin.role)}>
                      {roleLabel(admin.role)}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        admin.is_disabled ? "text-rose-700" : "text-emerald-700"
                      }`}
                    >
                      {admin.is_disabled ? "Disabled" : "Active"}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      · {formatJoined(admin.created_at)}
                    </span>
                  </div>
                </div>
              </div>

              {canManage && (
                <div className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2">
                  <span className="admin-mono text-[11px] text-slate-700">
                    {visiblePasswords[admin.id]
                      ? admin.password || "—"
                      : "••••••••"}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setVisiblePasswords((p) => ({
                        ...p,
                        [admin.id]: !p[admin.id],
                      }))
                    }
                    className="text-[11px] font-semibold text-primary"
                  >
                    {visiblePasswords[admin.id] ? "Hide" : "Show"}
                  </button>
                </div>
              )}

              {canManage && (
                <SessionControls
                  open={openSessionByAdmin.has(admin.id)}
                  seenLabel={
                    openSessionByAdmin.get(admin.id)
                      ? sessionSeenLabel(openSessionByAdmin.get(admin.id)!)
                      : ""
                  }
                  busy={sessionBusyId === admin.id}
                  onEnd={() => void handleRemoteSession(admin, "end")}
                  onLock={() => void handleRemoteSession(admin, "lock")}
                />
              )}

              <div className="flex flex-wrap gap-1.5">
                {canManage && admin.role !== "developer" && (
                  <button
                    type="button"
                    onClick={() => openPermissions(admin)}
                    className="admin-btn-secondary !px-2.5 !py-1.5 !text-[11px]"
                  >
                    {admin.role === "controller" && admin.allowed_tab_modes == null
                      ? "All tabs"
                      : `${normalizeAccessFields(admin.allowed_tabs, admin.allowed_tab_modes).allowed_tabs.length} tabs`}
                  </button>
                )}
                {canMutate && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleLoginEnabled(admin)}
                      className={`!px-2.5 !py-1.5 !text-[11px] disabled:opacity-40 ${
                        admin.login_enabled
                          ? "admin-btn-secondary"
                          : "admin-btn-primary"
                      }`}
                    >
                      {admin.login_enabled ? "Lock login" : "Enable login"}
                    </button>
                    {canChangeOperatorRole && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          admin.role === "super_admin"
                            ? handleDemoteToAdmin(admin)
                            : handlePromoteToSuperAdmin(admin)
                        }
                        className="admin-btn-secondary !px-2.5 !py-1.5 !text-[11px] disabled:opacity-40"
                      >
                        {admin.role === "super_admin" ? "Demote" : "Promote"}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleDisable(admin)}
                      className="admin-btn-secondary !px-2.5 !py-1.5 !text-[11px] disabled:opacity-40"
                    >
                      {admin.is_disabled ? "Enable" : "Disable"}
                    </button>
                    {admin.email !== "admin@finderb.com" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteAdmin(admin)}
                        className="admin-btn-danger !px-2.5 !py-1.5 !text-[11px] disabled:opacity-40"
                      >
                        Delete
                      </button>
                    )}
                  </>
                )}
              </div>
            </article>
          );
        })}
        {filtered.length === 0 && (
          <div className="admin-card px-4 py-10 text-center text-sm text-slate-400">
            {admins.length === 0
              ? "No admins yet"
              : "No admins match your filters"}
          </div>
        )}
      </div>

      {canManage && (
        <form
          className="admin-card"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSaveLockCopy();
          }}
        >
          <div className="admin-card-header">
            <div>
              <h2 className="admin-card-title">Locked login screen</h2>
              <p className="admin-card-description">
                This copy appears after the console loads for accounts without
                login enabled. Use {"{countdown}"} or {"{seconds}"} for the timer.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLockSectionOpen((open) => !open)}
                className="admin-btn-ghost self-start"
              >
                {lockSectionOpen ? "Hide" : "Show"}
              </button>
              {lockSectionOpen ? (
                <button
                  type="submit"
                  disabled={lockSaving || JSON.stringify(lockDraft) === JSON.stringify(lockCopy)}
                  className="admin-btn-primary self-start"
                >
                  {lockSaving ? "Saving…" : "Save message"}
                </button>
              ) : null}
            </div>
          </div>
          {lockSectionOpen ? (
            <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Eyebrow
                </span>
                <input
                  className="admin-input"
                  value={lockDraft.eyebrow}
                  onChange={(e) =>
                    setLockDraft((prev) => ({ ...prev, eyebrow: e.target.value }))
                  }
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Logout after (seconds)
                </span>
                <input
                  className="admin-input"
                  type="number"
                  min={10}
                  max={600}
                  value={lockDraft.logoutSeconds}
                  onChange={(e) =>
                    setLockDraft((prev) => ({
                      ...prev,
                      logoutSeconds: clampLockoutSeconds(e.target.value),
                    }))
                  }
                />
              </label>
              <label className="space-y-1.5 sm:col-span-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Title
                </span>
                <input
                  className="admin-input"
                  value={lockDraft.title}
                  onChange={(e) =>
                    setLockDraft((prev) => ({ ...prev, title: e.target.value }))
                  }
                />
              </label>
              <label className="space-y-1.5 sm:col-span-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Message
                </span>
                <textarea
                  className="admin-input min-h-[88px] py-2"
                  value={lockDraft.body}
                  onChange={(e) =>
                    setLockDraft((prev) => ({ ...prev, body: e.target.value }))
                  }
                />
              </label>
              <label className="space-y-1.5 sm:col-span-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Footer
                </span>
                <textarea
                  className="admin-input min-h-[72px] py-2"
                  value={lockDraft.footer}
                  onChange={(e) =>
                    setLockDraft((prev) => ({ ...prev, footer: e.target.value }))
                  }
                />
              </label>
            </div>
          ) : null}
        </form>
      )}

      {permissionsAdmin && (
        <AdminOverlay className="flex items-end justify-center p-0 sm:items-center sm:p-4">
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/40"
            aria-label="Close"
            onClick={() => setPermissionsAdmin(null)}
          />
          <div className="tab-access-modal" role="dialog" aria-modal="true" aria-labelledby="tab-access-title">
            <div className="tab-access-head">
              <div className="tab-access-title-row">
                <div className="min-w-0">
                  <h3 id="tab-access-title">Tab access</h3>
                  <p className="tab-access-email">{permissionsAdmin.email}</p>
                </div>
                <span className={roleBadgeClass(permissionsAdmin.role)}>{roleLabel(permissionsAdmin.role)}</span>
              </div>
              <p className="tab-access-help">
                Green is allowed and can be changed. Orange is read only. Red stays hidden. Saving keeps only the tabs you turn on here.
                {permissionsAdmin.role === "developer"
                  ? " This account can open every tab, so this list does not limit what they see."
                  : ""}
              </p>
              <div className="tab-access-toolbar">
                <div className="tab-access-filters" role="group" aria-label="Filter tabs">
                  <button
                    type="button"
                    aria-pressed={tabFilter === "all"}
                    className={`tab-access-count is-all${tabFilter === "all" ? " is-on" : ""}`}
                    onClick={() => setTabFilter("all")}
                  >
                    All tabs <strong>{totalTabCount}</strong>
                  </button>
                  <button
                    type="button"
                    aria-pressed={tabFilter === "edit"}
                    className={`tab-access-count is-edit${tabFilter === "edit" ? " is-on" : ""}`}
                    onClick={() => setTabFilter("edit")}
                  >
                    {editCount} allowed
                  </button>
                  <button
                    type="button"
                    aria-pressed={tabFilter === "read"}
                    className={`tab-access-count is-read${tabFilter === "read" ? " is-on" : ""}`}
                    onClick={() => setTabFilter("read")}
                  >
                    {readCount} read only
                  </button>
                  <button
                    type="button"
                    aria-pressed={tabFilter === "none"}
                    className={`tab-access-count is-hidden${tabFilter === "none" ? " is-on" : ""}`}
                    onClick={() => setTabFilter("none")}
                  >
                    {hiddenCount} not allowed
                  </button>
                </div>
                <div className="tab-access-bulk">
                  <button type="button" className="is-edit" onClick={() => setEveryTabMode("edit")}>
                    Allow every tab
                  </button>
                  <button type="button" className="is-read" onClick={() => setEveryTabMode("read")}>
                    Read only every tab
                  </button>
                  <button type="button" className="is-none" onClick={() => setEveryTabMode("none")}>
                    Hide every tab
                  </button>
                </div>
              </div>
              <input
                className="tab-access-search"
                value={tabQuery}
                onChange={(event) => setTabQuery(event.target.value)}
                placeholder="Find a tab"
                aria-label="Find a tab"
              />
            </div>
            <div className="tab-access-body">
              {allowedEditRows.length + allowedReadRows.length > 0 ? (
                <section>
                  <h4 className="tab-access-group is-allowed">Allowed</h4>
                  <div className="tab-access-grid">
                    {[...allowedEditRows, ...allowedReadRows].map((tab) => (
                      <TabAccessRow
                        key={tab}
                        tab={tab}
                        mode={tabMode(tab)}
                        onChange={(mode) => setDraftTabMode(tab, mode)}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
              {hiddenTabRows.length > 0 ? (
                <section>
                  <h4 className="tab-access-group is-hidden">Not allowed</h4>
                  <div className="tab-access-grid">
                    {hiddenTabRows.map((tab) => (
                      <TabAccessRow
                        key={tab}
                        tab={tab}
                        mode="none"
                        onChange={(mode) => setDraftTabMode(tab, mode)}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
              {allowedEditRows.length + allowedReadRows.length + hiddenTabRows.length === 0 ? (
                <p className="tab-access-empty">No tabs match this filter.</p>
              ) : null}
            </div>
            {accessReport ? <AccessReport report={accessReport} /> : null}
            <div className="tab-access-foot">
              <button
                type="button"
                className="tab-access-secondary"
                onClick={() =>
                  setAccessReport(
                    checkAssignedTabAccess({
                      role: permissionsAdmin.role,
                      modes: onlyGrantableModes(draftModes),
                      sidebarTabs: adminNavTabNames(),
                    }),
                  )
                }
              >
                Check access
              </button>
              <div className="tab-access-foot-actions">
                <button type="button" onClick={() => setPermissionsAdmin(null)} className="tab-access-secondary">
                  Cancel
                </button>
                <button type="button" disabled={savingTabs} onClick={handleSaveTabs} className="tab-access-primary">
                  {savingTabs ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          </div>
        </AdminOverlay>
      )}
    </div>
  );
}
