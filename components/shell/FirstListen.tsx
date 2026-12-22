import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { TrafficFrames } from "@/components/scope/useTraffic";
import type { TunerState } from "@/components/scope/useTuner";
import type { MapStatus } from "@/components/scope/MapFallback";
import { feedsFor } from "@/lib/feeds";

export type Tour = "listening" | "traffic" | "complete";

interface Props {
  stage: Tour;
  change: (next: Tour | null) => void;
  airport?: string;
  aircraft?: string;
  tuner: TunerState;
  traffic: TrafficFrames;
  mapStatus: MapStatus;
  transcribing: boolean;
  showJfk?: () => void;
  skipAudio: () => void;
  pickTarget: () => boolean;
}

export function FirstListen({ stage, change, airport, aircraft, tuner, traffic, mapStatus, transcribing,
  showJfk, skipAudio, pickTarget }: Props) {
  const bar = useRef<HTMLElement>(null);
  const [miss, setMiss] = useState(false);
  const badge = useSyncExternalStore(traffic.subscribe, traffic.getBadge, traffic.getBadge);
  const selection = useSyncExternalStore(traffic.subscribe, () => traffic.getSelection()?.aircraft.id);
  const available = airport && feedsFor(airport)[0];
  useEffect(() => { bar.current?.focus(); }, []);
  const canPick = mapStatus === "ready" && badge.count > 0;
  const button = "min-h-9 shrink-0 rounded border border-accent/50 px-2 text-xs text-accent-bright hover:bg-accent-wash";

  function step() {
    if (stage === "complete") return {
      title: "Following started",
      text: "Pan to stop following. A lost signal also releases the map. " + (tuner.feed
        ? "Open Transcript to replay captured clips." : "Choose a receiver when you’re ready to listen."),
    };
    if (stage === "listening" && !tuner.feed) {
      if (!available) return {
        title: "1 / 4 · Find a busy field",
        text: "Search KJFK and open the airport, or use the shortcut. This step leaves audio off.",
        action: showJfk && <button className={button} onClick={showJfk}>Show KJFK</button>,
      };
      return {
        title: "2 / 4 · Tune in",
        text: `Select ${available.label} to hear LiveATC. ` + (transcribing
          ? "Transcribe sends clips for AI processing. To keep clips local, switch it off in Settings first."
          : "Check Transcribe in Settings to see whether clips will be sent for AI processing."),
        action: <button className={button} onClick={skipAudio}>Skip audio</button>,
      };
    }
    if (mapStatus === "unavailable") return {
      title: "3 / 4 · Map unavailable",
      text: "Retry the map to select an aircraft. Listening and replay are independent of map access.",
    };
    if (aircraft && selection === aircraft) return {
      title: "4 / 4 · Follow",
      text: "Choose Follow in aircraft details. The map will move with that target as new positions arrive.",
    };
    const radio = !tuner.feed ? "" : tuner.status === "blocked" ? "Choose Start listening to enable audio. "
      : tuner.status === "unavailable" ? "Receiver offline. You can still follow traffic. "
        : "Listen for a callsign. ";
    return {
      title: "3 / 4 · Select an aircraft",
      text: radio + (canPick
        ? miss ? "No target in the visible area. Pan or zoom out a little and try again."
          : "Select a target or its label on the map. A linked callsign in Transcript works too."
        : badge.status === "too-wide" ? "Zoom in to see traffic."
          : badge.status === "loading" ? "Waiting for traffic…"
            : badge.status === "empty" || badge.status === "ok" ? "No targets here. Check filters or try a different area."
              : "Traffic is unavailable. Check Aircraft display for the reason. Sector will retry."),
      action: canPick && <button className={button} onClick={() => setMiss(!pickTarget())}>Pick a target</button>,
    };
  }

  const { title, text, action } = step();
  return (
    <section aria-label="First listen" ref={bar} tabIndex={-1}
      className="flex max-h-[28dvh] shrink-0 items-start gap-2 overflow-auto border-b border-accent/30 bg-accent-wash px-3 py-2 focus:outline-none sm:items-center sm:gap-4 sm:px-5">
      <div className="min-w-0 flex-1" aria-live="polite">
        <span className="mr-3 text-[0.82rem] font-medium text-accent-bright">{title}</span>
        <span className="text-xs leading-relaxed text-text">{text}</span>
      </div>
      <div className="flex shrink-0 flex-col items-center gap-1 sm:flex-row sm:gap-3">
        {action}
        <button className="min-h-9 shrink-0 rounded px-1 text-xs text-text-dim hover:text-text" onClick={() => change(null)}>
          {stage === "complete" ? "Finish" : "End guide"}
        </button>
      </div>
    </section>
  );
}
