import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { flightPreview } from "./preview";
import { Rehearsal } from "./Radio";

export const metadata: Metadata = {
  title: "Flight rehearsal · Sector",
  robots: { index: false },
};

// Keep the room's scroll area above the on-screen keyboard when supported.
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default function FlightPage() {
  if (!flightPreview) notFound();
  return <Rehearsal />;
}
