import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Replay } from "@/components/scope/useReplay";
import type { Transmission } from "@/components/scope/useSegmenter";
import type { TranscriptEntry } from "@/components/scope/useTranscripts";
import { findFeed } from "@/lib/feeds";
import { bookmark, MAX_BOOKMARKS, withTranscripts, type Bookmark } from "./bookmarks";
import { usePreferences } from "./preferences";

export function useBookmarks(transcripts: Map<string, TranscriptEntry>) {
  const [saved, setSaved] = useState<Bookmark[]>([]);
  const items = withTranscripts(saved, transcripts);
  if (items !== saved) setSaved(items);

  function remove(id: string) {
    setSaved(values => values.filter(item => item.id !== id));
  }

  function toggle(clip: Transmission) {
    if (items.some(item => item.id === clip.id)) remove(clip.id);
    else if (items.length < MAX_BOOKMARKS) setSaved([bookmark(clip, transcripts.get(clip.id)), ...items]);
  }

  function edit(id: string, note: string) {
    setSaved(values => values.map(item => item.id === id ? { ...item, note } : item));
  }

  return { items, toggle, remove, edit };
}

export type Bookmarks = ReturnType<typeof useBookmarks>;

export function BookmarkButton({ clip, bookmarks }: { clip: Transmission; bookmarks: Bookmarks }) {
  const saved = bookmarks.items.some(item => item.id === clip.id);
  const full = !saved && bookmarks.items.length >= MAX_BOOKMARKS;
  return (
    <button type="button" aria-label="Bookmark transmission" aria-pressed={saved} disabled={full}
      title={saved ? "Remove bookmark" : full ? "Bookmarks full" : "Bookmark for this session"}
      onClick={() => bookmarks.toggle(clip)}
      className="grid size-8 shrink-0 place-items-center rounded text-text-dim hover:bg-bg hover:text-text disabled:opacity-50 aria-pressed:text-accent-bright">
      <svg width="16" height="16" viewBox="0 0 16 16" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.35" aria-hidden="true">
        <path d="M3 2h10v12L8 11l-5 3V2Z" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

export function SessionBookmarks({ bookmarks, clips, replay }: {
  bookmarks: Bookmarks;
  clips: Transmission[];
  replay: Replay;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { items, remove, edit } = bookmarks;
  const { listenFirst } = usePreferences();
  const [open, setOpen] = useState(false);
  if (!items.length && !open) return null;

  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => {
        setOpen(true);
        dialog.current?.showModal();
      }} className="tnum flex min-h-9 shrink-0 items-center justify-between border-b border-border px-3 text-xs text-accent-bright hover:bg-surface-2">
        <span>Bookmarks · {items.length}{items.length >= MAX_BOOKMARKS && " · Full"}</span>
        <span>Review →</span>
      </button>
      {createPortal(<dialog ref={dialog} aria-label="Session bookmarks" onClose={() => setOpen(false)}
        className="m-auto w-[30rem] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-border-strong bg-surface text-sm text-text shadow-xl backdrop:bg-black/60">
        <div className="flex max-h-[min(88dvh,44rem)] flex-col">
          <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
            <h2 className="font-medium">Session bookmarks</h2>
            <button type="button" aria-label="Close bookmarks" className="size-9 rounded hover:bg-surface-2" onClick={() => dialog.current?.close()}>✕</button>
          </header>
          {open && (
            <div className="min-h-0 overflow-y-auto overscroll-contain">
              <p className="px-4 py-3 text-xs leading-relaxed text-text-dim">
                Keep up to {MAX_BOOKMARKS} notes and original transcripts until you leave or reload.
                Replay ends when a clip leaves the last 60 or you change receivers.
                {listenFirst && " Exit Listen first to see saved text and notes."}
              </p>
              {!items.length && <p role="status" className="px-4 pb-4">No bookmarks left.</p>}
              <ol>
                {items.map(item => {
                  const clip = clips.find(clip => clip.id === item.id);
                  const playing = replay.playingId === item.id;
                  return (
                    <li key={item.id} className="space-y-2 border-t border-border px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-medium">{findFeed(item.mount)?.label ?? item.mount}</span>
                        <span className="font-mono text-xs text-text-dim">
                          {new Date(item.receivedAt).toISOString().slice(11, 19)}Z · {item.durationSec.toFixed(1)}s
                        </span>
                      </div>
                      {!listenFirst && (
                        <>
                          {item.flag && <p className="text-xs text-accent-bright">Flagged · {item.flag}</p>}
                          <p className="text-[0.82rem] leading-relaxed wrap-anywhere">{item.raw || "No transcript available"}</p>
                          <input aria-label="Bookmark note" placeholder="Add a note for this session" type="text"
                            autoComplete="off" spellCheck={false} maxLength={320} value={item.note}
                            onChange={e => edit(item.id, e.target.value)}
                            className="min-h-9 w-full rounded border border-border-strong bg-bg px-2 text-base placeholder:text-text-faint pointer-fine:text-sm" />
                        </>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                        {clip ? (
                          <button type="button" className="min-h-9 rounded border border-border-strong px-3 hover:bg-surface-2 aria-pressed:text-accent-bright"
                            aria-pressed={playing} onClick={() => replay.toggle(clip)}>
                            {playing ? "Stop replay" : "Replay bookmark"}
                          </button>
                        ) : <span className="text-text-dim">Replay expired</span>}
                        <button type="button" className="min-h-9 rounded px-2 text-text-dim hover:bg-surface-2 hover:text-text" onClick={() => remove(item.id)}>Remove</button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
      </dialog>, document.body)}
    </>
  );
}
