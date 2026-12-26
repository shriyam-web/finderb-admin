"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

const MIN_WIDTH = 56;
const MAX_WIDTH = 720;
/** A column that needs 10 units may take at most 15. */
const SLACK = 1.5;

function storageKey(id: string) {
  return `finderb-admin-merchant-cols:v2:${id}`;
}

function readStored(id: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(storageKey(id));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const widths: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "number" && Number.isFinite(value)) {
        widths[key] = clamp(value);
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

function clamp(value: number) {
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(value)));
}

function headerKey(th: HTMLTableCellElement, index: number) {
  const label = (th.dataset.colLabel || th.textContent || "").replace(/\s+/g, " ").trim();
  return label || `col-${index}`;
}

function headersOf(table: HTMLTableElement) {
  return Array.from(table.querySelectorAll<HTMLTableCellElement>("thead th"));
}

function ensureCols(table: HTMLTableElement, count: number) {
  let group = table.querySelector("colgroup");
  if (!group) {
    group = document.createElement("colgroup");
    table.insertBefore(group, table.firstChild);
  }
  while (group.children.length < count) group.appendChild(document.createElement("col"));
  while (group.children.length > count) group.lastElementChild?.remove();
  return Array.from(group.children) as HTMLTableColElement[];
}

function measureColumns(table: HTMLTableElement) {
  const headers = headersOf(table);
  const previous = {
    layout: table.style.tableLayout,
    width: table.style.width,
    minWidth: table.style.minWidth,
    maxWidth: table.style.maxWidth,
  };
  table.classList.add("is-measuring");
  table.style.tableLayout = "auto";
  table.style.width = "max-content";
  table.style.minWidth = "0";
  table.style.maxWidth = "none";
  table.querySelectorAll<HTMLTableColElement>("col").forEach((col) => {
    col.style.width = "max-content";
  });
  const widths = headers.map((th, index) => {
    let needed = th.scrollWidth;
    table.querySelectorAll<HTMLTableRowElement>("tbody tr").forEach((row) => {
      const cell = row.cells[index];
      if (!cell || cell.colSpan > 1) return;
      needed = Math.max(needed, cell.scrollWidth);
    });
    return clamp(Math.min(needed * SLACK, needed + 28));
  });
  table.classList.remove("is-measuring");
  table.style.tableLayout = previous.layout;
  table.style.width = previous.width;
  table.style.minWidth = previous.minWidth;
  table.style.maxWidth = previous.maxWidth;
  return widths;
}

function applyWidths(table: HTMLTableElement, widths: number[]) {
  const cols = ensureCols(table, widths.length);
  const total = widths.reduce((sum, width) => sum + width, 0);
  table.style.tableLayout = "fixed";
  table.style.width = `${total}px`;
  table.style.minWidth = `${total}px`;
  table.style.maxWidth = `${total}px`;
  table.classList.add("is-resized");
  cols.forEach((col, index) => {
    col.style.width = `${widths[index]}px`;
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
  const manualRef = useRef<Record<string, number>>({});
  const naturalRef = useRef<Record<string, number>>({});

  useLayoutEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    manualRef.current = readStored(id);
    let frame = 0;

    const widthsFor = () => {
      const natural = measureColumns(table);
      const headers = headersOf(table);
      headers.forEach((th, index) => {
        const key = headerKey(th, index);
        th.dataset.colLabel = key;
        naturalRef.current[key] = natural[index];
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
      return headers.map((th, index) => {
        const key = headerKey(th, index);
        return manualRef.current[key] ?? natural[index];
      });
    };

    const paint = () => {
      if (table.classList.contains("is-resizing")) return;
      applyWidths(table, widthsFor());
    };

    const persist = (widths: number[]) => {
      const next: Record<string, number> = { ...manualRef.current };
      headersOf(table).forEach((th, index) => {
        next[headerKey(th, index)] = widths[index];
      });
      manualRef.current = next;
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
      const widths = widthsFor();
      const startX = event.clientX;
      const startWidth = widths[index];
      applyWidths(table, widths);
      handle.classList.add("is-active");
      table.classList.add("is-resizing");
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      const onMove = (move: PointerEvent) => {
        widths[index] = clamp(startWidth + (move.clientX - startX));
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
      const key = headerKey(th, th.cellIndex);
      const next = { ...manualRef.current };
      delete next[key];
      manualRef.current = next;
      writeStored(id, next);
      paint();
    };

    paint();
    table.addEventListener("pointerdown", onPointerDown);
    table.addEventListener("dblclick", onDoubleClick);
    const observer = new MutationObserver(() => {
      if (table.classList.contains("is-resizing")) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(paint);
    });
    observer.observe(table.tBodies[0] || table, { childList: true });

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      table.removeEventListener("pointerdown", onPointerDown);
      table.removeEventListener("dblclick", onDoubleClick);
      table.querySelectorAll(".merchant-col-resizer").forEach((node) => node.remove());
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [id]);

  return (
    <table ref={tableRef} className={className}>
      {children}
    </table>
  );
}
