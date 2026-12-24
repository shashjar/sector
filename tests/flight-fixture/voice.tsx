import { createRoot } from "react-dom/client";
import { FlightVoice } from "@/app/practice/flight/FlightVoice";
import Outbound from "@/app/practice/flight/Outbound";
import { syntheticRig } from "@/lib/practice/flight/voiceSession/synthetic";

const { probe, rig } = syntheticRig(() => document.hidden);
declare global {
  interface Window {
    flightVoiceProbe: typeof probe;
    flightTypedOnly?: boolean;
  }
}
window.flightVoiceProbe = probe;
createRoot(document.getElementById("fixture")!).render(
  window.flightTypedOnly ? <Outbound chooser={null} /> : <FlightVoice rig={rig} />,
);
