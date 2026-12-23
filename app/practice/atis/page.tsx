import type { Metadata } from "next";
import { Atis } from "./Atis";

export const metadata: Metadata = {
  title: "ATIS practice · Sector",
  description: "Copy a simulated airport broadcast, rehearse your first call to Ground and check your notes.",
};

export default function AtisPage() {
  return <Atis />;
}
