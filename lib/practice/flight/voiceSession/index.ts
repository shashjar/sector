import { routeCom } from "../com";
import { controllerChannel } from "../controllerSpeech";
import { connectVoice, ready, unavailable } from "../controllerSpeech/device";
import type { World } from "../homePhase";
import type { Activity, Device } from "../ptt";
import { adapter, type Period } from "../session/adapters";
import { observeVoice, voiceFrame, type Observation } from "./observation";

// Private integration bench only. There is no default device selection,
// transcript submission callback or path from a device into lesson commands.
export type VoiceRig = Readonly<{
  kind: "synthetic";
  controller: Parameters<typeof connectVoice>[2];
  privateReply: Device;
  confirmedTranscript: null;
}>;
export type VoiceState = Readonly<{ signal: AbortSignal | null; listening: boolean; status: string }>;
export const initialVoice: VoiceState = { signal: null, listening: false, status: "Captions only." };
type Speaker = { owner: AbortController; update: NonNullable<ReturnType<typeof connectVoice>> };
type Run = { period: Period; origin: object; last?: Observation };
type Panel = (state: VoiceState) => void;

function routeChanged(a: Observation, b: Observation) {
  const x = a.com, y = b.com;
  return x.audio.mic !== y.audio.mic || x.powered !== y.powered
    || x.radio[1].active !== y.radio[1].active || x.radio[2].active !== y.radio[2].active
    || x.generation[1] !== y.generation[1] || x.generation[2] !== y.generation[2];
}

function occupied({ com, busy }: Observation) {
  const transmit = com.radio[com.audio.mic].active;
  return com.powered && busy.some(channel => channel === transmit || controllerChannel(channel));
}

/** One observer for the whole flight. A live clock alone never opens a
 * device. The visible radio pane supplies a separate, shorter lifetime. */
export function voiceSession(rig: VoiceRig) {
  if (rig.kind !== "synthetic" || rig.confirmedTranscript !== null) throw new TypeError("Synthetic bench only");
  let run: Run | null = null;
  let report: Panel | null = null;
  let speaker: Speaker | null = null;
  let reply: AbortController | null = null;
  let activity: Activity = "idle";
  let speaking = false;
  let status = initialVoice.status;

  function publish(message: string) {
    status = message;
    report?.({ signal: reply?.signal ?? null, listening: !!speaker, status });
  }
  function silence(message: string) {
    const old = speaker;
    speaker = null;
    speaking = false;
    old?.owner.abort();
    publish(message);
  }
  function discard() {
    const old = reply;
    reply = null;
    activity = "idle";
    old?.abort();
  }
  function stop() {
    discard();
    silence(initialVoice.status);
  }

  function listen(pressed?: Pick<VoiceState, "signal" | "listening">) {
    if (pressed && (pressed.signal !== reply?.signal || pressed.listening !== !!speaker)) return;
    if (speaker) return silence(initialVoice.status);
    if (!report || !reply || !run?.last || run.period.signal.aborted || rig.controller.hidden()) return;
    const lease = reply;
    const owner = new AbortController();
    try {
      const update = connectVoice({ origin: run.origin, tick: run.last.tick }, owner.signal, rig.controller, message => {
        if (owner.signal.aborted) return;
        speaking = message !== ready;
        publish(speaking ? message : "Listening for new controller calls.");
      }, reason => { if (!owner.signal.aborted) silence(reason); });
      // Even a synchronous device probe can close this panel or change
      // the clock interval. Never install into the replacement owner.
      if (reply !== lease || !update) {
        owner.abort();
        if (reply === lease) silence(unavailable);
        return;
      }
      speaker = { owner, update };
      publish("Listening for new controller calls.");
    } catch {
      owner.abort();
      if (reply === lease) silence(unavailable);
    }
  }

  function claim(signal: AbortSignal | null, mode: Activity) {
    if (!signal || signal.aborted || signal !== reply?.signal || !run?.last || !report) return false;
    if (mode !== "idle" && (occupied(run.last) || speaking || activity !== "idle")) return false;
    activity = mode;
    return true;
  }

  function read(current: Run, sample: Observation, tick: number) {
    if (current !== run || current.period.signal.aborted) return;
    const previous = current.last;
    if (sample.tick !== tick || previous && tick !== previous.tick + 1) {
      if (previous && previous.tick === tick && sample.tick === tick) return;
      current.last = undefined;
      return stop();
    }
    current.last = sample;
    receiver(sample, previous);
    if (current === run && reply) speaker?.update(voiceFrame(sample, current.origin), sample.com, sample.order);
  }

  // Radio ownership follows the displayed receiver. Opening a pane in
  // Text steps must not need movement or replay the last delivery.
  function receiver(sample: Observation, previous?: Observation) {
    if (!report || rig.controller.hidden()) {
      if (reply || speaker) stop();
      return;
    }
    if (!routeCom(sample.com).receive.length) {
      const reason = sample.com.powered ? "No receiver audible. Check volume and monitoring." : "Radio off.";
      if (reply || speaker || status !== reason) {
        discard();
        silence(reason);
      }
      return;
    }
    if (previous && routeChanged(previous, sample)) {
      discard();
      silence("Radio changed. Enable listening for new calls.");
    }
    // Retire saved clips too. A fresh call must not leave the response to
    // the previous one on the pad. No ATIS loop on the other COM can key it.
    if (previous && (previous.station !== sample.station || sample.heard
      || occupied(sample) && (!occupied(previous) || activity !== "idle"))) {
      discard();
    }
    if (!reply) {
      reply = new AbortController();
      publish(previous && !routeCom(previous.com).receive.length ? initialVoice.status : status);
    }
  }

  const observer = adapter<World, Observation>(observeVoice, period => {
    const current: Run = { period, origin: {} };
    stop();
    run = current;
    function dispose() {
      if (current !== run) return;
      run = null;
      stop();
    }
    period.signal.addEventListener("abort", dispose, { once: true });
    return {
      current(sample, tick) {
        if (sample.tick !== tick || current !== run || period.signal.aborted) return;
        current.last = { ...sample, heard: null };
        receiver(current.last);
      },
      read: (sample, tick) => read(current, sample, tick), dispose,
    };
  });

  function mount(show: Panel) {
    if (report) throw new Error("Only one active radio pane");
    const owner: Panel = state => show(state);
    report = owner;
    if (run?.last && !run.period.signal.aborted && !rig.controller.hidden()) receiver(run.last);
    else publish(initialVoice.status);
    return () => {
      if (report !== owner) return;
      report = null;
      stop();
    };
  }
  return { adapter: observer, mount, listen, claim };
}
