"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { mhz } from "@/lib/practice/avionics";
import { services } from "@/lib/practice/flight/fixtures/localLesson";
import { targets, type Claim, type Scan } from "@/lib/practice/flight/trafficView";
import { observer, recording, sample, studies, type Study } from "@/lib/practice/flight/trafficView/study";
import { heading, help, key, label, primary } from "../../avionics/styles";
import { mountTraffic, type TrafficFrame, type TrafficReading } from "./layer";
import { claims, clock, decisions, Review, type Answer } from "./Review";
import { seated, Window, type Lens } from "./Window";

const prompts = {
  bravo: "Holding short at Bravo. Compare the crossing report with the view ahead.",
  downwind: "Scan toward final from left downwind. Compare the last report with what you see.",
  pass: "Flying west over Runway 27. Compare earlier and later views.",
  final: "On final for Runway 27. What can you establish from this view and the last report?",
};

function Options<T extends string>({ title, items, value, disabled, select }: {
  title: string; items: Record<T, string>; value: T | null; disabled: boolean; select: (value: T) => void;
}) {
  return <fieldset className="min-w-0" disabled={disabled}>
    <legend className={heading + " mb-2"}>{title}</legend>
    <div className="flex flex-wrap gap-1">
      {(Object.keys(items) as T[]).map(id => <button key={id} className={key + " grow"} type="button"
        aria-pressed={value === id} onClick={() => select(id)}>{items[id]}</button>)}
    </div>
  </fieldset>;
}

// Paused study only. All look, review and retry controls are independent of
// the traffic path. Never turn these choices into clearance or flight inputs.
export default function TrafficView() {
  const [study, setStudy] = useState<Study>("bravo");
  const [time, setTime] = useState<number>(studies.bravo.times[0]);
  const [interrupted, setGap] = useState(false);
  const [exit, setExit] = useState<"D" | "E">("E");
  const [lens, setLens] = useState(seated);
  const [sighting, setSighting] = useState<{ claim: Claim; scan: Scan | null } | null>(null);
  const [decision, setDecision] = useState<Answer["decision"]>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [shown, setShown] = useState<{ frame: TrafficFrame; read: TrafficReading; scan: Scan | null } | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mountTraffic> | null>(null);
  const clip = useMemo(() => recording(exit, interrupted), [exit, interrupted]);
  const { traffic, caption, gap } = clip[time];
  const report = traffic.reports.at(-1);
  const own = useMemo(() => observer(study, time), [study, time]);
  const seat = useMemo(() => sample(own), [own]);
  const shapes = useMemo(() => targets(traffic), [traffic]);
  const frame = useMemo(() => ({ ...seat, ...lens, targets: shapes }), [seat, lens, shapes]);
  const read = shown?.frame === frame ? shown.read : null;
  const final = study === "final";

  useEffect(() => {
    const renderer = mountTraffic(canvas.current!, (frame, read) => {
      // The same tick can yield different evidence after resizing or losing
      // the context. A submitted comparison keeps its original observation.
      setSighting(null);
      setDecision(null);
      setShown({ frame, read, scan: renderer.evidence(frame) });
    });
    scene.current = renderer;
    return () => { renderer.dispose(); scene.current = null; };
  }, []);
  useEffect(() => { scene.current?.show(frame); }, [frame]);
  useLayoutEffect(() => { if (answer) title.current?.focus(); }, [answer]);

  function reset() {
    setSighting(null);
    setDecision(null);
    setAnswer(null);
  }
  function change(next: Lens) {
    if (answer || sighting || decision) reset();
    setLens(next);
  }
  function jump(which: Study, seconds: number) {
    reset();
    if (study !== which) setLens(seated);
    setStudy(which);
    setTime(seconds);
  }
  function claimContact(claim: Claim) {
    if (read && shown && scene.current?.evidence(frame) === shown.scan) {
      setSighting({ claim, scan: shown.scan });
    }
  }
  function compare() {
    if (sighting && (!final || decision) && read && sighting.scan === scene.current?.evidence(frame)) {
      setAnswer({ ...sighting, decision });
    }
  }

  return <main className="flex h-dvh min-w-0 flex-col bg-bg text-text [overflow-wrap:anywhere]">
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-border bg-surface px-3 py-2 font-mono text-xs sm:px-6">
      <strong className="tracking-wide text-accent-bright uppercase">Simulation</strong>
      <span className="hidden text-text-dim sm:inline">Alder Bend · Trainer A · Paused study</span>
      <time className="text-[#b0e4ef]">{clock(own.tick)}</time>
    </header>
    <section aria-label="Traffic scan" className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[84rem] space-y-3 p-2 sm:space-y-4 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="sr-only font-semibold tracking-tight text-[#f1f5f9] sm:not-sr-only sm:text-2xl">Traffic scan</h1>
          <div role="group" aria-label="Observer" className="flex grow flex-wrap gap-1 sm:grow-0">
            {(Object.keys(studies) as Study[]).map(id =>
              <button key={id} type="button" className={key + " grow sm:px-4!"} aria-pressed={study === id}
                onClick={() => jump(id, studies[id].times[0])}>{studies[id].title}</button>)}
          </div>
        </div>
        <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr] lg:gap-x-5">
          <div className="min-w-0 space-y-2 rounded-xl border border-border-strong bg-surface p-3 sm:p-4 lg:col-start-2 lg:row-start-1">
            <p className={label}>COM 2 · Tower · {mhz(services.tower.channelKHz)}</p>
            {[caption, gap].map((line, index) => line && line.tick !== report?.heardTick
              && (!index || line !== caption) && <div key={line.tick} className="space-y-1">
                <p className="text-xs text-accent-bright">{line.notice ?? "Received"} · {clock(line.tick)}</p>
                <p>{line.text}</p>
              </div>)}
            {report && <div className="space-y-1 border-l-2 border-[#74b9c2] pl-3">
              <p className="text-xs text-[#9ed3dd]">Last complete traffic report · {clock(report.heardTick)}</p>
              <p>{report.text}</p>
            </div>}
          </div>
          <div className="min-w-0 space-y-2 lg:col-start-1 lg:row-start-1 lg:row-span-2">
            {studies[study].times.length > 1 && <div role="group" aria-label="Recorded time" className="flex flex-wrap gap-1">
              {studies[study].times.map(t => <button type="button" key={t} className={key + " grow font-mono text-xs!"}
                aria-pressed={t === time} onClick={() => jump(study, t)}>{t.toFixed(2)} s</button>)}
            </div>}
            <Window canvas={canvas} frame={frame} read={read} lens={lens} change={change}
              sameScene={shown?.frame.targets === shapes && shown.frame.pose === frame.pose && shown.read.visible} />
          </div>
          <div className="min-w-0 space-y-4 rounded-xl border border-border-strong bg-surface p-3 sm:p-4 lg:col-start-2 lg:row-start-2">
            {answer ? <Review title={title} traffic={traffic} own={own} answer={answer}
              retry={reset} interrupted={interrupted}
              changeExit={final ? () => { reset(); setExit(exit === "D" ? "E" : "D"); } : undefined}
              changeReception={study === "downwind" ? () => { reset(); setGap(!interrupted); } : undefined} /> :
              <>
                <p className="text-sm">{prompts[study]}</p>
                <Options title="Match to the last report?" items={claims} disabled={!read}
                  value={sighting?.claim ?? null} select={claimContact} />
                {final && <Options title="Your next move" items={decisions} disabled={!read}
                  value={decision} select={setDecision} />}
                <button type="button" className={primary + " w-full"} disabled={!sighting || (final && !decision) || !read}
                  onClick={compare}>Compare this view</button>
                <p className={help}>No call is sent. An empty view cannot tell you the runway is clear.</p>
              </>}
            <details className="border-t border-border pt-1">
              <summary className="min-h-11 cursor-pointer content-center text-sm text-accent-bright">About these views</summary>
              <p className={help}>Fictional Alder Bend · Revision 1. Separate observers share one traffic clock.
                Views are paused samples with calm wind and ten statute miles of visibility. The clock starts at the quarry call.
                Optical enlargement changes the view only. MSL means mean sea level.</p>
              <p className={help}>Text describes the same visible shapes. Simplified silhouettes have no readable identity.
                No clearance, separation assessment or automatic flight controls. Changing views clears your answer.</p>
            </details>
          </div>
        </div>
      </div>
    </section>
  </main>;
}
