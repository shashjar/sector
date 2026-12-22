"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { usePracticeItems } from "@/components/practice/usePracticeItems";
import {
  beginRecall, beginReview, compare, emptySheet, flowKey, holdPlace, parseFlows, sameSheet,
  type Recall, type Round, type SavedFlow, type Sheet,
} from "@/lib/practice/flows";
import { Editor, Reference } from "./Editor";
import { Library } from "./Library";
import { ReviewPair, Summary } from "./Review";
import { Sequence } from "./Sequence";
import { card, kicker, primary, quiet, secondary } from "./styles";

interface Session {
  sheet: Sheet;
  round: Round | null;
  paused: boolean;
  savedId: string | null;
  dirty: boolean;
}

function fresh(): Session {
  return { sheet: emptySheet(), round: null, paused: false, savedId: null, dirty: false };
}

export function FlowTrainer() {
  const archive = usePracticeItems(flowKey, parseFlows);
  const [session, setSession] = useState(fresh);
  const { sheet, round, paused, savedId, dirty } = session;
  const cursor = useRef<Recall["cursor"]>({ row: 0, start: 0, end: 0 });
  const stored = !dirty && archive.entries.some(item => item.id === savedId);
  const complete = round?.stage === "review" && compare(sheet, round).complete;
  const stage = paused ? "Paused" : complete ? "Debrief" : !round ? "Setup" : round.stage === "recall" ? "From memory" : "Compare";
  const canPause = !!round && !paused && !complete;

  function pause() {
    if (!round || !canPause) return;
    if (round.stage === "recall") {
      const { row, start, end } = cursor.current;
      const changed = row !== round.cursor.row || start !== round.cursor.start || end !== round.cursor.end;
      setSession({ ...session, paused: true, dirty: dirty || changed, round: holdPlace(round, cursor.current) });
    } else setSession({ ...session, paused: true });
  }

  // Hide both sequences on a tab switch. Pausing never writes storage.
  const pauseOnHide = useEffectEvent(() => { if (document.hidden) pause(); });
  useEffect(() => {
    if (!canPause) return;
    const visibility = () => pauseOnHide();
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, [canPause]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function leave() {
    return !dirty || confirm("Leave this exercise and discard unsaved changes?");
  }

  function open(item: SavedFlow, recallOnly = false) {
    if (!leave()) return false;
    if (recallOnly) {
      start(item.sheet);
      return true;
    }
    const done = item.round?.stage === "review" && compare(item.sheet, item.round).complete;
    setSession({ sheet: item.sheet, round: item.round, paused: !!item.round && !done, savedId: item.id, dirty: false });
    return true;
  }

  function save(source: Sheet) {
    // New checklist edits never rewrite past practice. Only an explicit save
    // of the same round can replace its checkpoint.
    const id = round && savedId ? savedId : crypto.getRandomValues(new Uint32Array(3)).join("-");
    const copy: SavedFlow = { id, savedAt: Date.now(), sheet: source, round };
    if (archive.update(current => [copy, ...current.filter(item => item.id !== id)])) {
      setSession({ ...session, sheet: source, savedId: id, dirty: false });
    }
  }

  function start(source: Sheet) {
    if (round && dirty && !confirm("Start another round and discard the unsaved review?")) return;
    setSession({ sheet: source, round: beginRecall(), paused: false, savedId: null, dirty: true });
  }

  function edit() {
    if (dirty && !confirm("Return to the checklist and discard unsaved practice progress?")) return;
    const saved = archive.entries.find(item => !item.round && sameSheet(item.sheet, sheet));
    setSession({ sheet, round: null, paused: false, savedId: saved?.id ?? null, dirty: !saved });
  }

  function update(next: Round) {
    setSession({ ...session, round: next, dirty: true });
  }

  return (
    <main className="flex h-dvh flex-col bg-bg text-text">
      <header className="shrink-0 border-b border-border bg-surface">
        <div className="mx-auto flex min-h-14 max-w-5xl flex-wrap items-center gap-1 px-3 py-1.5 sm:gap-4 sm:px-8">
          <Link href="/practice" prefetch={false} onNavigate={event => { if (!leave()) event.preventDefault(); }}
            className="rounded py-2 text-sm text-text-dim hover:text-text">← All practice</Link>
          <span className="hidden border-l border-border pl-4 font-mono text-xs tracking-[0.22em] sm:inline">SECTOR</span>
          <div className="ml-auto flex items-center gap-2">
            {round ? (
              <>
                <span className={kicker}>{stage}</span>
                {canPause && <button className={secondary} onClick={pause}>Pause</button>}
              </>
            ) : (
              <>
                {(dirty || savedId) && <button className={quiet} onClick={() => { if (leave()) setSession(fresh()); }}>New</button>}
                {!archive.unreadable && (
                  <Library entries={archive.entries} open={open} remove={archive.remove}
                    clear={() => archive.update(() => [])} failed={archive.failed} />
                )}
              </>
            )}
          </div>
        </div>
      </header>
      {(archive.unreadable || archive.failed) && (
        <p role="alert" className="shrink-0 bg-accent-wash px-3 py-2 text-center text-xs text-accent-bright">
          {archive.unreadable ? "Browser storage is unavailable or unreadable." : "Couldn’t save changes. Check available browser storage."}
          {" "}You can still practice in this tab.
        </p>
      )}
      <div key={stage} className="min-h-0 flex-1 overflow-y-auto">
        <div className={`mx-auto w-full px-3 py-5 sm:px-8 sm:py-8 ${round ? "max-w-3xl" : "max-w-5xl"}`}>
          {!round ? (
            <Editor key={savedId} draft={sheet} update={sheet => setSession({ ...session, sheet, dirty: true })}
              start={start} save={save} stored={stored} canSave={!archive.unreadable} />
          ) : (
            <>
              <Reference sheet={sheet} />
              {paused ? (
                <section className={card}>
                  <p className={kicker}>Practice paused</p>
                  <h2 className="mt-3 text-xl font-medium">
                    {round.stage === "recall" ? `Resume at recall item ${round.cursor.row + 1}` :
                      `${compare(sheet, round).reference} of ${sheet.items.length} checklist items reviewed`}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-text-dim">
                    Before resuming, say where you left off and what you remember coming next.
                    Check that your source and revision still apply.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button className={primary} onClick={() => setSession({ ...session, paused: false })}>Resume</button>
                    <button className={secondary} disabled={stored || archive.unreadable} onClick={() => save(sheet)}>
                      {stored ? "Place saved" : savedId ? "Update saved place" : "Save my place"}
                    </button>
                    <button className={quiet} onClick={edit}>Edit checklist</button>
                  </div>
                  <p role="status" className="mt-4 text-xs leading-relaxed text-text-dim">
                    {stored ? "Resume later from Saved in this browser." : "Your place is held in this tab. Saving keeps the checklist, entries and notes for anyone using this browser profile."}
                  </p>
                </section>
              ) : round.stage === "recall" ? (
                <section className={card}>
                  <h2 className="text-lg font-medium">Recall the flow</h2>
                  <p className="mt-2 mb-4 text-sm leading-relaxed text-text-dim">
                    Hide your source. Enter one item per line in the order you remember. Your reference stays hidden until you compare.
                  </p>
                  <Sequence items={round.items} cursor={round.cursor} remember={position => { cursor.current = position; }}
                    update={items => update({ ...round, items })} />
                  <div className="bottom-0 mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface py-3 [@media(min-width:768px)_and_(min-height:520px)]:sticky">
                    <p className="min-w-36 flex-1 text-xs leading-relaxed text-text-dim">Pause to save your place. Switching tabs also pauses this round.</p>
                    <button className={primary} onClick={() => {
                      const review = beginReview(round);
                      if (review.items.length || confirm("Compare with an empty recall?")) update(review);
                    }}>Compare with checklist</button>
                  </div>
                </section>
              ) : complete ? (
                <Summary sheet={sheet} attempt={round} update={update} stored={stored} canSave={!archive.unreadable}
                  save={() => save(sheet)} retry={() => start(sheet)} edit={edit} />
              ) : <ReviewPair sheet={sheet} attempt={round} update={update} />}
              <p className="mt-5 text-xs leading-relaxed text-text-dim">
                Ground study only. Use your current approved checklist in the aircraft. Sector doesn’t verify procedures or evaluate proficiency.
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
