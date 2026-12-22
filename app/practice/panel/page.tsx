import type { Metadata } from "next";
import { PanelTrainer } from "./PanelTrainer";

export const metadata: Metadata = {
  title: "Cockpit photo practice · Sector",
  description: "Mark instruments and controls on your own cockpit photo. Practice finding them from memory, entirely on this device.",
};

export default function PanelPage() {
  return <PanelTrainer />;
}
