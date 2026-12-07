import { getPublicSiteUrl } from "./site";

/** Ask the public site to drop cached contact, pricing, and feature flags. */
export async function notifySiteConfigOnSite(): Promise<void> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const secret = process.env.FINDERB_DISPATCH_SECRET?.trim();
  if (secret) headers["x-finderb-dispatch"] = secret;

  try {
    const res = await fetch(`${getPublicSiteUrl()}/api/site-config/revalidate`, {
      method: "POST",
      headers,
      body: "{}",
    });
    if (!res.ok) {
      console.warn("[site-config] website refresh failed", res.status);
    }
  } catch (error) {
    console.warn("[site-config] website refresh error", error);
  }
}
