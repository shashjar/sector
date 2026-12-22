import type { Metadata } from "next";
import { PracticeRoom } from "@/components/practice/PracticeRoom";

export const metadata: Metadata = {
  title: "San Carlos pattern practice · Sector",
  description: "Rehearse a scripted, instructor-supervised training flight at San Carlos. No live radio or microphone required.",
};

export default function PracticePage() {
  return <PracticeRoom />;
}
