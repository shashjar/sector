import { useState } from "react";
import { createRoot } from "react-dom/client";
import { useControlInput } from "@/app/practice/flight/ControlInput";
import { PushToTalk } from "@/app/practice/flight/PushToTalk";
import type { Activity } from "@/lib/practice/flight/ptt";

// Installed after the common privacy guard and before the first render.
// No permission prompt, real track, audio graph, decoder or URL is created.
const probe = {
  requests: 0, streams: 0, stopped: 0, contexts: 0, urls: 0, playing: 0, blocked: false,
  grant: (allow: boolean): void => { throw new Error(allow ? "Unexpected grant" : "Unexpected denial"); },
  end: () => {},
};
declare global { interface Window { privateProbe: typeof probe } }
window.privateProbe = probe;

const media = Object.assign(new EventTarget(), {
  getUserMedia: (options: MediaStreamConstraints) => new Promise((resolve, reject) => {
    if (!options.audio || options.video) throw new Error("Audio-only expected");
    probe.requests++;
    probe.grant = allow => {
      probe.grant = () => {};
      if (!allow) return reject(new Error("synthetic device denial"));
      probe.streams++;
      const track = Object.assign(new EventTarget(), { stop() { probe.streams--; probe.stopped++; } });
      resolve({ getTracks: () => [track], getAudioTracks: () => [track] });
    };
  }),
});
Object.defineProperty(navigator, "mediaDevices", { value: media });

class Context {
  constructor() { probe.contexts++; }
  sampleRate = 8000;
  audioWorklet = {
    async addModule(path: string) {
      if (path !== "/worklets/readback.js") throw new Error("Unexpected processor");
    },
  };
  async resume() {}
  async close() { probe.contexts--; }
  createMediaStreamSource() { return { connect() {} }; }
}
class Processor {
  port = {
    onmessage: null as null | ((event: { data: Float32Array }) => void),
    postMessage: () => queueMicrotask(() => this.port.onmessage?.({ data: new Float32Array(8) })),
    close() {},
  };
  connect() {}
  disconnect() {}
}
class Player {
  active = false;
  onended: (() => void) | null = null;
  async play() {
    if (probe.blocked) throw new Error("synthetic refusal");
    this.active = true;
    probe.playing++;
    probe.end = () => this.onended?.();
  }
  pause() {
    if (this.active) probe.playing--;
    this.active = false;
  }
  removeAttribute() {}
  load() {}
}
Object.defineProperties(window, {
  AudioContext: { value: Context }, AudioWorkletNode: { value: Processor }, Audio: { value: Player },
});
URL.createObjectURL = () => { probe.urls++; return "blob:fixture"; };
URL.revokeObjectURL = url => { if (url === "blob:fixture") probe.urls--; };

const button = "min-h-11 touch-none select-none rounded-lg border border-border-strong px-3 text-sm hover:bg-surface-2";
function Seat({ exit }: { exit: () => void }) {
  const [radio, setRadio] = useState<AbortController | null>(() => new AbortController());
  const [tower, tune] = useState(false);
  const [steer, setSteer] = useState(0);
  const [activity, setActivity] = useState<Activity>("idle");
  function pause() {
    radio?.abort();
    setRadio(null);
    setSteer(0);
  }
  const input = useControlInput({
    active: !!radio, signal: radio?.signal, pause,
    send(frame) {
      for (const action of frame.actions) {
        if (action.kind === "hold") setSteer(action.value);
        if (action.kind === "release" || action.kind === "neutral") setSteer(0);
      }
      return true;
    },
  });
  return <main className="h-dvh overflow-y-auto bg-bg text-text" data-activity={activity}>
    <div className="mx-auto max-w-3xl space-y-3 px-3 py-3 sm:py-12">
      <p className="label">Simulation · Fictional field</p>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
        <h1 className="text-xl font-semibold">Alder Bend</h1>
        <div className="flex flex-wrap gap-2">
          <button className={button} onClick={() => radio ? pause() : setRadio(new AbortController())}>
            {radio ? "Pause" : "Resume"}
          </button>
          <button className={button} onClick={exit}>Exit</button>
        </div>
      </header>
      <div className="grid items-start gap-3 md:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="tnum text-lg font-medium">{tower ? "Tower 119.850" : "Ground 121.700"}</p>
            <button disabled={!radio} className={button} onClick={() => {
              radio?.abort();
              setRadio(new AbortController());
              tune(!tower);
              setSteer(0);
            }}>Retune</button>
          </div>
          {!tower && <p className="text-sm leading-5">Skyhawk 734KT, hold short of Runway 18.</p>}
          <div className="grid grid-cols-2 gap-2">
            <button className={button} {...input.button({ kind: "hold", control: "rudder", value: -1 })}>Steer left</button>
            <button className={button} {...input.button({ kind: "hold", control: "rudder", value: 1 })}>Steer right</button>
            <span className="col-span-2 text-center text-sm">{steer < 0 ? "Steering left" : steer > 0 ? "Steering right" : "Rudder centered"}</span>
          </div>
        </div>
        <PushToTalk signal={radio?.signal ?? null} onActivity={setActivity} />
      </div>
    </div>
  </main>;
}
function Fixture() {
  const [open, setOpen] = useState(true);
  return open ? <Seat exit={() => setOpen(false)} /> : <main>Practice closed</main>;
}
createRoot(document.getElementById("fixture")!).render(<Fixture />);
