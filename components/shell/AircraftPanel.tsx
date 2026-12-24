import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { MapRef } from "react-map-gl/maplibre";

import { followAircraft } from "@/components/scope/followAircraft";
import type { Replay } from "@/components/scope/useReplay";
import type { Transmission } from "@/components/scope/useSegmenter";
import type { AircraftSelection, Contact, TrafficFrames } from "@/components/scope/useTraffic";
import type { TranscriptEntry } from "@/components/scope/useTranscripts";
import { TransmissionCard } from "./TransmissionCard";
import { usePreferences } from "./preferences";

/** Capture order is independent of request completion order. Keep one replay per clip. */
function historyFor(
  id: string,
  transmissions: Transmission[],
  transcripts: Map<string, TranscriptEntry>,
) {
  return transmissions.flatMap((clip) => {
    const entry = transcripts.get(clip.id);
    const turns = entry?.grounded?.filter((turn) => turn.match === "matched" && turn.aircraftId === id);
    if (!entry || !turns?.length) return [];
    return [{ clip, transcript: { ...entry, grounded: turns } }];
  });
}

export function AircraftPanel({
  selection, traffic, mapRef, transmissions, transcripts, replay, onClose, onFollow,
}: {
  selection: AircraftSelection;
  traffic: TrafficFrames;
  mapRef: React.RefObject<MapRef | null> | null;
  transmissions: Transmission[];
  transcripts: Map<string, TranscriptEntry>;
  replay: Replay;
  onClose: () => void;
  onFollow?: () => void;
}) {
  const current = useSyncExternalStore(traffic.subscribe, traffic.getSelection, traffic.getSelection);
  const contact = current?.aircraft.id === selection.id ? current : null;
  const [following, setFollowing] = useState(false);
  const { listenFirst } = usePreferences();
  const sheet = useRef<HTMLElement>(null);
  useEffect(() => {
    const map = mapRef?.current?.getMap();
    if (!following || !map || !sheet.current) return;
    return followAircraft(map, sheet.current, traffic, selection.id, () => setFollowing(false));
  }, [following, mapRef, selection.id, traffic]);
  const history = useMemo(
    () => historyFor(selection.id, transmissions, transcripts),
    [selection.id, transmissions, transcripts],
  );

  return (
    <section
      ref={sheet}
      aria-label="Aircraft details"
      className="absolute bottom-3 left-3 z-10 max-h-[calc(100%-4.25rem)] w-80 max-w-[calc(100%-1.5rem)] overscroll-contain overflow-y-auto rounded border border-border-strong bg-surface/95 shadow-lg backdrop-blur-sm @max-[520px]:max-h-[min(42%,calc(50%-0.75rem-20px))]"
    >
      <header className="sticky top-0 flex items-center gap-2 border-b border-border bg-surface px-3 py-2">
        <h2 className="truncate font-mono text-base text-accent-bright">
          {contact?.aircraft.callsign ?? selection.callsign}
        </h2>
        <span className="label mr-auto">{selection.id}</span>
        {contact && mapRef && (
          <button
            type="button"
            aria-pressed={following}
            aria-label="Follow aircraft"
            title={following ? "Stop following, or pan the map" : "Keep this aircraft in view"}
            onClick={() => {
              if (!following) onFollow?.();
              setFollowing(!following);
            }}
            className="h-8 shrink-0 rounded border border-border-strong px-2 text-xs text-text hover:bg-surface-2 aria-pressed:border-accent aria-pressed:text-accent-bright"
          >
            {following ? "Following" : "Follow"}
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close aircraft details"
          className="size-9 shrink-0 rounded text-sm hover:bg-surface-2 text-text-dim hover:text-text"
        >
          ✕
        </button>
      </header>

      {contact ? (
        <Details contact={contact} />
      ) : (
        <p role="status" className="px-3 py-3 text-sm text-accent-bright">No longer tracked</p>
      )}

      <h3 className="label border-y border-border bg-surface-2 px-3 py-2">
        {listenFirst ? "Recent exchanges hidden" : `Recent exchanges · ${history.length} ${history.length === 1 ? "clip" : "clips"}`}
      </h3>
      {listenFirst ? (
        <p className="px-3 py-3 text-[0.82rem] text-text-dim">Exit Listen first in the transcript panel to view matched exchanges.</p>
      ) : history.length ? (
        <ol className="max-h-72 overflow-y-auto">
          {history.map(({ clip, transcript }) => (
            <TransmissionCard
              key={clip.id}
              transmission={clip}
              transcript={transcript}
              playing={replay.playingId === clip.id}
              onToggle={replay.toggle}
            />
          ))}
        </ol>
      ) : (
        <p className="px-3 py-3 text-[0.82rem] text-text-dim">No recent clips matched this aircraft.</p>
      )}
    </section>
  );
}

function Details({ contact: { aircraft, position, ageSec } }: { contact: Contact }) {
  const estimated = position[0] !== aircraft.lon || position[1] !== aircraft.lat;
  const { altitudeFt, groundSpeedKt, trackDeg, verticalRateFpm } = aircraft;
  const altitude = altitudeFt === null ? null : `${altitudeFt.toLocaleString("en-US")} ft`;
  const track = trackDeg === null ? null : `${String(Math.round(trackDeg) % 360).padStart(3, "0")}°T`;
  const verticalSpeed = verticalRateFpm === null
    ? null : `${verticalRateFpm > 0 ? "+" : ""}${verticalRateFpm} ft/min`;
  const fields = [
    ["Position report", `${Math.floor(ageSec)}s ago`],
    ["Altitude", aircraft.onGround ? "Ground" : altitude],
    ["Track", track],
    ["Groundspeed", groundSpeedKt === null ? null : `${Math.round(groundSpeedKt)} kt`],
    ["Vertical speed", verticalSpeed],
    ["Squawk", aircraft.squawk],
    ["Registration", aircraft.registration],
    ["Type", aircraft.type],
  ];

  return (
    <>
      <details className="border-b border-border px-3 pt-1 text-[0.82rem]">
        <summary className="scroll-mt-14 cursor-pointer py-3 font-medium marker:text-accent-bright hover:text-accent-bright">
          {estimated ? "Estimated map position" : "Last reported position"}
        </summary>
        <p className="pt-1 pb-2 leading-4 text-text-dim">
          {estimated
            ? "Sector projects the symbol in a straight line using the last reported track and groundspeed. It can miss turns."
            : "The symbol marks the last reported point. The aircraft may have moved since then."}
        </p>
      </details>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 px-3 py-3">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt className="label">{label}</dt>
            <dd className="tnum mt-1 font-mono text-[0.82rem] text-text">{value ?? "—"}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
