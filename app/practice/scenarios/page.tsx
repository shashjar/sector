import type { Metadata } from "next";
import { Scenarios } from "./Scenarios";

export const metadata: Metadata = {
  title: "Judgment scenarios · Sector",
  description: "Write a branching flight scenario, make a decision and replay it with one pressure changed.",
};

export default function ScenariosPage() {
  return <Scenarios />;
}
