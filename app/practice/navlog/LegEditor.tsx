import { useRef } from "react";
import { Blocked, Comparison } from "./Comparison";
import { labels, review, type Entry, type Leg, type NumberField } from "./entry";

const input = "tnum block w-full min-w-0 rounded-lg border border-border-strong bg-bg px-3 py-2.5 text-base leading-6 text-text placeholder:text-text-faint focus:border-accent aria-invalid:border-[#ff918d]";
const grid = "mt-3 grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3";
const legend = "text-sm font-medium text-[#edf3f8]";
const helper = "mt-1 text-xs leading-relaxed text-text-dim";
export const secondary = "min-h-11 rounded-lg border border-border-strong px-3 text-sm hover:bg-surface-2";
const errorClass = "mt-1 block text-xs leading-relaxed text-[#ffaba8]";

interface LegEditorProps {
  leg: Leg;
  index: number;
  from: string;
  changeFrom: (value: string) => void;
  change: (value: Leg) => void;
  remove?: () => void;
  add: () => void;
  next?: () => void;
}

function focus(element?: HTMLElement | null) {
  element?.focus({ preventScroll: true });
  element?.scrollIntoView({ block: "center" });
}

export function LegEditor({ leg, index, from, changeFrom, change, remove, add, next }: LegEditorProps) {
  const form = useRef<HTMLFormElement>(null);
  const result = useRef<HTMLElement>(null);
  const { entry } = leg;
  const errors = leg.review?.kind === "invalid" ? leg.review.errors : {};
  const checked = leg.review?.kind === "checked" || leg.review?.kind === "blocked";

  function edit(entry: Entry) {
    // Never reveal the solution or flag the next step before an explicit check.
    if (entry.correction.trim() && Number(entry.correction) === 0) entry.side = "";
    const pending = { ...errors };
    for (const field of Object.keys(pending) as (keyof Entry)[]) {
      if (entry[field] !== leg.entry[field]) delete pending[field];
    }
    if (entry.correction !== leg.entry.correction) delete pending.side;
    change({ ...leg, entry, review: Object.keys(pending).length ? { kind: "invalid", errors: pending } : undefined });
  }

  function check() {
    const status = review(entry);
    change({ ...leg, review: status });
    requestAnimationFrame(() => {
      if (status.kind === "invalid") {
        focus(form.current?.querySelector<HTMLElement>('[aria-invalid="true"]'));
      } else {
        result.current?.focus({ preventScroll: true });
        result.current?.scrollIntoView({ block: "start" });
      }
    });
  }

  function number(key: NumberField) {
    const [name, unit] = labels[key];
    const id = `field-${key}`;
    const error = errors[key];
    return (
      <div className="min-w-0">
        <label className="block text-[0.8rem]" htmlFor={id}>{name}</label>
        <div className="relative mt-1">
          <input id={id} type="text" autoComplete="off" inputMode="decimal" spellCheck={false}
            className={`${input} ${unit.length > 3 ? "pr-[4.25rem]" : "pr-10"}`}
            value={entry[key]} onChange={(event) => edit({ ...entry, [key]: event.target.value })}
            aria-describedby={`${id}-unit${error ? ` ${id}-error` : ""}`} aria-invalid={!!error} />
          <span id={`${id}-unit`} className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-text-dim">{unit}</span>
        </div>
        {error && <span id={`${id}-error`} className={errorClass}>{error}</span>}
      </div>
    );
  }

  const navButton = next
    ? <button type="button" className={secondary} onClick={next}>Next leg →</button>
    : <button type="button" className={secondary} onClick={add}>Add next leg</button>;

  return (
    <div className="min-w-0">
      <form ref={form} aria-labelledby="leg-title" autoComplete="off"
        className="rounded-xl border border-border-strong bg-surface p-4 sm:p-6"
        onSubmit={(event) => { event.preventDefault(); check(); }}>
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4">
          <h2 className="scroll-mt-6 text-xl font-medium tracking-tight text-[#edf3f8]" tabIndex={-1} id="leg-title">
            Leg {String(index + 1).padStart(2, "0")}
          </h2>
          {remove && <button type="button" className="min-h-9 text-xs text-text-dim hover:text-text" onClick={remove}>Remove leg</button>}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block min-w-0 text-[0.8rem]">From
            <input type="text" className={`${input} mt-1`} spellCheck={false} maxLength={48}
              placeholder={index === 0 ? "Start" : `Point ${index}`}
              value={from} onChange={(event) => changeFrom(event.target.value)} />
          </label>
          <label className="block min-w-0 text-[0.8rem]">To
            <input type="text" className={`${input} mt-1`} spellCheck={false} maxLength={48}
              placeholder={`Point ${index + 1}`} value={leg.to}
              onChange={(event) => change({ ...leg, to: event.target.value })} />
          </label>
        </div>
        <p className={helper}>Checkpoint names are optional labels. {index > 0 && "“From” also renames the previous leg’s destination."}</p>

        <fieldset className="mt-5 min-w-0">
          <legend className={legend}>Leg conditions</legend>
          <p className={helper}>Use true bearings (0° and 360° both mean north). Enter where the wind comes from. For calm, enter 0 kt and leave direction blank.</p>
          <div className={grid}>
            {number("distanceNm")}{number("course")}{number("tasKt")}
            {number("windFrom")}{number("windKt")}{number("flowGph")}
          </div>
        </fieldset>

        <div className="mt-5 border-t border-border pt-5">
          <fieldset className="min-w-0">
            <legend className={legend}>Your calculations</legend>
            <p className={helper}>Enter the correction angle and side. Leave side blank for 0°. Use decimal minutes for time.
              If you think the course is impossible, check the leg without answers.</p>
            <div className={grid}>
              {number("correction")}
              <div className="min-w-0">
                <label className="block text-[0.8rem]" htmlFor="correction-side">Correction side</label>
                <select id="correction-side" className={`${input} mt-1 h-[2.875rem]`} value={entry.side}
                  disabled={!!entry.correction.trim() && Number(entry.correction) === 0}
                  onChange={(event) => edit({ ...entry, side: event.target.value as Entry["side"] })}
                  aria-describedby={errors.side ? "side-error" : undefined} aria-invalid={!!errors.side}>
                  <option value="">—</option>
                  <option value="left">Left</option>
                  <option value="right">Right</option>
                </select>
                {errors.side && <span id="side-error" className={errorClass}>{errors.side}</span>}
              </div>
              {number("heading")}{number("groundspeedKt")}{number("minutes")}{number("fuelGal")}
            </div>
          </fieldset>
        </div>
        {leg.review?.kind === "invalid" && <p role="alert" className="mt-4 text-sm text-[#ffaba8]">
          Check the highlighted fields before comparing this leg.
        </p>}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" className="min-h-11 grow rounded-lg bg-accent-bright px-4 text-sm font-semibold text-[#161207] hover:bg-[#ffcd68] sm:grow-0">
            {checked ? "See result ↓" : "Check leg"}
          </button>
          {!checked && navButton}
        </div>
      </form>
      {leg.review && leg.review.kind !== "invalid" && (
        <section ref={result} id="leg-result" aria-labelledby="check-title" tabIndex={-1}
          className="mt-4 scroll-mt-4 rounded-xl border border-border-strong bg-surface p-4 focus:outline-none sm:p-6">
          <p className="font-mono text-[0.68rem] tracking-widest text-accent-bright uppercase">Leg {String(index + 1).padStart(2, "0")} · Practice check</p>
          <h2 id="check-title" className="mt-1 text-xl font-medium tracking-tight text-[#edf3f8]">
            {leg.review.kind === "checked" ? "Compare your work" : "No forward track"}
          </h2>
          {leg.review.kind === "checked" ? <Comparison check={leg.review} /> : <Blocked result={leg.review} />}
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <button className="min-h-11 text-sm text-accent-bright" onClick={() => {
              focus(form.current?.querySelector(leg.review?.kind === "checked" ? "#field-correction" : "#field-course"));
            }}>Edit leg ↑</button>
            {navButton}
          </div>
        </section>
      )}
    </div>
  );
}
