"use client";

import { useCallback, useEffect, useState } from "react";
import { ECOSYSTEM, type EcosystemState } from "../lib/ecosystemHealth";

type ProductHealth = {
  id: string;
  name: string;
  url: string;
  place: string;
  state: EcosystemState;
  ms: number | null;
  detail: string;
};

const STATE_LABEL: Record<EcosystemState, string> = {
  up: "Up",
  slow: "Slow",
  down: "Down",
};

function sessionToken(): string {
  try {
    const raw = localStorage.getItem("admin_session");
    return raw ? String((JSON.parse(raw) as { token?: string }).token || "") : "";
  } catch {
    return "";
  }
}

function clockLabel(iso: string | null): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export default function EcosystemHealth() {
  const [products, setProducts] = useState<ProductHealth[] | null>(null);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const response = await fetch("/api/admin/ecosystem-health", {
        headers: { "x-admin-session": sessionToken() },
        cache: "no-store",
      });
      const json = (await response.json().catch(() => null)) as {
        error?: string;
        checkedAt?: string;
        products?: ProductHealth[];
      } | null;
      if (!response.ok || !json?.products) {
        throw new Error(json?.error || "Could not check the ecosystem.");
      }
      setProducts(json.products);
      setCheckedAt(json.checkedAt || new Date().toISOString());
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not check the ecosystem.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rows: ProductHealth[] = products || ECOSYSTEM.map((product) => ({
    ...product,
    state: "down",
    ms: null,
    detail: error ? "Not checked" : "Checking",
  }));
  const answered = products ? products.filter((product) => product.state !== "down").length : null;
  const when = clockLabel(checkedAt);

  return (
    <section className="admin-card">
      <div className="admin-card-header flex-wrap !items-start gap-2 sm:!items-center">
        <div className="min-w-0">
          <h2 className="admin-card-title">FinderB Ecosystem</h2>
          <p className="admin-card-description">
            {error
              ? error
              : products
                ? `${answered} of ${products.length} answered${when ? ` · ${when}` : ""}`
                : "Checking the four public pages"}
          </p>
        </div>
        <button type="button" className="admin-btn-secondary !text-xs shrink-0" disabled={busy} onClick={() => void load()}>
          {busy ? "Checking" : "Check again"}
        </button>
      </div>
      <div className="admin-eco">
        {rows.map((product) => {
          const pending = !products && !error;
          const missed = !products && Boolean(error);
          const state = pending || missed ? "wait" : product.state;
          return (
            <div key={product.id} className="admin-eco-row">
              <div className="min-w-0">
                <a href={product.url} target="_blank" rel="noopener noreferrer" className="admin-eco-name">
                  {product.name}
                </a>
                <p className="admin-eco-place">{product.place}</p>
              </div>
              <div className="admin-eco-status">
                <strong className={`admin-eco-state is-${state}`}>
                  {pending ? "Checking" : missed ? "Not checked" : STATE_LABEL[product.state]}
                </strong>
                <span>{pending || missed || product.ms == null ? "—" : `${product.ms} ms`}</span>
              </div>
              <div className={`admin-eco-meter is-${state}`} aria-hidden>
                <span />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
