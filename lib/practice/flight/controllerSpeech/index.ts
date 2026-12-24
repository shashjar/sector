// Alder Bend v1. An independent allowlist is intentional. If a script changes,
// the original caption still appears, but speech waits for a new review.
import { createPlayback, type Airtime, type Caption, type FakePlayer, type stepAirtime } from "../airtime";
import type { ComState } from "../com";
import { services } from "../fixtures/localLesson";

const ground = {
  G1: "Runway 27, taxi via Alpha, Bravo. Cross Runway 18 at Alpha. Hold short of Runway 27.",
  G2: "amended taxi instructions, taxi via Alpha, hold short of Runway 18.",
  G3: "cross Runway 18 at Alpha, taxi via Alpha, Bravo. Hold short of Runway 27 at Bravo.",
  charlieStop: "amended taxi instructions, taxi via Alpha, Charlie. Hold short of Runway 27 at Charlie.",
};
const cancel = "cancel takeoff clearance. Say intentions when able.";
const takeoff = "Runway 27, cleared for takeoff.";
const departure = {
  towerHold: "hold short of Runway 27.",
  towerLineUp: "Runway 27, line up and wait.",
  takeoff, towerTakeoff: takeoff,
  cancelLineUp: "cancel line up and wait. Say intentions when able.",
  cancelTakeoff: cancel, cancelTowerTakeoff: cancel,
};
const arrival = {
  continue: "continue.",
  land: "Runway 27, cleared to land.",
  goAround: "go around.",
  handoff: "contact Ground 121.700.",
};

// The host supplies the current controller revision, or the arrival order
// with its original issue ID. A withdrawal takes effect before reception.
export type ControllerOrder = keyof typeof ground | keyof typeof departure
  | Readonly<{ script: keyof typeof arrival; id: number }> | null;

function script(order: ControllerOrder) {
  if (typeof order === "string") {
    if (Object.hasOwn(ground, order)) {
      return { source: "ground", id: order, issued: null, words: ground[order as keyof typeof ground] } as const;
    }
    if (Object.hasOwn(departure, order)) {
      return { source: "tower", id: order, issued: null, words: departure[order as keyof typeof departure] } as const;
    }
  } else if (order && typeof order.script === "string" && Object.hasOwn(arrival, order.script)
    && Number.isSafeInteger(order.id) && order.id > 0) {
    return { source: "tower", id: order.script, issued: order.id, words: arrival[order.script] } as const;
  }
  return null;
}

type Script = NonNullable<ReturnType<typeof script>>;
export type ControllerLine = Readonly<{
  id: Script["id"]; speaker: string; caption: Caption; spoken: string;
}>;
export type VoiceFrame = ReturnType<typeof stepAirtime>;
export type VoiceStart = Pick<Airtime, "origin" | "tick">;
export type Settle = Parameters<FakePlayer>[1];
type Play = (line: ControllerLine, settle: Settle) => () => void;

function lineFor({ id, source, words }: Script, caption: Caption): ControllerLine {
  // Only constants from the list above can reach the device. Keep the
  // displayed original distinct, including every digit in the handoff.
  const spoken = "Skyhawk seven tree four Kilo Tango, " + words
    .replaceAll("Runway 27", "Runway two seven")
    .replaceAll("Runway 18", "Runway one eight")
    .replace("121.700", "one two one point seven zero zero");
  return { id, speaker: services[source].station, caption, spoken };
}

function request(frame: VoiceFrame, cue: Script) {
  const { air, captions, requests, deliveries } = frame;
  const { channelKHz } = services[cue.source];
  const text = "Skyhawk 734KT, " + cue.words;
  // Match the complete current delivery AND the exact audible caption.
  // Pending transmissions, received fragments and replay have no path here.
  const delivered = deliveries.some(({ transmission: tx, end, receipt }) =>
    receipt.status === "received" && end === air.tick + 1 && tx.source === cue.source
    && tx.channelKHz === channelKHz && tx.text === text
    && (cue.issued === null ? "revision" in tx && tx.revision === cue.id
      : "issued" in tx && tx.issued === cue.issued));
  return delivered ? requests.find(({ caption: c }) => c.notice === null && c.text === text
    && c.channelKHz === channelKHz && c.tick === air.tick && captions.includes(c)) : undefined;
}

/** Call on each committed radio step. One active controller at
 * a time. A changed order cancels even before new words reach the receiver.
 * The SEC-049 player checks caption history, route generations and busy time. */
export function controllerInterval(initial: VoiceStart, signal: AbortSignal, play: Play) {
  const { origin } = initial;
  let tick = initial.tick;
  let active: { cue: Script; player: ReturnType<typeof createPlayback> } | null = null;
  function change(frame: VoiceFrame, com: ComState, order: ControllerOrder) {
    if (signal.aborted || frame.air.origin !== origin || frame.air.tick < tick) return;
    const cue = script(order);
    if (!cue || active?.cue.id !== cue.id || active.cue.issued !== cue.issued) {
      active?.player.close();
      active = cue && {
        cue,
        player: createPlayback({ origin, tick }, signal, (caption, settle) => play(lineFor(cue, caption), settle)),
      };
    }
    tick = frame.air.tick;
    if (!active) return;
    const selected = request(frame, active.cue);
    active.player.update({ ...frame, requests: selected ? [selected] : [] }, com);
  }
  return change;
}
