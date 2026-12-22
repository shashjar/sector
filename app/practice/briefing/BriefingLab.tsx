"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { briefingLinks } from "@/lib/briefingLinks";
import {
  briefingText, buildBriefing, checkpoints, evidence, handbook, noticeFields,
  type Briefing, type NoticeNotes, type ResponseNote,
} from "@/lib/practice/briefing";
import { downloadStudyFile } from "@/lib/practice/download";
import { exportBriefing, type BriefingFile } from "@/lib/practice/briefingFile";

import { action, dim, field, panel, secondary, Source } from "./controls";
import { Notices } from "./Notices";
import { CompareBriefing, OpenBriefing } from "./CompareBriefing";

function Start({ begin, dirty, open }: { begin(plan: Briefing): void; dirty(): void; open(file: BriefingFile): void }) {
  const [error, setError] = useState(false);
  return <>
    <p className={dim}>Compare forecasts with observations at the time you expect to pass each checkpoint. Reconsider the trip home before you commit to a plan.</p>
    <OpenBriefing open={open} />
    <section className={panel + " mt-6"}>
      <span className="label text-accent-bright">Fictional example · Day VFR</span>
      <h2 className="mt-2 text-xl font-medium">Across the ridge</h2>
      <p className={dim}>Good visibility at both airports, a single report of turbulence and a changing forecast. What might the airport reports miss?</p>
      <div className="my-5 flex items-center gap-2 text-xs sm:gap-4 sm:text-sm">
        <span>Harbor</span><span className="h-px flex-1 border-t border-dashed border-accent" />
        <span className="text-accent-bright">Ridge pass</span>
        <span className="h-px flex-1 border-t border-dashed border-accent" /><span>Valley</span>
      </div>
      <button className={action} onClick={() => begin(buildBriefing()!)}>Try example →</button>
    </section>
    <form className={panel + " mt-4"} onChange={dirty} onSubmit={e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      const plan = buildBriefing({ route: String(data.get("route")), stops: String(data.get("stops")), inbound: String(data.get("inbound")) });
      if (plan) begin(plan);
      else setError(true);
    }}>
      <h2 className="text-xl font-medium">Use your lesson route</h2>
      <p className={dim}>Bring reports from your instructor or follow the source links in the exercise. Nothing is fetched for you.</p>
      <label className="mt-4 block text-sm">Flight date, purpose and planned altitudes
        <input required name="route" maxLength={240} className={field} />
      </label>
      <label className="mt-4 block text-sm">Departure, checkpoints and destination with UTC times
        <span className="mt-1 block text-text-dim">Enter 3–12 points, one per line, in flight order.</span>
        <textarea required name="stops" maxLength={1600} rows={4} className={field} />
      </label>
      <label className="mt-4 block text-sm">Return route, date and times (UTC)
        <input required name="inbound" maxLength={400} className={field} />
      </label>
      {error && <p role="alert" className="mt-3 text-sm text-accent-bright">Fill in both flight descriptions and add 3–12 nonempty lines for the outbound route.</p>}
      <button className={secondary + " mt-4"}>Gather reports →</button>
    </form>
  </>;
}

function Reports({ plan, update }: { plan: Briefing; update?(plan: Briefing): void }) {
  return <div className="divide-y divide-border">
    {evidence.map(p => (
      <div key={p.id} className="py-3 first:pt-0 last:pb-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium">{p.title}</h3>
          {!plan.sample && <Source href={p.href}>Open NOAA</Source>}
        </div>
        {update && <p className={dim} id={p.id}>{p.question}</p>}
        {update && !plan.sample ? <textarea aria-label={p.title} aria-describedby={p.id} rows={3} required
          maxLength={3000} value={plan.reports[p.id]} className={field} onChange={e =>
            update({ ...plan, reports: { ...plan.reports, [p.id]: e.target.value } })} />
          : <p className="mt-2 whitespace-pre-wrap font-mono text-sm leading-relaxed">{plan.reports[p.id]}</p>}
      </div>
    ))}
  </div>;
}

function Rehearse({ initial, goTop }: { initial: Briefing; goTop(): void }) {
  const [plan, setPlan] = useState(initial);
  const points = checkpoints(plan);
  const [notices, setNotices] = useState<NoticeNotes>({ notam: "", tfr: "", revision: "" });
  const [notes, setNotes] = useState<ResponseNote[]>(() => points.map(() => ({ changes: "", decision: "" })));
  const [index, setIndex] = useState(-1);
  const [warning, setWarning] = useState("");
  const point = points[index];
  const note = notes[index];
  function move(to: number) {
    setIndex(to);
    setWarning("");
    goTop();
  }
  function write(value: Partial<ResponseNote>) {
    setNotes(notes.map((n, i) => i === index ? { ...n, ...value } : n));
  }
  return <>
    <details key={index === -1 ? "start" : "route"} open={index === -1}
      className="my-4 border-y border-border py-3 text-sm">
      <summary className="cursor-pointer py-1 marker:text-accent-bright">Route and times · {plan.sample ? "Fictional" : "Your lesson"}</summary>
      <h2 className="font-medium">{plan.route}</h2>
      <p className="mt-2 leading-relaxed">{plan.stops.join(" → ")}</p>
      <p className={dim}>Return · {plan.inbound}</p>
    </details>
    {index === -1 ? <section className={panel}>
      <h2 className="text-xl font-medium">{plan.sample ? "Weather clues" : "Gather five sources"}</h2>
      <p className={dim}>{plan.sample ? "These are fictional extracts for day 15, all times UTC. Identify the gaps in coverage."
        : "Note the source, times in UTC, findings and uncertainties. If a product is missing, explain what you still need. This exercise does not check validity or freshness."}</p>
      <form className="mt-6" onSubmit={e => {
        e.preventDefault();
        if (Object.values(plan.reports).some(v => !v.trim())) setWarning("Describe each source or its gaps.");
        else move(0);
      }}>
        <Reports plan={plan} update={setPlan} />
        <button className={action + " mt-5"}>Brief departure →</button>
      </form>
    </section> : point ? <>
      <div className="flex gap-1.5" aria-hidden="true">{points.map(({ stage }, i) =>
        <span key={stage} className={"h-1 flex-1 rounded " + (i <= index ? "bg-accent" : "bg-border-strong")} />)}</div>
      <p className="label mt-5 text-accent-bright">{point.stage} · {index + 1} of {points.length}</p>
      <h2 className="mt-2 text-2xl font-medium">{point.title}</h2>
      <p className={dim}>{point.cue}</p>
      <details className="my-4 rounded-lg border border-border bg-surface px-4">
        <summary className="cursor-pointer py-3 text-sm marker:text-accent-bright">Review five weather sources</summary>
        <div className="pb-4"><Reports plan={plan} /></div>
      </details>
      <form key={index} onSubmit={e => {
        e.preventDefault();
        if (!note.changes.trim() || !note.decision.trim()) setWarning("Explain what could change and how you would respond.");
        else move(index + 1);
      }}>
        <label className="block text-sm">What conditions do you expect and what could change?
          <textarea className={field} rows={3} maxLength={1600} required value={note.changes} onChange={e => write({ changes: e.target.value })} />
        </label>
        <label className="mt-4 block text-sm">What would make you change the plan? Describe an alternative.
          <textarea className={field} rows={3} maxLength={1600} required value={note.decision} onChange={e => write({ decision: e.target.value })} />
        </label>
        <div className="mt-4 flex flex-wrap justify-between gap-3">
          <button type="button" className={secondary} onClick={() => move(index - 1)}>← Back</button>
          <button className={action}>{index === points.length - 1 ? "Check notices" : "Next point"} →</button>
        </div>
      </form>
    </> : index === points.length ? (
      <Notices sample={plan.sample} notes={notices} update={setNotices}
        back={() => move(index - 1)} finish={() => move(index + 1)} />
    ) : <>
      <h2 className="text-xl font-medium">Discuss with your instructor</h2>
      <p className={dim}>Compare these prompts with your reasoning. No answers have been graded. Revisit each decision if you change the reports.</p>
      {points.map(({ stage, title, reflection }, i) => (
        <article key={stage} className={panel + " mt-4"}>
          <p className="label text-accent-bright">{stage}</p>
          <h3 className="mt-2 font-medium">{title}</h3>
          <p className="mt-3 whitespace-pre-wrap text-sm">{notes[i].changes}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm">{notes[i].decision}</p>
          <p className={dim}>{reflection}</p>
          <button className={secondary + " mt-4"} onClick={() => move(i)}>Revisit {stage.toLowerCase()}</button>
        </article>
      ))}
      <article className={panel + " mt-4"}>
        <p className="label text-accent-bright">Notices and changes</p>
        {noticeFields.map(({ id, title }) => <div key={id} className="mt-3">
          <h3 className="font-medium">{title}</h3>
          <p className="mt-1 whitespace-pre-wrap text-sm">{notices[id]}</p>
        </div>)}
        <p className={dim}>{plan.sample
          ? "The runway closure includes the proposed departure. Waiting for it to reopen would still leave the pass restricted. What other assumptions would a delay or a new route change?"
          : "Review the complete notice text, any changes or cancellations and any new route with your instructor. Which parts remain unverified?"}</p>
        <button className={secondary + " mt-4"} onClick={() => move(points.length)}>Revisit notices</button>
      </article>
      <div className="mt-5 flex flex-wrap gap-3">
        <button className={action} onClick={() =>
          downloadStudyFile("sector-briefing.json", "application/json", JSON.stringify(exportBriefing(plan, notes, notices)))}>Save briefing for comparison</button>
        <button className={secondary} onClick={() =>
          downloadStudyFile("sector-briefing-notes.txt", "text/plain;charset=utf-8", briefingText(plan, notes, notices))}>Download study notes</button>
      </div>
      <p className={dim}>Both files contain your route, reports and answers. Keep them private. Reopen the JSON file here to compare with later information.</p>
    </>}
    {warning && <p className="mt-3 text-sm text-accent-bright" role="alert">{warning}</p>}
  </>;
}

export function BriefingLab() {
  const [plan, setPlan] = useState<Briefing | null>(null);
  const [saved, setSaved] = useState<BriefingFile | null>(null);
  const active = saved?.plan ?? plan;
  const heading = useRef<HTMLHeadingElement>(null);
  const dirty = useRef(false);
  const leave = () => !dirty.current || window.confirm("Discard your briefing and responses?");
  function goTop() {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView();
  }
  return <main className="h-dvh overflow-y-auto wrap-anywhere">
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex min-h-14 max-w-3xl items-center justify-between gap-2 px-4 text-sm">
        <Link href="/practice" prefetch={false} className="py-3 text-text-dim hover:text-text"
          onNavigate={e => { if (!leave()) e.preventDefault(); }}>← All practice</Link>
        <span className="label text-accent-bright">{active?.sample ? "Fictional reports" : saved ? "Saved study copy" : "Study only"}</span>
      </div>
    </header>
    <div className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 ref={heading} tabIndex={-1} className={"scroll-mt-6 font-medium tracking-tight text-[#edf3f8] outline-none " + (active ? "text-xl sm:text-3xl" : "text-3xl")}>Briefing practice</h1>
        {active && <button className={secondary} onClick={() => {
          if (leave()) { dirty.current = false; setPlan(null); setSaved(null); goTop(); }
        }}>Start over</button>}
      </div>
      {!active && <p className={dim}>For ground study only. This tab holds your notes until you leave or reload. Get a complete, current briefing before flying.</p>}
      {saved ? <CompareBriefing file={saved} /> : plan ? <Rehearse initial={plan} goTop={goTop} /> : <Start dirty={() => { dirty.current = true; }} open={file => {
        if (!leave()) return;
        dirty.current = true;
        setSaved(file);
        goTop();
      }} begin={value => {
        if (value.sample && !leave()) return;
        dirty.current = true;
        setPlan(value);
        goTop();
      }} />}
      <footer className="mt-6 flex flex-wrap gap-x-5 gap-y-3 border-t border-border py-5">
        <Source href={handbook}>FAA AC 91-92</Source>
        <Source href={briefingLinks.flightService}>Flight Service</Source>
        <Source href={briefingLinks.weather}>NOAA Aviation Weather Center</Source>
      </footer>
    </div>
  </main>;
}
