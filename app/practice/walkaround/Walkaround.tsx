"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PHOTO_LIMITS, readPanelPhoto } from "@/lib/practice/panelPhoto";
import { examples, limit, newStation, type Station } from "@/lib/practice/walkaround";
import { Editor } from "./Editor";
import { Illustration } from "./Illustration";
import { Rehearsal } from "./Rehearsal";
import { card, hint, kicker, note, primary, secondary } from "./styles";

function Intro({ add, sample }: { add: () => void; sample: () => void }) {
  return (
    <>
      <p className={kicker}>Ground study · Exterior inspection</p>
      <h1 className="mt-2 text-3xl font-medium tracking-tight text-[#edf3f8] sm:text-4xl">Walkaround practice</h1>
      <p className={`mt-3 max-w-2xl ${note}`}>
        Search each view for a planted clue. Explain what you would inspect, why it matters and where you’d check an unfamiliar finding.
      </p>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <section className={`${card} flex flex-col`}>
          <div className="relative aspect-[2.6] overflow-hidden rounded-lg">
            <svg viewBox="0 0 900 560" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 size-full">
              <Illustration scene="gear" />
            </svg>
          </div>
          <h2 className="mt-4 text-lg font-medium">Try three illustrations</h2>
          <p className={`mt-2 mb-5 ${note}`}>Look closely at the landing gear, upper wing and engine cowling. Some views may have no planted clue.</p>
          <button className={`${primary} mt-auto self-start`} onClick={sample}>Start example →</button>
        </section>
        <section className={`${card} flex flex-col`}>
          <p className={kicker}>Learner or instructor</p>
          <h2 className="mt-3 text-lg font-medium">Build with your photos</h2>
          <p className={`mt-2 ${note}`}>
            Choose up to {limit} views in your own order. Mark a detail, add a simulated spot or line, or leave a view unmarked. Write a reference for each station, then hide your notes.
          </p>
          <p className={`mt-4 rounded-lg border border-border bg-bg p-3 ${hint}`}>
            Photos and notes stay in this tab. Nothing is uploaded or saved. Clearing the exercise or reloading removes them.
          </p>
          <p className={`mt-4 mb-2 ${hint}`}>{PHOTO_LIMITS}</p>
          <button className={`${secondary} mt-auto self-start`} onClick={add}>Choose first photo</button>
        </section>
      </div>
    </>
  );
}

type Mode = "intro" | "editor" | "handoff" | "practice" | "sample";

export function Walkaround() {
  const [mode, setMode] = useState<Mode>("intro");
  const [stations, setStations] = useState<Station[]>([]);
  const [active, setActive] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const hasPhotos = stations.length > 0;

  useEffect(() => {
    if (!hasPhotos) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasPhotos]);

  useLayoutEffect(() => {
    scroll.current?.scrollTo(0, 0);
    if (mode !== "intro") scroll.current?.focus({ preventScroll: true });
  }, [mode, active]);

  function update(next: Station[], index: number) {
    setStations(next);
    setActive(index);
    setError("");
    setMode(next.length ? "editor" : "intro");
  }

  async function add(photo: File) {
    if (busy || stations.length >= limit) return;
    setBusy(true);
    setError("");
    try {
      const normalized = await readPanelPhoto(photo);
      update([...stations, newStation(normalized)], stations.length);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t open this image.");
    } finally {
      setBusy(false);
    }
  }

  function leave() {
    return mode === "intro" || confirm("Clear the walkaround and all photos and notes from this tab?");
  }
  const choose = () => file.current?.click();

  return (
    <main className="flex h-dvh flex-col bg-bg text-text">
      <header className="shrink-0 border-b border-border bg-surface">
        <div className="mx-auto flex min-h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-8">
          <Link href="/practice" prefetch={false} onNavigate={event => { if (busy || !leave()) event.preventDefault(); }}
            className="py-2 text-sm text-text-dim hover:text-text">← All practice</Link>
          <span className="mr-auto hidden border-l border-border pl-4 font-mono text-xs tracking-[.22em] sm:block">SECTOR</span>
          {mode !== "intro" && (
            <button className={secondary} disabled={busy} onClick={() => { if (leave()) update([], 0); }}>Clear exercise</button>
          )}
        </div>
        {busy && <p role="status" className="p-2 text-center text-xs">Preparing a local copy…</p>}
        {error && <p role="alert" className="bg-accent-wash p-2 text-center text-xs text-accent-bright">{error}</p>}
      </header>
      <div ref={scroll} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto focus-visible:outline-none">
        <fieldset disabled={busy} className={`mx-auto min-w-0 px-3 py-5 wrap-anywhere sm:px-8 sm:py-8 ${mode === "intro" ? "max-w-5xl" : "max-w-6xl"}`}>
          {mode !== "intro" && <h1 className="sr-only">Walkaround practice</h1>}
          {(mode === "intro" || mode === "editor") && (
            <input ref={file} type="file" hidden aria-label="Aircraft exterior photo" accept="image/jpeg,image/png" onChange={event => {
              const photo = event.target.files?.[0];
              event.target.value = "";
              if (photo) void add(photo);
            }} />
          )}
          {mode === "intro" && <Intro add={choose} sample={() => setMode("sample")} />}
          {mode === "editor" && (
            <Editor key={`${active}-${stations.length}`} stations={stations} active={active} change={update} add={choose} begin={() => setMode("handoff")} />
          )}
          {mode === "handoff" && (
            <section className={`mx-auto max-w-lg ${card}`}>
              <p className={kicker}>Answers hidden</p>
              <h2 className="mt-3 text-2xl font-medium tracking-tight">Ready for the learner</h2>
              <p className={`mt-3 ${note}`}>
                Inspect {stations.length} {stations.length === 1 ? "view" : "views"}. Mark a concern or say that you see no planted clue.
                Explain what you’d check, why it matters and where you’d verify it.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <button className={primary} onClick={() => setMode("practice")}>Start walkaround</button>
                <button className={secondary} onClick={() => setMode("editor")}>Edit stations</button>
              </div>
            </section>
          )}
          {(mode === "practice" || mode === "sample") && (
            <Rehearsal stations={mode === "sample" ? examples : stations}
              edit={mode === "practice" ? () => setMode("editor") : undefined} />
          )}
          <p className={`mt-6 max-w-2xl border-t border-border pt-4 ${hint}`}>
            For ground study only. Use the applicable flight manual and checklist for the actual walkaround.
            Resolve concerns with an instructor and qualified maintenance personnel. Sector can’t determine airworthiness.
          </p>
        </fieldset>
      </div>
    </main>
  );
}
