"use client";

import { useLayoutEffect, useRef, useState, type Ref } from "react";
import { RadioHeader } from "@/components/practice/RadioHeader";
import { usePracticeVoice } from "@/components/practice/usePracticeVoice";
import { callText, compareReports, lastReports, rounds, type Attempt, type Choice } from "@/lib/practice/traffic";
import { Compass } from "./Compass";

const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium disabled:cursor-not-allowed";
const primary = button + " bg-accent-bright text-[#161207] hover:bg-[#ffcd68] disabled:bg-border-strong disabled:text-text";
const secondary = button + " border border-border-strong bg-surface hover:bg-surface-2 disabled:opacity-50";
const textAction = button + " mt-1 text-text-dim underline underline-offset-4 hover:text-text";
const hint = "text-sm leading-relaxed text-text-dim";
const title = "text-xl font-medium tracking-tight text-[#edf3f8] sm:text-2xl";

const panel = "@container min-w-0 md:col-start-2 md:row-start-1 md:self-end";
const actions = "md:col-start-2 md:row-start-2 md:self-start";

type Mode = "map" | "ear";
type Phase = "calls" | "replay" | "place" | "review";

// Remount for each call so old playback, errors and caption reveals cannot
// carry over. Only the fixed script goes to a local voice.
function CallStep({ round, mode, index, move, finish, showMap, heading }: {
  heading: Ref<HTMLHeadingElement>;
  round: typeof rounds[number];
  mode: Mode | "replay";
  showMap: () => void;
  index: number;
  move: (index: number) => void;
  finish: () => void;
}) {
  const { calls } = round;
  const lines = calls.map(callText);
  const { play, stop, line, error } = usePracticeVoice(lines);
  const [revealed, setRevealed] = useState(false);
  const [played, setPlayed] = useState(false);
  const byEar = mode === "ear";
  const last = index === calls.length - 1;
  const showText = !byEar || revealed || !!error;

  return (
    <>
      <div className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="label">{byEar ? "By ear" : mode === "replay" ? "Replay" : round.title}</p>
            <h2 ref={heading} tabIndex={-1} aria-describedby="traffic-caption" className={title + " mt-1"}>Call {index + 1} of {calls.length}</h2>
          </div>
          <button className={secondary} title={line === null ? "Use a local voice" : undefined} onClick={() => {
            if (line !== null) return stop();
            setPlayed(true);
            play(index, true);
          }}>
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
              <path d={line === null ? "M2 0L12 6L2 12Z" : "M1 1H11V11H1Z"} />
            </svg>
            {line === null ? "Play call" : "Stop audio"}
          </button>
        </div>
        {error && <p role="status" className="mt-2 text-sm text-accent-bright">{error}</p>}
        <div className={byEar ? "flex flex-wrap items-center justify-between" : undefined}>
          <div id="traffic-caption" aria-live="polite">
            {showText ? (
              <blockquote className="mt-2 border-l-2 border-[#78d9df] pl-3 leading-relaxed text-[#caf4f5] sm:mt-4 sm:text-lg">“{lines[index]}”</blockquote>
            ) : (
              <button className={textAction} onClick={() => setRevealed(true)}>Show text</button>
            )}
          </div>
          {byEar && <button className={textAction + " ml-auto"} onClick={showMap}>Switch to map</button>}
        </div>
      </div>
      <Compass positions={byEar ? [] : lastReports(calls.slice(0, index + 1))} highlight={byEar ? undefined : calls[index].aircraft} />
      <div className={actions}>
        <div className="flex flex-wrap gap-2">
          <button className={secondary} disabled={!index} onClick={() => move(index - 1)}>Previous</button>
          {(!last || mode !== "replay") && (
            <button className={primary + " flex-1"} disabled={!showText && !played} onClick={last ? finish : () => move(index + 1)}>
              {last ? "Freeze and place" : "Next call"}
            </button>
          )}
          {mode === "replay" && <button className={last ? primary + " flex-1" : secondary} onClick={finish}>Review</button>}
        </div>
        {mode !== "replay" && (
          <p className={hint + " mt-3"}>{byEar
            ? "Play each call or show its text. Aircraft stay hidden until you place them."
            : "Remember each aircraft’s last report. Freeze to hide the calls and place the aircraft from memory."}</p>
        )}
      </div>
    </>
  );
}

function Comparison({ results, heading }: {
  results: NonNullable<ReturnType<typeof compareReports>>;
  heading: Ref<HTMLHeadingElement>;
}) {
  return (
    <section aria-label="Comparison">
      <h2 ref={heading} tabIndex={-1} className={title}>Where did they last report?</h2>
      <table className="mt-3 w-full text-left text-sm @max-[16rem]:block">
        <thead className="text-xs text-text-dim @max-[16rem]:sr-only">
          <tr>
            <th className="py-2 font-medium">Aircraft</th>
            <th className="font-medium">You chose</th>
            <th className="font-medium">Last report</th>
          </tr>
        </thead>
        <tbody className="@max-[16rem]:block">
          {results.map(({ aircraft, area, number, choice }) => (
            <tr key={aircraft} className="border-t border-border @max-[16rem]:grid @max-[16rem]:pb-2">
              <th scope="row" className="py-3 font-medium">{aircraft}</th>
              <td>
                <span aria-hidden="true" className="hidden text-xs text-text-dim @max-[16rem]:block">You chose</span>
                {choice}
              </td>
              <td className="text-[#92e6eb]">
                <span aria-hidden="true" className="mt-1 hidden text-xs text-text-dim @max-[16rem]:block">Last report</span>
                {area} <span className="text-xs text-text-dim">Call {number}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {results.map(({ aircraft, number, earlierCall }) => earlierCall && (
        <p key={aircraft} className="mt-2 text-sm text-accent-bright">
          Your placement for {aircraft} matches call {earlierCall}. Call {number} updated it.
        </p>
      ))}
      <p className={hint + " mt-3"}>What could have changed since each report? Discuss with your instructor.</p>
    </section>
  );
}

export function TrafficRecall() {
  const [roundIndex, setRoundIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("calls");
  // Replay always shows the reports, without changing how the next round starts.
  const [mode, setMode] = useState<Mode>("map");
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState(0);
  const [attempt, setAttempt] = useState<Attempt>({});
  const pane = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  useLayoutEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    pane.current?.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [phase, index, mode]);

  const round = rounds[roundIndex];
  const lastRound = roundIndex === rounds.length - 1;
  const reports = lastReports(round.calls);
  const active = reports[selected].aircraft;
  const results = compareReports(round.calls, attempt);

  function go(next: Phase, at = 0) {
    setPhase(next);
    setIndex(at);
    moveFocus.current = true;
  }

  function start(next: Mode, nextRound = roundIndex) {
    setMode(next);
    setRoundIndex(nextRound);
    setAttempt({});
    setSelected(0);
    go("calls");
  }

  function place(choice: Choice) {
    const next = { ...attempt, [active]: choice };
    setAttempt(next);
    const pending = reports.findIndex(({ aircraft }) => !next[aircraft]);
    if (pending !== -1) setSelected(pending);
  }

  return (
    <main className="flex h-dvh flex-col">
      <RadioHeader>Round {roundIndex + 1} of {rounds.length}</RadioHeader>
      <div ref={pane} className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-5xl px-3 py-3 sm:px-6 sm:py-8">
          <h1 className="text-2xl font-medium tracking-tight text-[#edf3f8] sm:text-3xl">Traffic recall</h1>
          <p className="mt-1 text-xs text-text-dim sm:text-sm">Fictional field · North up · No live traffic</p>
          <div className="@container mt-3 grid grid-cols-1 gap-3 sm:gap-4 md:mt-8 md:grid-cols-2 md:gap-x-10 lg:gap-x-16">
            {phase === "place" ? (
              <>
                <section className={panel} aria-label="Your placements">
                  <h2 ref={heading} tabIndex={-1} className={title}>{results ? "Check your placements" : "Place " + active}</h2>
                  <p className={hint + " mt-1"}>{results ? "Select a name to edit, or compare." : "Pick a direction. Select a name to edit."}</p>
                  <p aria-live="polite" className="sr-only">
                    {reports.map(({ aircraft }) => attempt[aircraft] && aircraft + " " + attempt[aircraft] + ". ")}
                    {results ? "Ready to compare." : "Place " + active + "."}
                  </p>
                  <div className="mt-2 grid grid-flow-col auto-cols-fr gap-2 @max-[16rem]:grid-flow-row">
                    {reports.map(({ aircraft }, i) => (
                      <button key={aircraft} aria-pressed={selected === i} onClick={() => setSelected(i)}
                        className="min-h-14 rounded-lg border border-border-strong bg-surface text-sm hover:bg-surface-2 aria-pressed:border-accent aria-pressed:bg-accent-wash aria-pressed:text-accent-bright @max-[16rem]:flex @max-[16rem]:min-h-11 @max-[16rem]:flex-wrap @max-[16rem]:items-center @max-[16rem]:justify-between @max-[16rem]:px-2">
                        {aircraft}
                        <span className="block text-xs text-text-dim">{attempt[aircraft] ?? "Unplaced"}</span>
                      </button>
                    ))}
                  </div>
                </section>
                <Compass positions={reports.map(({ aircraft }) => ({ aircraft, area: attempt[aircraft] }))}
                  highlight={active} place={place} />
                <div className={actions + " flex flex-wrap gap-2"}>
                  <button className={secondary} onClick={() => place("Unsure")}>Unsure</button>
                  <button className={primary + " flex-1"} disabled={!results} onClick={() => go("review")}>Compare</button>
                </div>
              </>
            ) : phase === "review" ? (
              <>
                <div className={panel}>{results && <Comparison results={results} heading={heading} />}</div>
                <div className={actions + " grid grid-cols-2 gap-2 @max-[16rem]:grid-cols-1"}>
                  <button className={secondary} onClick={() => go("replay")}>Replay calls</button>
                  <button className={secondary} onClick={() => start("map")}>{mode === "ear" ? "Try with map" : "Try again"}</button>
                  <button className={secondary} onClick={() => start("ear")}>{mode === "ear" ? "Retry by ear" : "Try by ear"}</button>
                  <button className={primary} onClick={() => lastRound ? start("map", 0) : start(mode, roundIndex + 1)}>
                    {lastRound ? "Start over" : mode === "ear" ? "Next by ear" : "Next round"}
                  </button>
                </div>
                <Compass positions={reports} />
              </>
            ) : (
              <CallStep key={index} heading={heading} round={round} mode={phase === "replay" ? "replay" : mode} index={index}
                move={at => go(phase, at)} finish={() => go(phase === "replay" ? "review" : "place")}
                showMap={() => { setMode("map"); go("calls", index); }} />
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
