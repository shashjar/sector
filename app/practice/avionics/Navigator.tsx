import { changeOrder, discardEdits, gpsIssue, insert, loadRoute, sameRoute, shortcuts, waypoint, waypointLimit, type GPS } from "@/lib/practice/avionics";
import { field, heading, help, key, label, primary, screen, shell } from "./styles";

export function Navigator({ gps, change }: { gps: GPS; change: (next: GPS) => void }) {
  const changed = !sameRoute(gps.draft, gps.loaded);
  const full = gps.draft.length === waypointLimit;
  const issue = gpsIssue(gps);
  const entry = gps.entry.trim();
  const canAdd = !!waypoint(entry) && !full;

  return (
    <section aria-label="GPS flight plan" className={shell}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className={heading}>GPS flight plan</h2>
        <span className={label}>Fictional fixes</span>
      </div>
      <div className={screen + " mt-3"}>
        <p className={label}>Loaded route</p>
        <output aria-label="Loaded route" className="mt-1 block font-mono text-base leading-relaxed text-[#f6aeed]">
          {gps.loaded.length ? gps.loaded.join(" → ") : "No route loaded"}
        </output>
      </div>
      <label className="mt-3 mb-2 flex items-center gap-2 text-xs text-text-dim">
        <span className="shrink-0">Insert position</span>
        <select disabled={!gps.draft.length || full} className={field + " flex-1 text-text disabled:opacity-60"} value={gps.before ?? ""}
          onChange={event => change({ ...gps, before: event.target.value === "" ? null : Number(event.target.value) })}>
          <option value="">At end</option>
          {gps.draft.map((name, index) => <option key={index} value={index}>Before {name} ({index + 1})</option>)}
        </select>
      </label>
      <div className="grid grid-cols-4 gap-1">
        {shortcuts.map(id => (
          <button className={key + " px-1 font-mono text-xs"} key={id} disabled={!!entry || full}
            onClick={() => change(insert(gps, id))}>{id}</button>
        ))}
      </div>
      <form className="mt-2 flex gap-2" onSubmit={event => { event.preventDefault(); if (canAdd) change(insert(gps, entry)); }}>
        <input className={field + " flex-1 font-mono placeholder:font-sans"} aria-label="Waypoint identifier"
          placeholder="Other identifier" autoComplete="off" spellCheck={false} autoCapitalize="characters"
          value={gps.entry} disabled={full} aria-invalid={!!entry && !waypoint(entry)} onChange={event => change({ ...gps, entry: event.target.value })} />
        <button className={key} disabled={!canAdd}>Add</button>
      </form>
      <div className="mt-3 mb-2 flex items-center justify-between gap-2">
        <h3 className={label}>Draft · {gps.draft.length}/{waypointLimit}</h3>
        {(changed || entry) && <span className="text-xs text-accent-bright">Pending edits</span>}
      </div>
      {gps.draft.length > 0 && (
        <ol className="mb-3 grid gap-1" aria-label="Draft waypoints">
          {gps.draft.map((name, index) => (
            <li key={index} className="flex items-center gap-1 rounded-lg bg-bg/60 pl-2">
              <span id={"leg-" + index} className="mr-1 font-mono text-xs text-text-dim">{index + 1}</span>
              <span className="flex-1 font-mono text-sm text-[#92e6eb]">{name}</span>
              <button className={key + " w-10"} aria-describedby={"leg-" + index} aria-label={"Move " + name + " up"} disabled={index === 0}
                onClick={() => change(changeOrder(gps, index, -1))}>↑</button>
              <button className={key + " w-10"} aria-describedby={"leg-" + index} aria-label={"Move " + name + " down"} disabled={index === gps.draft.length - 1}
                onClick={() => change(changeOrder(gps, index, 1))}>↓</button>
              <button className={key + " w-10"} aria-describedby={"leg-" + index} aria-label={"Remove " + name}
                onClick={() => change(changeOrder(gps, index, "remove"))}>×</button>
            </li>
          ))}
        </ol>
      )}
      <p className={help + " mt-2"} role="status">
        {full && "Capacity reached. "}
        {issue || (changed ? "Read back the draft sequence before applying it." : "Draft matches the loaded route. No navigation guidance.")}
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <button className={key} disabled={!changed && !entry && gps.before === null} onClick={() => change(discardEdits(gps))}>
          {gps.loaded.length ? "Revert draft" : "Clear draft"}
        </button>
        <button className={primary} disabled={!changed || !!issue} onClick={() => change(loadRoute(gps))}>
          {gps.loaded.length ? "Apply amendment" : "Load route"}
        </button>
      </div>
    </section>
  );
}
