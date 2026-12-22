import distance from "@turf/distance";

import type { TrafficPicture } from "./adsb";
import type { Frequency, LonLat } from "./airspace";
import { livePositionAge } from "./aviation";
import { isAirbandFrequency, type Feed } from "./feeds";
import { runwaySpokenForms, spokenForms } from "./phonetics";

/**
 * What could plausibly be said on this frequency, right now.
 *
 * This is the whole idea of the grounding step. A transcription model asked
 * "what callsign was that?" is searching an unbounded space of letter
 * sequences, and it fails hardest on exactly that token. Handed the twenty or
 * thirty aircraft actually in the air, the same question becomes multiple
 * choice.
 *
 * The set is built fresh for every transmission because it is only true for a
 * moment — aircraft enter and leave, and a callsign that was valid two minutes
 * ago is not evidence about what was just said.
 */

export interface CallsignCandidate {
  /** Both identifiers for a target share its captured ADS-B address. */
  aircraftId: string;
  /** Flight ID or registration, as ADS-B reports it. */
  callsign: string;
  /** ICAO type code, used for the "Cessna three two lima" spoken form. */
  type: string | null;
  /** Every way a controller might say it. */
  spoken: string[];
  altitudeFt: number | null;
  onGround: boolean;
}

export interface RunwayCandidate {
  designator: string;
  spoken: string[];
  headingTrue: number;
}

export interface CandidateSet {
  /** The field being listened to, if known. */
  airport: string | null;
  /** What the controller calls themselves — "San Carlos Tower". */
  facility: string | null;
  callsigns: CallsignCandidate[];
  runways: RunwayCandidate[];
  frequencies: { role: string; mhz: number }[];
}

/** Aircraft beyond this range are dropped from the set. */
export const CALLSIGN_RADIUS_NM = 15;

/** Above this, an aircraft is overflying rather than talking to the tower. */
const CALLSIGN_CEILING_FT = 12000;

export interface TunedField {
  ident: string;
  position: LonLat;
  runways: { ident: string; headingTrue: number }[];
  frequencies: Frequency[];
}

export function buildCandidateSet(
  clip: { mount: string; receivedAt: number },
  feed: Feed | null,
  field: TunedField | null,
  picture: TrafficPicture | null,
): CandidateSet | null {
  // A late clip can arrive while a different mount at the same field is active.
  if (!feed || clip.mount !== feed.mount || field?.ident !== feed.airport) return null;

  const callsigns = picture?.aircraft
    .filter((target) => {
      if (livePositionAge(target, picture.fetchedAt, clip.receivedAt) === null) return false;
      const range = distance(field.position, [target.lon, target.lat], {
        units: "nauticalmiles",
      });
      if (range > CALLSIGN_RADIUS_NM) return false;
      if (target.onGround) return true;
      return target.altitudeFt === null || target.altitudeFt <= CALLSIGN_CEILING_FT;
    })
    .flatMap((target) => {
      const { id, callsign, registration, type, altitudeFt, onGround } = target;
      const names = [callsign];
      if (registration && registration.toUpperCase() !== callsign.toUpperCase()) {
        names.push(registration);
      }
      return names.map((name) => ({
        aircraftId: id,
        callsign: name,
        type,
        spoken: spokenForms(name, type),
        altitudeFt,
        onGround,
      }));
    })
    .filter((candidate) => candidate.spoken.length > 0) ?? [];

  return {
    airport: field.ident,
    facility: feed.label,
    callsigns,
    runways: runwayCandidates(field.runways),
    frequencies: field.frequencies
      .filter((frequency) => isAirbandFrequency(frequency.mhz))
      .map(({ description, mhz }) => ({ role: description, mhz })),
  };
}

export function runwayCandidates(
  ends: { ident: string; headingTrue: number }[],
): RunwayCandidate[] {
  return ends.map((end) => ({
    designator: end.ident,
    spoken: runwaySpokenForms(end.ident),
    headingTrue: end.headingTrue,
  }));
}

/**
 * Render the set for the model.
 */
export function describeCandidates(set: CandidateSet): string {
  const lines: string[] = [];

  if (set.facility) lines.push(`Facility: ${set.facility}`);
  if (set.airport) lines.push(`Airport: ${set.airport}`);

  if (set.runways.length > 0) {
    lines.push("", "Runways at this field:");
    for (const runway of set.runways) {
      lines.push(`  ${runway.designator} — spoken: ${runway.spoken.join(" / ")}`);
    }
  }

  if (set.frequencies.length > 0) {
    lines.push("", "Frequencies at this field:");
    for (const frequency of set.frequencies) {
      lines.push(`  ${frequency.mhz.toFixed(3)} ${frequency.role}`);
    }
  }

  lines.push("", `Callsigns currently in range (${set.callsigns.length}):`);
  if (set.callsigns.length === 0) {
    lines.push("  (none — no aircraft are being tracked near this field)");
  }
  // Group aliases in the prompt without making the address a selectable callsign.
  const numbers = new Map<string, number>();
  for (const candidate of set.callsigns) {
    const key = candidate.aircraftId ?? candidate.callsign;
    const number = numbers.get(key) ?? numbers.size + 1;
    numbers.set(key, number);
    const position = candidate.onGround
      ? "on the ground"
      : candidate.altitudeFt !== null
        ? `${candidate.altitudeFt} ft`
        : "altitude unknown";
    const type = candidate.type ? ` ${candidate.type}` : "";
    lines.push(
      `  Aircraft ${number}: ${candidate.callsign}${type} (${position}) — spoken: ${candidate.spoken.join(" / ")}`,
    );
  }

  return lines.join("\n");
}

/** An exact identifier can itself be shared by multiple aircraft. */
export function resolveCallsign(
  value: string | null,
  set: CandidateSet,
): CallsignCandidate | "ambiguous" | null {
  const key = value?.trim().toUpperCase();
  if (!key) return null;
  let match: CallsignCandidate | null = null;
  for (const candidate of set.callsigns) {
    if (candidate.callsign.trim().toUpperCase() !== key) continue;
    if (match && match.aircraftId !== candidate.aircraftId) return "ambiguous";
    match = candidate;
  }
  return match;
}
