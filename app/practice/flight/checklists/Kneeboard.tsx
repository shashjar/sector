"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { compare, labels } from "@/lib/practice/flows";
import {
  display, draftLimit, recheckNotice, status, type Attempt, type Command,
} from "@/lib/practice/flight/checklists";
import { key, label, primary } from "../../avionics/styles";

type Props = Readonly<{ state: Attempt; dispatch: (command: Command) => void }>;
const quiet = "min-h-11 min-w-11 cursor-pointer rounded-md px-2 text-sm text-text-dim hover:bg-surface-2 hover:text-text disabled:cursor-default disabled:opacity-50";
const pair = "grid grid-cols-1 gap-2 @min-[15rem]:grid-cols-2";
const line = "flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1";
const muted = "text-sm leading-relaxed text-text-dim";
const number = (i: number) => String(i + 1).padStart(2, "0");

function Comparison({ state, dispatch }: Props) {
  const { sheet, review, card } = state;
  const { reference, memory, complete, pairs } = compare(sheet, review);
  const item = card.items[reference], words = review.items[memory];
  const missed = pairs.filter(pair => pair.kind === "missed").length;
  return (
    <>
      <div aria-live="polite" className="grid gap-3">
        {complete ? (
          <div>
            <h3 className="text-lg font-semibold text-white">Recall reviewed</h3>
            <p className={muted}>{missed} marked missed. Check each observation separately.</p>
          </div>
        ) : (
          <>
            <div>
              <p className={label}>From memory {words && "· " + number(memory)}</p>
              <p className="mt-1 whitespace-pre-wrap">{words || "No more lines"}</p>
            </div>
            <div className="border-t border-border pt-3">
              <p className={label}>Reference {item && "· " + number(reference)}</p>
              <p className={line + " mt-1 font-semibold text-white"}>
                {item?.title ?? "No more items"} <span>{item && display(item)}</span>
              </p>
            </div>
          </>
        )}
      </div>
      {complete ? (
        <button type="button" className={primary + " w-full"} onClick={() => dispatch({ kind: "begin" })}>Check the cockpit</button>
      ) : (
        <div className={pair}>
          {item && words && <>
            <button type="button" className={key} onClick={() => dispatch({ kind: "judge", decision: "recalled" })}>I recalled this</button>
            <button type="button" className={key} onClick={() => dispatch({ kind: "judge", decision: "changed" })}>Different or unsure</button>
          </>}
          {item && <button type="button" className={key} onClick={() => dispatch({ kind: "judge", decision: "missed" })}>Missed item</button>}
          {words && <button type="button" className={key} onClick={() => dispatch({ kind: "judge", decision: "extra" })}>Extra line</button>}
        </div>
      )}
      <div className={line}>
        <button type="button" disabled={!pairs.length} className={quiet} onClick={() => dispatch({ kind: "back" })}>← Back</button>
        <span className="text-xs text-text-dim">{reference} of {card.items.length} compared</span>
      </div>
    </>
  );
}

function Check({ state, dispatch }: Props) {
  const { card, cursor, observed, revision } = state;
  const current = status(state, cursor), item = card.items[cursor];
  const report = item.kind === "report";
  const checked = current === "Verified" || current === "Self-reported";
  const match = current === "Open" || current === "Recheck";
  const action = report ? item.target : item.kind === "indication" ? "Check reading" : "Check setting";
  const changed = recheckNotice(state.marks[cursor]);
  return (
    <>
      <div aria-live="polite" className="grid gap-2">
        <div className={line}>
          <span className={label}>Check {number(cursor)} / {String(card.items.length).padStart(2, "0")}</span>
          <span className={checked ? "text-sm text-[#92e6eb]" : "text-sm text-accent-bright"}>{current}</span>
        </div>
        <h3 className="text-lg font-semibold text-white">{item.title}</h3>
        {report ? <p className={muted}>Only you can report this observation.</p> : (
          <div className={pair}>
            <div><p className={label}>Reference</p><p className="mt-1 font-mono">{display(item)}</p></div>
            <div><p className={label}>{item.kind === "setting" ? "Position" : "Indication"}</p>
              <p className="mt-1 font-mono">{display(item, observed[item.source])}</p>
            </div>
          </div>
        )}
        {changed && <p className="text-sm text-accent-bright">{changed} Look again before confirming.</p>}
        {current === "Unavailable" && <p className={muted}>No usable observation. Leave this open.</p>}
        {!changed && current === "Mismatch" && <p className={muted}>Compare with the reference. Leave this open.</p>}
      </div>
      {checked ? (
        <button type="button" className={key + " w-full"} onClick={() => dispatch({ kind: "repeat" })}>Repeat check</button>
      ) : (
        <button type="button" className={primary + " w-full"} disabled={!match}
          onClick={() => dispatch({ kind: "check", index: cursor, revision })}>{action}</button>
      )}
      <div className={line}>
        <button type="button" className={quiet} disabled={!cursor} onClick={() => dispatch({ kind: "back" })}>← Back</button>
        {cursor < card.items.length - 1 && <button type="button" className={key + " px-4!"}
          onClick={() => dispatch({ kind: "go", index: cursor + 1 })}>Next →</button>}
      </div>
    </>
  );
}

function Index({ state, dispatch }: Props) {
  const { card, marks, stage } = state;
  const { pairs, reference } = compare(state.sheet, state.review);
  const checking = stage === "check";
  const verified = marks.filter(m => m === "verified").length;
  const reported = marks.filter(m => m === "reported").length;
  return (
    <div className="border-t border-border-strong pt-3">
      <p className={label + " mb-2"}>{checking ? verified + " verified · " + reported + " self-reported" : "Checklist"}</p>
      <ol className="divide-y divide-border">
        {card.items.map((item, index) => {
          const pair = pairs.find(p => p.reference === index);
          const active = (checking ? state.cursor : reference) === index;
          const verdict = pair && labels[pair.kind];
          const content = (
            <>
              <span className={"font-mono text-xs " + (active ? "text-accent-bright" : "text-text-dim")}>{number(index)}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{item.title}</span>
                {verdict && <span className={"block text-xs " + (pair.kind === "recalled" ? "text-text-dim" : "text-accent-bright")}>
                  Memory · {verdict}
                </span>}
              </span>
              <span className={"text-end text-xs " + (recheckNotice(marks[index]) ? "text-accent-bright" : "text-text-dim")}>
                {checking ? status(state, index) : display(item)}
              </span>
            </>
          );
          const row = "flex min-h-12 w-full flex-wrap items-center gap-x-2 rounded px-1 py-2 text-left text-sm";
          return (
            <li key={index}>
              {checking ? <button type="button" className={row + " cursor-pointer hover:bg-surface-2 aria-current:bg-surface-2"}
                aria-current={active ? "step" : undefined} onClick={() => dispatch({ kind: "go", index })}>{content}</button>
                : <div className={row}>{content}</div>}
            </li>
          );
        })}
      </ol>
      <details className="text-sm">
        <summary className="cursor-pointer py-3 text-text-dim">Your original recall</summary>
        <p className="whitespace-pre-wrap">{state.draft || "No lines entered."}</p>
      </details>
    </div>
  );
}

/** Controlled by the lesson. A folded sheet retains its place and still
 * receives observations. Its interruption has no command over flight time. */
export function Kneeboard({ state, dispatch }: Props) {
  const { stage, card, interrupted, cursor, review, marks } = state;
  const [discard, ask] = useState(false);
  const [longEdit, warn] = useState(false);
  const id = useId();
  const title = useRef<HTMLHeadingElement>(null), draft = useRef<HTMLTextAreaElement>(null);
  const resume = useRef<HTMLButtonElement>(null), keep = useRef<HTMLButtonElement>(null);
  const previous = useRef("");
  const focus = discard ? "discard" : interrupted ? "paused" : [stage, cursor, review.decisions.length].join("-");
  const stale = marks.findIndex(m => recheckNotice(m));
  const saved = stage === "recall" ? "Your writing is still here." : stage === "compare" ? "Your comparison is still here."
    : "Your place is " + number(cursor) + " · " + card.items[cursor].title + ".";
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = focus;
    if (!old || old === focus) return;
    if (discard) keep.current?.focus();
    else if (interrupted) resume.current?.focus();
    else if (draft.current) {
      draft.current.focus();
      draft.current.setSelectionRange(...state.selection);
    } else title.current?.focus();
  }, [focus, discard, interrupted, state.selection]);

  function write(target: HTMLTextAreaElement) {
    dispatch({ kind: "edit", text: target.value, start: target.selectionStart, end: target.selectionEnd });
  }
  return (
    <section aria-label="Kneeboard" className="@container min-w-0 rounded-xl border border-border-strong bg-surface [overflow-wrap:anywhere] [&_button]:min-h-[44px]"
      onKeyDown={e => {
        if (e.repeat && e.key === "Enter" && e.target instanceof HTMLButtonElement) e.preventDefault();
        if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
        if (discard) ask(false);
        else if (!interrupted) dispatch({ kind: "pause" });
      }}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border-strong px-[12px] py-[12px] [@media(max-height:480px)]:py-1">
        <div>
          <p className={label}>{card.aircraft} · Simulation</p>
          <h2 tabIndex={-1} ref={title} className="mt-1 text-xl font-semibold tracking-tight text-white">{card.title}</h2>
        </div>
        {!interrupted && !discard && <button type="button" className={key} onClick={() => dispatch({ kind: "pause" })}>Set aside</button>}
      </header>
      <div className="grid min-w-0 gap-[12px] p-[12px] @min-[24rem]:p-4 [@media(max-height:480px)]:gap-2">
        {discard ? (
          <>
            <h3 className="font-medium text-white">Discard this attempt?</h3>
            <p className={muted}>Restart clears your notes and checks. The cockpit stays as it is.</p>
            <button type="button" ref={keep} className={key} onClick={() => ask(false)}>Keep attempt</button>
            <button type="button" className={primary} onClick={() => {
              dispatch({ kind: "restart" }); warn(false); ask(false);
            }}>Discard and restart</button>
          </>
        ) : interrupted ? (
          <>
            <h3 className="font-medium text-white">Checklist interrupted</h3>
            <p className={muted}>{saved}</p>
            {stale !== -1 && <p role="status" className="text-sm text-accent-bright">
              Recheck {card.items[stale].title}. {recheckNotice(marks[stale])}
            </p>}
            <button type="button" className={primary} ref={resume} onClick={() => dispatch({ kind: "resume" })}>Resume checklist</button>
          </>
        ) : stage === "recall" ? (
          <>
            <label htmlFor={id} className="font-medium text-white">From memory</label>
            <p className={muted} id={id + "-hint"}>Look around the cold cockpit. Write what you checked, one observation per line.</p>
            <textarea id={id} ref={draft} rows={6} autoComplete="off" spellCheck={false}
              aria-describedby={id + "-hint"} value={state.draft} onSelect={e => write(e.currentTarget)}
              onChange={e => { warn(e.currentTarget.value.length > draftLimit); write(e.currentTarget); }}
              className="w-full min-w-0 resize-y rounded-md border border-border-strong bg-bg px-3 py-2 text-base leading-8 text-white [@media(max-height:480px)]:h-[clamp(80px,22dvh,112px)]"
              style={{ backgroundImage: "repeating-linear-gradient(transparent 0 calc(2rem - 1px), var(--border) calc(2rem - 1px) 2rem)", backgroundPositionY: "0.5rem" }} />
            {longEdit && <p role="alert" className="text-sm text-accent-bright">
              That edit exceeded {draftLimit} characters. Your previous text is unchanged.
            </p>}
            <button type="button" className={primary} onClick={() => dispatch({ kind: "reveal" })}>
              {state.draft.trim() ? "Reveal checklist" : "Nothing recalled · Reveal"}
            </button>
          </>
        ) : (
          <>
            {stale !== -1 && stale !== cursor && <button type="button" className={key + " text-accent-bright"}
              onClick={() => dispatch({ kind: "go", index: stale })}>Recheck {card.items[stale].title}</button>}
            {stage === "compare" ? <Comparison state={state} dispatch={dispatch} /> : <Check state={state} dispatch={dispatch} />}
            <Index state={state} dispatch={dispatch} />
          </>
        )}
      </div>
      {!discard && <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2">
        <p className="min-w-0 flex-1 basis-40 text-xs leading-relaxed text-text-dim">
          {card.source} · Rev {card.revision}{card.limitation && <><br />{card.limitation}</>}
        </p>
        <button type="button" className={quiet} onClick={() => ask(true)}>Restart</button>
      </footer>}
    </section>
  );
}
