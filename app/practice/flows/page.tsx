import type { Metadata } from "next";
import { FlowTrainer } from "./FlowTrainer";

export const metadata: Metadata = {
  title: "Flow rehearsal · Sector",
  description: "Rehearse a flow from memory and compare your sequence to your own checklist, one item at a time.",
};

export default function FlowsPage() {
  return <FlowTrainer />;
}
