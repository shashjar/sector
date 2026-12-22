import type { Metadata } from "next";
import { Minimums } from "./Minimums";

export const metadata: Metadata = {
  title: "Personal minimums · Sector",
  description: "Compare fictional day VFR lesson conditions with your personal and instructor limits, then rehearse your decision.",
};

export default function MinimumsPage() {
  return <Minimums />;
}
