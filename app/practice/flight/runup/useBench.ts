import { useEffect, useState } from "react";
import { advanceBench, runupSession, type Bench, type Command, type Variation } from "@/lib/practice/flight/runup/bench";
import type { Decision } from "@/lib/practice/flight/runup";
import { frame, pause, reset, resume, submit } from "@/lib/practice/flight/session";

type View = "steps" | "running" | "pause" | Decision;
type Host = Readonly<{ variation: Variation; session: Bench; view: View }>;

const start = (variation: Variation): Host => ({ variation, session: runupSession(variation), view: "steps" });
function stop(host: Host, reason: "manual" | "blur" | "hidden" = "manual"): Host {
  if (host.view !== "running" && host.view !== "steps") return host;
  return { ...host, view: "pause", session: pause(host.session, reason) };
}
function progress(host: Host, session: Bench): Host {
  if (host.session === session) return host;
  if (session.world?.drill.limit) return { ...host, session, view: "discontinue" };
  if (host.view === "running" && session.status !== "running") return { ...host, session, view: "pause" };
  return { ...host, session };
}

export function useBench() {
  const [host, set] = useState(() => start("steady"));
  const { view, session, variation } = host;
  useEffect(() => {
    const blur = () => set(h => stop(h, "blur"));
    const hidden = () => { if (document.hidden) set(h => stop(h, "hidden")); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") set(h => stop(h)); };
    window.addEventListener("blur", blur);
    window.addEventListener("keydown", escape);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("blur", blur);
      window.removeEventListener("keydown", escape);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);
  useEffect(() => {
    if (view !== "running") return;
    let id = requestAnimationFrame(draw);
    function draw(now: number) {
      set(h => h.view === "running" ? progress(h, frame(h.session, now)) : h);
      id = requestAnimationFrame(draw);
    }
    return () => cancelAnimationFrame(id);
  }, [view]);

  function command(c: Command) {
    set(h => {
      if (h.session.ticket !== session.ticket || h.view !== view) return h;
      if (view === "steps") return progress(h, advanceBench(h.session, 1, c));
      if (view !== "running") return h;
      const result = submit(h.session, session.ticket, c);
      return result.session ? progress(h, result.session) : stop(h);
    });
  }
  function advance(count: number) {
    set(h => h.view === "steps" && h.session.ticket === session.ticket
      ? progress(h, advanceBench(h.session, count)) : h);
  }
  function run() {
    const now = performance.now();
    set(h => h.view === "steps" ? { ...h, view: "running", session: resume(h.session, now) } : h);
  }
  function decide(decision: Decision) {
    set(h => ({ ...stop(h), view: decision }));
  }
  function retry(next = variation) {
    set(h => next === h.variation ? { ...h, view: "steps", session: reset(h.session) } : start(next));
  }
  return {
    view, command, advance, run, decide, retry, variation, drill: session.world!.drill,
    pausedBy: session.reason,
    suspend: () => set(h => stop(h)),
    resumeSteps: () => set(h => h.view === "pause" ? { ...h, view: "steps" } : h),
  };
}
export type BenchHost = ReturnType<typeof useBench>;
