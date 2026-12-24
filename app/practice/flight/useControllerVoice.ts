"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { VoiceStart } from "@/lib/practice/flight/controllerSpeech";
import { connectVoice, ready, unavailable } from "@/lib/practice/flight/controllerSpeech/device";

const off = { enabled: false, status: "Text only. Voice is off." };
type Update = NonNullable<ReturnType<typeof connectVoice>>;
type Session = { update: Update; stop: () => void };

/** Start only on a pilot gesture. Pass a fresh running-interval signal
 * aborted on pause, branch change or exit. Always render received captions
 * independently. Playback has no write path into the simulation. */
export function useControllerVoice() {
  const current = useRef<Session | null>(null);
  const [state, setState] = useState(off);
  const stop = useCallback(() => current.current?.stop(), []);
  const update = useCallback<Update>((...args) => current.current?.update(...args), []);
  const enable = useCallback((initial: VoiceStart, running: AbortSignal) => {
    stop();
    if (document.hidden || running.aborted) return;
    const owner = new AbortController();
    function close(status = off.status) {
      if (owner.signal.aborted) return;
      running.removeEventListener("abort", leave);
      current.current = null;
      owner.abort();
      setState({ enabled: false, status });
    }
    function leave() { close(); }
    function show(status: string) {
      if (!owner.signal.aborted) setState({ enabled: true, status });
    }
    try {
      const synth = window.speechSynthesis;
      if (!synth || !window.SpeechSynthesisUtterance) return close(unavailable);
      const update = connectVoice(initial, owner.signal, {
        synth, create: text => new SpeechSynthesisUtterance(text), hidden: () => document.hidden,
      }, show, close);
      if (!update) return close(unavailable);
      current.current = { update, stop: leave };
      running.addEventListener("abort", leave, { once: true });
      show(ready);
    } catch {
      close(unavailable);
    }
  }, [stop]);

  useEffect(() => {
    const visibility = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("blur", stop);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("blur", stop);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [stop]);

  return { ...state, enable, update, stop };
}
