// Test-only instruments. Plain objects and events, no browser media bindings.
// Counters expose lifetimes. Only the controller's fixed words are retained.
import type { VoiceRig } from ".";

export type Faults = { playback: "complete" | "hold" | "stall"; take: "allow" | "ask" | "deny" };

export function syntheticRig(hidden = () => false) {
  const voice = { lang: "en-US", localService: true } as SpeechSynthesisVoice;
  const spoken: string[] = [];
  const faults: Faults = { playback: "complete", take: "allow" };
  let clips = 0, players = 0, captures = 0, replays = 0, cancels = 0;
  let late = () => {};
  let fail = () => {};
  let grant = () => {};
  const synth = Object.assign(new EventTarget(), {
    pending: false, speaking: false,
    getVoices: () => [voice],
    speak(phrase: SpeechSynthesisUtterance) {
      if (players || synth.pending || synth.speaking) throw new Error("Synthetic overlap");
      const start = phrase.onstart, end = phrase.onend;
      const event = { utterance: phrase } as SpeechSynthesisEvent;
      late = () => { start?.call(phrase, event); end?.call(phrase, event); };
      fail = () => {
        synth.speaking = synth.pending = false;
        phrase.onerror?.call(phrase, event as SpeechSynthesisErrorEvent);
      };
      spoken.push(phrase.text);
      if (faults.playback === "stall") { synth.pending = true; return; }
      synth.speaking = true;
      start?.call(phrase, event);
      if (faults.playback === "complete") {
        synth.speaking = false;
        end?.call(phrase, event);
      }
    },
    cancel() {
      cancels++;
      synth.speaking = synth.pending = false;
    },
  });
  const rig: VoiceRig = {
    kind: "synthetic", confirmedTranscript: null,
    controller: {
      hidden, synth: synth as unknown as SpeechSynthesis,
      create: text => ({ text } as SpeechSynthesisUtterance),
    },
    privateReply: {
      capture(report) {
        captures++;
        clips++;
        grant = () => report("recording");
        if (faults.take !== "ask") report(faults.take === "deny" ? "failed" : "recording");
        return {
          stop() { report({ url: "blob:synthetic" }); },
          dispose() { clips--; },
        };
      },
      player() {
        players++;
        return { play() { replays++; }, dispose() { players--; } };
      },
    },
  };
  const probe = {
    set: (change: Partial<Faults>) => { Object.assign(faults, change); },
    read: () => ({
      captures, replays, clips, players, cancels, spoken: [...spoken],
      speaking: synth.speaking, pending: synth.pending,
    }),
    late: () => { late(); grant(); },
    fail: () => fail(),
  };
  return { rig, probe };
}
