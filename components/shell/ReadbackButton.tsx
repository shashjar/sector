import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Replay } from "@/components/scope/useReplay";
import type { Exchange } from "./readbacks";
import { ReplyRecorder, useReplyRecorder } from "./ReplyRecorder";

type Props = { pair: Exchange; replay: Replay };
const button = "min-h-10 rounded-md border border-border-strong px-3 text-[0.82rem] hover:bg-surface-2";

export function ReadbackButton({ pair, replay, isReply }: Props & { isReply: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-haspopup="dialog" className="mt-1 min-h-8 rounded text-xs text-accent-bright hover:underline"
        onClick={() => { replay.player?.pause(); setOpen(true); }}>
        {isReply ? "Likely readback · Hear both" : "Practice this readback"} <span aria-hidden="true">→</span>
      </button>
      {open && createPortal(
        <ExchangeDialog pair={pair} replay={replay} dismiss={() => setOpen(false)} />, document.body,
      )}
    </>
  );
}

function ExchangeDialog({ pair, replay, dismiss }: Props & { dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [revealed, setRevealed] = useState(false);
  const voice = useReplyRecorder();
  const { setPracticing, player } = replay;
  const current = useRef(player);
  useLayoutEffect(() => { current.current = player; }, [player]);
  useLayoutEffect(() => {
    dialog.current?.showModal();
    setPracticing(true);
    return () => {
      current.current?.pause();
      setPracticing(false);
    };
  }, [setPracticing]);

  function side({ clip, turn }: Exchange["instruction"], label: string) {
    const playing = replay.playingId === clip.id;
    return (
      <section className="rounded-lg border border-border bg-bg p-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="label">{label}</h3>
          <button className={button + " disabled:opacity-50"} aria-pressed={playing} disabled={voice.busy}
            onClick={() => { voice.pause(); replay.toggle(clip); }}>
            {playing ? "Stop" : "Play"} {label.toLowerCase()}
          </button>
        </div>
        <p className="mt-2 wrap-anywhere">{turn.original}</p>
      </section>
    );
  }

  return (
    <dialog ref={dialog} aria-label="Practice a readback" onClose={dismiss}
      className="m-auto w-[28rem] max-w-[94vw] rounded-xl border border-border-strong bg-surface text-sm leading-relaxed text-text shadow-2xl backdrop:bg-black/60">
      <div className="sticky top-0 flex items-center justify-between border-b border-border bg-surface px-4 py-2">
        <h2 className="font-medium">Practice a readback</h2>
        <button type="button" className="h-10 px-1 text-accent-bright" onClick={() => dialog.current?.close()}>Close</button>
      </div>
      <div className="space-y-3 p-4">
        <p className="text-xs text-text-dim">Live audio is muted here. Capture and transcription settings are unchanged.</p>
        {side(pair.instruction, "Controller")}
        <p>Say your readback aloud. Which details would you repeat?</p>
        <ReplyRecorder voice={voice} pauseReplay={() => player?.pause()} />
        <p className="text-xs text-text-dim">
          Likely pair for <strong className="font-mono text-text">{pair.instruction.turn.callsign}</strong> based on nearby calls and repeated details.
          AI can mishear both. Check the audio before comparing.
        </p>
        {revealed ? side(pair.reply, "Pilot") : (
          <button className={button + " text-accent-bright"} onClick={() => setRevealed(true)}>Reveal pilot reply</button>
        )}
      </div>
    </dialog>
  );
}
