import { useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Cockpit } from "@/app/practice/flight/cockpit/Cockpit";
import {
  cockpitSeat, commandCockpit, releaseCockpit, startCockpit, stepCockpit,
  type CockpitCommand, type CockpitState,
} from "@/app/practice/flight/cockpit/model";
import { createSession, frame, parked, pause, resume, stepMs, submit, type Model } from "@/lib/practice/flight/session";

// Private stationary bench only. Until the instrument adapter lands, project
// the two lagged readings from trainer.md here, never in the control model.
type Bench = { cockpit: CockpitState; rpm: number; flap: number | null; powered: number };
const lag = (old: number, next: number, tau: number) =>
  old + (next - old) * (1 - Math.exp(-stepMs / (tau * 1000)));

function setup(preset: "cold" | "ready") {
  const cockpit = startCockpit(preset);
  const { engineRpm, mainPowered } = cockpit.systems;
  const model: Model<Bench, CockpitCommand> = {
    ...parked,
    world: { cockpit, rpm: engineRpm, flap: mainPowered ? 0 : null, powered: mainPowered ? 1000 : 0 },
    release: world => ({ ...world, cockpit: releaseCockpit(world.cockpit) }),
    change(world, action) {
      if (action.source === "pilot") {
        const { command } = action;
        const next = commandCockpit(world.cockpit, command, parked.world.speedMps);
        if (!next) return { world, suspend: true };
        return {
          world: { ...world, cockpit: next },
          evidence: command.kind === "handoff" && world.cockpit.assist !== next.assist ? [{
            source: "pilot", kind: "handoff", entity: "yoke", data: { axes: "pitch,roll", owner: command.yoke },
          }] : [],
        };
      }
      if (action.source !== "step") return { world };
      const { state } = stepCockpit(world.cockpit);
      const { mainPowered, engineRpm, flapsDeg } = state.systems;
      const powered = mainPowered ? Math.min(1000, world.powered + stepMs) : 0;
      return {
        world: {
          cockpit: state, powered,
          rpm: lag(world.rpm, engineRpm, 0.4),
          flap: powered < 1000 ? null : lag(world.flap ?? flapsDeg, flapsDeg, 0.5),
        },
      };
    },
  };
  return createSession("cockpit", model);
}

const key = "min-h-[44px] min-w-[44px] rounded-md border border-border-strong bg-surface px-3 text-sm font-medium";

function Fixture() {
  const [view, show] = useState(() => setup("cold"));
  const session = useRef(view);
  const [span, change] = useState<AbortController | null>(null);
  const [warning, warn] = useState("");
  const focus = useRef<HTMLButtonElement>(null);
  const running = view.status === "running";

  function publish(next: typeof view) {
    if (next.status !== "running") {
      span?.abort();
      change(null);
    }
    session.current = next;
    show(next);
  }
  useLayoutEffect(() => {
    focus.current?.focus({ preventScroll: true });
    if (!span) return;
    let id = requestAnimationFrame(paint);
    function paint() {
      if (span?.signal.aborted) return;
      const next = frame(session.current, performance.now());
      if (session.current !== next) {
        session.current = next;
        show(next);
      }
      if (next.status === "running") id = requestAnimationFrame(paint);
      else {
        span?.abort();
        change(null);
      }
    }
    return () => cancelAnimationFrame(id);
  }, [span]);

  function enqueue(command: CockpitCommand) {
    if (!span || span.signal.aborted) return false;
    const result = submit(session.current, session.current.ticket, command);
    if (!result.session) {
      warn("Input queue unavailable. Pending changes were canceled.");
      return false;
    }
    session.current = result.session;
    return true;
  }
  const stop = () => publish(pause(session.current));
  function start() {
    if (session.current !== view || running) return;
    const next = resume(view, performance.now());
    if (next.status !== "running") return;
    warn("");
    change(new AbortController());
    publish(next);
  }

  const { cockpit, rpm, flap } = view.world!;
  const seat = cockpitSeat(cockpit);
  const { look, power } = seat;
  return (
    <main className="h-dvh scroll-pt-24 overflow-y-auto">
      <div className="mx-auto max-w-4xl space-y-3 px-3 pb-8">
        <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-bg py-2">
          <div>
            <p className="font-mono text-xs tracking-wider text-accent-bright uppercase">Simulation</p>
            <h1 className="text-lg font-semibold [@media(max-height:25rem)]:sr-only">Trainer A</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!running && <span role="status" className="text-sm text-text-dim [@media(max-height:25rem)]:sr-only">Paused</span>}
            {running
              ? <button ref={focus} key="pause" type="button" className={key} onClick={stop}>Pause</button>
              : <button ref={focus} key="resume" type="button" disabled={view.reason === "conflict"} className={key + " border-accent text-accent-bright"} onClick={start}>Resume</button>}
          </div>
        </header>
        {warning && <p role="alert">{warning}</p>}
        {view.reason === "lag" && <p role="alert">Frame delayed. Held controls released.</p>}
        {view.reason === "conflict" && <p role="alert">Control change rejected. Reset the bench to continue.</p>}
        <Cockpit seat={seat} active={running} signal={span?.signal} enqueue={enqueue} pause={stop}
          outside={() => (
            <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
              <span className="text-text-dim">West ramp</span>
              <span className="font-mono">{look === 0 ? "Ahead · 090°T" : look > 0 ? "Right · 180°T" : "Left · 000°T"}</span>
            </div>
          )}
          instruments={
            <div className="grid h-full grid-cols-[repeat(auto-fit,minmax(min(100%,4.6rem),1fr))] items-center gap-2">
              {[
                ["RPM", String(Math.round(rpm))],
                ["Main bus", power.volts ? power.volts + " V" : null],
                ["Flaps", flap !== null ? Math.round(flap) + "°" : null],
              ].map(([label, value]) => (
                <div key={label}>
                  <div className="text-sm text-text-dim">{label}</div>
                  <div className="font-mono text-xl text-[#b9f4f2] tabular-nums">
                    {value ?? <span className="text-text-dim"><span aria-hidden>—</span><span className="sr-only">Unavailable</span></span>}
                  </div>
                </div>
              ))}
            </div>
          } />
        <p className="text-sm text-text-dim">Stationary bench · No radio link or microphone</p>
        {!running && <div className="flex flex-wrap items-center gap-2 text-sm text-text-dim">
          Reset bench
          {(["cold", "ready"] as const).map(preset => (
            <button key={preset} type="button" className={key} onClick={() => {
              warn("");
              publish(setup(preset));
              focus.current?.focus();
              focus.current?.closest("main")?.scrollTo({ top: 0 });
            }}>{preset === "ready" ? "Ready" : "Cold"}</button>
          ))}
        </div>}
      </div>
    </main>
  );
}

const viewport = document.createElement("meta");
viewport.name = "viewport";
viewport.content = "width=device-width,initial-scale=1";
document.head.append(viewport);
createRoot(document.getElementById("fixture")!).render(<Fixture />);
