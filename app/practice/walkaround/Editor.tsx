import { useRef } from "react";
import { clues, gaps, keys, limit, moveStation, type Clue, type Responses, type Station } from "@/lib/practice/walkaround";
import { Board } from "./Board";
import { card, field, hint, kicker, note, primary, secondary } from "./styles";

const labels: Responses = {
  inspect: "Observation to reveal", reason: "Why it matters", source: "Where to verify it",
};

export function Editor({ stations, active, change, add, begin }: {
  stations: Station[];
  active: number;
  change: (stations: Station[], active: number) => void;
  add: () => void;
  begin: () => void;
}) {
  const station = stations[active];
  const controls = useRef<HTMLDivElement>(null);
  const missing = gaps(station);
  const incomplete = stations.findIndex(item => gaps(item).length);
  function update(changes: Partial<Station>) {
    change(stations.map((current, i) => i === active ? { ...current, ...changes } : current), active);
  }
  function move(to: number) {
    change(moveStation(stations, active, to), to);
  }
  function remove() {
    if (!confirm("Remove this station, its photo and its notes from the exercise?")) return;
    const remaining = stations.filter((_, i) => i !== active);
    change(remaining, Math.max(0, active - 1));
  }

  return (
    <>
      <div ref={controls} tabIndex={-1} className="mb-5 flex scroll-mt-4 flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 basis-52 text-sm">
          Station to edit
          <select className={field} value={active} onChange={event => change(stations, Number(event.target.value))}>
            {stations.map((item, i) => <option key={i} value={i}>{i + 1} · {item.name || "Untitled"}{gaps(item).length ? " · Incomplete" : ""}</option>)}
          </select>
        </label>
        <button className={secondary} disabled={stations.length >= limit} onClick={add}>Add photo</button>
        <button className={primary} disabled={incomplete >= 0} onClick={begin}>Hide answers</button>
      </div>
      <div className="grid items-start gap-5 md:grid-cols-[1.55fr_1fr]">
        <div className="grid min-w-0 gap-3">
          <Board station={station} reveal pick={station.clue === "none" ? undefined : point => update({ point })} />
          <div className="flex flex-wrap gap-2">
            <button className={secondary} disabled={!active} onClick={() => move(active - 1)}>Move earlier</button>
            <button className={secondary} disabled={active === stations.length - 1} onClick={() => move(active + 1)}>Move later</button>
            <button className="min-h-11 cursor-pointer px-1 text-sm text-text-dim hover:text-text" onClick={remove}>Remove station</button>
          </div>
          <p className={note}>
            Place one clue per photo. The amber ring marks the comparison area and disappears during practice.
            Synthetic spots and lines remain visible. They never change your original file.
          </p>
          {incomplete >= 0 && <p className={hint}>Complete station {incomplete + 1} to hand the exercise to a learner.</p>}
        </div>
        <section className={`${card} grid gap-3`}>
          <p className={kicker}>Instructor view · {active + 1} of {stations.length}</p>
          <label className="min-w-0 text-sm">
            Station name
            <input className={field} autoComplete="off" placeholder="Describe the view"
              value={station.name} maxLength={72} onChange={event => update({ name: event.target.value })} />
          </label>
          <label className="min-w-0 text-sm">
            Planted clue
            <select className={field} value={station.clue} onChange={event => {
              const clue = event.target.value as Clue;
              update({ clue, point: clue === "none" ? null : station.point });
            }}>
              {Object.entries(clues).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
          </label>
          {keys.map(key => (
            <label key={key} className="min-w-0 text-sm">
              {labels[key]}
              <textarea rows={2} className={field} value={station.guide[key]} maxLength={480} autoComplete="off" spellCheck={false}
                onChange={event => update({ guide: { ...station.guide, [key]: event.target.value } })} />
            </label>
          ))}
          <p className={hint}>Cite the applicable aircraft document, revision and section. Review your clues with an instructor.</p>
          {!!missing.length && <p role="status" className="text-xs text-accent-bright">Add {missing.join(", ")}.</p>}
          <button className={`${secondary} md:hidden`} onClick={() => {
            controls.current?.focus({ preventScroll: true });
            controls.current?.scrollIntoView({ block: "start" });
          }}>Back to station controls ↑</button>
        </section>
      </div>
    </>
  );
}
