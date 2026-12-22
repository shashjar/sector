import type { Metadata } from "next";
import { Kneeboard } from "@/components/practice/kneeboard/Kneeboard";

export const metadata: Metadata = {
  title: "KSQL practice kneeboard · Sector",
  description: "Prepare and print a one-page study sheet for the San Carlos pattern simulation.",
};

export default function KneeboardPage() {
  return <Kneeboard />;
}
