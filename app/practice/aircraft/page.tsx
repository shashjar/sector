import type { Metadata } from "next";
import { AircraftProfiles } from "./AircraftProfiles";

export const metadata: Metadata = {
  title: "Aircraft profiles · Sector",
  description: "Study your aircraft with your own panel photo and aircraft documents. Collect questions to review with your instructor.",
};

export default function AircraftPage() {
  return <AircraftProfiles />;
}
