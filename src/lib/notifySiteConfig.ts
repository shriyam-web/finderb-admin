import { getPublicSiteUrl } from "./site";

/** Ask the public site to drop cached contact, pricing, and feature flags. */
export async function notifySiteConfigOnSite(): Promise<boolean> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const secret = process.env.FINDERB_DISPATCH_SECRET?.trim();
  if (secret) headers["x-finderb-dispatch"] = secret;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(`${getPublicSiteUrl()}/api/site-config/revalidate`, {
        method: "POST",
        headers,
        body: "{}",
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return true;
      console.warn("[site-config] website refresh failed", res.status);
    } catch (error) {
      console.warn("[site-config] website refresh error", error);
    }
  }
  return false;
}
