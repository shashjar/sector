"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { usePracticeItems } from "@/components/practice/usePracticeItems";
import {
  draftPlan, notesLimit, parsePlans, planKey, saveVersion, sectionKeys, type PlanFields, type SavedPlan,
} from "@/lib/practice/plan";
import { PrintedPlan, Worksheet } from "./Worksheet";
import styles from "./print.module.css";

const primary = "min-h-11 rounded-lg bg-accent-bright px-4 text-sm font-semibold text-[#161207] hover:bg-[#ffcd68] disabled:cursor-not-allowed disabled:bg-border-strong disabled:text-text";
const secondary = "min-h-11 rounded-lg border border-border-strong px-3 text-sm hover:bg-surface-2";
const quiet = "min-h-10 rounded px-1 text-sm text-text-dim hover:text-text";
const example = "KSQL short-field takeoffs, go-arounds, review crosswinds";
const versionDate = (item: SavedPlan) => new Date(item.savedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" });

type Work = { notes: string; fields: PlanFields };
type Action = { type: "replace"; plan: SavedPlan | null } | { type: "remove"; plan: SavedPlan } | { type: "leave" };

export function PlanBuilder() {
  const router = useRouter();
  const store = usePracticeItems(planKey, parsePlans);
  const [input, setInput] = useState("");
  const [edition, setEdition] = useState(0);
  const [work, setWork] = useState<Work | null>(null);
  const [editing, setEditing] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const library = useRef<HTMLDialogElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  // Saved versions can have complete edits but no source text.
  const notes = editing ? undefined : work?.notes;
  const draft = useMemo(() => notes === undefined ? null : draftPlan(notes), [notes]);
  const saved = work && store.entries.some((entry) =>
    entry.notes === work.notes && sectionKeys.every((key) => entry.fields[key] === work.fields[key]));
  const dirty = (work && !saved) || (editing && input !== (work?.notes ?? ""));
  const storageError = store.unreadable ? "Cannot read plans in this browser. Existing data is unchanged."
    : store.failed ? "Change not saved. Check browser storage and try again." : "";

  function top() {
    pane.current?.scrollTo(0, 0);
    requestAnimationFrame(() => pane.current?.focus({ preventScroll: true }));
  }

  function replace(plan: SavedPlan | null) {
    // Reset the source disclosure and selected lines when opening a version.
    setEdition(current => current + 1);
    setWork(plan);
    setInput(plan?.notes ?? "");
    setEditing(!plan);
    library.current?.close();
    top();
  }

  function choose(plan: SavedPlan | null) {
    if (!dirty) return replace(plan);
    setAction({ type: "replace", plan });
    if (!library.current?.open) library.current?.showModal();
  }

  function build() {
    setWork({ notes: input, fields: draftPlan(input).fields });
    setEditing(false);
    top();
  }

  return (
    <main className={styles.planner}>
      <div className={styles.screen + " flex h-dvh flex-col"}>
        <header className="shrink-0 border-b border-border bg-surface">
          <div className="mx-auto flex min-h-14 max-w-[66rem] flex-wrap items-center justify-between gap-x-2 px-3 sm:px-6">
            <div className="flex items-center gap-4">
              <Link href="/practice" prefetch={false} className="py-2 text-xs text-text-dim hover:text-text sm:text-sm"
                onNavigate={(event) => {
                  if (!dirty) return;
                  event.preventDefault();
                  setAction({ type: "leave" });
                  library.current?.showModal();
                }}>← All practice</Link>
              <span className="hidden border-l border-border pl-4 font-mono text-xs tracking-[0.16em] text-accent-bright uppercase sm:inline">Sector · Lesson planner</span>
            </div>
            <div className="flex flex-wrap gap-x-3">
              {!editing && <button className={quiet} onClick={() => choose(null)}>New</button>}
              {store.entries.length > 0 && (
                <button className={quiet} onClick={() => { setAction(null); library.current?.showModal(); }}>
                  Saved plans ({store.entries.length})
                </button>
              )}
            </div>
          </div>
        </header>
        <div ref={pane} tabIndex={-1} className="flex min-h-0 flex-1 flex-col overflow-y-auto focus:outline-none">
          {editing ? (
            <section className="mx-auto my-auto w-full max-w-[43rem] px-4 py-6 sm:px-6 sm:py-12">
              <span className="font-mono text-[0.68rem] tracking-[0.08em] text-accent-bright uppercase sm:text-xs sm:tracking-[0.13em]">Private pilot · Single-engine land</span>
              <h1 className="mt-2 text-3xl font-medium tracking-tight text-[#edf3f8] sm:text-4xl">Plan your next lesson</h1>
              <p className="mt-3 text-sm leading-relaxed text-text-dim sm:text-base">
                Paste your instructor’s notes or a syllabus entry. Sector organizes labeled sections and matches familiar topics to FAA study material.
              </p>
              <form className="mt-6 rounded-xl border border-border-strong bg-surface p-4 sm:p-5" onSubmit={(event) => { event.preventDefault(); build(); }}>
                <div className="flex min-h-9 flex-wrap items-baseline justify-between gap-x-3">
                  <label htmlFor="notes" className="text-sm font-medium">Instructor notes or syllabus</label>
                  {!input && <button className="py-1.5 text-sm text-accent-bright underline underline-offset-4" type="button" onClick={() => setInput(example)}>Use example</button>}
                </div>
                <textarea id="notes" value={input} onChange={(event) => setInput(event.target.value)}
                  autoComplete="off" placeholder={example} rows={6}
                  className="block w-full resize-y rounded-lg border border-border-strong bg-bg p-3 text-base leading-relaxed placeholder:text-text-faint sm:text-sm" />
                {input.length > notesLimit && <p role="alert" className="mt-2 text-sm text-accent-bright">Shorten these notes to {notesLimit.toLocaleString()} characters to build a draft.</p>}
                <p className="mt-2 text-xs leading-relaxed text-text-dim">
                  Optional headings include objectives, prerequisites, maneuvers, reading, common mistakes and completion standards.
                </p>
                {work && <p className="mt-3 text-sm text-accent-bright">Rebuilding replaces your draft edits. Saved versions stay unchanged.</p>}
                <div className="mt-5 flex flex-wrap gap-3">
                  <button type="submit" disabled={!input.trim() || input.length > notesLimit || input === work?.notes} className={primary}>
                    {work ? "Rebuild draft" : "Build draft"}
                  </button>
                  {work && <button className={secondary} type="button" onClick={() => { setInput(work.notes); setEditing(false); top(); }}>Back to draft</button>}
                </div>
              </form>
              <p className="mt-4 text-xs leading-relaxed text-text-dim">
                Your notes stay in this browser. No AI or upload. Review the draft with your instructor before use.
              </p>
              {storageError && <p className="mt-3 text-sm text-accent-bright" role="alert">{storageError}</p>}
            </section>
          ) : work && draft && (
            <div className="mx-auto w-full max-w-[66rem] px-4 py-5 sm:px-6 sm:py-8">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <h1 className="text-2xl font-medium tracking-tight text-[#edf3f8] sm:text-3xl">Lesson draft</h1>
                <button className={secondary} onClick={() => { setEditing(true); top(); }}>Edit notes</button>
              </div>
              <p className="mt-1 mb-4 text-sm leading-relaxed text-text-dim">Edit each section with your instructor. This draft grants no endorsement or flight authorization.</p>
              <Worksheet key={edition} draft={draft} fields={work.fields} change={(fields) => setWork({ ...work, fields })} />
            </div>
          )}
        </div>
        {!editing && work && (
          <footer className="shrink-0 border-t border-border bg-surface">
            <div className="mx-auto flex max-w-[66rem] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
              <p role="status" className="min-w-56 flex-1 text-xs leading-relaxed text-text-dim">
                {storageError || (saved ? "Saved in this browser. Further edits can be saved as a new version."
                  : "Saving keeps your original notes and edits in this browser profile. Anyone using it can read them.")}
              </p>
              <div className="flex gap-2">
                <button className={secondary} onClick={() => window.print()}>Print plan</button>
                <button className={primary} disabled={!!saved} onClick={() => {
                  const item = saveVersion(work.notes, work.fields);
                  store.update((entries) => [item, ...entries]);
                }}>{saved ? "Saved" : "Save version"}</button>
              </div>
            </div>
          </footer>
        )}
        <dialog ref={library} className="m-auto max-h-[90dvh] w-[29rem] max-w-[94vw] rounded-xl border border-border-strong bg-surface p-4 text-text backdrop:bg-black/70 sm:p-5"
          aria-label="Saved lesson plans">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-lg font-medium">{!action ? "Saved plans" : action.type === "remove" ? "Remove saved version?"
              : action.type === "leave" ? "Leave this plan?" : "Replace unsaved work?"}</h2>
            <button className={quiet} onClick={() => library.current?.close()}>Close</button>
          </div>
          {storageError && <p role="alert" className="mb-3 text-sm text-accent-bright">{storageError}</p>}
          {action ? (
            <>
              <p className="text-sm leading-relaxed wrap-anywhere">{action.type === "remove"
                ? "This deletes the saved copy from " + versionDate(action.plan) + " in this browser."
                : "Your current unsaved notes and edits will be lost. Saved versions stay unchanged."}</p>
              <div className="mt-4 flex flex-wrap justify-end gap-3">
                <button className={secondary} onClick={() => {
                  if (action.type === "leave" || !action.plan) library.current?.close();
                  setAction(null);
                }}>Cancel</button>
                <button className={secondary + " text-[#ffa592]"} onClick={() => {
                  if (action.type === "leave") router.push("/practice");
                  else if (action.type === "replace") replace(action.plan);
                  else if (store.remove(action.plan.id)) setAction(null);
                }}>{action.type === "remove" ? "Confirm removal" : action.type === "leave" ? "Leave plan" : "Replace draft"}</button>
              </div>
            </>
          ) : (
            <ul className="grid gap-3">
              {!store.entries.length && <li className="text-sm text-text-dim">No saved plans.</li>}
              {store.entries.map((item) => (
                <li key={item.id}>
                  <button className="w-full rounded-lg border border-border-strong bg-bg p-3 text-left wrap-anywhere hover:bg-surface-2" onClick={() => choose(item)}>
                    <span className="block text-xs text-accent-bright">{versionDate(item)}</span>
                    <span className="mt-1 line-clamp-2 text-sm">{item.fields.title.trim() || "Untitled lesson"}</span>
                    <span className="mt-1 line-clamp-2 text-xs text-text-dim">{item.fields.objectives || item.fields.maneuvers}</span>
                  </button>
                  <div className="text-right">
                    <button className={quiet} onClick={() => setAction({ type: "remove", plan: item })}>Remove version</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </dialog>
      </div>
      {draft && work && <PrintedPlan fields={work.fields} draft={draft} />}
    </main>
  );
}
