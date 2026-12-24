import { useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { TranscriptDraft } from "@/app/practice/flight/TranscriptDraft";
import { mhz } from "@/lib/practice/avionics";
import { changeCom, startCom } from "@/lib/practice/flight/com";
import { groundWords } from "@/lib/practice/flight/ground";
import { fixtureProfile, reviewTake, type DraftStub, type Turn } from "@/lib/practice/flight/recognition";

const taxi = "Runway 27 via Alpha, cross 18 on Alpha, Bravo, N734KT.";
const complete = taxi.replace("Bravo,", "Bravo, hold short of Runway 27,");
const amended = "Alpha, hold short of 18, N734KT.";
const side = "Hold short of Runway 28 left, N246SP.";
const words = (text: string, unsure = "") => ({
  kind: "final", speaker: "pilot", text,
  uncertain: unsure ? [{ start: text.indexOf(unsure), end: text.indexOf(unsure) + unsure.length }] : [],
});

const exercises = [
  { name: "Taxi reply", caption: complete, result: words(taxi) },
  { name: "Amended hold", caption: amended, result: words(amended.replace("734", "743"), "743") },
  { name: "Runway side", caption: side.replace("left", "right"), result: words(side, "left") },
  { name: "Engine noise", caption: "Engine noise only", result: { kind: "abstain" } },
  { name: "Controller playback", caption: groundWords.G1, result: { ...words(groundWords.G1), speaker: "controller" } },
  { name: "Unsupported", caption: complete, result: null },
  { name: "Delayed", caption: complete, result: words(taxi) },
];

const counts = { requests: 0, jobs: 0, players: 0, released: 0, confirmations: 0 };
const probe = { counts, late: () => {}, revoke: () => {} };
declare global { interface Window { draftProbe: typeof probe } }
window.draftProbe = probe;

function exercise(index: number) {
  const picked = exercises[index];
  const host = new AbortController();
  const turn: Turn = {
    run: "west", branch: 1, aircraft: index === 2 ? "N246SP" : "N734KT",
    station: index === 2 ? "Birch Ground" : "Alder Bend Ground", channelKHz: 121700,
    radio: startCom(), revision: index === 1 ? "G2" : "G1", turn: {}, take: {}, receipt: {},
  };
  let owner = turn;
  let supported = true;
  const expiresMs = Date.now() + 3_600_000;
  const stub: DraftStub = {
    inspect: () => supported ? { ...fixtureProfile, expiresMs } : null,
    request(id, signal, deliver) {
      counts.requests++;
      counts.jobs++;
      probe.late = () => deliver(id, words("Old call, N743KT."));
      const timer = setTimeout(() => deliver(id, picked.result), picked.name === "Delayed" ? 3000 : 80);
      signal.addEventListener("abort", () => { clearTimeout(timer); counts.jobs--; });
    },
  };
  const review = reviewTake({
    at: turn, current: () => owner, signal: host.signal, durationMs: 6200, source: "pilot",
    discard: () => { counts.released++; },
    replay(signal) {
      counts.players++;
      signal.addEventListener("abort", () => { counts.players--; });
    },
  }, picked.result === null ? undefined : stub);
  probe.revoke = () => { supported = false; };
  return {
    review, picked, turn, index, host,
    retune() {
      owner = { ...owner, radio: changeCom(owner.radio, { kind: "transfer", com: 1 }) };
      host.abort();
      return owner.radio.radio[1].active;
    },
  };
}

const control = "min-h-11 rounded-lg border border-border-strong px-3 text-sm hover:bg-surface-2";

function Desk() {
  const [desk, setDesk] = useState(() => exercise(0));
  const [typed, setTyped] = useState("");
  const [frequency, setFrequency] = useState(desk.turn.channelKHz);
  const editor = useRef<HTMLTextAreaElement>(null);
  const staged = useRef(false);
  const { turn, review, picked } = desk;
  useLayoutEffect(() => () => desk.host.abort(), [desk]);
  useLayoutEffect(() => {
    // Wait for the tall review card to collapse before focusing the call.
    // Otherwise the first line can disappear under the radio on a phone.
    if (!staged.current) return;
    staged.current = false;
    editor.current?.focus({ preventScroll: true });
    editor.current?.scrollIntoView({ block: "center" });
  }, [typed]);

  function next(index: number) {
    desk.host.abort();
    const next = exercise(index);
    setFrequency(next.turn.channelKHz);
    setDesk(next);
  }

  function stage(text: string) {
    if (typed || editor.current?.value !== "") return false;
    counts.confirmations++;
    staged.current = true;
    setTyped(text);
    return true;
  }

  return <main className="mx-auto flex h-dvh max-w-4xl flex-col px-[12px] text-text sm:px-5">
    <header className="border-b border-border py-[12px]">
      <p className="label" style={{ letterSpacing: "0.05em" }}>Simulation · No audio</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-sm font-semibold sm:text-base">{turn.station}</h1>
        <p className="font-mono text-sm text-[#b9f4f2]">COM 1 · {mhz(frequency)}</p>
      </div>
    </header>
    <div className="min-h-0 overflow-y-auto px-1 py-3">
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        <TranscriptDraft review={review} occupied={!!typed} stage={stage} playbackCaption={"Mock replay · " + picked.caption} />
        <div className="min-w-0 space-y-3 py-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="call" className="font-medium">Your call</label>
            <span className="text-sm text-text-dim">{turn.aircraft} · Unsent</span>
          </div>
          <textarea id="call" value={typed} ref={editor} rows={4} autoComplete="off" spellCheck={false}
            onChange={event => setTyped(event.target.value)}
            className="block w-full rounded-lg border border-border-strong bg-surface p-3 text-base" />
          <p className="text-sm text-text-dim">The lesson stays paused. This private exercise has no microphone or controller connection.</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <label className="label" htmlFor="example">Fictional take</label>
        <select id="example" className="min-h-11 min-w-0 rounded-lg border border-border-strong bg-surface px-2 text-sm"
          value={desk.index} onChange={event => next(+event.target.value)}>
          {exercises.map((item, i) => <option value={i} key={item.name}>{item.name}</option>)}
        </select>
        <button type="button" className={control} onClick={() => next(desk.index)}>New take</button>
        <button type="button" className={control} disabled={frequency !== turn.channelKHz}
          onClick={() => setFrequency(desk.retune())}>Retune</button>
      </div>
    </div>
  </main>;
}

createRoot(document.getElementById("fixture")!).render(<Desk />);
