import type { Metadata } from "next";
import { BriefingLab } from "./BriefingLab";

export const metadata: Metadata = {
  title: "Briefing practice · Sector",
  description: "Work through a route weather exercise and explain what could change at each checkpoint and on the way home.",
};

export default function BriefingPage() {
  return <BriefingLab />;
}
