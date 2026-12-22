import type { Metadata } from "next";
import { Walkaround } from "./Walkaround";

export const metadata: Metadata = {
  title: "Walkaround practice · Sector",
  description: "Study exterior inspection clues on your own aircraft photos or try three illustrated stations. Compare observations with your instructor.",
};

export default function WalkaroundPage() {
  return <Walkaround />;
}
