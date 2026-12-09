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
  status: number | null;
  landed: string | null;
  meter: number;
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

function factLine(product: ProductHealth): string {
  if (product.status == null) return product.detail;
  const http = `HTTP ${product.status}`;
  return product.landed ? `${http} · lands on ${product.landed}` : http;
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
  const [limitNote, setLimitNote] = useState("");
  const [checksLeft, setChecksLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (manual: boolean) => {
    setBusy(true);
    try {
      const response = await fetch(manual ? "/api/admin/ecosystem-health?manual=1" : "/api/admin/ecosystem-health", {
        headers: { "x-admin-session": sessionToken() },
        cache: "no-store",
      });
      const json = (await response.json().catch(() => null)) as {
        error?: string;
        checkedAt?: string;
        checksLeft?: number | null;
        products?: ProductHealth[];
      } | null;
      if (response.status === 429) {
        setChecksLeft(0);
        setLimitNote(json?.error || "Both checks for today are used.");
        return;
      }
      if (typeof json?.checksLeft === "number") setChecksLeft(json.checksLeft);
      if (!response.ok || !json?.products) {
        throw new Error(json?.error || "Could not check the ecosystem.");
      }
      setProducts(json.products);
      setCheckedAt(json.checkedAt || new Date().toISOString());
      setError("");
      setLimitNote("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not check the ecosystem.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const rows: ProductHealth[] = products || ECOSYSTEM.map((product) => ({
    ...product,
    state: "down",
    ms: null,
    status: null,
    landed: null,
    meter: 0,
    detail: error ? "Not checked" : "Checking",
  }));
  const up = products ? products.filter((product) => product.state === "up").length : null;
  const slow = products ? products.filter((product) => product.state === "slow").length : null;
  const down = products ? products.filter((product) => product.state === "down").length : null;
  const slowest = products?.reduce<ProductHealth | null>((best, product) => {
    if (product.ms == null) return best;
    if (!best || best.ms == null || product.ms > best.ms) return product;
    return best;
  }, null);
  const when = clockLabel(checkedAt);
  const summary = products
    ? `${up} up · ${slow} slow · ${down} down${slowest?.ms != null ? ` · slowest ${slowest.ms} ms` : ""}${when ? ` · ${when}` : ""}`
    : "Checking the four public pages";
  const buttonLabel = busy
    ? "Checking"
    : checksLeft === 0
      ? "Used today"
      : checksLeft == null
        ? "Check again"
        : `Check again · ${checksLeft} left`;

  return (
    <section id="finderb-ecosystem" className="admin-card">
      <div className="admin-card-header flex-wrap !items-start gap-2 sm:!items-center">
        <div className="min-w-0">
          <h2 className="admin-card-title">FinderB Ecosystem</h2>
          <p className="admin-card-description">
            {error ? error : limitNote ? `${limitNote} ${summary}` : summary}
          </p>
        </div>
        <button
          type="button"
          className="admin-btn-secondary !text-xs shrink-0"
          disabled={busy || checksLeft === 0}
          onClick={() => void load(true)}
        >
          {buttonLabel}
        </button>
      </div>
      <div className="admin-eco">
        {rows.map((product) => {
          const pending = !products && !error;
          const missed = !products && Boolean(error);
          const state = pending || missed ? "wait" : product.state;
          const latency = pending || missed || product.ms == null ? "—" : `${product.ms}`;
          return (
            <article key={product.id} className={`admin-eco-cell is-${state}`}>
              <div className="admin-eco-cell-top">
                <a href={product.url} target="_blank" rel="noopener noreferrer" className="admin-eco-name">
                  {product.name}
                </a>
                <strong className={`admin-eco-state is-${state}`}>
                  {pending ? "Checking" : missed ? "Not checked" : STATE_LABEL[product.state]}
                </strong>
              </div>
              <p className="admin-eco-ms">
                {latency}
                {latency === "—" ? null : <span> ms</span>}
              </p>
              <p className="admin-eco-place">{product.place}</p>
              <p className="admin-eco-note">{pending || missed ? product.detail : factLine(product)}</p>
              <div className={`admin-eco-meter is-${state}`} aria-hidden>
                <span style={pending || missed ? undefined : { width: `${product.meter}%` }} />
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
