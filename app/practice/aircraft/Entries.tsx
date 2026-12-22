import {
  categories, categoryKeys, citation, linkStatus, maxEntries, newEntry, sourceGaps, type Category, type Entry,
} from "@/lib/practice/aircraftProfile";
import type { EditorActions } from "./ProfileEditor";
import { card, Field, hint, input, kicker, note, primary, quiet, secondary } from "./fields";

type ReferenceProps = Pick<EditorActions, "profile" | "go"> & {
  entry: Entry;
  change: (changes: Partial<Entry>) => void;
};

function Reference({ profile, entry, change, go }: ReferenceProps) {
  const status = linkStatus(profile, entry);
  const original = entry.link;
  const changed = status !== "missing" && status !== "unchanged";
  const complete = profile.sources.filter(source => !sourceGaps(source).length);
  const current = complete.find(source => source.id === original?.source.id);

  function link(id: string) {
    const source = complete.find(source => source.id === id);
    change({ link: source ? { aircraft: profile.aircraft, source } : null, locator: original ? "" : entry.locator });
  }

  return (
    <div className="mt-4 border-t border-border pt-4">
      <h4 className={kicker}>Reference</h4>
      {changed && original && (
        <div className="mt-3 rounded-lg border border-accent/40 bg-accent-wash p-3 text-sm">
          <p className="text-accent-bright">
            {status === "removed" ? "Source removed" : status === "document" ? "Document changed" : "Aircraft changed"}
            {" "}· Recheck this entry
          </p>
          <p className="mt-2">Original source · {citation(original.source)} · {original.source.appliesTo}</p>
          <p className="mt-1">Original aircraft · {original.aircraft.identifier} · {original.aircraft.model} · {original.aircraft.configuration}</p>
          {current && (
            <>
              <p className="mt-3">Current source · {citation(current)} · {current.appliesTo}</p>
              <button className={`mt-2 ${secondary}`} onClick={() => link(current.id)}>Use current reference</button>
            </>
          )}
        </div>
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-[1.4fr_1fr]">
        <label className="min-w-0 text-sm">
          Document
          <select className={input} value={changed ? "original" : original?.source.id ?? ""}
            onChange={event => link(event.target.value)}>
            {changed && <option value="original" disabled>Original reference</option>}
            <option value="">No link</option>
            {profile.sources.map((source, i) => {
              const gaps = sourceGaps(source);
              return (
                <option key={source.id} value={source.id} disabled={!!gaps.length}>
                  {i + 1} · {citation(source)}{gaps.length ? " · Incomplete" : ""}
                </option>
              );
            })}
          </select>
        </label>
        <Field label="Page or section" value={entry.locator} change={locator => change({ locator })} />
      </div>
      {current && !changed && <p className={`mt-2 ${hint}`}>Applies to · {current.appliesTo}</p>}
      <p className={`mt-2 ${hint}`}>
        {complete.length ? "Selecting a different reference clears the page or section." : "Add a title, revision and applicability before linking a document."}
        {" "}<button className="cursor-pointer py-1 text-accent-bright underline" onClick={() => go({ tab: "Sources" })}>View sources</button>
      </p>
    </div>
  );
}

export function EntrySummary({ entry }: { entry: Entry }) {
  return (
    <span className="grid min-w-0 gap-1 text-sm">
      <span className="whitespace-pre-wrap">{entry.value || "No value recorded"} {entry.units}</span>
      {entry.condition && <span className={hint}>{entry.condition}</span>}
      <span className={hint}>{entry.link ? citation(entry.link.source) : "No source"} · {entry.locator || "No page or section"}</span>
    </span>
  );
}

export function Entries({ profile, update, go, category, active }: EditorActions & { category: Category; active?: string }) {
  const { entries } = profile;
  const rows = entries.filter(item => item.category === category);
  const full = entries.length >= maxEntries;
  const select = (entryId?: string) => go({ tab: "Entries", category, entryId });

  function add(original?: Entry) {
    const entry = newEntry(category);
    if (original) entry.label = original.label;
    update({ ...profile, entries: [...entries, entry] });
    select(entry.id);
  }
  function remove(id: string) {
    if (!confirm("Remove this entry from your draft?")) return;
    update({ ...profile, entries: entries.filter(item => item.id !== id) });
    select();
  }

  return (
    <div className="grid items-start gap-4 md:grid-cols-[14rem_1fr] md:gap-6">
      <div className="top-4 [@media(min-width:768px)_and_(min-height:520px)]:sticky">
        <div role="group" aria-label="Entry categories" className="hidden md:grid md:gap-1">
          {categoryKeys.map(key => (
            <button key={key} aria-pressed={category === key} onClick={() => go({ tab: "Entries", category: key })}
              className="flex min-h-11 cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm text-text-dim hover:bg-surface aria-pressed:bg-accent-wash aria-pressed:text-accent-bright">
              {categories[key]} <span className="font-mono text-xs">{entries.filter(entry => entry.category === key).length}</span>
            </button>
          ))}
        </div>
        <label className="block text-sm md:hidden">
          Entry category
          <select className={input} value={category} onChange={event => go({ tab: "Entries", category: event.target.value as Category })}>
            {categoryKeys.map(key => (
              <option key={key} value={key}>{categories[key]} ({entries.filter(entry => entry.category === key).length})</option>
            ))}
          </select>
        </label>
        <p className={`mt-2 md:mt-4 md:px-3 ${hint}`}>{entries.length} of {maxEntries} entries across all categories</p>
      </div>
      <section className="grid min-w-0 gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-medium tracking-tight">{categories[category]}</h2>
          <button className={primary} disabled={full} onClick={() => add()}>Add entry</button>
        </div>
        <p className={note}>Use the exact wording and units in the source. Keep the same name across sources to compare their values.</p>
        {!rows.length && (
          <div className="rounded-lg border border-dashed border-border-strong p-6 text-sm text-text-dim">
            No entries in this category. You can save a draft and fill gaps later.
          </div>
        )}
        {rows.map((entry, i) => {
          const change = (changes: Partial<Entry>) => update({
            ...profile, entries: entries.map(old => old.id === entry.id ? { ...entry, ...changes } : old),
          });
          const status = linkStatus(profile, entry);
          if (active !== entry.id) {
            return (
              <button key={entry.id} className={`${card} flex cursor-pointer items-start justify-between gap-3 text-left hover:border-border-strong`}
                onClick={() => select(entry.id)}>
                <span className="min-w-0">
                  <span className="mb-1 block font-medium">{entry.label || `Entry ${i + 1}`}</span>
                  <EntrySummary entry={entry} />
                  {status !== "unchanged" && <span className="text-xs text-accent-bright">{status === "missing" ? "Link a document" : "Recheck reference"}</span>}
                </span>
                <span className="text-sm text-accent-bright">Edit</span>
              </button>
            );
          }

          return (
            <article key={entry.id} className={`${card} scroll-mt-3`} tabIndex={-1} id={`profile-item-${entry.id}`}>
              <div className="mb-3 flex items-center justify-between">
                <h3 className={kicker}>Entry {i + 1}</h3>
                <button className={quiet} onClick={() => remove(entry.id)}>Remove entry</button>
              </div>
              <div className="grid gap-3">
                <Field label="Name" value={entry.label} change={label => change({ label })} />
                <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
                  <Field label="Value or wording" multiline value={entry.value} change={value => change({ value })} />
                  <Field label="Units" value={entry.units} change={units => change({ units })} />
                </div>
                <Field label="Conditions or configuration" multiline value={entry.condition} change={condition => change({ condition })} />
              </div>
              <Reference profile={profile} entry={entry} change={change} go={go} />
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <button className={secondary} disabled={!entry.label.trim() || full} onClick={() => add(entry)}>Compare another source</button>
                <button className={secondary} onClick={() => select()}>Done</button>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
