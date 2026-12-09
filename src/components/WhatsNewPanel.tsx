"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "../../utils/supabase/client";
import { formatDateTimeInr } from "../lib/formatDateTime";
import {
  fetchWhatsNewEntries,
  nextWhatsNewPublishDelay,
  markAllWhatsNewRead,
  markWhatsNewRead,
  removeWhatsNewEntry,
  subscribeWhatsNewChanges,
  WHATS_NEW_PAGE_SIZE,
  type WhatsNewEntry,
} from "../lib/whatsNew";
import { useAdminToast } from "./AdminToast";
import { useAdminPanelRefresh } from "../lib/adminPanelRefresh";
import AdminOverlay from "./AdminOverlay";

import { WHATS_NEW_FAB_POS_KEY, readFabPosition, writeFabPosition, type FabPos } from "../lib/adminFabPosition";

function clampFab(x: number, y: number, width: number, height: number): FabPos {
  const pad = 8;
  return {
    x: Math.min(Math.max(pad, x), Math.max(pad, window.innerWidth - width - pad)),
    y: Math.min(Math.max(pad, y), Math.max(pad, window.innerHeight - height - pad)),
  };
}

type Props = {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  adminId: string;
  canRemove: boolean;
  unreadCount: number;
  onUnreadCountChange: (count: number) => void;
  liveTick: number;
};

export default function WhatsNewPanel({
  open,
  onOpen,
  onClose,
  adminId,
  canRemove,
  unreadCount,
  onUnreadCountChange,
  liveTick,
}: Props) {
  const { toast } = useAdminToast();
  const supabase = useMemo(() => createClient(), []);

  const [entries, setEntries] = useState<WhatsNewEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [unreadIds, setUnreadIds] = useState<string[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [fabPos, setFabPos] = useState<FabPos | null>(null);
  const [draggingFab, setDraggingFab] = useState(false);
  const fabRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef({
    pointerId: -1,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });

  useEffect(() => {
    const saved = readFabPosition(WHATS_NEW_FAB_POS_KEY);
    if (!saved) return;
    setFabPos(clampFab(saved.x, saved.y, 180, 48));
    const onResize = () => {
      setFabPos((current) => (current ? clampFab(current.x, current.y, 180, 48) : current));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const shownRef = useRef(WHATS_NEW_PAGE_SIZE);
  const headerUnread = hasLoaded ? unreadIds.length : unreadCount;

  const load = useCallback(async (mode: "initial" | "silent" = "initial") => {
    if (!adminId) return;
    const limit = mode === "initial"
      ? WHATS_NEW_PAGE_SIZE
      : Math.max(WHATS_NEW_PAGE_SIZE, shownRef.current);
    if (mode === "initial") {
      setLoading(true);
      setError(null);
    }
    const result = await fetchWhatsNewEntries(supabase, adminId, {
      limit,
      seed: false,
    });
    if (result.error) {
      if (mode === "initial") {
        setError(
          result.error.includes("does not exist") ||
            result.error.includes("schema cache")
            ? "What's New tables are missing. Run db/create_admin_whats_new_tables.sql in Supabase."
            : result.error,
        );
        setEntries([]);
        setTotal(0);
        setUnreadIds([]);
        setHasLoaded(true);
        onUnreadCountChange(0);
      }
    } else {
      shownRef.current = result.entries.length;
      setEntries(result.entries);
      setTotal(result.total);
      setUnreadIds(result.unreadIds);
      setHasLoaded(true);
      onUnreadCountChange(result.unreadCount);
    }
    if (mode === "initial") setLoading(false);
  }, [adminId, onUnreadCountChange, supabase]);

  useEffect(() => {
    if (!open) return;
    shownRef.current = WHATS_NEW_PAGE_SIZE;
    void load("initial");
  }, [open, load]);

  const seenTick = useRef(0);
  useEffect(() => {
    if (!open) {
      seenTick.current = liveTick;
      return;
    }
    if (liveTick === 0 || liveTick === seenTick.current) return;
    seenTick.current = liveTick;
    void load("silent");
  }, [open, liveTick, load]);

  const reloadIfOpen = useCallback(() => {
    if (open) void load();
  }, [open, load]);

  useAdminPanelRefresh(reloadIfOpen);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const handleMarkRead = async (itemId: string) => {
    setMarkingId(itemId);
    const { error: markError } = await markWhatsNewRead(
      supabase,
      adminId,
      itemId,
    );
    if (markError) {
      toast(markError, "error");
      setMarkingId(null);
      return;
    }
    setEntries((prev) =>
      prev.map((entry) =>
        entry.id === itemId
          ? { ...entry, isRead: true, readAt: new Date().toISOString() }
          : entry,
      ),
    );
    const nextUnread = unreadIds.filter((id) => id !== itemId);
    setUnreadIds(nextUnread);
    onUnreadCountChange(nextUnread.length);
    setMarkingId(null);
  };

  const handleRemove = async (entry: WhatsNewEntry) => {
    if (!canRemove || removingId) return;
    const confirmed = window.confirm(
      `Remove "${entry.title}" from What's New for every admin?`,
    );
    if (!confirmed) return;
    setRemovingId(entry.id);
    const { error: removeError } = await removeWhatsNewEntry(entry.id);
    if (removeError) {
      toast(removeError, "error");
      setRemovingId(null);
      return;
    }
    setEntries((prev) => prev.filter((item) => item.id !== entry.id));
    setTotal((count) => Math.max(0, count - 1));
    shownRef.current = Math.max(0, shownRef.current - 1);
    const nextUnread = unreadIds.filter((id) => id !== entry.id);
    setUnreadIds(nextUnread);
    onUnreadCountChange(nextUnread.length);
    setRemovingId(null);
    toast("Removed for every admin", "success", "off");
  };

  const latestUnreadId = unreadIds[0] ?? null;

  const handleMarkLatest = async () => {
    if (!latestUnreadId) return;
    await handleMarkRead(latestUnreadId);
  };

  const handleLoadMore = async () => {
    if (loadingMore || entries.length >= total) return;
    const next = shownRef.current + WHATS_NEW_PAGE_SIZE;
    setLoadingMore(true);
    const result = await fetchWhatsNewEntries(supabase, adminId, {
      limit: next,
      seed: false,
    });
    if (result.error) {
      toast(result.error, "error");
    } else {
      shownRef.current = result.entries.length;
      setEntries(result.entries);
      setTotal(result.total);
      setUnreadIds(result.unreadIds);
      onUnreadCountChange(result.unreadCount);
    }
    setLoadingMore(false);
  };

  const handleMarkAll = async () => {
    if (!unreadIds.length) return;
    setMarkingAll(true);
    const { error: markError } = await markAllWhatsNewRead(
      supabase,
      adminId,
      unreadIds,
    );
    if (markError) {
      toast(markError, "error");
      setMarkingAll(false);
      return;
    }
    const now = new Date().toISOString();
    setEntries((prev) =>
      prev.map((entry) =>
        entry.isRead ? entry : { ...entry, isRead: true, readAt: now },
      ),
    );
    setUnreadIds([]);
    onUnreadCountChange(0);
    setMarkingAll(false);
    toast("All updates marked as read", "success", "off");
  };

  const badgeCount = open && hasLoaded ? unreadIds.length : unreadCount;

  return (
    <>
      {!open && (
        <button
          ref={fabRef}
          type="button"
          onPointerDown={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            dragRef.current = {
              pointerId: event.pointerId,
              startX: event.clientX,
              startY: event.clientY,
              originX: rect.left,
              originY: rect.top,
              moved: false,
            };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (dragRef.current.pointerId !== event.pointerId) return;
            const dx = event.clientX - dragRef.current.startX;
            const dy = event.clientY - dragRef.current.startY;
            if (Math.abs(dx) + Math.abs(dy) < 5) return;
            dragRef.current.moved = true;
            const rect = event.currentTarget.getBoundingClientRect();
            setDraggingFab(true);
            setFabPos(
              clampFab(
                dragRef.current.originX + dx,
                dragRef.current.originY + dy,
                rect.width,
                rect.height,
              ),
            );
          }}
          onPointerUp={(event) => {
            if (dragRef.current.pointerId !== event.pointerId) return;
            dragRef.current.pointerId = -1;
            setDraggingFab(false);
            if (!dragRef.current.moved || !fabRef.current) return;
            const rect = fabRef.current.getBoundingClientRect();
            const next = clampFab(rect.left, rect.top, rect.width, rect.height);
            setFabPos(next);
            writeFabPosition(WHATS_NEW_FAB_POS_KEY, next);
          }}
          onClick={(event) => {
            if (dragRef.current.moved) {
              event.preventDefault();
              dragRef.current.moved = false;
              return;
            }
            onOpen();
          }}
          className={`admin-whats-new-fab ${fabPos ? "is-placed" : ""} ${draggingFab ? "is-dragging" : ""}`}
          style={fabPos ? { left: fabPos.x, top: fabPos.y } : undefined}
          title="Drag to move. Click to open."
          aria-label={
            badgeCount > 0
              ? `What's New, ${badgeCount} unread`
              : "What's New"
          }
        >
          <span className="admin-whats-new-fab-label">What&apos;s New</span>
          {badgeCount > 0 && (
            <span className="admin-whats-new-fab-badge">
              {badgeCount > 99 ? "99+" : badgeCount}
            </span>
          )}
        </button>
      )}

      {open && (
        <AdminOverlay className="" role="dialog">
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/25"
            aria-label="Close What's New"
            onClick={onClose}
          />
          <aside className="admin-whats-new-panel">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 tracking-tight">
                  What&apos;s New
                </h2>
                <p className="text-[12px] text-slate-500 mt-0.5">
                  Latest FinderB Admin enhancements
                  {headerUnread > 0 ? ` · ${headerUnread} unread` : ""}
                </p>
              </div>
              <button
                type="button"
                className="admin-btn-secondary !text-xs !py-1.5 !px-2.5"
                onClick={onClose}
              >
                Close
              </button>
            </div>

            <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5">
              <button
                type="button"
                className="admin-btn-primary admin-solid-btn !text-xs"
                disabled={!latestUnreadId || markingId === latestUnreadId}
                onClick={() => void handleMarkLatest()}
              >
                {latestUnreadId && markingId === latestUnreadId ? "Saving…" : "Mark latest read"}
              </button>
              <button
                type="button"
                className="admin-btn-secondary !text-xs"
                disabled={markingAll || unreadIds.length === 0}
                onClick={() => void handleMarkAll()}
              >
                {markingAll ? "Marking…" : "Mark all read"}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5">
              {loading && (
                <p className="text-[13px] text-slate-500 px-1 py-6 text-center">
                  Loading updates…
                </p>
              )}
              {!loading && error && (
                <div className="admin-alert-error text-[12px]">{error}</div>
              )}
              {!loading && !error && entries.length === 0 && (
                <p className="text-[13px] text-slate-500 px-1 py-6 text-center">
                  No updates yet.
                </p>
              )}
              {!loading &&
                !error &&
                entries.map((entry) => (
                  <article
                    key={entry.id}
                    className={`rounded-lg border px-3.5 py-3 ${
                      entry.isRead
                        ? "border-slate-200 bg-white"
                        : "border-teal-200 bg-teal-50/40"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!entry.isRead && (
                        <span className="admin-nav-badge-new !ml-0">New</span>
                      )}
                      <time
                        className="text-[11px] font-medium text-slate-500 tabular-nums"
                        dateTime={entry.published_at}
                      >
                        {formatDateTimeInr(entry.published_at)}
                      </time>
                    </div>
                    <h3 className="mt-1.5 text-[14px] font-semibold text-slate-900 leading-snug">
                      {entry.title}
                    </h3>
                    <p className="mt-1.5 text-[12.5px] text-slate-600 leading-relaxed whitespace-pre-wrap">
                      {entry.body}
                    </p>
                    <div className="mt-2.5 flex items-center justify-end gap-2">
                      {canRemove && (
                        <button
                          type="button"
                          className="admin-btn-danger !text-[11px] !py-1 !px-2.5"
                          disabled={removingId === entry.id}
                          onClick={() => void handleRemove(entry)}
                        >
                          {removingId === entry.id ? "Removing…" : "Remove"}
                        </button>
                      )}
                      {entry.isRead ? (
                        <span className="text-[11px] text-slate-400">Read</span>
                      ) : (
                        <button
                          type="button"
                          className="admin-btn-secondary !text-[11px] !py-1 !px-2.5"
                          disabled={markingId === entry.id}
                          onClick={() => void handleMarkRead(entry.id)}
                        >
                          {markingId === entry.id ? "Saving…" : "Mark as read"}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              {!loading && !error && entries.length < total && (
                <div className="flex justify-center pt-1 pb-2">
                  <button
                    type="button"
                    className="admin-btn-secondary !text-xs"
                    disabled={loadingMore}
                    onClick={() => void handleLoadMore()}
                  >
                    {loadingMore ? "Loading…" : "Load more"}
                  </button>
                </div>
              )}
            </div>
          </aside>
        </AdminOverlay>
      )}
    </>
  );
}

function browserSupabase() {
  if (typeof window === "undefined") return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient();
}

/** Lightweight unread badge loader while the floating panel is closed. */
export function useWhatsNewUnreadCount(adminId: string | null | undefined) {
  // Prerender runs this hook on the server, where the browser client is unused.
  const supabase = useMemo(() => browserSupabase(), []);
  const [unreadCount, setUnreadCount] = useState(0);

  const refresh = useCallback(async () => {
    if (!adminId || !supabase) {
      setUnreadCount(0);
      return;
    }
    const result = await fetchWhatsNewEntries(supabase, adminId, { limit: 1, seed: false });
    if (!result.error) setUnreadCount(result.unreadCount);
  }, [adminId, supabase]);

  const [liveTick, setLiveTick] = useState(0);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!adminId || !supabase) return;
    const publish = () => {
      void fetchWhatsNewEntries(supabase, adminId, { limit: 1, seed: true }).then((result) => {
        if (!result.error) setUnreadCount(result.unreadCount);
      });
    };
    const wait = nextWhatsNewPublishDelay();
    if (wait == null) {
      publish();
      return;
    }
    const timer = window.setTimeout(publish, wait);
    return () => window.clearTimeout(timer);
  }, [adminId, supabase]);

  useEffect(() => {
    if (!adminId || !supabase) return;
    return subscribeWhatsNewChanges(supabase, () => {
      setLiveTick((value) => value + 1);
      void refresh();
    });
  }, [adminId, refresh, supabase]);

  useAdminPanelRefresh(refresh);

  return { unreadCount, setUnreadCount, refreshUnread: refresh, liveTick };
}
