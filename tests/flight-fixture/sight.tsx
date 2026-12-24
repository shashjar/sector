import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import Cockpit from "@/app/practice/flight/interior/Cockpit";
import { Sight, type ReadSight } from "@/app/practice/flight/trafficView/sight";
import { forward } from "@/lib/practice/flight/projection";
import { targets } from "@/lib/practice/flight/trafficView";
import { observer, recording, sample } from "@/lib/practice/flight/trafficView/study";

const seat = sample(observer("bravo", 18.75));
const outbound = targets(recording("E", false)[18.75].traffic);
const arrival = {
  tick: outbound.tick,
  shapes: [outbound.shapes[0], { positionM: [26000, 10000, 800], headingTrueDeg: 270 }, outbound.shapes[1]],
} as const;

function Camera() {
  const read = useRef<ReadSight>(null);
  const [message, set] = useState("");
  const [enter, change] = useState(false);
  const traffic = enter ? arrival : outbound;
  function measure() {
    const scan = read.current?.();
    set(scan?.targets === traffic ? scan.pair.map(p => p.limit).join("/") : "No sample");
  }
  return <>
    <button onClick={() => change(!enter)}>Change roster</button>
    <button onClick={measure}>Sample</button>
    <output aria-label="Rendered targets">{message}</output>
    <Sight value={read}>
      <Cockpit seat={seat} traffic={traffic} initialLook={{ ...forward, downDeg: 6 }} />
    </Sight>
  </>;
}

createRoot(document.getElementById("fixture")!).render(<Camera />);
