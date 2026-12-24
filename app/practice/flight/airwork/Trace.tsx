import { useState } from "react";
import { trend, type View } from "@/lib/practice/flight/airwork";
import type { Sample } from "@/lib/practice/flight/airwork/flight";
import { Horizon } from "./View";
import { bearing, feet, signed, seconds, key } from "./common";

function Band({ samples, field, active }: {
  samples: readonly Sample[]; field: "speed" | "altitude"; active: Sample;
}) {
  const speed = field === "speed";
  const range = samples.map(p => p[field]);
  const padding = speed ? 2 : 20;
  const low = Math.min(...range) - padding, high = Math.max(...range) + padding;
  const x = (p: Sample) => 6 + p.tick * 388 / (samples.at(-1)!.tick || 1);
  const y = (p: Sample) => 56 - 50 * (p[field] - low) / (high - low);
  const points = samples.map(p => x(p) + "," + y(p)).join(" ");
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 tabular-nums">
        <p className="font-mono text-base font-medium" style={{ color: speed ? "#b9f4f2" : "#fbc16c" }}>
          {speed ? active.speed.toFixed(1) + " kt IAS" : feet(active.altitude) + " ft MSL"}
        </p>
        <p className="text-xs text-text-dim">{speed ? bearing(active.heading) + "M" : signed(active.vertical) + " ft/min"}</p>
      </div>
      <svg viewBox="0 0 400 62" preserveAspectRatio="none" className="h-12 w-full sm:h-16" aria-hidden>
        <path d="M6 6H394M6 31H394M6 56H394" fill="none" stroke="#343f4e" strokeDasharray="2 3" />
        <polyline fill="none" stroke={speed ? "#80dadf" : "#eaa54f"} strokeWidth={2}
          points={points} vectorEffect="non-scaling-stroke" />
        <path d={"M" + x(active) + " 0v62"} stroke="#b8c4cc" />
        <circle cx={x(active)} cy={y(active)} r="4" fill="#eff8f8" />
      </svg>
    </div>
  );
}

type Moment = { at: Sample; label: string };

function moments({ raised, decline, response, level }: View) {
  const events: Moment[] = [];
  if (raised) events.push({ at: raised, label: "Requested +24 trim" });
  if (decline) events.push({ at: decline, label: "Speed fell to " + decline.speed.toFixed(1) + " kt" });
  if (response) events.push({ at: response.when, label: "Next input · " + response.text });
  if (level) events.push({ at: level, label: "Marked level-off at " + feet(level.altitude) + " ft" });
  return events.sort((a, b) => a.at.tick - b.at.tick);
}

export function Trace({ view }: { view: View }) {
  const events = moments(view);
  const byTick = new Map(view.trail.map(p => [p.tick, p]));
  for (const { at } of events) byTick.set(at.tick, at);
  byTick.set(view.point.tick, view.point);
  const samples = Array.from(byTick.values()).sort((a, b) => a.tick - b.tick);
  const [index, select] = useState(samples.length - 1);
  const p = samples[index];
  const time = seconds(p.tick);
  const label = [time, feet(p.altitude) + " feet MSL", p.speed.toFixed(1) + " knots indicated",
    bearing(p.heading) + " magnetic", signed(p.vertical) + " feet per minute"].join(", ");
  return (
    <section className="grid items-start gap-3 md:grid-cols-2" aria-label="Instrument history">
      <div className="space-y-1 rounded-lg border border-border bg-surface p-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <h3 className="text-sm font-medium">Your readings</h3>
          <span className="font-mono text-sm">{time} / {seconds(view.point.tick)}</span>
        </div>
        <Band field="speed" samples={samples} active={p} />
        <Band field="altitude" samples={samples} active={p} />
        <input type="range" min={0} max={samples.length - 1} step={1} value={index}
          aria-label="Replay instrument readings" aria-valuetext={label} disabled={samples.length === 1}
          onChange={e => select(e.currentTarget.valueAsNumber)} className="block h-[44px] w-full accent-[#ffbb3e]" />
        <p className="text-sm tabular-nums">Pitch {signed(p.pitch, 1)}° · Bank {signed(p.bank, 1)}° · {Math.round(p.rpm)} rpm</p>
        <p className="text-sm tabular-nums">Throttle {Math.round(p.power * 100)}% · Trim {signed(p.trim * 24)} ·
          {" "}{!p.pull ? "Pitch free" : (p.pull > 0 ? "Pull " : "Push ") + Math.round(Math.abs(p.pull) * 60) + " mm"}</p>
        <p className="text-xs text-text-dim">Move the slider to inspect the readings. Scales fit each trace separately.</p>
      </div>
      <div className="space-y-2 text-sm">
        {events.length > 0 && <div role="group" aria-label="Jump to a moment" className="space-y-1">
          {events.map(({ at, label }) => (
            <button key={label} className={key + " flex w-full items-center justify-between gap-2 text-left"}
              aria-pressed={at.tick === p.tick} onClick={() => select(samples.findIndex(s => s.tick === at.tick))}>
              <span>{label}</span><span className="shrink-0 font-mono">{seconds(at.tick)}</span>
            </button>
          ))}
        </div>}
        <figure>
          <div className="aspect-video overflow-hidden rounded-lg"><Horizon pose={p.pose} /></div>
          <figcaption className="mt-1 text-xs text-text-dim">
            Forward reconstruction at {time}. Your gaze wasn’t recorded.
          </figcaption>
        </figure>
        {!view.level && <p>You left level-off unmarked.</p>}
        {trend(view.trail) === null ? <p>The attempt ended too soon to measure a four-second airspeed change.</p> : view.decline ? <p>
          Indicated speed dropped at least 1.5 kt in four seconds with a positive climb indication.
          {view.response ? " Select the next input to see the panel just before you acted." : " No later control change was recorded."}
        </p> : <p>The trace shows no four-second loss of 1.5 kt or more while indicating a climb.</p>}
        {view.decline && <p className="text-xs text-text-dim">
          The speed change flags a moment for review. Only you can say what prompted your actions.
        </p>}
      </div>
    </section>
  );
}
