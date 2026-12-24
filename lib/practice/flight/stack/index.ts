import {
  stackControls, type DialId, type InstrumentCommand, type InstrumentSeat, type KeyId,
} from "../indications";
import { stackLayout, type StackId } from "../interior/panel";

export type StackReading = Pick<InstrumentSeat, "positions" | "selector" | "avionics">;
export type StackPaint = StackReading & Readonly<{ pressed: KeyId | null }>;
export type FrequencyId = "com1" | "com2" | "nav";

export function isStack(id: string): id is StackId {
  return stackLayout.some(part => part.id === id);
}

export function isControl(id: unknown): id is KeyId | DialId {
  return typeof id === "string" && Object.hasOwn(stackControls, id);
}

export function isKey(id: DialId | KeyId): id is KeyId {
  return stackControls[id].kind === "key";
}

export function positionLabel(selector: NonNullable<StackReading["selector"]>, count: number) {
  return selector.before === null ? "Leg " + (selector.leg! + 1)
    : selector.before === count ? "End" : "At " + (selector.before + 1);
}

export function atStop(id: DialId, degrees: number, direction: -1 | 1) {
  const limit = id === "mic" ? 22.5 : id === "mode" ? 45 : id === "volume" ? 135 : Infinity;
  return degrees * direction >= limit - 1e-8;
}

/** Follow the hand around a shaft in degrees clockwise from vertical. The
 * frozen plane belongs to this grip. Crossing the shaft or an ambiguous
 * jump sets a new bearing without inventing turns. Never unwrap an end stop. */
export function turning(id: DialId, position: number, initial: number | null) {
  let previous = initial, pending = 0;
  const step = stackControls[id].stepDeg;
  return (bearing: number | null): InstrumentCommand[] => {
    if (bearing === null || !Number.isFinite(bearing)) {
      previous = null;
      pending = 0;
      return [];
    }
    const delta = previous === null ? 0 : ((bearing - previous + 540) % 360) - 180;
    previous = bearing;
    if (Math.abs(delta) > 120) {
      pending = 0;
      return [];
    }
    pending += delta;
    const direction = pending < 0 ? -1 : 1;
    // Floating point projection of an exact detent can land just short.
    const count = Math.floor((Math.abs(pending) + 1e-8) / step);
    let moved = 0;
    for (; moved < count && !atStop(id, position, direction); moved++) position += direction * step;
    if (atStop(id, position, direction)) pending = 0;
    else pending -= moved * direction * step;
    if (!moved) return [];
    // Smooth volume uses a single absolute command, even for a fast sweep.
    if (id === "volume") return [{
      kind: "com", action: { kind: "volume", volume: Math.max(0, Math.round((position + 135) / step)) },
    }];
    return Array.from({ length: moved }, () => ({ kind: "turn", id, direction }));
  };
}
