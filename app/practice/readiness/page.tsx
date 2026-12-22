import type { Metadata } from "next";
import { ReadinessQuiz } from "./ReadinessQuiz";

export const metadata: Metadata = {
  title: "Readiness quiz · Sector",
  description: "Practice six preflight questions about your pilot role, airplane, records and equipment. Review uncertainty with an instructor.",
};

export default function ReadinessPage() {
  return <ReadinessQuiz />;
}
