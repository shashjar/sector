import type { Metadata } from "next";
import { NavigationLog } from "./NavigationLog";

export const metadata: Metadata = {
  title: "Navigation log practice · Sector",
  description: "Check a hand-built navigation log against a wind triangle for each simulated cruise leg.",
};

export default function NavigationLogPage() {
  return <NavigationLog />;
}
