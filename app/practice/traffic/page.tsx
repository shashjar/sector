import type { Metadata } from "next";
import { TrafficRecall } from "./TrafficRecall";

export const metadata: Metadata = {
  title: "Traffic recall · Sector",
  description: "Recall where each aircraft last reported around a fictional field, then replay the simulated calls.",
};

export default function TrafficPage() {
  return <TrafficRecall />;
}
