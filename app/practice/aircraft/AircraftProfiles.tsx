"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { emptyProfile } from "@/lib/practice/aircraftProfile";
import {
  clearAircraft, listAircraft, loadAircraft, ProfileChanged, removeAircraft, type AircraftSummary,
} from "@/lib/practice/aircraftStore";
import { ProfileEditor, type Draft } from "./ProfileEditor";
import { card, hint, kicker, note, primary, quiet } from "./fields";

function AircraftSketch() {
  return (
    <svg viewBox="0 0 310 210" fill="none" aria-hidden="true" className="hidden w-full sm:block">
      <g stroke="#34424e">
        <circle cx="155" cy="105" r="94" />
        <circle cx="155" cy="105" r="70" strokeDasharray="4 5" />
        <path d="M0 105h310M155 0v210" strokeDasharray="2 5" />
      </g>
      <g transform="rotate(22 155 105)" stroke="#ffbb33" strokeWidth="1.5" strokeLinejoin="round">
        <path fill="#1d1708" d="M143 77L53 81Q43 84 43 88v11l100 6m24-28 90 4q10 3 10 7v11l-100 6M150 161l-37 9v8l42-2 42 2v-8l-37-9" />
        <path d="M144 98l-98-5m120 5 98-5m-184 1v7m150-7v7" opacity=".5" />
        <path fill="#1d1708" d="M155 32Q142 38 142 79c0 40 7 45 10 96l3 12 3-12c3-51 10-56 10-96q0-41-13-47Z" />
        <path fill="#ffbb33" d="M146 73q9-9 18 0v11q-9-4-18 0Z" />
        <path d="M127 31h56m-28-4v10m-9 70q9 5 18 0m-9 44v33" />
      </g>
    </svg>
  );
}

function Library({ open }: { open: (draft: Draft) => void }) {
  const [library, setLibrary] = useState<Awaited<ReturnType<typeof listAircraft>>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    listAircraft().then(setLibrary, () => setError("Local storage is unavailable. You can still work in this tab."));
  }, []);

  async function change(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (error) {
      setError(error instanceof ProfileChanged ? "Another tab changed this profile. Reload to see the latest copy."
        : "Couldn’t read or update the saved profiles. Check this browser’s storage and reload.");
    } finally {
      setBusy(false);
    }
  }

  function remove(item?: AircraftSummary) {
    const scope = item ? `the profile for ${item.identifier}` : "all saved aircraft profiles";
    if (!confirm(`Remove ${scope} and associated photos from this browser? Cockpit recall will keep its own copies. This cannot be undone.`)) return;
    void change(async () => {
      if (item) await removeAircraft(item);
      else await clearAircraft();
      setLibrary(await listAircraft());
    });
  }

  return (
    <main className="h-dvh overflow-y-auto bg-bg text-text">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4 sm:px-8">
          <Link href="/practice" prefetch={false} className="rounded py-2 text-sm text-text-dim hover:text-text">← All practice</Link>
          <span className="border-l border-border pl-4 font-mono text-xs tracking-[.22em]">SECTOR</span>
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-8 sm:py-9">
        <div className="grid items-center gap-6 sm:grid-cols-[1.6fr_1fr]">
          <div>
            <p className={kicker}>Ground study</p>
            <h1 className="mt-2 text-3xl font-medium tracking-tight text-[#edf3f8] sm:text-4xl">Aircraft profiles</h1>
            <p className={`mt-3 max-w-md ${note}`}>
              Keep a panel photo and study notes for each airplane. Link numbers and steps to the documents you used, then review differences with your instructor.
            </p>
            <button className={`mt-5 ${primary}`} disabled={busy}
              onClick={() => open({ profile: emptyProfile(), image: null, imageError: false, stamp: null })}>
              New profile <span aria-hidden="true" className="ml-4">+</span>
            </button>
          </div>
          <AircraftSketch />
        </div>

        <section className="mt-8 border-t border-border pt-3">
          <div className="flex min-h-11 flex-wrap items-center justify-between">
            <h2 className="font-medium">Saved in this browser</h2>
            {library && (library.entries.length > 1 || library.unreadable) && (
              <button disabled={busy} className={quiet} onClick={() => remove()}>Remove all profiles</button>
            )}
          </div>
          {error && <p role="alert" className="my-2 text-sm text-accent-bright">{error}</p>}
          {library?.unreadable && <p role="alert" className="my-2 text-sm text-accent-bright">Some profiles could not be read and are hidden.</p>}
          {library && !library.entries.length && !library.unreadable && <p className={note}>No saved aircraft yet.</p>}
          <ul className="mt-2 grid gap-3 sm:grid-cols-2">
            {library?.entries.map(item => (
              <li key={item.id} className={`${card} flex items-center gap-2 wrap-anywhere`}>
                <button className="group min-w-0 grow cursor-pointer text-left" disabled={busy} aria-label={`Open ${item.identifier}`}
                  onClick={() => change(async () => open(await loadAircraft(item.id)))}>
                  <span className="block font-mono text-lg group-hover:text-accent-bright">{item.identifier}</span>
                  <span className={`block ${note}`}>{item.model || "Model missing"}</span>
                  <span className={`mt-2 block ${hint}`}>
                    {item.flags} to review{item.hasPhoto ? " · Panel photo" : ""} · {new Date(item.savedAt).toLocaleDateString()}
                  </span>
                </button>
                <button className={quiet} disabled={busy} onClick={() => remove(item)} aria-label={`Remove ${item.identifier}`}>Remove</button>
              </li>
            ))}
          </ul>
          <p className={`mt-4 max-w-xl ${hint}`}>
            Nothing is uploaded. Saving keeps a copy for anyone using this browser profile. Clearing site data removes it.
            Use current aircraft documents for flight. Sector can’t verify your notes.
          </p>
        </section>
      </div>
    </main>
  );
}

export function AircraftProfiles() {
  const [draft, setDraft] = useState<Draft | null>(null);
  return draft ? <ProfileEditor initial={draft} close={() => setDraft(null)} /> : <Library open={setDraft} />;
}
