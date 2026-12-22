import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { missing, reviewProfile, type Destination, type Profile } from "@/lib/practice/aircraftProfile";
import { ProfileChanged, saveAircraft, type Stamp } from "@/lib/practice/aircraftStore";
import type { Photo } from "@/lib/practice/panelPhoto";
import { AircraftDetails, SourceList } from "./Sources";
import { Entries } from "./Entries";
import { Review } from "./Review";
import { hint, primary, quiet } from "./fields";

export interface Draft {
  profile: Profile;
  stamp: Stamp | null;
  image: Photo | null;
  imageError: boolean;
}

export interface EditorActions {
  profile: Profile;
  update: (next: Profile) => void;
  go: (destination: Destination) => void;
}

type View = Destination | { tab: "Review" };
const tabs = ["Aircraft", "Sources", "Entries", "Review"] as const;

export function ProfileEditor({ initial, close }: { initial: Draft; close: () => void }) {
  const [{ profile, stamp, image, imageError }, setDraft] = useState(initial);
  const [view, setView] = useState<View>({ tab: "Aircraft" });
  const [entriesView, setEntriesView] = useState<Extract<Destination, { tab: "Entries" }>>({ tab: "Entries", category: "equipment" });
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const scroll = useRef<HTMLDivElement>(null);
  const flags = useMemo(() => reviewProfile(profile), [profile]);
  const identifier = profile.aircraft.identifier.trim();

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useLayoutEffect(() => {
    const id = view.tab === "Entries" ? view.entryId : view.tab === "Review" ? null : view.sourceId;
    const target = id && document.getElementById(`profile-item-${id}`);
    if (target) {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "start" });
    } else {
      scroll.current?.scrollTo(0, 0);
      scroll.current?.focus({ preventScroll: true });
    }
  }, [view]);

  function go(next: View) {
    if (next.tab === "Entries") setEntriesView(next);
    setView(next);
  }

  function update(next: Partial<Draft>) {
    setDraft(current => ({ ...current, ...next }));
    setDirty(true);
    setError("");
  }

  async function attach(read: () => Promise<Photo>) {
    setBusy(true);
    try {
      update({ image: await read(), imageError: false });
    } catch (error) {
      setError(error instanceof Error && !(error instanceof DOMException) ? error.message : "Couldn’t open the photo. Try another image.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (missing(identifier)) {
      go({ tab: "Aircraft" });
      setError("Enter an aircraft identifier to save this profile.");
      return;
    }
    if (imageError) {
      go({ tab: "Aircraft" });
      setError("Remove or replace the unreadable photo before saving changes.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const saved = await saveAircraft(profile, image, stamp);
      setDraft({ profile, image, imageError, stamp: saved });
      setDirty(false);
    } catch (error) {
      if (error instanceof ProfileChanged) {
        setError("This profile changed in another tab. Keep your edits elsewhere before reopening the latest copy.");
      } else if (error instanceof DOMException && error.name === "ConstraintError") {
        setError("That aircraft identifier already exists. Use a different identifier or open the saved profile.");
        go({ tab: "Aircraft" });
      } else {
        setError("Couldn’t save the profile. Check browser storage. Edits are still here in this tab.");
      }
    } finally {
      setBusy(false);
    }
  }

  const actions: EditorActions = { profile, update: profile => update({ profile }), go };
  return (
    <main className="flex h-dvh flex-col bg-bg text-text">
      <header className="shrink-0 border-b border-border bg-surface">
        <div className="mx-auto max-w-5xl px-3 sm:px-8">
          <div className="flex min-h-14 items-center gap-2 py-1.5">
            <button className={quiet} disabled={busy}
              onClick={() => { if (!dirty || confirm("Discard unsaved profile changes and return to your aircraft?")) close(); }}>
              ← Profiles
            </button>
            <h1 className="min-w-0 flex-1 truncate font-mono text-xs sm:border-l sm:border-border sm:pl-4 sm:text-sm" title={identifier}>
              {identifier || "New profile"}
            </h1>
            <span className={`ml-auto hidden sm:block ${hint}`} role="status">
              {busy ? "Working…" : dirty ? "Unsaved changes" : stamp ? "Saved in this browser" : "In this tab only"}
            </span>
            <button className={`${primary} max-sm:ml-auto`} onClick={save} disabled={busy || (!!stamp && !dirty)}>
              {stamp ? dirty ? "Save changes" : "Saved" : "Save profile"}
            </button>
          </div>
          <div role="group" aria-label="Profile sections" className="flex justify-between sm:justify-start sm:gap-4">
            {tabs.map(tab => (
              <button key={tab} aria-pressed={view.tab === tab} disabled={busy}
                onClick={() => go(tab === "Entries" ? entriesView : { tab })}
                className="min-h-11 cursor-pointer border-b-2 border-transparent px-1 text-xs text-text-dim hover:text-text aria-pressed:border-accent aria-pressed:text-accent-bright sm:px-3 sm:text-sm">
                {tab}{tab === "Review" && <span className="tnum"> ({flags.length})</span>}
              </button>
            ))}
          </div>
        </div>
        {error && <p role="alert" className="bg-accent-wash px-3 py-2 text-center text-xs text-accent-bright">{error}</p>}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto focus-visible:outline-none" ref={scroll} tabIndex={-1}>
        <fieldset disabled={busy} className="mx-auto min-w-0 max-w-5xl px-3 py-5 wrap-anywhere sm:px-8 sm:py-8">
          {view.tab === "Aircraft" && (
            <AircraftDetails {...actions} image={image} imageError={imageError} attach={attach}
              remove={() => update({ image: null, imageError: false })} />
          )}
          {view.tab === "Sources" && <SourceList {...actions} backToEntries={() => go(entriesView)} />}
          {view.tab === "Entries" && <Entries {...actions} category={view.category} active={view.entryId} />}
          {view.tab === "Review" && <Review profile={profile} flags={flags} go={go} />}
          <p className={`mt-6 max-w-2xl ${hint}`}>
            Ground study only. Check all details with your instructor and current aircraft documents.
            Saving keeps your notes and photo for anyone using this browser profile.
          </p>
        </fieldset>
      </div>
    </main>
  );
}
