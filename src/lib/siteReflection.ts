/** How long a saved change takes to show on the public FinderB site. */
export type SiteWait = "15m" | "now" | "off" | "news";

export function siteWaitText(wait: SiteWait): string {
  switch (wait) {
    case "15m":
      return "On the FinderB site within 15 minutes.";
    case "now":
      return "On the FinderB site right away.";
    case "news":
      return "FinderB news pages follow publisher feeds and refresh within 15 minutes.";
    case "off":
      return "This does not change the public FinderB site.";
  }
}
