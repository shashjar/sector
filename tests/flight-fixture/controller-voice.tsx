import { useState } from "react";
import { createRoot } from "react-dom/client";
import { useControllerVoice } from "@/app/practice/flight/useControllerVoice";
import { mhz } from "@/lib/practice/avionics";
import { scheduleAirtime, startAirtime, stepAirtime, type Caption } from "@/lib/practice/flight/airtime";
import { changeCom, startCom } from "@/lib/practice/flight/com";
import { type ControllerOrder } from "@/lib/practice/flight/controllerSpeech";
import { groundWords } from "@/lib/practice/flight/ground";

const base = "min-h-11 rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-accent-bright disabled:opacity-50";
const button = base + " border border-border-strong hover:bg-surface-2";
const label = "text-xs font-medium uppercase tracking-wider text-text-dim";
const channel = (tower: boolean) => tower ? "Tower · 119.850" : "Ground · 121.700";

function Received({ caption }: { caption: Caption }) {
  return <>
    <p className="text-sm font-medium text-accent-bright">
      {caption.notice ?? channel(caption.channelKHz === 119850)}
    </p>
    {caption.text && <p className="mt-1 leading-6">{caption.text}</p>}
  </>;
}

function Samples({ exit }: { exit: () => void }) {
  const voice = useControllerVoice();
  const [running, run] = useState<AbortController | null>(() => new AbortController());
  const [started, start] = useState(false);
  const [com, tune] = useState(startCom);
  const [last, save] = useState(() => stepAirtime(startAirtime(), 1, com));
  const [order, select] = useState<ControllerOrder>(null);
  const { air } = last;
  const tower = com.audio.mic === 2;
  const paused = !running;
  const latest = air.history.at(-1);

  function receive(interrupted: boolean) {
    const id = air.tick + 1;
    const revision = started ? "G2" : "G1";
    const tx = tower
      ? { id, tick: id, source: "tower", channelKHz: 119850, issued: id, text: "Skyhawk 734KT, contact Ground 121.700." } as const
      : { id, tick: id, source: "ground", channelKHz: 121700, revision, text: groundWords[revision] } as const;
    const active = tower ? { script: "handoff", id } as const : revision;
    const first = stepAirtime(scheduleAirtime(air, tx, com, { duration: 2 }), id, com, () => !interrupted);
    voice.update(first, com, active);
    const end = stepAirtime(first.air, id + 1, com);
    voice.update(end, com, active);
    save(end);
    select(active);
    if (!tower) start(true);
  }

  function retune() {
    const next = changeCom(com, { kind: "mic", com: tower ? 1 : 2 });
    voice.update(last, next, order);
    tune(next);
  }

  function pause() {
    running?.abort();
    run(running ? null : new AbortController());
  }

  return <main className="h-dvh overflow-y-auto bg-bg text-text">
    <div className="mx-auto max-w-xl px-3 py-4 sm:py-12">
      <header className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
        <div><p className={label}>Simulation · Alder Bend</p>
          <h1 className="mt-1 text-xl font-semibold sm:text-2xl">Radio samples</h1>
        </div>
        <button className={button} onClick={exit}>Exit</button>
      </header>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-mono text-sm tabular-nums">COM {com.audio.mic} · {mhz(com.radio[com.audio.mic].active)}</h2>
        <button className={button} onClick={retune} disabled={paused}>Select COM {tower ? 1 : 2}</button>
      </div>
      <section aria-label="Last received" className="rounded-xl border border-border bg-surface p-4">
        <p className={label + " mb-3"}>Last received</p>
        <div role="log">{latest ? <Received caption={latest} /> :
          <p>Try Ground twice. Which runway do you need to stop before?</p>}</div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button className={base + " bg-accent-bright text-bg hover:bg-[#ffcc76]"} onClick={() => receive(false)} disabled={paused}>Next call</button>
          <button className={button} onClick={() => receive(true)} disabled={paused}>Clipped call</button>
        </div>
      </section>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className={button} disabled={paused} aria-describedby="voice-status"
          onClick={voice.enabled ? voice.stop : () => running && voice.enable(air, running.signal)}>
          {voice.enabled ? "Turn voice off" : "Enable local voice"}
        </button>
        <button className={button} onClick={pause}>{paused ? "Resume" : "Pause"}</button>
      </div>
      <p id="voice-status" role="status" className="mt-2 text-sm text-text-dim">{voice.status}</p>
      {air.history.length > 1 && <details className="mt-3 border-t border-border">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Earlier captions</summary>
        <ol className="space-y-3">{air.history.slice(0, -1).reverse().map(c =>
          <li key={c.tick}><Received caption={c} /></li>)}</ol>
      </details>}
      <p className="mt-5 text-xs leading-5 text-text-dim">Independent Ground and Tower examples. Mock voice only. No microphone or live radio.</p>
    </div>
  </main>;
}

function Fixture() {
  const [here, enter] = useState(true);
  return here ? <Samples exit={() => enter(false)} /> : <p>Simulation ended.</p>;
}

if (!window.voiceProbe) throw new Error("Mock voice required");
createRoot(document.getElementById("fixture")!).render(<Fixture />);
