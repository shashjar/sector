import { useLayoutEffect, useRef, useState } from "react";

import { createClipPlayer, type ClipPlayer } from "@/components/scope/clipPlayer";
import { RECORD_SECONDS, recordReply, type VoiceState } from "./voiceRecording";

export function useReplyRecorder() {
  const [state, setState] = useState<VoiceState>({ status: "idle" });
  const active = useRef<ReturnType<typeof recordReply> | null>(null);
  const audio = useRef<ClipPlayer | null>(null);
  const [playing, setPlaying] = useState(false);
  useLayoutEffect(() => {
    function release() {
      audio.current?.dispose();
      audio.current = null;
      active.current?.dispose();
      active.current = null;
    }
    function interrupt(event: Event) {
      if ((document.hidden || event.type === "pagehide") && active.current) {
        release();
        setPlaying(false);
        setState({ status: "idle" });
      }
    }
    document.addEventListener("visibilitychange", interrupt);
    window.addEventListener("pagehide", interrupt);
    return () => {
      document.removeEventListener("visibilitychange", interrupt);
      window.removeEventListener("pagehide", interrupt);
      release();
    };
  }, []);
  function discard(message?: string) {
    audio.current?.pause();
    active.current?.dispose();
    active.current = null;
    setState(message ? { status: "error", message } : { status: "idle" });
  }
  return {
    state, playing, discard,
    pause() { audio.current?.pause(); },
    play() {
      if (state.status !== "ready") return;
      audio.current?.dispose();
      audio.current = createClipPlayer(state.url, 1, 0, failed => {
        setPlaying(false);
        if (failed) discard("Playback failed. Try recording again.");
      });
      setPlaying(true);
      audio.current.play();
    },
    busy: state.status === "recording" || state.status === "asking" || state.status === "finishing",
    start() {
      active.current?.dispose();
      active.current = recordReply(setState);
    },
    stop() { active.current?.stop(); },
  };
}

export function ReplyRecorder({ voice, pauseReplay }: {
  voice: ReturnType<typeof useReplyRecorder>;
  pauseReplay: () => void;
}) {
  const { state } = voice;
  const button = "min-h-10 rounded-md border border-border-strong px-3 text-[0.82rem] hover:bg-surface-2";
  return (
    <section aria-label="My readback" className="space-y-2">
      {state.status === "ready" ? (
        <>
          <div className="flex items-center justify-between">
            <h3 className="label">My reply</h3>
            <button className="min-h-9 text-xs text-accent-bright" onClick={() => voice.discard()}>Discard recording</button>
          </div>
          <button className={button} aria-pressed={voice.playing} onClick={() => {
            if (voice.playing) voice.pause();
            else { pauseReplay(); voice.play(); }
          }}>{voice.playing ? "Stop my reply" : "Play my reply"}</button>
        </>
      ) : state.status === "recording" ? (
        <button className={button + " border-ifr text-text"} onClick={() => voice.stop()}>
          <span className="mr-2 inline-block size-2 rounded-full bg-ifr" />Stop recording
        </button>
      ) : state.status === "asking" ? (
        <button className={button} onClick={() => voice.discard()}>Cancel microphone request</button>
      ) : state.status === "finishing" ? <p role="status">Preparing playback…</p> : (
        <button className={button} onClick={() => { pauseReplay(); voice.start(); }}>Record my reply</button>
      )}
      {state.status === "error" && <p className="text-xs text-accent-bright" role="alert">{state.message}</p>}
      <p className="text-xs leading-relaxed text-text-dim">
        Optional microphone · {RECORD_SECONDS} seconds max. Nothing you record is uploaded.
        Closing this dialog or hiding the tab discards your recording.
      </p>
    </section>
  );
}
