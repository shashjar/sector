import {
  citation, documents, maxSources, newId, primarySource, sourceGaps, type SourceDocument,
} from "@/lib/practice/aircraftProfile";
import { PanelPhoto, type PhotoProps } from "./PanelPhoto";
import type { EditorActions } from "./ProfileEditor";
import { card, Field, hint, input, kicker, note, primary, quiet, secondary } from "./fields";

function DocumentFields({ source, change }: { source: SourceDocument; change: (source: SourceDocument) => void }) {
  const checklist = source.id === primarySource;
  return (
    <div className="mt-4 grid gap-3">
      {!checklist && (
        <label className="block min-w-0 text-sm">
          Source type
          <select className={input} value={source.kind}
            onChange={event => change({ ...source, kind: event.target.value as SourceDocument["kind"] })}>
            {Object.entries(documents).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </select>
        </label>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={checklist ? "Checklist title" : "Document title"} value={source.title} change={title => change({ ...source, title })} />
        <Field label="Revision or effective date" value={source.revision} change={revision => change({ ...source, revision })} />
      </div>
      <Field label="Applies to" multiline value={source.appliesTo} change={appliesTo => change({ ...source, appliesTo })} />
      <p className={hint}>Include applicable serial numbers, equipment or configuration as stated in the document.</p>
    </div>
  );
}

export function AircraftDetails({ profile, update, go, ...photo }: EditorActions & PhotoProps) {
  const { aircraft, sources } = profile;
  return (
    <div className="grid items-start gap-4 md:grid-cols-[1.4fr_1fr] lg:gap-6">
      <div className="grid min-w-0 gap-4">
        <section className={card}>
          <h2 className="mb-4 font-medium">Aircraft details</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Aircraft identifier" required value={aircraft.identifier}
              change={identifier => update({ ...profile, aircraft: { ...aircraft, identifier } })} />
            <Field label="Model and variant" value={aircraft.model}
              change={model => update({ ...profile, aircraft: { ...aircraft, model } })} />
          </div>
          <div className="mt-3">
            <Field label="Serial number and configuration" multiline value={aircraft.configuration}
              change={configuration => update({ ...profile, aircraft: { ...aircraft, configuration } })} />
          </div>
          <p className={`mt-3 ${hint}`}>Only an identifier is required to save a draft. Changing these details flags linked entries for review.</p>
        </section>
        <section className={`${card} scroll-mt-3`} id={`profile-item-${primarySource}`} tabIndex={-1}>
          <h2 className="font-medium">Checklist in use</h2>
          <DocumentFields source={sources[0]} change={source => update({ ...profile, sources: [source, ...sources.slice(1)] })} />
        </section>
      </div>
      <div className="grid min-w-0 gap-4">
        <PanelPhoto {...photo} />
        <section className={card}>
          <p className={kicker}>Next steps</p>
          <p className={`mt-2 ${note}`}>Add your manual and supplements, then record equipment, fuel system details, limitations, speeds and checklist steps.</p>
          <button className={`mt-4 ${secondary}`} onClick={() => go({ tab: "Sources" })}>View sources →</button>
        </section>
      </div>
    </div>
  );
}

export function SourceList({ profile, update, go, backToEntries }: EditorActions & { backToEntries: () => void }) {
  const { sources, entries } = profile;
  const checklist = sources[0];
  function add() {
    const source: SourceDocument = { id: newId(), kind: "manual", title: "", revision: "", appliesTo: "" };
    update({ ...profile, sources: [...sources, source] });
    go({ tab: "Sources", sourceId: source.id });
  }
  function remove(id: string) {
    if (!confirm("Remove this source? Entries keep their original references and will be flagged for review.")) return;
    update({ ...profile, sources: sources.filter(source => source.id !== id) });
    go({ tab: "Sources" });
  }

  return (
    <div className="mx-auto grid max-w-2xl gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-medium tracking-tight">Source documents</h2>
        <button className={primary} onClick={add} disabled={sources.length >= maxSources}>Add source</button>
      </div>
      <p className={note}>Record the exact edition and applicability of each reference. Entries keep the original details when a document changes.</p>
      <div className={`${card} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <p className={kicker}>Source 1 · Checklist in use</p>
          <h3 className="mt-1">{citation(checklist)}</h3>
          <p className={hint}>{checklist.appliesTo || "Add applicability on the Aircraft tab."}</p>
        </div>
        <button className={secondary} onClick={() => go({ tab: "Aircraft", sourceId: primarySource })}>Edit checklist</button>
      </div>
      {sources.slice(1).map((source, i) => {
        const gaps = sourceGaps(source);
        const count = entries.filter(entry => entry.link?.source.id === source.id).length;
        return (
          <section key={source.id} id={`profile-item-${source.id}`} tabIndex={-1} className={`${card} scroll-mt-3`}>
            <div className="flex items-center justify-between">
              <h3 className="font-medium">Source {i + 2}</h3>
              <button className={quiet} onClick={() => remove(source.id)}>Remove source</button>
            </div>
            <DocumentFields source={source} change={changed => update({
              ...profile, sources: sources.map(old => old.id === source.id ? changed : old),
            })} />
            <p className="mt-4 border-t border-border pt-3 text-xs text-text-dim">
              {count} linked {count === 1 ? "entry" : "entries"}
              {!!gaps.length && <span className="text-accent-bright"> · Missing {gaps.join(", ")}</span>}
            </p>
          </section>
        );
      })}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={hint}>{sources.length} of {maxSources} sources</span>
        <button className={secondary} onClick={backToEntries}>View entries →</button>
      </div>
    </div>
  );
}
