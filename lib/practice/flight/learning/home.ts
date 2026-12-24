import { mhz } from "../../avionics";
import type { Caption } from "../airtime";
import type { Task } from "../coach";
import { routeCom } from "../com";
import type { HomeView, Phase } from "../homePhase";
import type { Receipt, Scan, Support } from ".";

// Questions about priorities, never an interpretation of a clearance.
// The only input is the same projection a pilot already has. In particular
// do not inspect the scene graph, target list or controller's next event.
const before: Task = {
  id: "ramp", question: "What will you set up while the airplane is still parked?",
  hint: "Consider what you’ll want to hear, remember and check before you move.",
  example: "I’d find my position, check who I’m listening to and leave room to copy a change. I’ll stop and ask if I’m unsure of the route.",
};
const cold: Task = {
  id: "cold", question: "Which checks would you want to confirm before continuing?",
  hint: "Separate what you observed yourself from what still depends on a reference.",
  example: "I’d mark where the interruption happened and recheck anything that may have changed. I’d leave unresolved items open.",
};
const hold: Task = {
  id: "hold", question: "What would make you stay here?",
  hint: "Think about your location, the callsign you heard and the limit of any instruction.",
  example: "If I missed the addressee or part of the instruction, I’d stay stopped here and ask for clarification.",
};
const cruise: Task = {
  id: "cruise", question: "What could you prepare now?",
  hint: "Which jobs would compete for your attention closer to the field?",
  example: "I’d make room for the weather, check my radio setup and decide when to turn back. I’d keep flying and looking outside while I listen.",
};
const returned: Task = {
  id: "clear", question: "What can you confirm before moving again?",
  hint: "Check your position against the markings and what you actually heard.",
  example: "I’d verify where the entire airplane stopped, review my last call and resolve any gap in the taxi route before moving.",
};
const parked: Task = {
  id: "stand", question: "What would a second attempt teach you?",
  hint: "Choose one thing you could have prepared earlier.",
  example: "I’d try setting up my next frequency earlier, then compare how much radio work I had near the runway.",
};

function task(v: HomeView): Task | null {
  if (v.seat.limitation) return null;
  if (v.stage === "home") {
    if (v.seat.home.end) return null;
    if (v.seat.home.phase === "shutdown") return parked;
    return v.seat.home.phase === "stopped" ? returned : null;
  }
  // The return-plan stage can begin during an unfinished maneuver.
  // Only cruise has already passed the aircraft's steady-flight check.
  if (v.stage === "cruise") return cruise;
  if (v.stage === "hold") return hold;
  if (v.stage !== "ramp") return null;
  const { phase, starter, hold: location, surface } = v.seat;
  if (phase === "cold" && starter !== "cranking") return cold;
  if (phase === "ramp" && surface.parkingBrake) return before;
  return location && phase === "hold" ? { ...hold, id: "hold-" + location } : null;
}

function phase(v: HomeView) {
  if (v.stage === "inbound") {
    const { leg, circuit, goingAround } = v.seat.arrival;
    if (v.seat.arrival.landed) return "Touchdown";
    return "Return " + circuit + " · " + (goingAround ? "go-around" : leg === "joining" ? "inbound" : leg);
  }
  if (v.stage === "ramp") return v.seat.phase === "cold" ? "Cold cockpit" : "Ground · " + v.seat.phase;
  if (v.stage === "home") return "After landing · " + v.seat.home.phase;
  if (v.stage === "return") return "Return plan";
  return v.stage[0].toUpperCase() + v.stage.slice(1);
}

const surfaceAid: Record<Phase, string | null> = {
  rollout: "rollout", exit: "runway exit", braking: "braking",
  taxi: "taxi to Foxtrot", parking: "taxi to stand",
  stopped: null, foxtrot: null, shutdown: null,
};

function assistance(v: HomeView): Support[] {
  const control = (name: string): Support => ({ type: "control", name });
  if (v.stage === "home") {
    const { phase, end } = v.seat.home;
    const name = !end && surfaceAid[phase];
    return name ? [{ type: "pilot", name }] : [];
  }
  if (v.stage === "inbound") {
    const { guide, armed, positionHelp, leg } = v.seat.arrival;
    const active = guide === "join" && leg === "downwind" ? "downwind" : guide;
    const aids: Support[] = [];
    // A terminal projection clears the armed flag, even before takeover.
    if (guide !== "off" && !v.seat.limitation && !v.seat.arrival.landed) {
      aids.push({ type: armed ? "armed" : "pilot", name: active });
    }
    if (v.seat.leveling) aids.push(control("Level wings"));
    if (positionHelp !== "off") aids.push(control("Fix aid"));
    return aids;
  }
  const aids: Support[] = [];
  if (v.seat.turning) aids.push(control("Turn"));
  if (v.stage !== "ramp" && v.seat.leveling) aids.push(control("Level wings"));
  if (v.seat.settings.assist === "yoke") aids.push(control("Center yoke"));
  return aids;
}

const value = (n: number | null, unit: string) => n === null ? "—" : Math.round(n) + unit;

function receipt(line: Caption): Receipt {
  return { tick: line.tick, channel: mhz(line.channelKHz), text: [line.notice, line.text].filter(Boolean).join(" · ") };
}

export function scanHome(v: HomeView, after?: number): Scan {
  const { settings, reading, surface, ground, captions, busy, com } = v.seat;
  const { headingMagDeg, airspeedKt, altitudeFtMsl, rpm } = reading.readings;
  const { transmit, receive } = routeCom(com);
  const { pitch, roll, rudder, brake } = settings.controls;
  const candidate = task(v);
  const handling = !!(pitch || roll || rudder || brake || v.seat.turning || surface?.speedMps)
    || !candidate || (v.stage !== "ramp" && v.seat.leveling);
  const tx = transmit ? "TX " + mhz(transmit.channelKHz) : com.powered ? "No transmitter" : "Radio off";
  const rx = receive.map(row => mhz(row.channelKHz)).join(" + ");
  const line = captions.at(-1);
  // A live frame or text step may deliver more than one caption. Only
  // walk the new portion of the pilot's log, including equal-tick calls.
  let first = captions.length - 1;
  while (after !== undefined && first > 0 && captions[first - 1].tick > after) first--;
  return {
    task: candidate, handling, yoke: settings.assist ? "assist" : "pilot",
    radio: ground.busy || receive.some(row => busy.includes(row.channelKHz)),
    phase: phase(v), aids: assistance(v),
    routing: tx + (rx ? " · RX " + rx : "") + (ground.busy ? " · Sending" : ""),
    panel: [
      value(headingMagDeg, "°M"), surface ? surface.speedMps.toFixed(1) + " m/s ground" : value(airspeedKt, " kt"),
      value(altitudeFtMsl, " ft MSL"), value(rpm, " rpm"),
    ].join(" · "),
    heard: line ? receipt(line) : null,
    ...(first < captions.length - 1 && { earlier: captions.slice(first, -1).map(receipt) }),
  };
}
