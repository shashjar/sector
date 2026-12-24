import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { flightPreview } from "./preview";
import { Rehearsal } from "./Radio";

export const metadata: Metadata = {
  title: "Flight rehearsal · Sector",
  robots: { index: false },
};

export default function FlightPage() {
  if (!flightPreview) notFound();
  return <Rehearsal />;
}
