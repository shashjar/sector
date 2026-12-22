"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { usePracticeItems } from "@/components/practice/usePracticeItems";
import {
  newScenario, parseScenarios, prepareScenario, saveScenario, scenarioKey, type SavedScenario, type Scenario,
} from "@/lib/practice/scenarios";
import { Editor, nextField } from "./Editor";
import { Library, versionDate } from "./Library";
import { Practice } from "./Practice";
import { primary, quiet, secondary } from "./styles";

type Confirmation = {
  title: string;
  detail: string;
  proceed: string;
  accept: () => void;
};

function References() {
  return (
    <footer className="mt-7 border-t border-border pt-5 text-xs leading-relaxed text-text-dim">
      <p>Fictional exercises for ground study. Sector does not grade or verify decisions. Review the risks and your reasoning with an instructor.</p>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
        <a href="https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/phak/04_phak_ch2.pdf#page=8"
          target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-text">
          FAA Pilot’s Handbook · Ch. 2 · Aeronautical decision-making ↗
        </a>
        <a href="https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/aviation_instructors_handbook/03_aih_chapter_1.pdf#page=27"
          target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-text">
          FAA Aviation Instructor’s Handbook · Ch. 1 · Scenario-based training ↗
        </a>
      </div>
    </footer>
  );
}

export function Scenarios() {
  const router = useRouter();
  const store = usePracticeItems(scenarioKey, parseScenarios);
  const [draft, setDraft] = useState<Scenario | null>(null);
  const [edited, setEdited] = useState(false);
  const [active, setActive] = useState<{ scenario: Scenario; source: string } | null>(null);
  const [answered, setAnswered] = useState(false);
  const [action, setAction] = useState<Confirmation | null>(null);
  const pane = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const prepared = draft && prepareScenario(draft);
  const serialized = prepared && JSON.stringify(prepared);
  const saved = prepared && store.entries.some((item) => JSON.stringify(item.scenario) === serialized);
  const unsaved = edited && !saved;
  const dirty = unsaved || answered;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (action && !dialog.current?.open) dialog.current?.showModal();
  }, [action]);

  function top() {
    pane.current?.scrollTo(0, 0);
    requestAnimationFrame(() => pane.current?.focus({ preventScroll: true }));
  }

  function edit(next: Scenario | null) {
    setDraft(next);
    setEdited(false);
    top();
  }

  function change(next: Scenario) {
    setDraft(next);
    setEdited(true);
  }

  function practice(next: Scenario | null, version?: SavedScenario) {
    const source = version ? "Saved scenario · " + versionDate(version) : draft ? "Scenario draft" : "Scripted example";
    setActive(next && { scenario: next, source });
    setAnswered(false);
    top();
  }

  function back() {
    if (active) {
      if (!answered) return practice(null);
      setAction({
        title: "End this exercise?",
        detail: "This clears your decisions and notes. " + (draft ? "Your scenario draft stays open." : "Saved scenarios stay unchanged."),
        proceed: "End exercise", accept: () => practice(null),
      });
    } else if (unsaved) {
      setAction({
        title: "Discard your edits?", detail: "Unsaved changes to this scenario will be lost. Saved copies stay unchanged.",
        proceed: "Discard edits", accept: () => edit(null),
      });
    } else edit(null);
  }

  return (
    <main className="flex h-dvh flex-col">
      <header className="shrink-0 border-b border-border bg-surface">
        <div className="mx-auto flex min-h-14 max-w-[68rem] flex-wrap items-center gap-x-3 px-3 sm:px-6">
          <Link href="/practice" prefetch={false} className="py-2 text-xs text-text-dim hover:text-text sm:text-sm"
            onNavigate={(event) => {
              if (!dirty) return;
              event.preventDefault();
              setAction({
                title: "Leave scenarios?", detail: "This clears unsaved edits and practice answers. Saved copies stay in this browser.",
                proceed: "Leave scenarios", accept: () => router.push("/practice"),
              });
            }}>← All practice</Link>
          <span className="hidden border-l border-border pl-3 font-mono text-xs tracking-[.18em] sm:block">SECTOR</span>
          <span className="rounded border border-accent/40 bg-accent-wash px-2 py-1 font-mono text-[0.65rem] tracking-wider text-accent-bright uppercase">Simulation</span>
          {(active || draft) && (
            <button className="ml-auto min-h-10 rounded px-1 text-xs hover:bg-surface-2 sm:text-sm" onClick={back}>
              {active ? draft ? "Back to draft" : "End exercise" : "Scenarios"}
            </button>
          )}
        </div>
      </header>
      {(store.unreadable || store.failed) && (
        <p role="alert" className="shrink-0 bg-accent-wash px-3 py-2 text-center text-xs text-accent-bright">
          {store.unreadable ? "Cannot read local scenarios. Existing data is unchanged." : "Couldn’t save this change. Check browser storage and try again."}
          {" "}You can still practice here.
        </p>
      )}
      <div ref={pane} tabIndex={-1} className="relative min-h-0 flex-1 overflow-y-auto focus:outline-none">
        <div className="mx-auto max-w-[68rem] px-3 py-6 sm:px-6 sm:py-9">
          {active ? (
            <Practice {...active} top={top} markDirty={() => setAnswered(true)} />
          ) : draft ? (
            <Editor draft={draft} change={change} remove={(index) => {
              const remove = () => change({ ...draft, branches: draft.branches.filter((_, at) => index !== at) });
              if (!Object.values(draft.branches[index]).some(Boolean)) return remove();
              setAction({
                title: "Remove branch " + (index + 1) + "?",
                detail: "This removes its choice, outcome and question from the draft.",
                proceed: "Remove branch", accept: remove,
              });
            }} />
          ) : (
            <Library items={store.entries} create={() => edit(newScenario())} actions={{
              practice, edit, remove: (item) => setAction({
                title: "Delete this scenario?",
                detail: "This removes “" + item.scenario.title + "” saved " + versionDate(item) + " from this browser.",
                proceed: "Delete scenario", accept: () => store.remove(item.id),
              }),
            }} />
          )}
          <References />
        </div>
      </div>
      {draft && !active && (
        <footer className="shrink-0 border-t border-border bg-surface">
          <div className="mx-auto flex max-w-[68rem] flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-6">
            <p role="status" className="min-w-52 flex-1 text-xs leading-relaxed text-text-dim">
              {!prepared ? nextField(draft) + " Anyone using this browser profile can read saved copies."
                : saved ? "Saved in this browser. Further edits can be saved as a new version."
                  : "Try it without saving or save a new copy. Anyone using this browser profile can read saved scenarios."}
            </p>
            <div className="flex flex-wrap gap-2">
              <button className={secondary} disabled={!prepared} onClick={() => prepared && practice(prepared)}>Practice draft</button>
              <button className={primary} disabled={!prepared || !!saved || store.unreadable} onClick={() => {
                if (prepared) store.update((items) => items.some((item) => JSON.stringify(item.scenario) === serialized)
                  ? items : [saveScenario(prepared), ...items]);
              }}>{saved ? "Saved" : "Save scenario"}</button>
            </div>
          </div>
        </footer>
      )}
      <dialog ref={dialog} aria-labelledby="confirmation" aria-describedby="consequence" className="m-auto max-h-[90dvh] w-[26rem] max-w-[94vw] rounded-xl border border-border-strong bg-surface p-5 text-text backdrop:bg-black/70"
        onClose={() => setAction(null)}>
        <h2 id="confirmation" className="text-lg font-medium">{action?.title}</h2>
        <p id="consequence" className="mt-2 text-sm leading-relaxed wrap-anywhere">{action?.detail}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button className={quiet} onClick={() => dialog.current?.close()}>Cancel</button>
          <button className={secondary + " text-[#ffa592]"} onClick={() => { dialog.current?.close(); action?.accept(); }}>{action?.proceed}</button>
        </div>
      </dialog>
    </main>
  );
}
