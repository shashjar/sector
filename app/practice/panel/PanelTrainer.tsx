"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { canvasPhoto, PHOTO_LIMITS, readPanelPhoto } from "@/lib/practice/panelPhoto";
import {
  clearPanels, loadPanel, PanelChanged, panelLibrary, removePanel, removeUnreadablePanel,
  type Panel, type PanelEntry,
} from "@/lib/practice/panelStore";
import { drawSample, sampleMarkers } from "./sample";
import { primary, secondary } from "./styles";
import { Workspace } from "./Workspace";

export function PanelTrainer() {
  const [panel, setPanel] = useState<Panel | null>(null);
  return panel
    ? <Workspace initial={panel} close={() => setPanel(null)} />
    : <Library open={setPanel} />;
}

function Library({ open }: { open: (panel: Panel) => void }) {
  const sample = useRef<HTMLCanvasElement>(null);
  const library = useRef<HTMLElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const message = useRef<HTMLParagraphElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<PanelEntry[]>([]);

  useEffect(() => {
    drawSample(sample.current!);
    void panelLibrary().then(setSaved, () => setError("Saved panels are unavailable. You can still practice here."));
  }, []);

  useEffect(() => {
    if (error) message.current?.scrollIntoView({ block: "nearest" });
  }, [error]);

  async function choose(file: File | null) {
    setError("");
    setBusy(true);
    try {
      const photo = file ? await readPanelPhoto(file) : await canvasPhoto(sample.current!);
      open({ name: "", photo, markers: file ? [] : sampleMarkers });
    } catch (cause) {
      setError(cause instanceof Error && !(cause instanceof DOMException)
        ? cause.message : "That photo couldn’t be opened. Try a smaller JPEG or PNG.");
    } finally {
      setBusy(false);
    }
  }

  async function restore(name: string) {
    setBusy(true);
    setError("");
    try {
      open(await loadPanel(name));
    } catch {
      setError("That panel couldn’t be opened. It may have been removed in another tab.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(entry?: PanelEntry) {
    if (!entry && saved.some(item => item.revision === null)) {
      setError("Nothing was removed. A panel is unreadable. Review and remove panels individually.");
      return;
    }
    if (!confirm(!entry
      ? "Remove every saved panel photo and its markers from this browser?"
      : `Remove “${entry.name}” and its markers from this browser?`)) return;
    if (entry?.revision === null && !confirm(
      `Sector can’t identify this version. Remove whichever unreadable panel is now named “${entry.name}”? A readable replacement will stay.`,
    )) return;
    setBusy(true);
    setError("");
    try {
      if (!entry) await clearPanels(saved);
      else if (entry.revision === null) await removeUnreadablePanel(entry.name);
      else await removePanel(entry);
      setSaved(await panelLibrary());
    } catch (cause) {
      if (cause instanceof PanelChanged) {
        setError("Saved panels changed. Nothing was removed. Review the list before trying again.");
        await panelLibrary().then(setSaved, () => setError("Nothing was removed. Reload to check saved panels."));
      } else {
        setError("Couldn’t update the panel library. Check this browser’s storage permissions.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex h-dvh flex-col overflow-y-auto bg-bg text-text">
      <header className="flex min-h-14 shrink-0 items-center gap-4 border-b border-border bg-surface px-4 text-sm sm:px-6">
        <Link href="/" prefetch={false} className="py-2 text-text-dim hover:text-text" aria-label="Return to live map">← Map</Link>
        <span className="hidden border-l border-border pl-4 font-mono text-xs tracking-[0.22em] sm:block">SECTOR</span>
        <Link href="/practice" prefetch={false} className="ml-auto rounded px-2 py-2 text-xs hover:bg-surface-2 sm:text-sm">
          All practice →
        </Link>
      </header>
      <div className="mx-auto my-auto w-full max-w-[68rem] px-4 py-8 sm:px-8 sm:py-14">
        <div className="grid items-center gap-7 md:grid-cols-[1fr_1.05fr] md:gap-12">
          <div>
            <p className="font-mono text-xs tracking-[0.14em] text-accent-bright uppercase">Cockpit practice</p>
            <h1 className="mt-3 text-3xl font-medium tracking-tight text-[#edf3f8] lg:text-5xl">Know your panel</h1>
            <p className="mt-4 max-w-md text-base leading-relaxed">
              Start with a photo from the pilot’s seat. Mark instruments and controls, then find them from memory with the labels hidden.
            </p>
            <input ref={picker} aria-label="Cockpit photo" type="file" accept="image/jpeg,image/png" hidden
              onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void choose(file);
              }} />
            <div className="mt-6 flex flex-wrap gap-2">
              <button type="button" className={primary} disabled={busy} onClick={() => picker.current?.click()}>
                Choose photo
              </button>
              <button type="button" className={secondary} disabled={busy} onClick={() => void choose(null)}>
                Try example
              </button>
            </div>
            <p className="mt-2 text-xs text-text-dim">{PHOTO_LIMITS}</p>
            {saved.length > 0 && <button type="button" className="mt-2 min-h-10 text-sm underline underline-offset-4 md:hidden"
              onClick={() => library.current?.focus()}>View saved panels ({saved.length})</button>}
            <p className="mt-5 max-w-md text-sm leading-relaxed text-text-dim">
              Photos stay in this tab unless you save a copy in this browser. Sector never uploads your panel.
            </p>
            {busy && <p role="status" className="mt-2 text-sm text-accent-bright">Preparing panel…</p>}
            {error && <p ref={message} role="alert" className="mt-2 text-sm text-accent-bright">{error}</p>}
          </div>
          <figure className="mx-auto w-full max-w-lg">
            <canvas ref={sample} width={2160} height={1080} role="img" aria-label="Example panel with three gauges, switches and a radio"
              className="block h-auto w-full rounded-[8%/16%]" />
            <figcaption className="mt-3 text-center text-xs text-text-dim">Illustration for practice only</figcaption>
          </figure>
        </div>
        {saved.length > 0 && (
          <section ref={library} tabIndex={-1} className="mt-8 border-t border-border pt-4 sm:mt-12" aria-label="Saved panels">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-medium">Saved in this browser · {saved.length}</h2>
              {saved.length > 1 && (
                <button type="button" disabled={busy} className="px-2 py-2 text-xs text-text-dim hover:text-text"
                  onClick={() => void remove()}>Remove all</button>
              )}
            </div>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {saved.map(entry => (
                <li key={entry.name} className="flex items-center rounded-lg border border-border bg-surface">
                  <button type="button" className="min-h-12 min-w-0 flex-1 rounded-l-lg p-3 text-left text-sm wrap-anywhere hover:bg-surface-2"
                    disabled={busy} onClick={() => void restore(entry.name)}>
                    <svg className="mr-1 inline size-3 text-accent-bright" aria-hidden="true" viewBox="0 0 12 12">
                      <path d="M2 10 10 2M2 2h8v8" fill="none" stroke="currentColor" strokeWidth="1.5" />
                    </svg>{entry.name}
                  </button>
                  <button type="button" aria-label={`Remove ${entry.name}`} disabled={busy} onClick={() => void remove(entry)}
                    className="min-h-11 px-3 text-xs text-text-dim hover:text-text">Remove</button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
