import { stepMs } from "@/lib/practice/flight/session";
import { mhz } from "@/lib/practice/avionics";
import { services } from "@/lib/practice/flight/fixtures/localLesson";
import type { Result } from "@/lib/practice/flight/coach/bench";
import { key, primary } from "../../avionics/styles";
import { clock } from "../FlightRoom";
import { label, note } from "./Seat";

const at = (tick: number) => clock(tick) + "." + String(tick * stepMs % 1000 / 10).padStart(2, "0");

function Record({ view, draft, history, omitted, pulls }: Result) {
  const attempts = history.filter(e => e.kind === "attempt" || e.kind === "call");
  // Only received captions, never the controller's hidden schedule. In the
  // same instant a radio receipt precedes the choice it makes possible.
  const received = view.received.map(c => ({
    tick: c.tick, title: (c.channelKHz === services.atis.channelKHz ? "ATIS" :
      view.kind === "ramp" ? "Ground" : "Controller") + " · " + mhz(c.channelKHz),
    text: [c.notice, c.text].filter(Boolean).join(" · "), help: false,
  }));
  const decisions = history.map(e => ({
    tick: e.tick, title: (e.source === "instructor" ? "Instructor" : e.source === "session" ? "Exercise" : "You") +
      (e.kind === "hint" ? " · Hint" : e.kind === "example" ? " · Example" : ""),
    text: e.kind === "attempt" || e.kind === "call" ? "Submitted words shown above" : e.text,
    help: e.source === "instructor",
  }));
  const commands = pulls.map(tick => ({ tick, title: "You", text: "Requested half yoke pull for 0.5 s", help: false }));
  const timeline = [...commands, ...received, ...decisions].sort((a, b) => a.tick - b.tick);
  return (
    <section className="space-y-4">
      <div className="space-y-2">
        <h2 className="text-lg font-medium">{view.kind === "ramp" ? "Your calls" : "Your copy"}</h2>
        {attempts.length ? attempts.map(e => <div key={e.sequence} className="space-y-1 border-l-2 border-border-strong pl-3">
          <p className={label}>{at(e.tick)} · {e.help === "none" ? "No hint on this prompt" : "After " + e.help}</p>
          <p className="whitespace-pre-wrap">{e.text}</p>
        </div>) : <p className={note}>{omitted ? "No submission in the retained history." : "No submission."}</p>}
        {draft && <div className="space-y-1">
          <p className={label}>Unsubmitted draft</p>
          <p className="whitespace-pre-wrap">{draft}</p>
        </div>}
      </div>
      <div className="space-y-2">
        <h2 className="text-lg font-medium">Radio, decisions and help</h2>
        {omitted > 0 && <p role="alert">Partial record · {omitted} earlier events omitted.</p>}
        {!history.length && <p className={note}>Independent practice. No recorded interventions.</p>}
        <ol className="space-y-2">
          {timeline.map((e, i) => <li key={i} className="flex flex-wrap items-start gap-x-2 border-t border-border pt-2 text-sm">
            <span className="font-mono text-xs text-text-dim">{at(e.tick)}</span>
            <div className="min-w-0 flex-1 basis-48">
              <p className={e.help ? "text-[#a8f4fb]" : "text-text-dim"}>{e.title}</p>
              <p>{e.text}</p>
            </div>
          </li>)}
        </ol>
      </div>
    </section>
  );
}

export function Review({ current, previous, retry, vary, close }: {
  current: Result; previous?: Result; retry: () => void; vary: () => void; close: () => void;
}) {
  return (
    <article className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-medium tracking-tight">Your attempt</h1>
      <div className="flex flex-wrap gap-2">
        <button className={primary} onClick={retry}>Try again</button>
        {current.view.kind === "cruise" && current.view.traffic && !current.view.unresolved &&
          <button className={key} onClick={vary}>Vary the traffic exchange</button>}
        <button className={key} onClick={close}>Choose another exercise</button>
      </div>
      <Record {...current} />
      {previous && <details className="rounded-md border border-border p-2">
        <summary className="min-h-11 cursor-pointer content-center text-sm">Previous attempt</summary>
        <Record {...previous} />
      </details>}
      <p>{current.view.kind === "ramp" ? "Which controller words changed your plan? Where would you stop if unsure?"
        : "When did you have attention to spare? What did you defer, and what brought you back?"}</p>
      <p className={note}>A question or unclear call stays in your record. Receipt, understanding and handling are separate.
        Discuss the exercise with an instructor. No flight credit.</p>
    </article>
  );
}
