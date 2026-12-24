import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { field, help, key, label, primary } from "@/app/practice/avionics/styles";
import { DecisionRetry, RetryOrientation } from "@/app/practice/flight/retry";
import { DecisionReview } from "@/app/practice/flight/review/DecisionReview";
import { mhz } from "@/lib/practice/avionics";
import { observeParked, startParked, type ParkedCommand } from "@/lib/practice/flight/parkedLesson";
import { createRetries, retryTraces, westDecision, type RetryPoint } from "@/lib/practice/flight/retry";
import { exit, frame, pause, resume, stepMs, submit } from "@/lib/practice/flight/session";

type Desk = ReturnType<typeof startParked>;
function advance(s: Desk, count: number, ...commands: ParkedCommand[]) {
  let active = resume(s, 0);
  for (const command of commands) active = submit(active, active.ticket, command).session!;
  for (let i = 0; i < count && active.status === "running"; i++) active = frame(active, active.anchor / 1000 + stepMs);
  return pause(active);
}
function call(s: Desk, text: string): ParkedCommand {
  return { kind: "call", text, turn: s.world!.ground.turn };
}

// A supplied prefix, driven through the same receiver as the learner. No
// presets in the ledger, transcript, queue or retry. Advance only on demand.
function supplied() {
  const entry = startParked("bench");
  const retries = createRetries(entry, observeParked, westDecision);
  const atis = advance(entry, 184,
    { kind: "com", action: { kind: "transfer", com: 2 } },
    { kind: "com", action: { kind: "monitor", com: 2, on: true } });
  const cleared = advance(atis, 420,
    call(atis, "Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa."));
  const noted = advance(cleared, 1, { kind: "note", after: 0, text: "A · B · 27" });
  let start = advance(noted, 1,
    call(noted, "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of 27, N734KT."));
  while (start.world!.ground.pending.pilot && start.tick < 900) start = advance(start, 1);
  retries.capture(start);
  return { retries, start };
}

function Bench({ leave }: { leave: (restart: boolean) => void }) {
  const [{ start, retries }] = useState(supplied);
  const [s, set] = useState(start);
  const [stopped, stop] = useState(false);
  const [review, open] = useState(false);
  const [draft, edit] = useState("");
  const [point, orient] = useState<RetryPoint | null>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { title.current?.focus(); }, [stopped, s.branch]);
  useEffect(() => () => retries.dispose(), [retries]);
  function close(restart: boolean) {
    retries.dispose();
    set(exit(s));
    leave(restart);
  }
  const seat = observeParked(s.world!);
  const attemptNumber = s.branch + 1;
  const attempts = retries.previous();
  function progress(ticks: number, ...commands: ParkedCommand[]) {
    orient(null);
    const next = advance(s, ticks, ...commands);
    retries.capture(next);
    set(next);
  }
  const last = seat.captions.findLast(c => c.channelKHz === 121700);
  return <main className="h-dvh overflow-y-auto bg-bg text-text">
    <div className="mx-auto max-w-2xl space-y-4 p-3 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
        <p className={label}>Simulation · Alder Bend</p>
        <div className="flex gap-2">
          <button className={key} onClick={() => confirm.current?.showModal()}>Restart</button>
          <button className={key} onClick={() => close(false)}>Exit</button>
        </div>
      </header>
      <h1 ref={title} tabIndex={-1} className="text-xl font-semibold tracking-tight">
        Attempt {attemptNumber} · {stopped ? "Stopped" : "Paused"}
      </h1>
      {stopped ? <>
        <DecisionRetry offer={retries.offer(s)} onRetry={choice => {
          const fork = retries.retry(s, choice);
          if (!fork) return;
          edit("");
          orient(fork.from);
          set(fork.session);
          stop(false);
        }} />
        <button className={key} aria-haspopup="dialog" onClick={() => open(true)}>Review attempts</button>
        {review && <DecisionReview traces={retryTraces({
          seat, attemptNumber, tick: s.tick, truncated: s.truncated, history: s.history,
        }, attempts)} modal dismiss={() => open(false)} />}
      </> : <>
        {point && <RetryOrientation point={point} />}
        <div className="flex flex-wrap gap-2">
          <button className={primary} onClick={() => progress(240)}>Listen 12 s</button>
          <button className={key} onClick={() => progress(1, { kind: "com", action: { kind: "transfer", com: 1 } })}>
            Swap COM 1
          </button>
          <button className={key} onClick={() => stop(true)}>Stop</button>
        </div>
      </>}
      <section aria-label="Last received" className="space-y-2 text-sm">
        <p className={label}>COM 1 · {mhz(seat.com.radio[1].active)} MHz</p>
        <p>Last heard on Ground</p>
        <p className="text-base leading-relaxed">{last?.text || last?.notice || "No words"}</p>
        <p className="text-text-dim">Note · {seat.notes.at(-1)?.text}</p>
      </section>
      {!stopped && <form className="space-y-2" onSubmit={e => {
        e.preventDefault();
        if (!draft.trim()) return;
        progress(300, call(s, draft));
        edit("");
      }}>
        <label htmlFor="reply" className="text-sm">Your call</label>
        <input id="reply" className={field} value={draft} maxLength={240}
          autoComplete="off" spellCheck={false} onChange={e => edit(e.target.value)} />
        <button className={key} disabled={!draft.trim()}>Send and listen 15 s</button>
      </form>}
      <p className={help}>The initial request, readback and note are supplied. Only the buttons advance time.</p>
      <dialog ref={confirm} aria-label="Restart" className="m-auto space-y-3 rounded-xl bg-surface p-4 text-text backdrop:bg-black/75">
        <p>Clear all attempts and restart?</p>
        <div className="flex flex-wrap gap-2">
          <button className={key} onClick={() => confirm.current?.close()}>Keep attempts</button>
          <button className={primary} onClick={() => close(true)}>Clear and restart</button>
        </div>
      </dialog>
    </div>
  </main>;
}
function Fixture() {
  const [run, change] = useState(1);
  return run ? <Bench key={run} leave={restart => change(restart ? run + 1 : 0)} />
    : <button className={key} onClick={() => change(1)}>Enter a fresh exercise</button>;
}
createRoot(document.getElementById("fixture")!).render(<Fixture />);
