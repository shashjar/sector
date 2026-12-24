import { instrumentAt } from "@/app/practice/flight/interior/assembly";
import { mountTraffic, type TrafficFrame } from "@/app/practice/flight/trafficView/layer";
import { stepNeighbors } from "@/lib/practice/flight/neighbors";
import { scan } from "@/lib/practice/flight/projection";
import { targets } from "@/lib/practice/flight/trafficView";
import { observer, recording, sample } from "@/lib/practice/flight/trafficView/study";
import { deferred, waitFor } from "./deferred";

async function run() {
  const root = document.getElementById("fixture")!;
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:320px;height:416px";
  root.append(canvas);
  const gpu = deferred(canvas);
  const shown: number[] = [];
  const seat = mountTraffic(canvas, (frame, read) => { if (read.visible) shown.push(frame.tick); });
  // A known target at Bravo. Vary yoke travel as an assist would, without
  // claiming this stationary observer is physically flying a maneuver.
  let { traffic } = recording("E", false)[18.75];
  const start = sample(observer("bravo", 18.75));
  const frame = (i: number): TrafficFrame => {
    if (i) traffic = stepNeighbors(traffic, traffic.tick + 1).neighbors;
    return { ...start, look: scan, tick: traffic.tick, targets: targets(traffic),
      controls: { ...start.controls, pitch: i * .05, roll: i * -.03 } };
  };
  const first = frame(0);
  const visible = (f: TrafficFrame) => seat.sight(f.targets, f.look)?.targets === f.targets;
  const { x, y } = canvas.getBoundingClientRect();
  const dial = () => {
    for (let j = 150; j < 330; j += 10) {
      if (instrumentAt(seat.pick(x + 160, y + j))?.id === "attitude") return j;
    }
    return null;
  };
  try {
    seat.show(first);
    await waitFor(() => seat.displaying(first));
    const initial = visible(first) && canvas.ariaBusy === "false";
    const at = dial();
    const second = frame(1);
    await gpu.hold(() => seat.show(second));
    let last = second, blocked = true;
    for (let step = 2; step <= 5; step++) {
      last = frame(step);
      seat.show(last);
      blocked &&= canvas.ariaBusy === "true" && !visible(first) && !visible(second) && !visible(last)
        && seat.surface(x + 160, y + (at ?? 200)) === "waiting";
    }
    await gpu.complete();
    const catchingUp = canvas.ariaBusy === "true" && seat.displaying(second) && !visible(second) && !visible(last)
      && seat.surface(x + 160, y + (at ?? 200)) === "waiting";
    await waitFor(() => seat.displaying(last));
    const recovered = canvas.ariaBusy === "false" && at !== null && at === dial() && visible(last) && !visible(first)
      && !seat.sight({ ...last.targets }, scan) && !seat.sight(last.targets, { ...scan });
    // Traffic and needles can continue moving without relocating controls.
    // A ready instrument pick says nothing about the newer traffic sample.
    const moving = { ...frame(6), controls: { ...last.controls },
      indications: { ...last.indications, rpm: 880 } };
    await gpu.hold(() => seat.show(moving));
    const steady = canvas.ariaBusy === "false" && at === dial() && !visible(last) && !visible(moving);
    await gpu.complete();
    await waitFor(() => seat.displaying(moving));
    return { initial, blocked, catchingUp, recovered, steady: steady && visible(moving), shown };
  } finally {
    seat.dispose();
  }
}

void run().then(result => { document.getElementById("fixture")!.textContent = JSON.stringify(result); });
