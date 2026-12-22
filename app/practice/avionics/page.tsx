import type { Metadata } from "next";
import { Avionics } from "./Avionics";

export const metadata: Metadata = {
  title: "Avionics practice · Sector",
  description: "Tune simulated radios, adjust headset routing, set a transponder and amend a GPS route.",
};

export default function AvionicsPage() {
  return <Avionics />;
}
