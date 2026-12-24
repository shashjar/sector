// Isolate the shared station from the room's clock. Advance the actual
// simulator on each command. No route, replacement physics or injected pose.
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { FlightDeck } from "@/app/practice/flight/outbound/FlightDeck";
import { RampSeat } from "@/app/practice/flight/ramp/RampSeat";
import { Sight, type ReadSight } from "@/app/practice/flight/trafficView/sight";
import type { FlightControls } from "@/app/practice/flight/FlightRoom";
import type { HomeCommand } from "@/lib/practice/flight/homePhase";
import { observeInbound, startInbound, type InboundCommand, type InboundSession } from "@/lib/practice/flight/inboundPhase";
import { Pilot, words } from "@/lib/practice/flight/inboundPhase/replay";
import { pause, resume } from "@/lib/practice/flight/session";

const entries = ["Cold", "West ramp", "Downwind"] as const;
type Entry = typeof entries[number];

function initial(entry: Entry) {
  if (entry !== "Downwind") return startInbound("steps", {
    kind: entry === "Cold" ? "cold" : "ready", trial: "normal",
  });
  const pilot = new Pilot();
  pilot.depart();
  pilot.plan();
  pilot.begin("normal");
  pilot.quarry();
  pilot.join();
  pilot.midfield();
  pilot.call(words.midpoint);
  return pause(pilot.session);
}

function supported(c: HomeCommand): c is InboundCommand {
  return c.kind !== "finish" && c.kind !== "surface" && c.kind !== "taxiBrief" && c.kind !== "shutdown";
}

const action = "min-h-11 rounded-md border border-border-strong bg-surface-2 px-2";

function Bench({ entry, exit }: { entry: Entry; exit: () => void }) {
  const [session, publish] = useState(() => initial(entry));
  const [edit, editing] = useState(false);
  const [duration, setDuration] = useState(20);
  const [stepped, steps] = useState(true);
  const [interval, bind] = useState(() => new AbortController());
  const [last, record] = useState<readonly HomeCommand[]>([]);
  const proof = useRef<ReadSight>(null);
  const [receipt, sample] = useState("");
  const active = session.status === "running";
  const view = observeInbound(session.world!);
  useEffect(() => () => interval.abort(), [interval]);

  function commit(next: InboundSession, commands: HomeCommand[] = [], draft = false) {
    if (interval.signal.aborted) return false;
    if (next.status !== session.status || draft !== edit) {
      interval.abort();
      bind(new AbortController());
    }
    editing(draft);
    publish(next);
    if (commands.length) record(commands);
    return true;
  }
  function run(ticks: number, command?: HomeCommand, release?: HomeCommand, single = false) {
    if (interval.signal.aborted || (command && !supported(command)) || (release && !supported(release))) return false;
    const pilot = new Pilot(session);
    const commands = command ? [command] : [];
    pilot.run(ticks, ...commands);
    if (release && pilot.session.status === "running") {
      pilot.run(1, release);
      commands.push(release);
    }
    return commit(single ? pause(pilot.session) : pilot.session, commands);
  }
  function stop() { commit(pause(session)); }
  function play() { commit(resume(session, 0)); }
  const controls: Omit<FlightControls<never, HomeCommand>, "seat"> = {
    signal: interval.signal, tick: session.tick, attemptNumber: 1, running: active,
    input: active ? { signal: interval.signal, pause: stop, enqueue: cmd => run(1, cmd) } : null,
    steps: stepped ? { ticks: duration, hold: (on, off) => run(duration, on, off) } : undefined,
    editing: edit, submitting: false, edit: () => { commit(pause(session, "typing"), [], true); },
    send: (cmd, mode) => run(1, cmd, undefined, mode === "step"),
    cancel: stop, resume: play, review: stop,
  };
  return <Sight value={proof}>
    <main className="flex h-dvh flex-col bg-bg text-sm text-text">
      <header className="flex min-h-[102px] shrink-0 flex-wrap items-center justify-between gap-1 border-b border-border px-2 py-1 min-[496px]:min-h-14">
        <span className="font-mono text-xs text-accent-bright">SIMULATION</span>
        <button className={action} onClick={() => {
          stop();
          steps(!stepped);
        }} disabled={edit}>{stepped ? "Seated" : "Steps"}</button>
        <output aria-label="Tick">{session.tick}</output>
        <button className={action} disabled={edit} onClick={active ? stop : play}>{active ? "Pause" : "Resume"}</button>
        <button className={action} onClick={exit}>Stop</button>
      </header>
      {stepped && active && !edit && <div className="flex min-h-[44px] shrink-0 flex-wrap items-center justify-around gap-1">
        <select data-inspect className={action} aria-label="Hold" value={duration}
          onChange={e => setDuration(Number(e.currentTarget.value))}>
          {[1, 5, 20, 60].map(n => <option key={n} value={n}>{n / 20} s</option>)}
        </select>
        <button className={action} disabled={!active} onClick={() => run(1)}>Step</button>
        <button className={action} onClick={() => sample(proof.current?.() ? "credited" : "unavailable")}>Read sight</button>
      </div>}
      {view.stage === "ramp" ? <RampSeat {...controls} seat={view.seat} />
        : view.stage === "inbound" ? <FlightDeck {...controls} stage="inbound" planned={null} seat={view.seat} />
        : <FlightDeck {...controls} stage={view.stage} seat={view.seat} canReturn={view.canReturn} />}
      <output hidden id="trace" data-sight={receipt}>{JSON.stringify(last)}</output>
    </main>
  </Sight>;
}

function App() {
  const [entry, choose] = useState<Entry>();
  return entry ? <Bench entry={entry} exit={() => choose(undefined)} />
    : entries.map(name => <button className={action} key={name} onClick={() => choose(name)}>{name}</button>);
}

createRoot(document.getElementById("fixture")!).render(<App />);
