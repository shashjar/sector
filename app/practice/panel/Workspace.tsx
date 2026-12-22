import { useEffect, useRef, useState } from "react";
import { CENTER, hit, MAX_MARKERS, type Marker, type Point } from "@/lib/practice/panel";
import type { Panel } from "@/lib/practice/panelStore";
import { MarkerForm, type Draft } from "./MarkerForm";
import { PhotoBoard } from "./PhotoBoard";
import { Recall } from "./Recall";
import { SavePanel } from "./SavePanel";
import { modeButton, primary, secondary } from "./styles";

type Mode = "Edit" | "Study" | "Practice";

export function Workspace({ initial, close }: { initial: Panel; close: () => void }) {
  const [panel, setPanel] = useState(initial);
  const { photo, markers } = panel;
  const [mode, setMode] = useState<Mode>(markers.length ? "Study" : "Edit");
  const [changed, setChanged] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [index, setIndex] = useState(0);
  const board = useRef<HTMLButtonElement>(null);
  const unsaved = changed || !!draft;
  const studying = mode === "Study";
  const full = markers.length >= MAX_MARKERS;

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  function finishEdit(next?: Marker[]) {
    if (next) {
      setPanel({ ...panel, markers: next });
      const active = draft && draft.index >= 0 ? draft.index : next.length - 1;
      setIndex(Math.max(0, Math.min(next.length - 1, active)));
      setChanged(true);
    }
    setDraft(null);
    board.current?.focus();
  }

  function pick(point: Point) {
    if (draft) {
      setDraft({ ...draft, marker: { ...draft.marker, ...point } });
      return;
    }
    const found = markers.findIndex(marker => hit(point, marker, photo));
    if (studying) {
      if (found >= 0) setIndex(found);
    } else if (found >= 0) {
      setDraft({ index: found, marker: markers[found] });
    } else if (!full) {
      setDraft({ index: -1, marker: { ...point, size: "medium", label: "" } });
    }
  }

  function modeChange(next: Mode) {
    setMode(next);
    if (next !== "Practice") requestAnimationFrame(() => board.current?.focus({ preventScroll: true }));
  }

  return (
    <main className="h-dvh overflow-y-auto bg-bg text-text"
      onKeyDown={event => { if (event.key === "Escape" && draft) finishEdit(); }}>
      <header className="flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2 sm:px-6">
        <button type="button" className="min-h-10 px-1 text-sm text-text-dim hover:text-text" onClick={() => {
          if (!unsaved || confirm("Discard unsaved changes to this panel?")) close();
        }}>← All panels</button>
        <SavePanel panel={panel} disabled={!!draft || (!!panel.name && !changed)}
          saved={name => { setPanel({ ...panel, name }); setChanged(false); }} />
      </header>
      <div className="mx-auto w-full max-w-[76rem] px-3 pt-4 pb-10 sm:px-6 sm:pt-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 basis-48">
            <h1 className="text-xl font-medium tracking-tight wrap-anywhere text-[#edf3f8] sm:text-2xl">{panel.name || "Cockpit panel"}</h1>
            <p className="mt-1 text-xs text-text-dim" role="status">
              {unsaved ? "Unsaved changes" : panel.name ? "Saved in this browser" : "This tab only"}
              <span className="mx-2">·</span>{markers.length} marker{markers.length === 1 ? "" : "s"}
            </p>
          </div>
          <div className="flex w-full gap-0.5 rounded-lg border border-border-strong bg-surface p-0.5 sm:w-72" role="group" aria-label="Panel mode">
            {(["Edit", "Study", "Practice"] as const).map(tab => (
              <button key={tab} className={modeButton} aria-pressed={mode === tab}
                disabled={!!draft || (tab !== "Edit" && !markers.length)} onClick={() => modeChange(tab)}>{tab}</button>
            ))}
          </div>
        </div>
        {mode === "Practice" ? (
          <Recall photo={photo} markers={markers} study={() => modeChange("Study")} />
        ) : (
          <div className="grid min-w-0 items-start gap-4 sm:grid-cols-[minmax(0,1fr)_15rem] md:grid-cols-[minmax(0,1fr)_18rem] lg:gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="min-w-0">
              <h2 className="mb-3 text-base font-medium wrap-anywhere">
                {studying ? <><span className="mr-2 text-accent-bright">{index + 1} / {markers.length}</span>{markers[index].label}</>
                  : draft ? "Position the amber circle" : "Select a control or instrument on the photo"}
              </h2>
              <PhotoBoard key={studying ? index : "edit"} photo={photo} board={board} markers={markers}
                selected={studying ? index : draft?.index} ring={studying ? markers[index] : draft?.marker} pick={pick} />
            </div>
            {draft ? (
              <MarkerForm draft={draft} markers={markers} change={setDraft} cancel={() => finishEdit()} commit={finishEdit} />
            ) : (
              <section aria-label="Panel markers" className="min-w-0 rounded-xl border border-border bg-surface p-3 sm:p-4">
                {studying ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button className={secondary} disabled={index === 0} onClick={() => setIndex(index - 1)}>Previous</button>
                    <button className={secondary} disabled={index === markers.length - 1} onClick={() => setIndex(index + 1)}>Next</button>
                    <button className={`${primary} col-span-2`} onClick={() => modeChange("Practice")}>Practice with labels hidden</button>
                  </div>
                ) : (
                  <>
                    <p className="text-sm leading-relaxed text-text-dim">
                      {full ? "Marker limit reached. Remove a marker to add another." :
                        "Tap a new location to label it. To place a marker close to another, start a new marker and move its circle."}
                    </p>
                    <button className={`${secondary} mt-3 w-full`} disabled={full} onClick={() =>
                      setDraft({ index: -1, marker: { ...CENTER, size: "medium", label: "" } })}>
                      + New marker
                    </button>
                  </>
                )}
                {markers.length > 0 && (
                  <>
                    <h2 className="label mt-5 mb-2">{studying ? "Study markers" : "Edit markers"}</h2>
                    <ol className="max-h-[42dvh] divide-y divide-border overflow-y-auto">
                      {markers.map((marker, i) => (
                        <li key={marker.label}>
                          <button aria-current={studying && index === i ? "step" : undefined}
                            className="flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-surface-2 aria-current:bg-accent-wash aria-current:text-accent-bright"
                            onClick={() => studying ? setIndex(i) : setDraft({ index: i, marker })}>
                            <span className="tnum w-5 shrink-0 font-mono text-xs text-text-dim">{i + 1}</span>
                            <span className="wrap-anywhere">{marker.label}</span>
                          </button>
                        </li>
                      ))}
                    </ol>
                  </>
                )}
              </section>
            )}
          </div>
        )}
        <p className="mt-6 text-xs leading-relaxed text-text-dim">
          For study only. Check your labels and the actual aircraft layout with your instructor before flight.
        </p>
      </div>
    </main>
  );
}
