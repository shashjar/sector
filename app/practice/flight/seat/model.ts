// One stationary Trainer A and one radio. The exercise immobilizes the
// airframe independently of the brake handle. Motion belongs to taxi.
import { routeCom } from "@/lib/practice/flight/com";
import { observeGround } from "@/lib/practice/flight/ground";
import {
  changeInstruments, instrumentSeat, panelReading, startIndications, stepIndications,
  type Indications, type InstrumentCommand,
} from "@/lib/practice/flight/indications";
import type { SeatSnapshot } from "@/lib/practice/flight/interior/seat";
import {
  changeStation, observeStation, startStation, type GroundStation, type ParkedCommand, type ParkedEvent,
} from "@/lib/practice/flight/parkedLesson";
import { createSession, parked, type Evidence, type Model } from "@/lib/practice/flight/session";
import { startSurface } from "@/lib/practice/flight/surface";
import { prepareWeather } from "@/lib/practice/flight/weather";
import { calm } from "@/lib/practice/flight/weather/fixtures";
import {
  cockpitSeat, commandCockpit, releaseCockpit, startCockpit, stepCockpit, type CockpitCommand, type CockpitState,
} from "../cockpit/model";

const conditions = prepareWeather(calm);
if (!conditions.ok) throw new Error("Invalid ramp weather");
const weather = conditions.timeline[0];
const motion = { ...startSurface(), kind: "surface", curvatureRadPerM: 0 } as const;
const pose: SeatSnapshot["pose"] = {
  positionM: [motion.eastM, motion.northM, 0], headingTrueDeg: motion.headingTrueDeg,
  pitchDeg: motion.pitchDeg, bankDeg: 0,
};

type World = Readonly<{
  airplane: CockpitState;
  instruments: Indications;
  station: GroundStation;
}>;
export type SeatCommand = ParkedCommand | CockpitCommand | { kind: "instrument"; action: InstrumentCommand };

export function observeSeated({ airplane, instruments, station }: World) {
  const settings = cockpitSeat(airplane);
  const reading = instrumentSeat(instruments);
  const indications = panelReading(reading);
  const picture: SeatSnapshot | null = indications && {
    tick: instruments.tick, pose, weather, controls: settings.controls, indications,
  };
  return { ...observeStation(station, instruments.stack.com), settings, reading, picture };
}
export type Seated = ReturnType<typeof observeSeated>;

function equipment(world: World, action: InstrumentCommand) {
  const instruments = changeInstruments(world.instruments, action);
  if (instruments === world.instruments) return { world };
  const path = routeCom(instruments.stack.com).transmit;
  const evidence: Evidence[] = [{
    source: "pilot", kind: action.kind, entity: "id" in action ? action.id : "stack",
    data: { channelKHz: path?.channelKHz ?? null, mic: path?.com ?? null },
  }];
  return { world: { ...world, instruments }, evidence };
}

function radio(world: World, action: Parameters<typeof changeStation>[1], tick: number) {
  const result = changeStation(world.station, action, tick, world.instruments.stack.com);
  return { ...result, world: result.world === world.station ? world : { ...world, station: result.world } };
}

const change: Model<World, SeatCommand, ParkedEvent>["change"] = (world, action, tick) => {
  const { airplane, instruments, station } = world;
  if (action.source !== "step" && (station.brief || observeGround(station.ground).ended)) return { world };
  if (action.source === "model") return radio(world, action, tick);
  if (action.source === "step") {
    // The lamp and frequency display go dark before reception is resolved.
    // Restoring a receiver cannot reconstruct words missed during startup.
    const { state } = stepCockpit(airplane);
    const next = stepIndications(instruments, { tick, systems: state.systems, motion, weather });
    const result = radio({ airplane: state, instruments: next, station }, action, tick);
    if (instruments.stack.com.powered === next.stack.com.powered) return result;
    return {
      ...result,
      evidence: [{
        source: "aircraft", kind: "radio-power", entity: "stack", data: { on: next.stack.com.powered },
      }, ...(result.evidence ?? [])],
    };
  }

  const c = action.command;
  switch (c.kind) {
    case "control": case "handoff": {
      const next = commandCockpit(airplane, c, motion.speedMps);
      if (!next) return { world, suspend: true };
      return {
        world: { ...world, airplane: next },
        evidence: c.kind === "handoff" && next.assist !== airplane.assist
          ? [{ source: "pilot", kind: "handoff", entity: "yoke", data: { owner: c.yoke } }] : [],
      };
    }
    case "instrument": return equipment(world, c.action);
    case "com": return equipment(world, c);
    case "brief": case "call": case "note": case "copy":
      return radio(world, { source: "pilot", command: c }, tick);
    default: return { world };
  }
};

export function startSeated(run: string) {
  const airplane = startCockpit("ready");
  const instruments = startIndications({ tick: 0, systems: airplane.systems, motion, weather });
  return createSession<World, SeatCommand, ParkedEvent>(run, {
    ...parked, content: "seated", world: { airplane, instruments, station: startStation() }, change,
    release: world => ({ ...world, airplane: releaseCockpit(world.airplane) }),
  });
}
