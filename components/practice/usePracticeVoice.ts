import { useCallback, useEffect, useRef, useState } from "react";

function englishVoice(voices: SpeechSynthesisVoice[]) {
  const local = voices.filter(voice => voice.localService && /^en([-_]|$)/i.test(voice.lang));
  return local.find(voice => /^en[-_]US$/i.test(voice.lang)) ?? local[0];
}

const unavailable = "No local English voice available. Use the text instead.";

// Only pass fixed simulation scripts. Never read a learner's answers aloud.
export function usePracticeVoice(lines: readonly string[]) {
  const cancel = useRef<(() => void) | null>(null);
  const [line, setLine] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [slow, setSlow] = useState(false);

  const stop = useCallback(() => {
    cancel.current?.();
    cancel.current = null;
    setLine(null);
    setError("");
  }, []);

  useEffect(() => {
    window.speechSynthesis?.getVoices();
    const onVisibilityChange = () => {
      if (document.hidden && cancel.current) stop();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [stop]);

  function play(index = 0, single = false) {
    stop();
    if (!lines[index]) return;
    const synth = window.speechSynthesis;
    if (!synth || !window.SpeechSynthesisUtterance) {
      setError(unavailable);
      return;
    }

    function failed(message: string) {
      stop();
      setError(message);
    }

    // Queue one line at a time. Cancelled utterances may emit late events.
    function speak(at: number, voice: SpeechSynthesisVoice) {
      const phrase = new SpeechSynthesisUtterance(lines[at]);
      phrase.voice = voice;
      phrase.lang = voice.lang;
      phrase.rate = slow ? 0.76 : 1;
      setLine(at);
      const fail = () => failed("Playback stopped. Try again or use the text.");
      const timer = window.setTimeout(fail, 20000);
      cancel.current = () => {
        window.clearTimeout(timer);
        phrase.onend = phrase.onerror = null;
        synth.cancel();
      };
      phrase.onend = () => {
        window.clearTimeout(timer);
        cancel.current = null;
        if (single || at === lines.length - 1) setLine(null);
        else speak(at + 1, voice);
      };
      phrase.onerror = fail;
      try {
        synth.speak(phrase);
      } catch {
        fail();
      }
    }

    function start() {
      const voices = synth.getVoices();
      if (!voices.length) return;
      stop();
      const voice = englishVoice(voices);
      if (voice) speak(index, voice);
      else setError(unavailable);
    }

    // A first click in a fresh browser can precede the local voice list.
    setLine(index);
    const timer = window.setTimeout(() => failed(unavailable), 2000);
    synth.addEventListener("voiceschanged", start);
    cancel.current = () => {
      synth.removeEventListener("voiceschanged", start);
      window.clearTimeout(timer);
    };
    start();
  }

  return { line, slow, setSlow, play, stop, error };
}
