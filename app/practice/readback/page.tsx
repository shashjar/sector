import type { Metadata } from "next";
import { ReadbackDrill } from "./ReadbackDrill";

export const metadata: Metadata = {
  title: "Readback practice · Sector",
  description: "Copy four fictional radio calls, rehearse your reply aloud and compare each detail with the script.",
};

export default function ReadbackPage() {
  return <ReadbackDrill />;
}
