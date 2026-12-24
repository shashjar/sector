// Only the client hook binds browser objects. Tests supply an isolated device.
import { controllerInterval, type ControllerLine, type Settle, type VoiceStart } from ".";

export const unavailable = "Text only. No local English voice available.";
export const ready = "Local voice on for new controller calls.";
const failed = "Playback stopped. Read the caption or enable voice again.";
const late = "Voice was too slow. Read the caption or enable voice again.";
const waitMs = 2000;
const limitMs = 20_000;

type Device = Readonly<{
  synth: SpeechSynthesis;
  create: (text: string) => SpeechSynthesisUtterance;
  hidden: () => boolean;
}>;
type Report = (message: string) => void;
type Selection = Readonly<{ phrase: SpeechSynthesisUtterance; voice: SpeechSynthesisVoice; lang: string; text: string }>;

function localEnglish(voice: SpeechSynthesisVoice) {
  return voice.localService === true && /^en(?:[-_][a-z0-9]{2,8})*$/i.test(voice.lang);
}

function choose(voices: SpeechSynthesisVoice[]) {
  const local = voices.filter(localEnglish);
  return local.find(v => /^en[-_]us$/i.test(v.lang)) ?? local[0];
}

function retained(synth: SpeechSynthesis, { voice, lang, phrase, text }: Selection) {
  return synth.getVoices().includes(voice) && localEnglish(voice) && voice.lang === lang
    && phrase.voice === voice && phrase.lang === lang && phrase.text === text;
}

// Discovery and queuing share one start deadline. Only a currently accepted
// utterance may be cancelled. A device error or end already retired it.
function queue({ synth, create, hidden }: Device, line: ControllerLine, settle: Settle,
  status: Report, fallback: Report, signal: AbortSignal) {
  // A synchronous callback can interrupt playback before queue() returns
  // its disposer to the radio player. Check the host signal directly too.
  const stopped = () => hidden() || signal.aborted;
  const busy = () => synth.speaking || synth.pending || synth.paused;
  let selected: Selection | null = null;
  let done = false;
  let ownership: "new" | "accepted" | "retired" = "new";
  let loading = false;
  let submitting = false;
  let deferred: { reason?: string } | null = null;
  const deadline = performance.now() + waitMs;
  let timer = setTimeout(() => finish(selected ? late : unavailable), waitMs);

  function finish(reason?: string) {
    if (done) return;
    // A mock or browser may synchronously report failure during speak().
    // Wait for its return or throw before deciding whether we own anything.
    if (submitting) {
      deferred ??= { reason };
      return;
    }
    done = true;
    clearTimeout(timer);
    try { synth.removeEventListener("voiceschanged", load); } catch { reason = failed; }
    if (selected) {
      const { phrase } = selected;
      phrase.onstart = phrase.onend = phrase.onerror = null;
    }
    if (ownership === "accepted") {
      ownership = "retired";
      // Window-global. The host must keep other producers off this queue.
      try { synth.cancel(); } catch { reason = failed; }
    }
    settle(reason ? "failed" : "ended");
    if (reason) fallback(reason);
    else status(ready);
  }

  function terminal(reason?: string) {
    ownership = "retired";
    finish(reason);
  }

  function submit(phrase: SpeechSynthesisUtterance) {
    submitting = true;
    try {
      synth.speak(phrase);
      if (ownership === "new") ownership = "accepted";
    } catch {
      terminal(failed);
    }
    submitting = false;
    if (deferred) finish(deferred.reason);
  }

  function start(event: SpeechSynthesisEvent) {
    if (done || deferred || !selected?.phrase.onstart) return;
    selected.phrase.onstart = null;
    try {
      if (stopped() || (event?.utterance && event.utterance !== selected.phrase)
        || !retained(synth, selected)) return finish(unavailable);
    } catch {
      return finish(unavailable);
    }
    if (done || deferred) return;
    if (performance.now() >= deadline) return finish(late);
    clearTimeout(timer);
    timer = setTimeout(() => finish(late), limitMs);
    status(line.speaker + " · Speaking");
  }

  function load() {
    if (done || deferred || loading) return;
    loading = true;
    try {
      if (stopped()) return finish();
      if (selected) {
        if (!retained(synth, selected)) finish(unavailable);
        return;
      }
      const voices = synth.getVoices();
      if (!voices.length) return;
      const voice = choose(voices);
      if (!voice) return finish(unavailable);
      if (busy()) return finish(failed);
      const { lang } = voice;
      const phrase = create(line.spoken);
      selected = { phrase, voice, lang, text: line.spoken };
      phrase.lang = lang;
      phrase.voice = voice;
      phrase.rate = 1;
      phrase.onstart = start;
      phrase.onend = () => terminal();
      phrase.onerror = () => terminal(failed);
      if (!retained(synth, selected)) return finish(unavailable);
      if (done) return;
      if (performance.now() >= deadline) return finish(late);
      status(line.speaker + " · Queued");
      if (done || stopped()) return finish();
      if (busy()) return finish(failed);
      loading = false;
      submit(phrase);
    } catch {
      finish(failed);
    } finally {
      loading = false;
    }
  }

  status(line.speaker + " · Loading local voice");
  try { synth.addEventListener("voiceschanged", load); } catch { finish(failed); }
  load();
  return () => finish();
}

export function connectVoice(initial: VoiceStart, signal: AbortSignal, device: Device, status: Report, fallback: Report) {
  const voices = device.synth.getVoices();
  if (voices.length && !choose(voices)) return null;
  return controllerInterval(initial, signal, (line, settle) => queue(device, line, settle, status, fallback, signal));
}
