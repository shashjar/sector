import type { BeforeSendEvent } from "@vercel/analytics/next";

// Deliberately opt in static pages only. Shared map coordinates, radio choices
// and any future dynamic identifiers do not belong in a page view.
const pages = new Set([
  "/", "/practice", "/practice/ksql", "/practice/ksql/kneeboard",
  ...["aircraft", "avionics", "briefing", "debrief", "flows", "maneuvers", "minimums", "navlog",
    "panel", "plan", "readiness", "route", "scenarios", "walkaround"].map(name => "/practice/" + name),
]);

export function pageView(event: BeforeSendEvent, origin: string): BeforeSendEvent | null {
  if (event.type !== "pageview") return null;
  try {
    const url = new URL(event.url, origin);
    if (url.origin !== origin || !pages.has(url.pathname)) return null;
    return { type: "pageview", url: origin + url.pathname };
  } catch {
    return null;
  }
}
