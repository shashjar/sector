export const limitSeconds = 20;
const limit = limitSeconds * 1000;
const finishing = 1500; // Same delivery window as the readback worklet.

export type Activity = "talk" | "playback" | "idle";
export type Claim = (activity: Activity) => boolean | void;
export type Press = number | "Enter" | " " | "switch";
export type Display = Readonly<{
  phase: "offline" | "idle" | "practice" | "asking" | "recording" | "finishing" | "ready" | "playing";
  armed: boolean;
  seconds: number;
  note: string;
}>;
export const initial: Display = { phase: "idle", armed: false, seconds: 0, note: "" };

type Report = "recording" | "finishing" | "failed" | { url: string };
export type Device = {
  capture: (report: (event: Report) => void) => { stop(): void; dispose(): void };
  player: (url: string, ended: (failed: boolean) => void) => { play(): void; dispose(): void };
};

/** One live radio interval. The host can reject a collision synchronously or
 * abort at any time. Only status crosses back, never the recording or words. */
export function privateTalk(signal: AbortSignal | null, device: Device, show: (next: Display) => void, claim: Claim) {
  let closed = !signal || signal.aborted;
  let state = initial;
  let activity: Activity = "idle";
  let held: Press | undefined;
  let recorder: ReturnType<Device["capture"]> | undefined;
  let player: ReturnType<Device["player"]> | undefined;
  let url = "";
  let timer: ReturnType<typeof setTimeout> | undefined;
  let since = performance.now();
  let wall = Date.now();
  let generation = 0;
  let recordingId = 0;

  function publish(next: Display) {
    state = closed ? { ...initial, phase: "offline" } : next;
    show(state);
  }

  function notify(mode: Activity) {
    try { return claim(mode) !== false; } catch { return false; }
  }

  function release() {
    held = undefined;
    clearTimeout(timer);
    if (activity !== "idle") {
      activity = "idle";
      notify("idle");
    }
  }

  function clear(note = "") {
    generation++;
    recordingId++;
    const audio = player;
    const take = recorder;
    player = recorder = undefined;
    url = "";
    audio?.dispose();
    take?.dispose();
    release();
    publish({ ...initial, note });
  }

  function reserve(mode: "talk" | "playback") {
    if (closed || activity !== "idle") return false;
    activity = mode;
    if (!notify(mode) && activity === mode) {
      activity = "idle";
      publish({ ...state, note: "Radio busy. Try again when the channel is quiet." });
    }
    return !closed && activity === mode;
  }

  // Monotonic time handles clock adjustments. Wall time also catches sleep
  // on platforms that suspend performance.now() and throttle callbacks.
  const age = () => Math.max(performance.now() - since, Date.now() - wall);

  function begin(phase: Display["phase"]) {
    clearTimeout(timer);
    since = performance.now();
    wall = Date.now();
    const ticket = ++generation;
    const duration = phase === "finishing" ? finishing : limit;
    function pulse() {
      if (ticket !== generation) return;
      const elapsed = age();
      if (elapsed >= duration) {
        if (phase === "playing") finishPlayback(false);
        else if (phase === "finishing") clear("Recording interrupted. Take discarded.");
        else stop();
        return;
      }
      timer = setTimeout(pulse, Math.min(duration - elapsed, 1000 - elapsed % 1000));
      if (phase !== "finishing") publish({ ...initial, phase, seconds: Math.floor(elapsed / 1000) });
    }
    if (phase === "finishing") publish({ ...state, phase });
    pulse();
  }

  function stop(origin?: Press) {
    if (held === undefined || (origin !== undefined && held !== origin)) return;
    held = undefined;
    if (state.phase === "asking") {
      clear("Request cancelled. A later microphone grant will be closed.");
    } else if (state.phase === "practice") {
      clear("Nothing was recorded. Submit your typed call separately.");
    } else if (state.phase === "recording") {
      if (age() > limit + finishing) return clear("Recording interrupted. Take discarded.");
      begin("finishing");
      try { recorder?.stop(); } catch { clear("Recording interrupted. Take discarded."); }
    }
  }

  function notice(event: Report) {
    if (state.phase === "asking" && age() >= limit) return stop();
    if (state.phase === "recording" && age() > limit + finishing
        || state.phase === "finishing" && age() >= finishing) {
      return clear("Recording interrupted. Take discarded.");
    }
    if (event === "failed") return clear("Microphone unavailable. Try again or practice with recording off.");
    if (event === "recording" && state.phase === "asking") begin("recording");
    if (event === "finishing" && state.phase === "recording") {
      held = undefined;
      begin("finishing");
    }
    if (typeof event === "object" && (state.phase === "recording" || state.phase === "finishing")) {
      if (!event.url.startsWith("blob:")) return clear("Recording unavailable. Try again.");
      url = event.url;
      generation++;
      release();
      publish({ ...initial, phase: "ready" });
    }
  }

  function start(origin: Press) {
    if (state.phase !== "idle" || !reserve("talk")) return false;
    const armed = state.armed;
    held = origin;
    begin(armed ? "asking" : "practice");
    if (armed) {
      try {
        // Let the shared recorder finish its own stop/release stack before
        // disposing it. Even reports already posted must match this owner.
        const id = ++recordingId;
        const take = device.capture(event => queueMicrotask(() => {
          if (id === recordingId && recorder && (!url || event === "failed")) notice(event);
        }));
        if (closed || id !== recordingId) take.dispose();
        else recorder = take;
      } catch {
        clear("Microphone unavailable. Try again or practice with recording off.");
      }
    }
    return held === origin;
  }

  function finishPlayback(failed: boolean) {
    const audio = player;
    player = undefined;
    generation++;
    audio?.dispose();
    release();
    publish({ ...initial, phase: "ready", note: failed ? "Playback unavailable. Retry or discard this take." : "" });
  }

  function replay() {
    if (state.phase === "playing") return finishPlayback(false);
    if (state.phase !== "ready" || !url || !reserve("playback")) return;
    begin("playing");
    try {
      const audio = device.player(url, failed => {
        if (player === audio) finishPlayback(failed);
      });
      if (closed || activity !== "playback") return audio.dispose();
      player = audio;
      audio.play();
    } catch {
      finishPlayback(true);
    }
  }

  function dispose() {
    if (closed) return;
    closed = true;
    signal?.removeEventListener("abort", dispose);
    clear();
  }

  if (!closed) signal!.addEventListener("abort", dispose, { once: true });
  publish(initial);
  return {
    start, stop, replay, dispose,
    arm(armed: boolean) {
      if (state.phase === "idle") publish({ ...initial, armed });
    },
    cancel(origin?: Press) {
      const engaged = state.phase !== "idle" || state.armed || activity !== "idle";
      if (!closed && engaged && (origin === undefined || origin === held)) clear("Practice cleared. Microphone off.");
    },
  };
}
