import { coldHandoff, historyLimit, noteLimit, observePreflight, type Preflight } from "@/lib/practice/flight/preflight";
import {
  facts, fields, notice, outcomes, plans, prompts, requests, response,
} from "@/lib/practice/flight/preflight/lesson";
import { field, heading, key, label, primary } from "../../avionics/styles";
import { card, column, muted, nextStep, quiet, row, split, summary, type Step } from "./shared";

type Decision = Preflight["history"][number];
export type Study = NonNullable<ReturnType<typeof coldHandoff>>;

export function Notes({ notes }: Pick<Preflight, "notes">) {
  return (
    <dl className="space-y-3">
      {fields.map(field => (
        <div key={field}>
          <dt className={label}>{prompts[field].label}</dt>
          <dd className="mt-1 whitespace-pre-wrap">{notes[field].trim() || "Unanswered"}</dd>
        </div>
      ))}
    </dl>
  );
}

function Evidence({ state }: Pick<Step, "state">) {
  const { record, report, comparison } = observePreflight(state);
  return (
    <div className={card + " text-sm"}>
      <p className={heading}>What you know</p>
      <p><span className="text-text-dim">Wheel · </span>{report}</p>
      {comparison && <p><span className="text-text-dim">Image review · </span>{comparison}</p>}
      {state.report && <p><span className="text-text-dim">Passenger · </span>{state.passenger ? response[state.passenger] : "No response recorded"}</p>}
      <p>
        <span className="text-text-dim">Record · </span>
        {!record ? "Not consulted" : record.applies ? record.id + " · " + record.detail : record.id + " · Different airplane"}
      </p>
      <p className={muted}>Fuel, loading and performance remain unverified. No real flight decision can be made from this exercise.</p>
    </div>
  );
}

function Revisit({ state, dispatch }: Step) {
  const { next } = observePreflight(state);
  return (
    <>
      <button type="button" className={quiet} onClick={() => dispatch({ kind: "visit", phase: "brief" })}>Review brief</button>
      <button type="button" className={quiet} onClick={() => dispatch({ kind: "visit", phase: next })}>{nextStep[next]}</button>
    </>
  );
}

export function Decide({ state, dispatch }: Step) {
  return (
    <div className={split}>
      <div className={column}>
        <div className={card}>
          <p className={label}>Training office · {notice.initial.id} · {notice.initial.time}</p>
          <p>{notice.initial.text}</p>
          <p className={label + " border-t border-border-strong pt-3 text-accent-bright"}>
            Replaced by {notice.revised.id} · {notice.revised.time}
          </p>
          <p className="font-medium text-white">{notice.revised.text}</p>
        </div>
        <Evidence state={state} />
        <details className="border-y border-border">
          <summary className={summary}>Your landing brief</summary>
          <div className="pb-4"><Notes notes={state.notes} /></div>
        </details>
      </div>
      <div className={column}>
        <fieldset className="min-w-0">
          <legend className={heading + " mb-2"}>Which plan would you take forward?</legend>
          {(["single", "repeat", "open"] as const).map(plan => (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-surface" key={plan}>
              <input type="radio" name="landing" className="size-5 shrink-0 accent-[#ffbb33]" checked={state.plan === plan}
                onChange={() => dispatch({ kind: "plan", plan })} />
              {plans[plan]}
            </label>
          ))}
        </fieldset>
        <label className={heading}>
          What matters most in your decision?
          <textarea className={field + " mt-2 block py-2 font-normal"} rows={3} maxLength={noteLimit}
            value={state.reason} autoComplete="off" spellCheck={false}
            onChange={event => dispatch({ kind: "reason", text: event.currentTarget.value })} />
        </label>
        <p className={muted}>A request can open the cold cockpit study only. {facts.limitation} You can stop without giving a reason.</p>
        <div className={row}>
          {(["start", "defer", "cancel"] as const).map(request => (
            <button key={request} type="button" className={key}
              onClick={() => dispatch({ kind: "decide", request })}>{requests[request]}</button>
          ))}
        </div>
        <div className={row}><Revisit state={state} dispatch={dispatch} /></div>
      </div>
    </div>
  );
}

function PriorDecision({ decision }: { decision: Decision }) {
  return (
    <details className="border-t border-border">
      <summary className={summary}>{outcomes[decision.outcome]} · {plans[decision.plan]}</summary>
      <div className="space-y-3 pb-4 text-sm">
        <p className="whitespace-pre-wrap">{decision.reason.trim() || "No reason recorded"}</p>
        <p>Aircraft record · {decision.record ?? "Not consulted"}</p>
        <Notes notes={decision.notes} />
        {decision.unresolved.map(item => <p key={item}>{item}</p>)}
      </div>
    </details>
  );
}

export function Review({ state, dispatch, onCold }: Step & { onCold?: (study: Study) => void }) {
  const { last } = observePreflight(state);
  if (!last) return null;
  const study = coldHandoff(state);
  const retry = last.outcome === "deferred" || last.outcome === "unresolved";
  return (
    <div className={split}>
      <div className={column}>
        <div className={card}>
          <p className={label}>Your plan · {plans[last.plan]}</p>
          <p className="whitespace-pre-wrap text-lg text-white">{last.reason.trim() || "No reason recorded"}</p>
          <p className={muted}>Training office · {notice.revised.id} · {notice.revised.text}</p>
        </div>
        {last.unresolved.length > 0 && (
          <div>
            <h2 className={heading}>What remains open</h2>
            <ul className="mt-2 list-disc space-y-2 pl-5 text-sm marker:text-accent-bright">
              {last.unresolved.map(item => <li key={item}>{item}</li>)}
            </ul>
          </div>
        )}
        <p className={muted}>Parked at West ramp. Engine off. {facts.limitation}</p>
        {study && onCold && <button className={primary} type="button" onClick={() => onCold(study)}>Open cold cockpit</button>}
        {retry && (
          <div className={row}>
            <button type="button" className={key}
              onClick={() => dispatch({ kind: "visit", phase: "decision" })}>Decide again</button>
            <Revisit state={state} dispatch={dispatch} />
          </div>
        )}
      </div>
      <div className={column}>
        <Evidence state={state} />
        <div className={card}>
          <p className={heading}>Your landing brief</p>
          <Notes notes={last.notes} />
          <p className={muted}>Your answers are self-reported and ungraded.</p>
        </div>
        {state.history.length > 1 && (
          <div>
            <p className={label + " mb-2"}>Earlier decisions · Last {historyLimit} kept</p>
            {state.history.slice(0, -1).reverse().map((d, i) => <PriorDecision key={i} decision={d} />)}
          </div>
        )}
      </div>
    </div>
  );
}
