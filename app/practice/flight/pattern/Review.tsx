import { useMemo, useState } from "react";
import { climbSnapshot, touchdown } from "@/lib/practice/flight/pattern";
import { decide, open, timeOf, view, type Drill } from "@/lib/practice/flight/pattern/drill";
import { scenarios } from "@/lib/practice/flight/pattern/fixtures";
import { stepMs } from "@/lib/practice/flight/session";
import { Track } from "./View";
import { bearing, caption, height, key, names, note, primary, stamp, status } from "./common";

function Attempt({ d }: { d: Drill }) {
  const { route, identified, going, end } = d.plane;
  const v = view(d);
  const transfer = touchdown(d.plane);
  const climb = climbSnapshot(d.plane);
  return (
    <div className="grid items-start gap-3 md:grid-cols-2">
      <div className="aspect-video overflow-hidden rounded-lg border border-border">
        <Track path={d.path} heading={v.contact?.sample.headingTrueDeg ?? d.plane.flight.air.headingTrueDeg} />
      </div>
      <div className="space-y-2 text-sm leading-relaxed">
        <p className={caption}>{scenarios[d.scenario]} · {stamp(v.time)}</p>
        <h2 className="text-lg font-medium">{status(d)}</h2>
        <p>Runway you identified · {identified ?? "Unsure"}</p>
        {route.wrongSide && <p className="text-accent-bright">Eastbound north of the runway. Left traffic for 27 is south of it.</p>}
        {route.midpoint && <p>Left downwind · Midfield at {stamp(route.midpoint.tick * stepMs / 1000)}.
          {route.abeam && <> Abeam the 27 threshold at {stamp(route.abeam.tick * stepMs / 1000)}.</>}</p>}
        {route.overshoot && <p className="text-accent-bright">Your path passed the north edge of the extended runway at {stamp(route.overshoot.tick * stepMs / 1000)}.</p>}
        {end?.kind === "unsupported" && <p>Last supported reading · {end.reason}</p>}
        {going && <p>You chose to go around at {height(going.heightM)} above the field.
          A new circuit needs fresh instructions from the actual position.</p>}
        {climb && <p>Airborne at {height(climb.air.positionM[2])} with vertical speed
          {" "}{climb.air.groundMps[2].toFixed(2)} m/s upward. The indicator can lag.</p>}
        {v.contact && <p>First contact · {height(Math.abs(v.picture.along))} {v.picture.along > 0 ? "east" : "west"} of the 27 threshold,
          {" "}{v.picture.cross === 0 ? "on centerline" : height(Math.abs(v.picture.cross)) +
            (v.picture.cross > 0 ? " north" : " south") + " of centerline"}.
          Ground speed {Math.hypot(...v.contact.sample.groundMps.slice(0, 2)).toFixed(2)} m/s.
          Sink {(-v.contact.sample.groundMps[2]).toFixed(2)} m/s.</p>}
        {v.contact && v.picture.along > 0 && <p className="text-accent-bright">The airplane reached the field plane short of the threshold.</p>}
        {transfer ? <p>Contact fits this model’s transfer limits. Rollout is a separate exercise.</p>
          : v.contact && <p className="text-accent-bright">No rollout transfer · {v.reason}</p>}
        {!end && !going && <p>Attempt ended before contact. Landing instruction · {v.permission === "land" ? "received" : v.permission}.</p>}
        <p className="text-text-dim">Traffic at stop · {v.traffic}. Runway identification is your own report.</p>
      </div>
    </div>
  );
}

function Record({ d }: { d: Drill }) {
  return (
    <details className="rounded-md border border-border px-3">
      <summary className="min-h-[44px] cursor-pointer content-center text-sm">Your inputs · {d.decisions.length}</summary>
      <ol className="space-y-3 pb-4 text-sm">
        {d.decisions.map(({ before, choice, after }) => <li key={before.flight.tick} className="border-l border-border-strong pl-3">
          <p className={caption}>{stamp(timeOf(before))}–{stamp(timeOf(after))} · {before.route.leg} · {bearing(before.flight.air.headingTrueDeg)}T</p>
          <p>{names[choice]} · Landing instruction {before.permission === "land" ? "received" : before.permission}
            {" "}· Traffic {before.traffic}</p>
          <p className={note}>Height {height(before.flight.air.positionM[2])} → {height(after.end?.kind === "intersection" ? 0 : after.flight.air.positionM[2])}
            {" "}· {after.end?.kind === "intersection" ? "First contact" : after.route.leg}</p>
        </li>)}
      </ol>
    </details>
  );
}

function Comparisons() {
  const { a, b, changed, two, ten, vertical } = useMemo(() => {
    const change = decide(open("amendment"), "ten");
    const go = decide(change, "go");
    return {
      a: view(open("final")), b: view(open("offset")), changed: view(change),
      two: view(go), ten: view(decide(go, "climb")), vertical: go.plane.flight.air.groundMps[2],
    };
  }, []);
  return (
    <div className="space-y-3 text-sm leading-relaxed">
      <h3 className="text-lg font-medium">Same height, different approach</h3>
      <p>Both finals begin {height(a.picture.height)} above the field with a supplied landing instruction. Compare the cues.</p>
      <div className="grid grid-cols-2 gap-2">
        {[a, b].map((v, i) => <div key={i} className="space-y-1 rounded-lg border border-border bg-surface p-2 tabular-nums">
          <h4 className="font-semibold">{i ? "Displaced" : "Aligned"}</h4>
          <p>{v.picture.cross} m north of axis</p>
          <p>{v.p?.airspeedKt?.toFixed(1)} kt IAS</p>
          <p>{Math.round(v.p!.verticalFpm)} ft/min</p>
        </div>)}
      </div>
      <p>On C the nose points west, yet the aircraft is north of the strip and descending faster. Which cue would change your plan first?</p>
      <h3 className="text-lg font-medium">A clearance can end</h3>
      <p>On D the supplied landing instruction ends at {changed.time} s when the runway becomes occupied.
        Choosing Go around at {height(changed.picture.height)} still leaves the airplane at {height(two.picture.height)} two seconds later.
        At that instant the model is climbing at {Math.round(vertical * 60 / 0.3048)} ft/min while the vertical speed
        indicator still shows {Math.abs(Math.round(two.p!.verticalFpm))} ft/min down.
        Keeping the pull brings it to {height(ten.picture.height)} after ten seconds. Compare the climb with your own choices.</p>
      <p>In this exercise, “continue” gives no landing authority. Verify the runway and reconsider the approach with your instructor.
        What would you do first if the runway became occupied?</p>
      <details className="rounded-md border border-border px-3">
        <summary className="min-h-[44px] cursor-pointer content-center font-medium">Reproduce the model traces</summary>
        <p className="mb-2">A · Right bank. Ahead 50 s. Descend, then ahead another 40 s.
          Left bank. Ahead 40 s. Left bank. Ahead 50.5 s. Flare.</p>
        <p className="mb-3">B · Ahead 20 s, then flare. Report your runway before contact.
          The fixed starting angle and timing in A are calibrated for the model’s exact alignment restriction.
          A tiny heading difference can prevent transfer. These timings have no operational use.</p>
      </details>
    </div>
  );
}

export function Review({ d, earlier, change }: { d: Drill; earlier?: Drill; change: () => void }) {
  const [shown, reveal] = useState(false);
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-3 py-4 sm:px-6">
      <h1 className="text-2xl font-medium tracking-tight">Your approach</h1>
      <Attempt d={d} />
      <Record d={d} />
      {earlier && <details>
        <summary className="min-h-[44px] cursor-pointer content-center text-sm">Previous attempt</summary>
        <Attempt d={earlier} />
        <Record d={earlier} />
      </details>}
      <p>What did you see, what changed, and why did you continue or stop?</p>
      {shown ? <Comparisons /> : <button className={primary} onClick={() => reveal(true)}>Compare approaches</button>}
      <p className={note}>Discussion prompts · FAA Airplane Flying Handbook, FAA-H-8083-3C, chapters 8 and 9.
        Fictional geometry and simplified Trainer A dynamics. Review aircraft-specific procedures with your instructor.</p>
      <button className={key} onClick={change}>Choose another start</button>
    </div>
  );
}
