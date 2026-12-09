"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { siteWaitText, type SiteWait } from "../lib/siteReflection";

export type ToastTone = "success" | "error" | "info";

type ToastItem = {
  id: number;
  message: string;
  tone: ToastTone;
  wait?: SiteWait;
};

type ToastContextValue = {
  toast: (message: string, tone?: ToastTone, wait?: SiteWait) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function AdminToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, tone: ToastTone = "info", wait?: SiteWait) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setItems((prev) => [...prev, { id, message, tone, wait }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, wait ? 7000 : 3200);
  }, []);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-20 right-4 z-[200] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2">
        {items.map((item) => (
          <div
            key={item.id}
            className={`pointer-events-auto rounded-lg border px-3 py-2 text-sm shadow-lg ${
              item.tone === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : item.tone === "error"
                  ? "border-rose-200 bg-rose-50 text-rose-900"
                  : "border-slate-200 bg-white text-slate-800"
            }`}
          >
            <p>{item.message}</p>
            {item.wait ? <p className="mt-1 text-xs font-medium">{siteWaitText(item.wait)}</p> : null}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useAdminToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      toast: (message: string, tone: ToastTone = "info", _wait?: SiteWait) => {
        if (tone === "error") {
          console.error(message);
        } else {
          console.log(message);
        }
      },
    };
  }
  return ctx;
}
