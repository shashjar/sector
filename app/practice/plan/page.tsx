import type { Metadata } from "next";
import { PlanBuilder } from "./PlanBuilder";

export const metadata: Metadata = {
  title: "Lesson planner · Sector",
  description: "Organize your instructor’s notes into an editable draft for your next airplane lesson.",
};

export default function PlanPage() {
  return <PlanBuilder />;
}
