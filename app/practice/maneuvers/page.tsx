import type { Metadata } from "next";
import { Deck } from "./Deck";

export const metadata: Metadata = {
  title: "Maneuver cards · Sector",
  description: "Brief a maneuver, picture a changing situation and review your response against FAA study material.",
};

export default function ManeuversPage() {
  return <Deck />;
}
