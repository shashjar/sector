import { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Replay } from "@/components/scope/useReplay";
import { turnDifference, type Exchange } from "./readbacks";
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

function focusComparison(element: HTMLDivElement | null) {
  element?.focus({ preventScroll: true });
  element?.scrollIntoView({ block: "start" });
}

function ExchangeDialog({ pair, replay, dismiss }: Props & { dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [revealed, setRevealed] = useState(false);
  const cue = useId();
  const difference = revealed ? turnDifference(pair) : undefined;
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

  function side(key: keyof Exchange, label: string) {
    const { clip, turn: { original } } = pair[key];
    const mark = difference?.[key];
    const playing = replay.playingId === clip.id;
    return (
      <section className="rounded-lg border border-border bg-bg p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="label">{label}</h3>
          <button className={button + " disabled:opacity-50"} aria-pressed={playing} disabled={voice.busy}
            onClick={() => { voice.pause(); replay.toggle(clip); }}>
            {playing ? "Stop" : "Play"} {label.toLowerCase()}
          </button>
        </div>
        <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{mark ? <>
          {original.slice(0, mark.start)}
          <mark className="rounded-sm bg-accent-wash font-semibold text-accent-bright underline decoration-dotted underline-offset-2">
            {mark.word}
          </mark>
          {original.slice(mark.start + mark.word.length)}
        </> : original}</p>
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
        <div className="scroll-mt-16 space-y-2" role="group" aria-label="Original transcripts"
          aria-describedby={difference ? cue : undefined} tabIndex={revealed ? -1 : undefined}
          ref={revealed ? focusComparison : undefined}>
          {difference && <p id={cue} className="text-sm text-accent-bright">
            The transcripts show opposite turns. Listen for “{difference.instruction.word}” and “{difference.reply.word}”.
          </p>}
          {side("instruction", "Controller")}
          {revealed && side("reply", "Pilot")}
        </div>
        {!revealed && <p>Say your readback aloud. Which details would you repeat?</p>}
        <ReplyRecorder voice={voice} pauseReplay={() => player?.pause()} />
        <p className="text-xs text-text-dim">
          Likely pair for <strong className="font-mono text-text">{pair.instruction.turn.callsign}</strong> based on timing and repeated details.
          AI can mishear either call. Check both recordings for differences.
        </p>
        {!revealed && (
          <button className={button + " text-accent-bright"} onClick={() => setRevealed(true)}>Reveal pilot reply</button>
        )}
      </div>
    </dialog>
  );
}
