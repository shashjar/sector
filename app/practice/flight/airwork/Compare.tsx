import { useEffect, useMemo, useRef, useState } from "react";
import { example, type Example } from "@/lib/practice/flight/airwork/examples";
import { targetFt, type Sample } from "@/lib/practice/flight/airwork/flight";
import { Source } from "./Brief";
import { bearing, caption, climb, feet, heading, key, seconds, signed } from "./common";

function AtTarget({ name, run }: { name: string; run: Example }) {
  const { at, before } = run;
  return (
    <div className="space-y-1">
      <h4 className="font-medium">{name}</h4>
      <p className="font-mono text-base text-[#b9f4f2] sm:text-xl">{before.speed.toFixed(1)} → {at.speed.toFixed(1)}</p>
      <p>{signed(at.speed - before.speed, 1)} kt in 4 s</p>
      <p>{at.pitch.toFixed(1)}° pitch</p>
      <p>{signed(at.vertical)} ft/min</p>
      <p>{seconds(at.tick)} elapsed</p>
    </div>
  );
}

function Recovery({ name, point }: { name: string; point: Sample }) {
  return (
    <div className="space-y-0.5">
      <h4 className="font-medium">{name}</h4>
      <p className="font-mono text-xl text-[#b9f4f2]">{feet(point.altitude)} ft</p>
      <p>{point.speed.toFixed(1)} kt IAS</p>
      <p>{signed(point.vertical)} ft/min</p>
      <p>{bearing(point.heading)}M</p>
    </div>
  );
}

const steps = [0, 2, 5, 10, 20];
const columns = "grid grid-cols-2 gap-2 rounded-lg border border-border bg-surface p-3 tabular-nums sm:gap-6 sm:p-4";

export function Compare() {
  const [steady, high, early, late] = useMemo(() => [
    example("steady"), example("high"), example("early"), example("late"),
  ], []);
  const [index, choose] = useState(3);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    title.current?.parentElement?.scrollIntoView({ block: "start" });
  }, []);
  const at = (run: Example) => index ? run.recovery[index - 1] : run.at;
  return (
    <section aria-label="Reference flights" className="space-y-3 text-sm leading-relaxed">
      <p className={caption}>Trainer A · Simulated comparisons</p>
      <h3 ref={title} tabIndex={-1} className={heading + " text-xl"}>Same altitude, different speed</h3>
      <p>Both crossed {feet(targetFt)} ft at 85% throttle on {bearing(steady.at.heading)}M.
        Compare indicated airspeed in knots over the last four seconds.</p>
      <div className={columns}>
        <AtTarget name="Steady climb" run={steady} />
        <AtTarget name="Higher nose" run={high} />
      </div>
      <p>{climb.recognition} {climb.correction}</p>
      <h3 className={heading + " pt-3 text-xl"}>When did the climb stop?</h3>
      <p>Same recovery inputs, different start. Compare the readings at each interval after beginning to level off.</p>
      <div role="group" aria-label="Seconds into recovery" className="flex flex-wrap gap-1">
        {steps.map((time, i) => <button key={time} className={key + " flex-1 px-1!"}
          aria-pressed={index === i} onClick={() => choose(i)}>{time ? "+" + time + " s" : "Start"}</button>)}
      </div>
      <div className={columns} aria-live="polite" aria-atomic>
        <Recovery name={"At " + feet(early.at.altitude) + " ft"} point={at(early)} />
        <Recovery name={"At " + feet(late.at.altitude) + " ft"} point={at(late)} />
      </div>
      <p>In both flights the airplane kept climbing as the nose came down. Heading held steady and the vertical speed indicator lagged.
        What would change your timing on another climb?</p>
      <details className="rounded-md border border-border px-3">
        <summary className="min-h-[44px] cursor-pointer content-center font-medium">Model inputs and instructor questions</summary>
        <div className="space-y-3 pb-3 text-text-dim">
          <p>The examples start at 3,000 ft. Both add throttle to 85%, pull 23 mm for eight seconds,
            then release with trim +14. Only the higher nose case moves trim to +24 at ten seconds.</p>
          <p>For both level-offs the steady climb is interrupted at the stated indicated altitude.
            The model gets a 23 mm push for two seconds, then centered pitch and trim and 50% throttle.
            These are simplified test inputs for this model only. There is no universal lead distance.</p>
          <p>{climb.brief.recovery} {climb.brief.errors}</p>
          <Source />
        </div>
      </details>
    </section>
  );
}
