import type { Transmission } from "@/components/scope/useSegmenter";
import type { Replay } from "@/components/scope/useReplay";
import type { Exchange } from "./readbacks";
import { ReadbackButton } from "./ReadbackButton";
import type { AircraftSelection } from "@/components/scope/useTraffic";
import type { FlagClip, ManualTranscription, TranscriptEntry, TranscriptTurn } from "@/components/scope/useTranscripts";
import { FlagButton } from "./FlagButton";
import { ClipRequest } from "./ClipRequest";
import { useNow } from "@/components/useNow";
import { findFeed } from "@/lib/feeds";
import { instructionChips } from "./instructionChips";
import { usePreferences } from "./preferences";
import { StudentNotes } from "./StudentNotes";
import { Wording } from "./Wording";
import { ListeningExercise } from "./ListeningExercise";
import { BookmarkButton, type Bookmarks } from "./SessionBookmarks";

type SelectAircraft = (aircraft: AircraftSelection) => void;

export function TransmissionCard({
  pair,
  replay,
  onFlag,
  bookmarks,
  manual,
  transmission,
  transcript,
  playing,
  onToggle,
  onSelectAircraft,
}: {
  pair?: Exchange;
  replay?: Replay;
  onFlag?: FlagClip;
  bookmarks?: Bookmarks;
  manual?: ManualTranscription;
  transmission: Transmission;
  transcript: TranscriptEntry | undefined;
  playing: boolean;
  onToggle: (transmission: Transmission) => void;
  onSelectAircraft?: SelectAircraft;
}) {
  // Ticks every second. Every card shares one clock.
  const now = useNow(1000);
  const { largeText, listenFirst } = usePreferences();
  const content = (
    <>
      <Transcript entry={transcript} mount={transmission.mount} onSelectAircraft={onSelectAircraft} />
      {pair && replay && (
        <ReadbackButton key={pair.instruction.clip.id} pair={pair} replay={replay} isReply={pair.reply.clip === transmission} />
      )}
    </>
  );
  const ageSec =
    now === 0 ? 0 : Math.max(0, Math.round((now - transmission.receivedAt) / 1000));

  return (
    <li className={`border-b border-border px-4 py-2.5 hover:bg-surface-2 ${largeText ? "[&_p]:text-base [&_p]:leading-relaxed" : ""}`}>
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

        <span className="tnum ml-auto shrink-0 text-[0.72rem] text-text-faint">
          {now === 0 ? "" : formatAge(ageSec)}
        </span>
        <span className="flex items-center">
          {onFlag && transcript?.status === "done" && transcript.raw && !listenFirst && (
            <FlagButton flag={transcript.flag} onSave={flag => onFlag(transmission.id, flag)} />
          )}
          {bookmarks && <BookmarkButton clip={transmission} bookmarks={bookmarks} />}
        </span>
      </div>

      {transmission.noisePaused ? (
        <Note>Noise pause · replay only</Note>
      ) : transmission.reason === "max-length" ? (
        <p className="mt-1 text-[0.72rem] text-text-faint">
          Cut at the length limit — a stuck mic, or an unusually long exchange.
        </p>
      ) : null}

      {listenFirst
        ? <ListeningExercise original={transcript?.raw} flag={transcript?.flag}>{content}</ListeningExercise>
        : content}
      {manual && <ClipRequest clip={transmission} entry={transcript} manual={manual} />}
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
        {entry.flag && (
          <p className="mt-1.5 text-xs leading-relaxed text-accent-bright">Flagged · {entry.flag}. Original text only.</p>
        )}
        <p className="mt-1.5 text-[0.82rem] leading-snug wrap-anywhere text-text">{entry.raw}</p>
        {entry.status === "grounding" ? <Note>Matching to traffic…</Note> : null}
        {entry.error ? <Note>{entry.error}</Note> : null}
        {entry.grounded ? <Note>No transmission identified</Note> : null}
      </>
    );
  }

  const position = findFeed(mount)?.positions;
  const controller = position && !position.includes(",") && /\btower\b/i.test(position) ? "Tower"
    : position && !position.includes(",") && /\bground\b/i.test(position) ? "Ground" : "Controller";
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
  const { student } = usePreferences();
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
          <span className="text-xs text-accent-bright">Unverified instruction details hidden</span>
        )}
      </div>

      <Wording key={grounded.original} original={grounded.original} corrected={grounded.corrected} />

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
      {student && <StudentNotes turn={grounded} />}
    </div>
  );
}
