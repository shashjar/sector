"use client";

import Link from "next/link";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { distanceLabel } from "@/lib/measure";
import { downloadStudyFile } from "@/lib/practice/download";
import { analyzeTrack, formatNotes, gapSeconds, planLegs, stamp, type Annotation, type Flight, type Notes } from "@/lib/practice/debrief";
import { limits, readFlight, readGpx, readPlan } from "@/lib/practice/gpx";
import { example } from "./example";
import { button, FilePicker } from "./FilePicker";
import { TrackChart } from "./TrackChart";
import { Timeline } from "./Timeline";
import { PointDetails } from "./PointDetails";

function Guidance() {
  return (
    <details className="mt-5 border-t border-border pt-1 text-[0.8125rem] leading-relaxed text-text-dim">
      <summary className="cursor-pointer py-3 text-sm font-medium text-text">How to read this debrief</summary>
      <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-2 @2xl:gap-6">
        <div className="space-y-3">
          <p>Use a single <a className="underline underline-offset-4" href="https://www.topografix.com/GPX/1/1/" target="_blank" rel="noreferrer">GPX track</a> with one or more segments. An optional plan must be one GPX route (rte) with at least two points. Very detailed files with over 200,000 XML tags need a shorter export.</p>
          <p>Samples follow file order. Times need Z or a UTC offset. Elevation converts GPX meters to feet. Its vertical reference and accuracy are unknown.</p>
          <p>A new segment, lost GPS fix, missing or non-increasing time, or more than {gapSeconds} seconds between samples breaks the line. The time threshold is a review aid. Shorter gaps can still hide changes.</p>
        </div>
        <div className="space-y-3">
          <p>The sketch uses a local projection centered on the first point. Shapes can distort far from the start. Distance is horizontal on a spherical Earth, in nautical miles. Planned courses start relative to true north.</p>
          <p>Track distance sums connected sample pairs only. A line between samples cannot establish the actual path, actions or clearances. Review uncertainties with your instructor.</p>
          <p>Sector makes no map requests from this page. Files and notes stay in memory until you leave or reload. A downloaded text file remains on your device.</p>
        </div>
      </div>
    </details>
  );
}

function FileError({ message }: { message: string }) {
  const warning = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const active = document.activeElement;
    if (active === document.body || active?.hasAttribute("data-gpx-picker")) {
      warning.current?.scrollIntoView({ block: "nearest" });
    }
  }, [message]);
  return <p ref={warning} role="alert" className="my-2 text-sm text-[#ffa8a5]">{message}</p>;
}

function Introduction({ load, busy, error, demo }: { load: (file: File) => void; busy: boolean; error: string; demo: () => void }) {
  return (
    <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-[1.4fr_1fr]">
      <section className="rounded-xl border border-border-strong bg-surface p-[16px] @lg:p-7">
        <h2 className="text-lg font-medium text-[#edf3f8]">Open your recording</h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-text-dim">Choose a GPX file with one recorded track. You can include a planned route in the same file or open it separately afterward.</p>
        <div className="mt-6">
          <FilePicker label="Choose GPX track" primary busy={busy} load={load} />
          {busy && <p role="status" className="mt-2 text-sm">Reading your recording…</p>}
          {error && <FileError message={error} />}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-text-dim">{limits}</p>
      </section>
      <section className="flex flex-col items-start rounded-xl border border-border bg-surface p-[16px] @lg:p-7">
        <svg viewBox="0 0 280 75" className="mb-3 h-16 max-w-full" aria-hidden="true" fill="none">
          <path d="M6 64L125 10 272 49" stroke="#ffc457" strokeWidth="2.5" strokeDasharray="8 5" />
          <path d="M6 64L82 29M96 23Q123 6 135 19C170 55 175 69 220 43Q234 37 272 50" stroke="#5ee2e9" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M96 15l8 8 -8 8 -8 -8Z" fill="#0d1721" stroke="#ffa8a5" strokeWidth="2.5" />
          <circle cx="176" cy="53" r="8" stroke="white" strokeWidth="2" />
        </svg>
        <h2 className="font-medium text-[#edf3f8]">Explore a sample flight</h2>
        <p className="mt-1 mb-4 text-sm leading-relaxed text-text-dim">Study a synthetic track with a 90-second gap and a turn away from the planned route.</p>
        <button className={button + " mt-auto"} disabled={busy} onClick={demo}>Try example</button>
      </section>
    </div>
  );
}

const metric = "flex flex-wrap items-baseline justify-between gap-x-[6px] @min-[19rem]:block";

function Review({ flight, demo, update, clear }: {
  flight: Flight;
  demo: boolean;
  update: (flight: Flight) => void;
  clear: () => void;
}) {
  const { samples, plan, skipped } = flight;
  const [index, setIndex] = useState(demo ? 20 : 0);
  const [notes, setNotes] = useState<Notes>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const slider = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);

  const track = useMemo(() => analyzeTrack(samples), [samples]);
  const legs = useMemo(() => planLegs(plan), [plan]);
  const planned = legs.reduce((sum, leg) => sum + leg.miles, 0);
  const annotated = Object.keys(notes).map(Number).filter((i) => notes[i].text.trim() || notes[i].gap);

  function jump(i: number) {
    setIndex(i);
    slider.current?.focus({ preventScroll: true });
    slider.current?.scrollIntoView({ block: "center" });
  }

  function change(note: Annotation) {
    const next = { ...notes };
    if (note.text || note.gap) next[index] = note;
    else delete next[index];
    setNotes(next);
  }

  function download() {
    downloadStudyFile("sector-debrief.txt", "text/plain;charset=utf-8", formatNotes(samples, track, notes, demo));
  }

  async function loadPlan(file: File) {
    setError("");
    setBusy(true);
    try {
      const plan = readPlan(await readGpx(file));
      update({ ...flight, plan });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to read that plan.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="mb-[8px] flex flex-wrap items-center justify-between gap-x-2 @lg:mb-4">
        <h2 ref={title} tabIndex={-1} className="font-medium leading-tight text-[#edf3f8]">{demo ? "Synthetic example" : "Your recording"}</h2>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-[4px]">
          {!demo && <FilePicker label={legs.length ? "Replace GPX plan" : "Add GPX plan"} load={loadPlan} busy={busy} />}
          {!demo && !!legs.length && (
            <button disabled={busy} className="min-h-[44px] text-sm text-text-dim hover:text-text" onClick={() => {
              update({ ...flight, plan: [] });
              setError("");
            }}>Remove plan</button>
          )}
          <button disabled={busy} className="min-h-[44px] text-sm text-text-dim hover:text-text" onClick={clear}>Start over</button>
        </div>
      </div>
      {busy && <p role="status" className="mb-4 text-sm">Reading the plan…</p>}
      {error && <FileError message={legs.length ? error + " Your previous plan is still shown." : error} />}
      <div className="grid grid-cols-1 items-start gap-4 @5xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <section aria-label="Track comparison" className="overflow-hidden rounded-xl border border-border-strong bg-surface">
            <dl className="tnum grid gap-x-2 p-[12px] text-xs text-text-dim @min-[19rem]:grid-cols-[1fr_1fr_auto] @lg:p-4">
              <div className={metric}><dt>Connected</dt><dd className="text-sm font-medium text-[#5ee2e9] @lg:text-base">{track.miles === null ? "Unknown" : distanceLabel(track.miles)}</dd></div>
              <div className={metric}><dt>Plan</dt><dd className="text-sm font-medium text-[#ffc457] @lg:text-base">{legs.length ? distanceLabel(planned) : "None"}</dd></div>
              <div className={metric}><dt>Gaps</dt><dd className="text-sm font-medium text-text @lg:text-base">{track.gaps.length}</dd></div>
            </dl>
            <TrackChart samples={samples} track={track} legs={legs} annotated={annotated} index={index} choose={setIndex} />
            <div className="p-[12px] @lg:p-4">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-text-dim">
                <label className="tnum text-sm text-text" htmlFor="sample">Point {index + 1} of {samples.length}</label>
                <span>Tap the sketch or slide by point.</span>
              </div>
              <input ref={slider} id="sample" type="range" className="h-11 w-full cursor-pointer accent-accent-bright"
                min={1} max={samples.length} value={index + 1} aria-valuetext={`Point ${index + 1} · ${stamp(samples[index])}`}
                onChange={(event) => setIndex(event.target.valueAsNumber - 1)} />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button className={button} disabled={index === 0} onClick={() => setIndex(index - 1)}>← Previous</button>
                <button className={button} disabled={index === samples.length - 1} onClick={() => setIndex(index + 1)}>Next →</button>
              </div>
              <div className="mt-3 space-y-1 text-xs leading-relaxed text-text-dim">
                {!!track.gaps.length && <p className="text-[#ffa8a5]">Gaps are excluded from distance. The full path is unknown.</p>}
                {!!skipped && <p>{skipped} sample{skipped !== 1 && "s"} with no GPS fix omitted.</p>}
                <p>Breaks mark new segments, lost fixes, missing or non-increasing times and pauses over {gapSeconds} seconds.</p>
              </div>
            </div>
          </section>
        </div>
        <div className="min-w-0 @5xl:col-start-2 @5xl:row-span-2 @5xl:row-start-1">
          <PointDetails sample={samples[index]} index={index} legs={legs} before={track.breaks[index]}
            after={track.breaks[index + 1]} note={notes[index]} change={change} />
        </div>
        <Timeline samples={samples} notes={notes} track={track} annotated={annotated} index={index} jump={jump} download={download} />
      </div>
    </>
  );
}

export function FlightDebrief() {
  const [flight, setFlight] = useState<Flight | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const main = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const reviewing = flight !== null;

  // A new plan or point is still the same recording. Keep the reader's place.
  useLayoutEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [reviewing]);

  async function load(file: File) {
    setBusy(true);
    setError("");
    try {
      setFlight(readFlight(await readGpx(file)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to read that recording.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main ref={main} className="@container h-dvh overflow-y-auto bg-bg text-text transition-none">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex min-h-[56px] max-w-[66rem] flex-wrap items-center justify-between gap-x-[8px] px-[12px] py-[4px] @lg:px-6">
          <div className="flex items-center gap-4">
            <Link href="/practice" prefetch={false} className="flex min-h-[44px] items-center text-sm text-text-dim hover:text-text"
              onNavigate={(event) => {
                if (flight && !window.confirm("Leave and discard the recording and notes in this tab?")) event.preventDefault();
              }}>← All practice</Link>
            <span className="hidden border-l border-border pl-4 font-mono text-xs tracking-[0.18em] @2xl:block">SECTOR</span>
          </div>
          <span className="rounded border border-accent/40 bg-accent-wash px-[8px] py-[4px] font-mono text-[0.68rem] tracking-widest text-accent-bright uppercase">Review only</span>
        </div>
      </header>
      <div className="mx-auto w-full max-w-[66rem] px-[12px] py-[16px] wrap-anywhere @lg:px-6 @lg:py-8">
        <h1 ref={title} tabIndex={-1} className="mb-[8px] text-xl font-medium leading-tight tracking-tight text-[#edf3f8] @min-[19rem]:text-3xl @lg:text-4xl">Flight debrief</h1>
        {!flight && (
          <p className="mb-5 max-w-[41rem] text-sm leading-relaxed text-text-dim">
            Compare a recorded track with a plan and add instructor feedback at specific points.
            Your files and notes stay in this tab and clear on reload.
          </p>
        )}
        {flight ? (
          <Review flight={flight} demo={flight === example} update={setFlight} clear={() => {
            if (window.confirm("Clear this track, plan and all feedback in this tab?")) {
              setFlight(null);
              title.current?.focus({ preventScroll: true });
            }
          }} />
        ) : (
          <Introduction busy={busy} error={error} load={load} demo={() => { setError(""); setFlight(example); }} />
        )}
        <Guidance />
      </div>
    </main>
  );
}
