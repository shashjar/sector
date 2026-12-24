// Private excerpt of the Interrupted comparison in flight/anticipation.md.
// The calls are supplied text. No report or sighting is sent for the pilot.
import { scheduleAirtime, startAirtime, stepAirtime, type Airtime } from "../airtime";
import { advance, overDam, reading, type Flight } from "../airwork/flight";
import { commandCockpit, startCockpit, type CockpitCommand } from "../cockpit";
import { changeInstruments } from "../indications";
import { createSession, parked, type Model } from "../session";

const report = [
  ["Alder Bend information Alfa 1800Z.", 80], ["Wind calm.", 60],
  ["Visibility ten. Sky clear.", 80], ["Altimeter 29.92.", 60],
  ["Runway 27.", 60], ["Birds near river.", 60],
] as const;
const working = 122450, automatic = 124600;
export const airEnd = 2000;
export const pullTicks = 10;
type Cruise = Readonly<{
  flight: Flight;
  air: Airtime;
  assist: "yoke" | null;
  pull: number;
  stop: string | null;
}>;
type Command = Extract<CockpitCommand, { kind: "handoff" }> | { kind: "pull" };

type Traffic = "resolved" | "unresolved";

function opening(traffic: Traffic): Cruise {
  let flight = overDam();
  let indications = changeInstruments(flight.indications, {
    kind: "com", action: { kind: "tune", com: 2, dial: "kHz", direction: 1 },
  });
  indications = changeInstruments(indications, { kind: "com", action: { kind: "transfer", com: 2 } });
  indications = changeInstruments(indications, { kind: "com", action: { kind: "monitor", com: 2, on: true } });
  flight = { ...flight, indications };
  const com = indications.stack.com;
  let air = startAirtime();
  function send(start: number, text: string, duration: number, channelKHz = automatic) {
    air = scheduleAirtime(air, {
      id: start, tick: 0, channelKHz, text, source: channelKHz === automatic ? "atis" : "other",
    }, com, { start, duration });
  }
  // Two deliberately separated ATIS excerpts. No hidden retuning or
  // assumption that MON means the pilot understood either transmission.
  for (const start of [801, 1601]) {
    let tick = start;
    for (const [text, duration] of report) {
      send(tick, text, duration);
      tick += duration;
      if (tick === 1081) break;
    }
  }
  send(1001, "Skyhawk 734KT, traffic ahead.", 80, working);
  if (traffic === "resolved") send(1261, "Skyhawk 734KT, traffic no longer a factor.", 80, working);
  return { flight, air, assist: null, pull: 0, stop: null };
}

// Use the shared yoke interlock. This is only an owner and a short physical
// input. The airwork model advances the single engine, air and gauge state.
function control(w: Cruise, command: CockpitCommand) {
  const state = startCockpit("ready");
  return commandCockpit({
    ...state, systems: w.flight.systems, assist: w.assist,
    manual: { ...state.manual, parkingBrake: false, pitch: w.pull ? 0.5 : 0 },
  }, command, Math.hypot(...w.flight.air.groundMps.slice(0, 2)));
}

function fly(w: Cruise): Cruise {
  const moved = advance(w.flight, { ...w.flight.controls, pitch: w.pull ? 0.5 : 0 });
  if (moved.stop) return { ...w, stop: moved.stop };
  const { flight } = moved;
  const { air } = stepAirtime(w.air, flight.tick, flight.indications.stack.com);
  return { ...w, flight, air, pull: Math.max(0, w.pull - 1) };
}

const change: Model<Cruise, Command>["change"] = (world, action) => {
  if (action.source === "step") {
    const next = fly(world);
    return { world: next, suspend: !!next.stop };
  }
  if (action.source !== "pilot") return { world };
  const c = action.command;
  const next = control(world, c.kind === "pull" ? {
    kind: "control", frame: { source: "activation", actions: [{ kind: "hold", control: "pitch", value: 0.5 }] },
  } : c);
  if (!next) return { world, suspend: true };
  return {
    world: { ...world, assist: next.assist, pull: c.kind === "pull" ? pullTicks : 0 },
    evidence: [{ source: "pilot", kind: c.kind, entity: "yoke", data: { owner: next.assist ? "assist" : "pilot" } }],
  };
};

export function startCruise(run: string, traffic: Traffic) {
  let world = opening(traffic);
  for (let n = 0; n < 940; n++) world = fly(world);
  if (world.flight.tick !== 940 || world.air.history.length !== 2) throw new Error("Missing initial cruise copy");
  return createSession<Cruise, Command, never>(run, {
    ...parked, content: "coach-cruise-" + traffic, tick: world.flight.tick, world, change,
    release: w => w.pull ? { ...w, pull: 0 } : w,
  });
}

export function cruiseSeat(w: Cruise) {
  const { history } = w.air;
  const traffic = history.findLast(line => line.channelKHz === working);
  const weather = history.filter(line => line.channelKHz === automatic);
  const scan = reading(w.flight)!;
  return {
    scan, weather, traffic, received: history, assist: w.assist, stop: w.stop,
    radio: w.air.pending.some(slot => slot.start <= w.flight.tick && slot.transmission.channelKHz === working),
    unresolved: traffic?.tick === 1080,
    handling: w.flight.controls.pitch !== 0 || Math.abs(scan.vertical) >= 300 || Math.abs(scan.pitch - 3) >= 1.5,
  };
}
