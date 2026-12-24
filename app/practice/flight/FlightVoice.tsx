"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { initialVoice, voiceSession, type VoiceRig } from "@/lib/practice/flight/voiceSession";
import Outbound from "./Outbound";
import { SyntheticTalk } from "./PushToTalk";

const button = "min-h-11 rounded-md border border-border-strong px-2 text-sm hover:bg-surface-2 disabled:opacity-60 aria-pressed:border-[#76cfd8] aria-pressed:text-[#a8f4fb]";
const narrow = () => window.matchMedia("(width < 64rem)");
function observeWidth(check: () => void) {
  const query = narrow();
  query.addEventListener("change", check);
  return () => query.removeEventListener("change", check);
}

type Props = { session: ReturnType<typeof voiceSession>; rig: VoiceRig };
function Panel({ session, rig }: Props) {
  const [state, show] = useState(initialVoice);
  const [privateTake, toggle] = useState(false);
  // Keep focus on the same button, but bind a gesture to what it meant
  // on press. A failure between down and up must not turn Stop into Enable.
  const pressed = useRef<typeof state | null>(null);
  useLayoutEffect(() => {
    let close: (() => void) | undefined;
    function hide() {
      close?.();
      close = undefined;
      show(initialVoice);
    }
    function open() {
      if (document.hidden || !document.hasFocus()) return hide();
      close ??= session.mount(show);
    }
    const owner = new AbortController();
    const options = { signal: owner.signal };
    window.addEventListener("blur", hide, options);
    window.addEventListener("pagehide", hide, options);
    window.addEventListener("focus", open, options);
    document.addEventListener("visibilitychange", open, options);
    open();
    return () => { owner.abort(); close?.(); };
  }, [session]);

  return <section className="mb-3 space-y-1 border-b border-border pb-2 text-sm" aria-label="Voice rehearsal">
    <p className="text-xs text-text-dim">Silent test · Simulated devices · Captions stay on</p>
    <div className="flex flex-wrap gap-1">
      <button type="button" className={button + " flex-1"} disabled={!state.signal}
        aria-pressed={state.listening}
        onPointerDown={event => { if (event.isPrimary) pressed.current = state; }}
        onPointerCancel={() => { pressed.current = null; }}
        onKeyDown={event => {
          if (event.key !== " " && event.key !== "Enter") return;
          if (event.repeat) event.preventDefault();
          else pressed.current = state;
        }}
        onClick={event => {
          // A switch or screen reader can activate without a prior press.
          const from = pressed.current ?? (event.detail === 0 ? state : null);
          pressed.current = null;
          if (from?.signal) session.listen(from);
        }}>
        {state.listening ? "Stop listening" : "Enable listening"}
      </button>
      <button type="button" className={button + " flex-1"} aria-expanded={privateTake}
        onClick={() => toggle(!privateTake)}>Private reply</button>
    </div>
    <p role="status" className="text-xs text-[#a8f4fb]">{state.status}</p>
    {privateTake && <SyntheticTalk input={rig.privateReply} signal={state.signal}
      onActivity={mode => session.claim(state.signal, mode)} />}
  </section>;
}

// The standard lesson keeps the radio mounted under the narrow cockpit.
// Revoke private device ownership while its pane is hidden by the layout.
function VisiblePanel({ cockpit, ...props }: Props & { cockpit: boolean }) {
  const small = useSyncExternalStore(observeWidth, () => narrow().matches, () => true);
  return cockpit && small ? null : <Panel {...props} />;
}

// Only the private test fixture supplies this wrapper. The ordinary gated
// lesson imports neither the mock device nor an ambient browser fallback.
export function FlightVoice({ rig }: { rig: VoiceRig }) {
  const [session] = useState(() => voiceSession(rig));
  return <Outbound chooser={null} voice={{
    adapter: session.adapter,
    panel: cockpit => <VisiblePanel session={session} cockpit={cockpit} rig={rig} />,
  }} />;
}
