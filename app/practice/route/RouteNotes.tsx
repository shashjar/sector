import { useEffect, useRef } from "react";
import Link from "next/link";
import { bearingLabel, distanceLabel } from "@/lib/measure";
import { downloadStudyFile } from "@/lib/practice/download";
import { maxPlan } from "@/lib/practice/gpx";
import { studyRouteGpx } from "@/lib/practice/gpxPlan";
import {
  pointTitle, prompts, topics, type Briefing, type Checkpoint, type RouteSummary, type Topic,
} from "@/lib/practice/route";

const secondary = "min-h-10 rounded-lg border border-border-strong px-3 text-sm hover:bg-surface-2";
const field = "mt-1.5 block min-h-11 w-full rounded-lg border border-border-strong bg-bg px-3 py-2.5 text-base font-normal text-text sm:text-sm";
const hint = "mt-1 text-xs leading-relaxed text-text-dim";
const tabs = ["Points", "Briefing", "Review"] as const;
export type Tab = typeof tabs[number];

interface NoteProps {
  issue: string;
  points: Checkpoint[];
  summary: RouteSummary;
  selected: number;
  tab: Tab;
  switchTo: (tab: Tab) => void;
  select: (index: number) => void;
  patch: (changes: Partial<Pick<Checkpoint, "reason" | "name">>) => void;
  center: (move: boolean) => void;
  remove: () => void;
  clear: () => void;
  briefing: Briefing;
  answer: (topic: Topic, text: string) => void;
  stale: boolean;
  dismiss: () => void;
}

function legText(summary: RouteSummary, i: number) {
  const leg = summary.legs[i - 1];
  if (!leg) return "Start";
  return `${distanceLabel(leg.miles)} · ${leg.degreesTrue === null ? "—" : bearingLabel(leg.degreesTrue)}`;
}

function position({ position: [lon, lat] }: Checkpoint) {
  return `${Math.abs(lat).toFixed(4)}°${lat < 0 ? "S" : "N"} · ${Math.abs(lon).toFixed(4)}°${lon < 0 ? "W" : "E"}`;
}

function ExportPlan({ points }: { points: Checkpoint[] }) {
  if (points.length < 2) return null;
  if (points.length > maxPlan) return <p className={hint}>GPX export supports up to {maxPlan} checkpoints.</p>;
  return (
    <details className="mt-4 rounded-lg border border-border-strong bg-bg px-3 open:pb-3">
      <summary className="cursor-pointer py-2.5 font-medium">Save a plan for Flight debrief</summary>
      <p className={hint}>Save checkpoint names and coordinates to this device. Briefing notes and altitudes stay out of the file.</p>
      <p className="my-2 text-xs leading-relaxed text-accent-bright">Study only. Chart edition unverified. Do not use for navigation.</p>
      <button className={secondary} onClick={() => downloadStudyFile(
        "sector-study-route.gpx", "application/gpx+xml;charset=utf-8", studyRouteGpx(points),
      )}>Download GPX plan</button>
      <p className="mt-2 text-xs leading-relaxed text-text-dim">
        In <Link href="/practice/debrief" target="_blank" rel="noreferrer" prefetch={false}
          className="text-text underline underline-offset-2">Flight debrief ↗</Link>, open a track, then add this plan.
      </p>
    </details>
  );
}

function Points({ points, summary, selected, select, patch, center, remove, issue }: NoteProps) {
  const active = useRef<HTMLButtonElement>(null);
  const point = points[selected];
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest" });
  }, [selected, point?.position]);
  if (!point) return (
    <div className="space-y-3 text-sm leading-relaxed text-text-dim">
      <h2 className="text-lg font-medium text-text">Draw your route</h2>
      <p>Mark your departure, visual checkpoints and destination in order. Each new point extends the line.</p>
      <p>Use airport search to center the map without adding a point. Choose <strong>Add</strong> to use the airport reference position.</p>
      <p>Explain how you’ll identify each point, then brief the whole route. Work stays in this tab and clears on reload.</p>
    </div>
  );

  return (
    <>
      <h2 className="text-lg font-medium text-[#edf3f8]">Checkpoints</h2>
      <p className={hint}>Choose a point to edit. Legs show approximate distance and initial true course.</p>
      <ol aria-label="Checkpoints" className="my-3 grid max-h-56 gap-1 overflow-y-auto">
        {points.map((item, i) => (
          <li key={i} className="min-w-0">
            <button className="flex w-full items-center gap-3 rounded-lg border border-transparent px-2 py-2 text-left text-sm hover:bg-surface-2 focus-visible:outline-offset-[-2px] aria-current:border-accent/60 aria-current:bg-accent-wash"
              ref={i === selected ? active : undefined} aria-current={i === selected ? "step" : undefined} onClick={() => select(i)}>
              <span className="tnum grid size-6 shrink-0 place-items-center rounded-full border border-accent/60 text-xs text-accent-bright">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate">
                {pointTitle(item, i)}
                <span className="tnum block text-xs text-text-dim">{legText(summary, i)}</span>
              </span>
              {item.reason.trim() && <span className="text-xs text-text-dim">Noted</span>}
            </button>
          </li>
        ))}
      </ol>
      <section aria-label="Selected checkpoint" className="space-y-4 border-t border-border pt-4 text-sm">
        <div>
          <h3 className="font-medium">Checkpoint {selected + 1}</h3>
          <p className="tnum mt-1 text-xs text-text-dim">{position(point)}</p>
        </div>
        <label className="block">Name
          <input type="text" autoComplete="off" className={field} spellCheck={false}
            maxLength={60} placeholder="Airport or landmark" value={point.name}
            onChange={(event) => patch({ name: event.target.value })} />
        </label>
        <div>
          <label htmlFor="point-reason">Why this checkpoint?</label>
          <p id="reason-hint" className={hint}>How would you identify it from the air and confirm you’re on course?</p>
          <textarea id="point-reason" aria-describedby="reason-hint" autoComplete="off" spellCheck={false}
            className={field} rows={3} value={point.reason} onChange={(event) => patch({ reason: event.target.value })} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className={secondary} onClick={() => center(false)}>Locate</button>
          <button className={secondary} onClick={() => center(true)}>Move</button>
          <button className="ml-auto min-h-10 px-1 text-xs text-text-dim hover:text-text" onClick={remove}>Remove</button>
        </div>
        {issue && <p role="alert" className="text-xs text-accent-bright md:hidden">{issue}</p>}
      </section>
    </>
  );
}

export function RouteNotes(props: NoteProps) {
  const { points, summary, briefing, answer, tab, switchTo, stale, dismiss } = props;
  const pane = useRef<HTMLDivElement>(null);
  const count = points.filter((point) => point.reason.trim()).length + topics.filter((key) => briefing[key].trim()).length;
  const total = points.length + topics.length;

  function navigate(next: Tab, focusId?: string) {
    switchTo(next);
    requestAnimationFrame(() => {
      pane.current?.scrollTo(0, 0);
      if (focusId) document.getElementById(focusId)?.focus();
    });
  }

  return (
    <>
      <div role="group" aria-label="Route study" className="grid shrink-0 grid-cols-3 gap-1 border-b border-border p-2">
        {tabs.map((item) => (
          <button key={item} className="min-h-10 rounded-lg text-sm text-text-dim hover:bg-surface-2 aria-pressed:bg-accent-wash aria-pressed:text-accent-bright"
            aria-pressed={item === tab} onClick={() => navigate(item)}>{item}</button>
        ))}
      </div>
      <div ref={pane} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
        {stale && (
          <p role="status" className="mb-4 rounded-lg border border-accent/40 p-3 text-xs leading-relaxed text-accent-bright">
            Route changed. Revisit your notes for the new path.{" "}
            <button className="underline" onClick={dismiss}>Dismiss</button>
          </p>
        )}
        {points.length < 2 && tab !== "Points" && (
          <p className="mb-4 text-sm text-accent-bright">Mark at least two checkpoints to draw a leg.</p>
        )}
        {tab === "Points" ? (
          <Points {...props} />
        ) : tab === "Briefing" ? (
          <section className="space-y-5 text-sm">
            <div>
              <h2 className="text-lg font-medium text-[#edf3f8]">Brief your route</h2>
              <p className={hint}>Explain your decisions in your own words. Use current references with your instructor.</p>
            </div>
            {topics.map((key) => (
              <div key={key}>
                <label className="font-medium" htmlFor={key}>{prompts[key].title}</label>
                <p id={`prompt-${key}`} className={hint}>{prompts[key].question}</p>
                <textarea className={field} id={key} aria-describedby={`prompt-${key}`} rows={3} value={briefing[key]}
                  autoComplete="off" spellCheck={false} onChange={(event) => answer(key, event.target.value)} />
              </div>
            ))}
          </section>
        ) : (
          <section aria-label="Briefing review" className="text-sm leading-relaxed wrap-anywhere">
            <h2 className="text-lg font-medium text-[#edf3f8]">Review with your instructor</h2>
            <p className={hint}>Study only. Sector counts written notes without checking airspace, terrain, weather or flight safety.</p>
            <ExportPlan points={points} />
            <h3 className="mt-5 mb-2 font-medium">{points.length} checkpoints · {distanceLabel(summary.miles)}</h3>
            {points.map((point, i) => (
              <div key={i} className="border-t border-border py-2">
                <button className="min-h-9 text-left text-accent-bright" onClick={() => {
                  props.select(i);
                  navigate("Points", "point-reason");
                }}>{i + 1} · {pointTitle(point, i)} ↗</button>
                <p className="mb-1 text-xs text-text-dim">{legText(summary, i)} · {position(point)}</p>
                <p className="whitespace-pre-wrap">{point.reason.trim() || "No explanation yet."}</p>
              </div>
            ))}
            {topics.map((key) => (
              <div key={key} className="border-t border-border py-2">
                <button className="min-h-9 text-accent-bright" onClick={() => navigate("Briefing", key)}>{prompts[key].title} ↗</button>
                <p className="whitespace-pre-wrap">{briefing[key].trim() || "No answer yet."}</p>
              </div>
            ))}
          </section>
        )}
        {tab !== "Review" && (
          <button className={`${secondary} mt-5 w-full`} onClick={() => navigate(tab === "Points" ? "Briefing" : "Review")}>
            {tab === "Points" ? "Brief the route →" : "Review notes →"}
          </button>
        )}
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-2 text-xs text-text-dim">
          <span>{count} of {total} notes written</span>
          {(points.length > 0 || count > 0) && <button className="min-h-10 hover:text-text" onClick={props.clear}>Start over</button>}
        </div>
      </div>
    </>
  );
}
