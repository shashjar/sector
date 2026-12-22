import type { Metadata } from "next";
import { FlightDebrief } from "./FlightDebrief";

export const metadata: Metadata = {
  title: "Flight debrief · Sector",
  description: "Review a GPX flight track with your instructor, compare it to a planned route and record point-by-point feedback in this tab.",
};

export default function DebriefPage() {
  return <FlightDebrief />;
}
