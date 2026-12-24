import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import Cockpit from "@/app/practice/flight/interior/Cockpit";
import { Sight, type ReadSight } from "@/app/practice/flight/trafficView/sight";
import { observeInbound } from "@/lib/practice/flight/inboundPhase";
import { Pilot, words } from "@/lib/practice/flight/inboundPhase/replay";
import { forward } from "@/lib/practice/flight/projection";

// Sample the actual three-track encounter, without moving a target or
// choosing the lens from the other aircraft's true bearing.
const pilot = new Pilot();
function frame(pilot: Pilot) {
  const snapshot = observeInbound(pilot.world);
  if (snapshot.stage !== "inbound" || !snapshot.seat.picture) throw new Error("Missing measured seat");
  const { picture, targets } = snapshot.seat;
  return { picture, targets };
}
pilot.depart();
pilot.plan();
const second = new Pilot(pilot.session);
pilot.begin("normal");
pilot.quarry();
pilot.join();
pilot.midfield();
pilot.call(words.midpoint);
const downwind = frame(pilot);
// Keep the normal session untouched. Use the same pilot input schedule
// for the slow exit, beginning at the measured return plan.
second.begin("occupied");
second.quarry();
second.join();
second.midfield();
second.call(words.midpoint);
second.call(words.unseen);
second.approach();
second.until(() => second.air.positionM[0] < 1800);
if (!second.inbound.traffic.leader.occupies.includes("27")) throw new Error("Runway is clear");
const final = frame(second);

function Camera() {
  const ref = useRef<ReadSight>(null);
  const [approach, showFinal] = useState(false);
  const [message, set] = useState("");
  const { picture, targets } = approach ? final : downwind;
  function measure() {
    const scan = ref.current?.();
    set(scan?.targets === targets ? scan.pair.at(-1)?.limit ?? "" : "No sample");
  }
  return <>
    <button onClick={() => { showFinal(true); set(""); }}>On final</button>
    <button onClick={measure}>Read lens</button>
    <output aria-label="Plane resolves">{message}</output>
    <Sight value={ref}>
      <Cockpit seat={picture} traffic={targets} initialLook={forward} />
    </Sight>
  </>;
}

createRoot(document.getElementById("fixture")!).render(<Camera />);
