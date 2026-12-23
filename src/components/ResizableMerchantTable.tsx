"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

const MIN_WIDTH = 72;
const MAX_WIDTH = 640;

function storageKey(id: string) {
  return `finderb-admin-merchant-cols:${id}`;
}

function readStored(id: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(storageKey(id));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const widths: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "number" && Number.isFinite(value)) {
        widths[key] = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, value));
      }
    }
    return widths;
  } catch {
    return {};
  }
}

function writeStored(id: string, widths: Record<string, number>) {
  try {
    localStorage.setItem(storageKey(id), JSON.stringify(widths));
  } catch {
    // Storage can be unavailable in private mode.
  }
}

function headerKey(th: HTMLTableCellElement, index: number) {
  const label = (th.dataset.colLabel || th.textContent || "").trim();
  return label || `col-${index}`;
}

function headersOf(table: HTMLTableElement) {
  return Array.from(table.querySelectorAll<HTMLTableCellElement>("thead th"));
}

function applyWidths(table: HTMLTableElement, widths: number[]) {
  const headers = headersOf(table);
  const total = widths.reduce((sum, width) => sum + width, 0);
  table.style.tableLayout = "fixed";
  table.style.width = `${total}px`;
  table.style.minWidth = "100%";
  table.classList.add("is-resized");
  headers.forEach((th, index) => {
    const width = widths[index];
    if (width == null) return;
    th.style.width = `${width}px`;
    th.style.minWidth = `${width}px`;
    th.style.maxWidth = `${width}px`;
  });
  table.querySelectorAll<HTMLTableCellElement>("tbody td").forEach((td) => {
    const row = td.parentElement as HTMLTableRowElement | null;
    if (!row || td.colSpan > 1) return;
    const width = widths[td.cellIndex];
    if (width == null) return;
    td.style.width = `${width}px`;
    td.style.minWidth = `${width}px`;
    td.style.maxWidth = `${width}px`;
  });
}

function clearWidths(table: HTMLTableElement) {
  table.style.tableLayout = "";
  table.style.width = "";
  table.style.minWidth = "";
  table.classList.remove("is-resized");
  table.querySelectorAll<HTMLTableCellElement>("th, td").forEach((cell) => {
    cell.style.width = "";
    cell.style.minWidth = "";
    cell.style.maxWidth = "";
  });
}

export default function ResizableMerchantTable({
  id,
  className,
  children,
}: {
  id: string;
  className?: string;
  children: ReactNode;
}) {
  const tableRef = useRef<HTMLTableElement>(null);
  const widthsRef = useRef<Record<string, number>>({});
  const defaultsRef = useRef<Record<string, number>>({});

  useLayoutEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    widthsRef.current = readStored(id);

    const snapshot = () =>
      headersOf(table).map((th) => Math.round(th.getBoundingClientRect().width));

    const sync = () => {
      const headers = headersOf(table);
      headers.forEach((th, index) => {
        const key = headerKey(th, index);
        th.dataset.colLabel = key;
        if (defaultsRef.current[key] == null && !table.classList.contains("is-resized")) {
          defaultsRef.current[key] = Math.round(th.getBoundingClientRect().width);
        }
        if (!th.querySelector(":scope > .merchant-col-resizer")) {
          const handle = document.createElement("span");
          handle.className = "merchant-col-resizer";
          handle.setAttribute("role", "separator");
          handle.setAttribute("aria-orientation", "vertical");
          handle.setAttribute("aria-label", `Resize ${key} column`);
          handle.title = "Drag to resize. Double-click to reset.";
          th.appendChild(handle);
        }
      });

      const stored = widthsRef.current;
      if (Object.keys(stored).length === 0) return;
      const widths = headers.map((th, index) => {
        const key = headerKey(th, index);
        return stored[key] ?? defaultsRef.current[key] ?? Math.round(th.getBoundingClientRect().width);
      });
      applyWidths(table, widths);
    };

    const persist = (widths: number[]) => {
      const next: Record<string, number> = {};
      headersOf(table).forEach((th, index) => {
        next[headerKey(th, index)] = widths[index];
      });
      widthsRef.current = next;
      writeStored(id, next);
    };

    const onPointerDown = (event: PointerEvent) => {
      const handle = (event.target as HTMLElement | null)?.closest?.(".merchant-col-resizer");
      if (!handle || !table.contains(handle)) return;
      const th = handle.parentElement as HTMLTableCellElement | null;
      if (!th) return;
      event.preventDefault();
      event.stopPropagation();

      const index = th.cellIndex;
      const startX = event.clientX;
      const startWidths = snapshot();
      const startWidth = startWidths[index];
      let widths = startWidths.slice();
      applyWidths(table, widths);

      handle.classList.add("is-active");
      table.classList.add("is-resizing");
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      const onMove = (move: PointerEvent) => {
        const next = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startWidth + (move.clientX - startX)));
        widths = widths.slice();
        widths[index] = Math.round(next);
        applyWidths(table, widths);
      };
      const onUp = () => {
        handle.classList.remove("is-active");
        table.classList.remove("is-resizing");
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        persist(widths);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    };

    const onDoubleClick = (event: MouseEvent) => {
      const handle = (event.target as HTMLElement | null)?.closest?.(".merchant-col-resizer");
      if (!handle || !table.contains(handle)) return;
      event.preventDefault();
      const th = handle.parentElement as HTMLTableCellElement | null;
      if (!th) return;
      const index = th.cellIndex;
      const key = headerKey(th, index);
      const widths = snapshot();
      widths[index] = defaultsRef.current[key] ?? widths[index];
      applyWidths(table, widths);
      persist(widths);
    };

    headersOf(table).forEach((th, index) => {
      defaultsRef.current[headerKey(th, index)] = Math.round(th.getBoundingClientRect().width);
    });
    sync();
    table.addEventListener("pointerdown", onPointerDown);
    table.addEventListener("dblclick", onDoubleClick);
    const observer = new MutationObserver(() => {
      if (table.classList.contains("is-resizing")) return;
      sync();
    });
    observer.observe(table, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      table.removeEventListener("pointerdown", onPointerDown);
      table.removeEventListener("dblclick", onDoubleClick);
      table.querySelectorAll(".merchant-col-resizer").forEach((node) => node.remove());
      clearWidths(table);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [id]);

  useLayoutEffect(() => {
    const table = tableRef.current;
    if (!table || Object.keys(widthsRef.current).length === 0) return;
    const widths = headersOf(table).map((th, index) => {
      const key = headerKey(th, index);
      return widthsRef.current[key] ?? defaultsRef.current[key] ?? Math.round(th.getBoundingClientRect().width);
    });
    applyWidths(table, widths);
  });

  return (
    <table ref={tableRef} className={className}>
      {children}
    </table>
  );
}
