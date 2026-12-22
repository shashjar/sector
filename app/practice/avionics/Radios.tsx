import { useEffect, useRef, useState } from "react";
import { comIds, mhz, parseChannel, receivers, swap, tune, type Audio, type Com, type Panel, type Radio } from "@/lib/practice/avionics";
import { heading, help, key, label, screen, shell } from "./styles";

function Receiver({ id, radio, audio, change }: { id: Com; radio: Radio; audio: Audio; change: (next: Radio) => void }) {
  const channel = parseChannel(radio.standby);
  const name = "COM " + id;
  const invalid = channel === null;
  return (
    <section aria-label={name} className="min-w-0">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className={heading}>{name}</h3>
        <div className="flex gap-2 font-mono text-[0.67rem] tracking-wider">
          {audio.mic === id && <span className="text-accent-bright">MIC</span>}
          <span className="text-[#92e6eb]">{receivers(audio).includes(id) ? "RX" : "—"}</span>
        </div>
      </div>
      <div className={screen + " grid grid-cols-[1fr_2.75rem_1fr] items-end gap-1 sm:gap-3"}>
        <div className="min-w-0 text-center">
          <p className={label}>Active</p>
          <output aria-label={name + " active"} className="flex min-h-11 items-center justify-center font-mono text-lg font-medium text-[#92e6eb] sm:text-2xl">
            {mhz(radio.active)}
          </output>
        </div>
        <button className={key + " text-[#92e6eb]"} disabled={invalid} aria-label={"Swap " + name} title={"Swap " + name}
          onClick={() => change(swap(radio))}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="h-6 w-6">
            <path d="m15 3 5 5-5 5M4 8h16M9 11l-5 5 5 5M4 16h16" />
          </svg>
        </button>
        <label className="grid min-w-0 text-center">
          <span className={label}>Standby</span>
          <input className="tnum min-h-11 w-full min-w-0 rounded-md border border-accent/35 bg-accent-wash text-center font-mono text-lg text-accent-bright sm:text-2xl"
            inputMode="decimal" autoComplete="off" spellCheck={false} aria-label={name + " standby"} value={radio.standby}
            aria-invalid={invalid} aria-describedby={invalid ? "error-" + id : undefined}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => change({ ...radio, standby: event.target.value })}
            onKeyDown={(event) => { if (event.key === "Enter" && channel !== null) event.currentTarget.blur(); }}
            onBlur={() => { if (channel !== null && radio.standby !== mhz(channel)) change({ ...radio, standby: mhz(channel) }); }} />
        </label>
      </div>
      {invalid && <p className="mt-1 text-xs text-accent-bright" id={"error-" + id}>Use 118.000–136.975 MHz in 0.025 steps.</p>}
      <div className="mt-2 grid grid-cols-2 gap-3">
        {(["MHz", "kHz"] as const).map((dial) => (
          <div key={dial} className="flex items-center justify-between gap-0.5 rounded-lg bg-bg/40">
            <button className={key + " w-10 shrink-0"} disabled={invalid} aria-label={"Decrease " + name + " " + dial}
              onClick={() => change(tune(radio, dial, -1))}>−</button>
            <span className="text-xs text-text-dim">{dial}</span>
            <button className={key + " w-10 shrink-0"} disabled={invalid} aria-label={"Increase " + name + " " + dial}
              onClick={() => change(tune(radio, dial, 1))}>+</button>
          </div>
        ))}
      </div>
    </section>
  );
}

// Short, low-level local tones only. No receiver, speech service or microphone.
function ToneCheck({ audio }: { audio: Audio }) {
  const context = useRef<AudioContext | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => () => {
    const current = context.current;
    context.current = null;
    if (current && current.state !== "closed") void current.close();
  }, []);

  async function play() {
    const previous = context.current;
    if (previous && previous.state !== "closed") void previous.close();
    setFailed(false);
    let engine: AudioContext | undefined;
    try {
      engine = new AudioContext();
      context.current = engine;
      await engine.resume();
      if (context.current !== engine) return;
      schedule(engine);
    } catch {
      if (engine && context.current !== engine) return;
      if (engine && engine.state !== "closed") void engine.close();
      context.current = null;
      setFailed(true);
    }
  }

  function schedule(engine: AudioContext) {
    const channels = receivers(audio);
    channels.forEach((id, index) => {
      const start = engine.currentTime + 0.02 + index * 0.26;
      const tone = engine.createOscillator();
      const gain = engine.createGain();
      tone.frequency.value = id === 1 ? 440 : 660;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(audio.volume / 1000, start + 0.02);
      gain.gain.linearRampToValueAtTime(0, start + 0.2);
      tone.connect(gain).connect(engine.destination);
      tone.start(start);
      tone.stop(start + 0.21);
      if (index === channels.length - 1) tone.onended = () => {
        if (context.current !== engine) return;
        context.current = null;
        void engine.close();
      };
    });
  }

  return (
    <div>
      <button className={key + " w-full"} onClick={play} disabled={!audio.volume}>Test tones</button>
      {failed && <p role="alert" className="mt-1 text-xs text-accent-bright">Audio unavailable. Check the routing display.</p>}
    </div>
  );
}

function AudioPanel({ panel, change }: { panel: Panel; change: (audio: Audio) => void }) {
  const { audio, com } = panel;
  return (
    <section aria-label="Audio panel" className={shell}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className={heading}>Audio panel</h2>
        <span className={label}>Mic → COM {audio.mic}</span>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-1 sm:gap-2">
        {comIds.map(id => (
          <button key={id} className={key + " px-1 font-mono"} aria-pressed={audio.mic === id}
            onClick={() => change({ ...audio, mic: id })}>MIC {id}</button>
        ))}
        {comIds.map(id => (
          <button key={id} className={key + " px-1 font-mono"} aria-pressed={audio.monitor[id]}
            onClick={() => change({ ...audio, monitor: { ...audio.monitor, [id]: !audio.monitor[id] } })}>MON {id}</button>
        ))}
      </div>
      <p className={help + " mt-2"}>MIC selects transmit and receive. MON keeps a receiver on when you switch microphones.</p>
      <div className={screen + " mt-3"}>
        <p className={label}>Headset · MHz</p>
        <output aria-label="Headset routing" className="mt-1 block font-mono text-sm text-[#92e6eb]">
          {!audio.volume ? "Muted" : receivers(audio).map(id => "COM " + id + " " + mhz(com[id].active)).join(" + ")}
        </output>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto] items-center gap-3">
        <label className="grid gap-1 text-xs text-text-dim">
          Volume · {audio.volume}%
          <input type="range" aria-label="Headset volume" min={0} max={100} value={audio.volume}
            onChange={(event) => change({ ...audio, volume: Number(event.target.value) })}
            className="min-h-6 w-full min-w-0 accent-accent-bright" />
        </label>
        <ToneCheck audio={audio} />
      </div>
      <p className={help + " mt-1"}>COM 1 plays a low tone and COM 2 a higher one.</p>
    </section>
  );
}

export function Radios({ panel, change }: { panel: Panel; change: (next: Panel) => void }) {
  return (
    <div className="grid min-w-0 gap-3">
      <section className={shell}>
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h2 className={heading}>Radio stack</h2>
          <span className={label}>25 kHz spacing</span>
        </div>
        <p className={help + " mb-2"}>Type a standby frequency in MHz or use the dials. Swap with the arrow.</p>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1">
          {comIds.map(id => (
            <Receiver id={id} key={id} radio={panel.com[id]} audio={panel.audio}
              change={(radio) => change({ ...panel, com: { ...panel.com, [id]: radio } })} />
          ))}
        </div>
      </section>
      <AudioPanel panel={panel} change={(audio) => change({ ...panel, audio })} />
    </div>
  );
}
