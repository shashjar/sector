"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { pageView } from "@/lib/pageView";

function beforeSend(event: BeforeSendEvent) {
  if (navigator.webdriver) return null;
  return pageView(event, window.location.origin);
}

export function PageAnalytics() {
  return <Analytics beforeSend={beforeSend} />;
}
