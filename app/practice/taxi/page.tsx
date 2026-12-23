import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { taxiPreview } from "./preview";
import { TaxiPractice } from "./TaxiPractice";

export const metadata: Metadata = {
  title: "Taxi route preview · Sector",
  robots: { index: false },
};

export default function TaxiPage() {
  if (!taxiPreview) notFound();
  return <TaxiPractice />;
}
