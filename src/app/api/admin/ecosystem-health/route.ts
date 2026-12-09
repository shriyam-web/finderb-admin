import { NextResponse } from "next/server";
import { readAdminSession } from "../../../../lib/adminSessionToken";
import {
  ECOSYSTEM,
  ecosystemDetail,
  ecosystemState,
} from "../../../../lib/ecosystemHealth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const TIMEOUT_MS = 8000;

async function probe(url: string): Promise<{ status: number; ms: number }> {
  const started = Date.now();
  const response = await fetch(url, {
    method: "GET",
    redirect: "follow",
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "user-agent": "FinderB-Admin-Health/1" },
  });
  await response.body?.cancel().catch(() => undefined);
  return { status: response.status, ms: Date.now() - started };
}

export async function GET(request: Request) {
  let session: ReturnType<typeof readAdminSession> = null;
  try {
    session = readAdminSession(request.headers.get("x-admin-session") || "");
  } catch {
    session = null;
  }
  if (!session) {
    return NextResponse.json({ error: "Sign in again to check the ecosystem." }, { status: 401 });
  }

  const products = await Promise.all(
    ECOSYSTEM.map(async (product) => {
      try {
        const result = await probe(product.url);
        const state = ecosystemState(result.status, result.ms);
        return {
          id: product.id,
          name: product.name,
          url: product.url,
          place: product.place,
          state,
          ms: result.ms,
          detail: ecosystemDetail(state, result.status),
        };
      } catch {
        return {
          id: product.id,
          name: product.name,
          url: product.url,
          place: product.place,
          state: "down" as const,
          ms: null,
          detail: "No answer",
        };
      }
    }),
  );

  return NextResponse.json({ checkedAt: new Date().toISOString(), products });
}
