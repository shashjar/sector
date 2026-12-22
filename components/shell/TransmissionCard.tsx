import type { Transmission } from "@/components/scope/useSegmenter";
import type { AircraftSelection } from "@/components/scope/useTraffic";
import type { TranscriptEntry, TranscriptTurn } from "@/components/scope/useTranscripts";
import { useNow } from "@/components/useNow";
import { findFeed } from "@/lib/feeds";

type SelectAircraft = (aircraft: AircraftSelection) => void;

export function TransmissionCard({
  transmission,
  transcript,
  playing,
  onToggle,
  onSelectAircraft,
}: {
  transmission: Transmission;
  transcript: TranscriptEntry | undefined;
  playing: boolean;
  onToggle: (transmission: Transmission) => void;
  onSelectAircraft?: SelectAircraft;
}) {
  // Ticks every second. Every card shares one clock.
  const now = useNow(1000);
  const ageSec =
    now === 0 ? 0 : Math.max(0, Math.round((now - transmission.receivedAt) / 1000));

  return (
    <li className="border-b border-border px-4 py-2.5 hover:bg-surface-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onToggle(transmission)}
          aria-pressed={playing}
          className={`flex items-center gap-2 rounded border px-2 py-1 font-mono text-[0.68rem] uppercase tracking-[0.08em] transition-colors ${
            playing
              ? "border-accent bg-accent-wash text-accent"
              : "border-border text-text-dim hover:border-border-strong hover:text-text"
          }`}
        >
          <span aria-hidden="true">{playing ? "■" : "▶"}</span>
          {playing ? "Stop" : "Replay"}
        </button>

        <span className="tnum shrink-0 font-mono text-[0.72rem] text-text-dim">
          {transmission.durationSec.toFixed(1)}s
        </span>

        <span className="tnum shrink-0 text-[0.72rem] text-text-faint">
          {now === 0 ? "" : formatAge(ageSec)}
        </span>
      </div>

      {transmission.noisePaused ? (
        <Note>Noise pause · replay only</Note>
      ) : transmission.reason === "max-length" ? (
        <p className="mt-1 text-[0.72rem] text-text-faint">
          Cut at the length limit — a stuck mic, or an unusually long exchange.
        </p>
      ) : null}

      <Transcript entry={transcript} mount={transmission.mount} onSelectAircraft={onSelectAircraft} />
    </li>
  );
}

/** Seconds while it still reads as recent, then minutes. */
function formatAge(seconds: number): string {
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.floor(minutes / 60)}h ago`;
}

/**
 * The transcript, or an account of why there isn't one.
 */
function Transcript({ entry, mount, onSelectAircraft }: {
  entry: TranscriptEntry | undefined;
  mount: string;
  onSelectAircraft?: SelectAircraft;
}) {
  if (entry?.status === "skipped") return null;

  if (entry?.status === "overflow") return <Note>Queue full · replay only</Note>;
  if (entry?.status === "queued") return <Note>Queued for transcription…</Note>;

  if (!entry || entry.status === "transcribing") {
    return <Note>Transcribing…</Note>;
  }

  if (entry.status === "failed") {
    return (
      <p className="mt-1.5 text-[0.75rem] leading-snug text-ifr">{entry.error}</p>
    );
  }

  if (!entry.raw) return <Note>No speech recognised</Note>;

  if (!entry.grounded?.length) {
    return (
      <>
        <p className="mt-1.5 text-[0.82rem] leading-snug text-text">{entry.raw}</p>
        {entry.status === "grounding" ? <Note>Matching to traffic…</Note> : null}
        {entry.error ? <Note>{entry.error}</Note> : null}
        {entry.grounded ? <Note>No transmission identified</Note> : null}
      </>
    );
  }

  const position = findFeed(mount)?.positions;
  const controller = position === "Ground" || position === "Tower" ? position : "Controller";
  return (
    <div className="mt-1.5 flex flex-col gap-2">
      {entry.grounded.map((grounded, index) => (
        <GroundedCard key={index} grounded={grounded} controller={controller} onSelectAircraft={onSelectAircraft} />
      ))}
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-1.5 text-[0.78rem] leading-snug text-text-dim">
      {children}
    </p>
  );
}

const matchReasons: Record<NonNullable<TranscriptTurn["matchReason"]>, string> = {
  no_identifier: "No callsign was identified in this part of the clip.",
  unclear_quote: "Couldn’t isolate a complete, unique callsign in the transcript.",
  no_candidates: "No eligible callsigns were available near the field when this clip arrived.",
  outside_set: "The proposed callsign wasn’t in this clip’s nearby traffic.",
  words_disagree: "The proposed aircraft’s callsign didn’t match the words in the transcript.",
  unresolved: "Couldn’t link these words to a nearby aircraft.",
};

function GroundedCard({
  grounded,
  controller,
  onSelectAircraft,
}: {
  grounded: TranscriptTurn;
  controller: string;
  onSelectAircraft?: SelectAircraft;
}) {
  const chips = instructionChips(grounded.instructions);
  const { aircraftId, callsign, suggestion } = grounded;
  const badge = "rounded-sm bg-accent-wash px-1.5 py-0.5 font-mono text-[0.68rem] tracking-[0.04em] text-accent-bright";

  return (
    <div className="border-l-2 border-border-strong pl-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`rounded-sm px-1.5 py-0.5 font-mono text-[0.62rem] uppercase tracking-[0.08em] ${
            grounded.speaker === "controller"
              ? "bg-accent-wash text-accent"
              : "bg-surface-2 text-text-dim"
          }`}
        >
          {grounded.speaker === "controller"
            ? controller
            : grounded.speaker === "aircraft"
              ? "Aircraft"
              : "Unknown"}
        </span>

        {suggestion ? (
          <span className="rounded-sm bg-accent-wash px-1.5 py-0.5 text-xs font-medium text-accent-bright">
            Suggested · {suggestion.callsign}?
          </span>
        ) : grounded.match === "ambiguous" ? (
          <span className="rounded-sm bg-accent-wash px-1.5 py-0.5 text-xs font-medium text-accent-bright">
            Ambiguous callsign
          </span>
        ) : grounded.match === "low_confidence" ? (
          <span className="tnum rounded-sm bg-accent-wash px-1.5 py-0.5 text-xs font-medium text-accent-bright">
            Low confidence · {grounded.callsign}? ({Math.round(grounded.confidence * 100)}%)
          </span>
        ) : grounded.match === "matched" && callsign && aircraftId && onSelectAircraft ? (
          <button
            type="button"
            title={`Show ${callsign} on the map`}
            className={`${badge} cursor-pointer underline decoration-accent/60 underline-offset-2 hover:bg-accent hover:text-bg`}
            onClick={() => onSelectAircraft({ id: aircraftId, callsign })}
          >
            {callsign}
          </button>
        ) : callsign ? (
          <span className={badge}>{callsign}</span>
        ) : (
          <span
            className="rounded-sm border border-border px-1.5 py-0.5 font-mono text-[0.62rem] uppercase tracking-[0.08em] text-text-dim"
          >
            Unmatched
          </span>
        )}
        {grounded.runwayUnverified ? (
          <span className="text-xs text-accent-bright">Unverified runway</span>
        ) : null}
        {grounded.instructionUnverified && (
          <span className="text-xs text-accent-bright">Unverified values hidden</span>
        )}
      </div>

      <p className="mt-1 text-[0.82rem] leading-snug text-text">
        {grounded.corrected === null ? (
          <><span className="mr-1 text-xs text-text-dim">Original</span> {grounded.original}</>
        ) : grounded.corrected}
      </p>

      {suggestion ? (
        <Note>
          “{grounded.callsignQuote}” matches a full ID {suggestion.sameClip
            ? "earlier in this clip."
            : `${suggestion.elapsedSec || "<1"}s earlier on this feed.`}
        </Note>
      ) : grounded.match === "ambiguous" ? (
        <Note>More than one nearby aircraft fits this callsign.</Note>
      ) : grounded.matchReason ? (
        <Note>{matchReasons[grounded.matchReason]}</Note>
      ) : null}

      {chips.length > 0 ? (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {chips.map((chip, index) => (
            <span
              key={index}
              className="tnum rounded-sm bg-surface-2 px-1.5 py-0.5 font-mono text-[0.64rem] tracking-[0.04em] text-text-dim"
            >
              {chip}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** What a controller actually said, reduced to the numbers worth glancing at. */
const INSTRUCTION_LABELS: Record<string, string> = {
  landing_clearance: "Cleared to land",
  takeoff_clearance: "Cleared for takeoff",
  line_up_and_wait: "Line up and wait",
  taxi: "Taxi",
  hold_short: "Hold short",
  heading: "Heading",
  altitude: "Altitude",
  speed: "Speed",
  squawk: "Squawk",
  frequency_change: "Frequency",
  traffic_advisory: "Traffic",
  readback: "Readback",
  other: "",
};

function instructionChips(
  instructions: TranscriptTurn["instructions"],
): string[] {
  const chips: string[] = [];
  for (const instruction of instructions) {
    const parts: string[] = [];
    const label = INSTRUCTION_LABELS[instruction.type] ?? instruction.type;
    if (label) parts.push(label);
    if (instruction.runway) parts.push(`RWY ${instruction.runway}`);
    if (instruction.headingDeg !== null)
      parts.push(`${String(Math.round(instruction.headingDeg)).padStart(3, "0")}°`);
    if (instruction.altitudeFt !== null)
      parts.push(`${instruction.altitudeFt.toLocaleString()} ft`);
    if (instruction.speedKt !== null) parts.push(`${instruction.speedKt} kt`);
    if (instruction.squawk) parts.push(instruction.type === "squawk" ? instruction.squawk : `SQ ${instruction.squawk}`);
    if (instruction.frequencyMhz !== null)
      parts.push(instruction.frequencyMhz.toFixed(3));
    if (parts.length > 0) chips.push(parts.join(" "));
  }
  return chips;
}
