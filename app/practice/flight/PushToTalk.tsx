"use client";

import { useId, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { createClipPlayer } from "@/components/scope/clipPlayer";
import { recordReply } from "@/components/shell/voiceRecording";
import { initial, limitSeconds, privateTalk, type Claim, type Device, type Display } from "@/lib/practice/flight/ptt";

function modified(event: Pick<MouseEvent, "altKey" | "ctrlKey" | "metaKey" | "shiftKey">) {
  return event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
}

const device: Device = {
  capture: report => recordReply(event => {
    if (event.status === "recording" || event.status === "finishing") report(event.status);
    if (event.status === "ready") report({ url: event.url });
    if (event.status === "error") report("failed");
  }),
  player: (url, done) => createClipPlayer(url, 1, 0, done),
};
const label = {
  idle: "Mic off", offline: "Unavailable", practice: "Speaking · mic off", asking: "Waiting for permission",
  recording: "Recording", finishing: "Preparing take", ready: "Private take", playing: "Playing take",
};
const control = "min-h-12 rounded-lg border border-border-strong px-3 text-sm font-medium hover:bg-surface-2 disabled:opacity-60";
const primary = control + " flex-1 border-accent/40 bg-accent-wash text-accent-bright";

/** Pass one live radio lifetime. Abort synchronously on retune, pause,
 * panel dismissal or exit. Return false from onActivity to decline an overlap.
 * Nothing is sent. */
export function PushToTalk({ signal, onActivity }: { signal: AbortSignal | null; onActivity?: Claim }) {
  const [view, setView] = useState<Display>(initial);
  const ref = useRef<ReturnType<typeof privateTalk> | null>(null);
  const pad = useRef<HTMLButtonElement | null>(null);
  const contact = useRef<number | null>(null);
  const notify = useRef(onActivity);
  const details = useId();
  useLayoutEffect(() => { notify.current = onActivity; }, [onActivity]);
  useLayoutEffect(() => {
    let mounted = true;
    const session = privateTalk(signal, device, status => {
      if (mounted) setView(status);
    }, activity => notify.current?.(activity));
    ref.current = session;
    const lifetime = new AbortController();
    const options = { signal: lifetime.signal };
    const cancel = () => session.cancel();
    window.addEventListener("blur", cancel, options);
    window.addEventListener("pagehide", cancel, options);
    window.addEventListener("orientationchange", cancel, options);
    window.addEventListener("keydown", event => { if (event.key === "Escape") cancel(); }, options);
    window.addEventListener("pointercancel", event => session.cancel(event.pointerId), options);
    window.addEventListener("lostpointercapture", event => session.cancel(event.pointerId), options);
    screen.orientation?.addEventListener("change", cancel, options);
    navigator.mediaDevices?.addEventListener("devicechange", cancel, options);
    document.addEventListener("visibilitychange", () => { if (document.hidden) cancel(); }, options);
    return () => {
      mounted = false;
      ref.current = null;
      lifetime.abort();
      session.dispose();
    };
  }, [signal]);

  const { phase } = view;
  const active = phase === "practice" || phase === "asking" || phase === "recording";
  useLayoutEffect(() => {
    // A pending capture may be revoked without ever firing got/lost events.
    // Check only the owning finger, even if it never moves again.
    const id = contact.current;
    if (!active || id === null) return;
    const owner = ref.current;
    function check() {
      if (id === null || contact.current !== id) return;
      if (!pad.current?.hasPointerCapture(id)) owner?.cancel(id);
      else frame = requestAnimationFrame(check);
    }
    let frame = requestAnimationFrame(check);
    return () => { cancelAnimationFrame(frame); contact.current = null; };
  }, [active, signal]);
  const ready = phase === "ready" || phase === "playing";
  const disabled = !signal || signal.aborted || phase === "offline" || phase === "finishing";
  const timer = phase === "recording" || phase === "practice" || phase === "playing";
  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    if (active) ref.current?.stop();
    else if (!event.defaultPrevented && !modified(event) && !document.hidden) ref.current?.start("switch");
  };

  return <section className="min-w-0 space-y-3 rounded-xl border border-border bg-surface p-3 text-text"
    style={{ accentColor: "var(--accent)" }} aria-label="Private radio practice">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="label">Push to talk</span>
      <span role="status" className={phase === "recording" ? "text-sm font-semibold text-ifr" : "text-sm text-text-dim"}>
        {phase === "idle" && view.armed ? "Mic off · ready to record" : label[phase]}
      </span>
    </div>
    <p className="text-sm leading-5">Rehearse aloud. Only your typed call reaches the simulated controller.</p>
    <div className="flex items-center gap-3">
      <progress className="h-1 min-w-0 flex-1" max={limitSeconds} value={view.seconds} aria-label="Elapsed seconds" />
      <span className="tnum text-sm">{timer ? view.seconds + " / " + limitSeconds + " s" : limitSeconds + " s max"}</span>
    </div>
    {ready ? <div className="flex flex-wrap gap-2">
      <button type="button" className={primary} onClick={() => ref.current?.replay()}>
        {phase === "playing" ? "Stop playback" : "Play take"}
      </button>
      <button type="button" className={control} onClick={() => ref.current?.cancel()}>Discard</button>
    </div> : <>
      <div className="flex flex-wrap gap-2">
        <button ref={pad} type="button" className={primary + " touch-none select-none"} disabled={disabled}
          aria-describedby={details} aria-pressed={active}
          onPointerDown={e => {
            if (e.button !== 0 || modified(e) || active || document.hidden) return;
            // A second finger must not steal focus from a held steering control.
            e.preventDefault();
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch { return; }
            if (ref.current?.start(e.pointerId)) contact.current = e.pointerId;
          }}
          onPointerUp={e => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) ref.current?.stop(e.pointerId);
            else ref.current?.cancel(e.pointerId);
          }}
          onContextMenu={e => e.preventDefault()}
          onKeyDown={e => {
            if (e.key !== " " && e.key !== "Enter") return;
            // Even a modified Enter can synthesize a zero-detail click.
            // Prevent it from latching the switch instead of ending on keyup.
            e.preventDefault();
            if (!modified(e) && !e.repeat && !document.hidden) ref.current?.start(e.key);
          }}
          onKeyUp={e => {
            if (e.key === " " || e.key === "Enter") { e.preventDefault(); ref.current?.stop(e.key); }
          }}
          onBlur={() => { ref.current?.cancel(" "); ref.current?.cancel("Enter"); }}
          onClick={e => { if (e.detail === 0 && !modified(e)) toggle(e); }}>
          Hold to talk
        </button>
        <button type="button" className={control} disabled={disabled} aria-describedby={details}
          onKeyDown={e => { if (e.repeat) e.preventDefault(); }} onClick={toggle}>
          {phase === "asking" ? "Cancel request" : active ? "Stop" : "Start"}
        </button>
      </div>
      {active && phase !== "asking" || phase === "finishing" ?
        <button type="button" className={control + " w-full"} onClick={() => ref.current?.cancel()}>Cancel practice</button>
        : phase === "asking" ? <p className="text-sm">Choose Cancel request to stop waiting. Late grants close immediately.</p>
        : <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="size-5" disabled={disabled || active} checked={view.armed}
            aria-describedby={details} onChange={e => ref.current?.arm(e.target.checked)} />
          Record this take
        </label>}
    </>}
    {view.note && <p role="status" className="text-sm text-accent-bright">{view.note}</p>}
    <p id={details} className="text-xs leading-5 text-text-dim">
      One optional take stays in this tab’s memory. Pausing, retuning, leaving or losing focus clears it. No uploads or speech recognition.
    </p>
  </section>;
}
