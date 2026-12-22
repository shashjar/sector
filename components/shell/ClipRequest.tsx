import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Transmission } from "@/components/scope/useSegmenter";
import { clipAction, type ManualTranscription, type TranscriptEntry } from "@/components/scope/useTranscripts";

type Props = {
  clip: Transmission;
  entry?: TranscriptEntry;
  manual: ManualTranscription;
};

const control = "mt-1 min-h-8 rounded text-xs text-accent-bright underline-offset-2 hover:underline";

export function ClipRequest({ clip, entry, manual }: Props) {
  const [confirm, setConfirm] = useState(false);
  const action = clipAction(clip, entry);
  if (entry?.manual) {
    return <button type="button" className={control} onClick={() => manual.cancelRetry(clip)}>Cancel request</button>;
  }
  if (!action) return null;
  return (
    <>
      <button type="button" aria-haspopup="dialog" className={control} onClick={() => setConfirm(true)}>
        {action}…
      </button>
      {confirm && createPortal(
        <Confirm clip={clip} entry={entry} manual={manual} dismiss={() => setConfirm(false)} />, document.body,
      )}
    </>
  );
}

function Confirm({ clip, entry, manual, dismiss }: Props & { dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  useLayoutEffect(() => { dialog.current?.showModal(); }, []);
  const textOnly = Boolean(entry?.raw);

  function send() {
    const result = manual.retry(clip);
    if (result === "started") dismiss();
    else setError(result === "busy"
      ? "Both transcription slots are in use. Try again when a request finishes."
      : "This clip is no longer available for processing.");
  }

  return (
    <dialog ref={dialog} aria-label="One clip only" onClose={dismiss}
      className="m-auto w-96 max-w-[calc(100vw-1.5rem)] rounded-lg border border-border-strong bg-surface p-4 text-sm text-text shadow-xl backdrop:bg-black/70">
      <h2 className="font-medium">{textOnly ? "Retry traffic matching?" : "Transcribe just this clip?"}</h2>
      <p className="tnum mt-1 text-xs text-text-dim">
        {new Date(clip.receivedAt).toISOString().slice(11, 19)}Z · {clip.durationSec.toFixed(1)} seconds
      </p>
      <p className="my-3 leading-relaxed">
        {textOnly ? "Send the transcript and saved airport and traffic data to AI Gateway for matching. Audio stays here."
          : clip.candidates
            ? "Send this recording to AI Gateway for transcription, then the text and saved airport and traffic data for matching."
            : "Send this recording to AI Gateway for transcription. No traffic snapshot is available for matching."}
      </p>
      <p className="text-xs leading-relaxed text-text-dim">This leaves your automatic transcription setting unchanged. You can cancel a request, but data already sent cannot be recalled.</p>
      {error && <p role="alert" className="mt-2 text-xs text-accent-bright">{error}</p>}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" className="h-9 rounded border border-border-strong px-3 hover:bg-surface-2" onClick={() => dialog.current?.close()}>Cancel</button>
        <button type="button" className="h-9 rounded bg-accent-bright px-3 font-medium text-bg hover:bg-accent" onClick={send}>
          {textOnly ? "Send text only" : "Send this clip"}
        </button>
      </div>
    </dialog>
  );
}
