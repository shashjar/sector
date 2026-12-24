import { useId, useLayoutEffect, useRef, type Ref } from "react";
import type { Attempt, Field, TraceProps } from "@/lib/practice/taxi";
import { edge, place, position } from "./Diagram";

const key = "min-h-11 cursor-pointer rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm font-medium hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50";
const heading = "text-lg font-medium tracking-tight text-[#edf3f8]";

type EditProps = Extract<TraceProps, { phase: "edit" }> & {
  undo: () => void;
  reset: () => void;
  firstChoice?: Ref<HTMLButtonElement>;
  pencil?: boolean;
};

export function EditControls(props: EditProps) {
  const { field, attempt, append } = props;
  const { here, stopped, choices } = position(props);
  const current = useRef<HTMLHeadingElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const previous = useRef(attempt);

  // The last activated button can disappear. A single focus announcement
  // gives the new endpoint and puts the next set of choices one Tab away.
  useLayoutEffect(() => {
    if (previous.current !== attempt) current.current?.focus();
    previous.current = attempt;
  }, [attempt]);

  return (
    <section aria-label="Trace a route">
      <h2 ref={current} tabIndex={-1} className={heading}>
        <span className="label mb-1.5 block">{stopped ? "Stop marked at" : props.pencil ? "Pencil at" : "Current position"}</span>
        {here.label}
      </h2>
      <div className="mt-3 grid gap-2">
        {choices.map((choice, i) => (
          <button key={choice.id} type="button" className={key + " flex items-center gap-3 text-left"}
            ref={i === 0 ? props.firstChoice : undefined} onClick={() => append({ kind: "trace", edge: choice.id })}>
            <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-sm border border-[#ffdc75] bg-bg font-mono text-base text-[#ffdc75]">{choice.via[0]}</span>
            <span>
              <span className="block text-[#edf3f8]">{choice.crosses ? `Trace across Runway ${choice.crosses} on ${choice.via}` : `Trace ${choice.via}`}</span>
              <span className="block text-xs font-normal text-text-dim sm:text-sm">To {place(field, choice.to).label}</span>
            </span>
          </button>
        ))}
        {stopped && <p className="text-sm text-text-dim">Undo the stop to change your route.</p>}
        {!choices.length && !stopped && <p className="text-sm text-text-dim">No more segments here.</p>}
        <div className="flex flex-wrap gap-2">
          {!stopped && attempt.length > 0 && (
            <button type="button" className={key + " grow"} onClick={() => append({ kind: "stop", at: here.id })}>
              <span aria-hidden="true" className="mr-2 text-accent-bright">■</span>Mark stop here
            </button>
          )}
          <button type="button" className={key} disabled={!attempt.length} onClick={props.undo}>Undo</button>
          <button type="button" className={key} disabled={!attempt.length} onClick={event => {
            event.currentTarget.focus();
            dialog.current?.showModal();
          }}>Reset</button>
        </div>
      </div>
      <dialog ref={dialog} aria-labelledby={title} className="m-auto w-96 max-w-[94vw] rounded-xl border border-border-strong bg-surface p-5 text-text backdrop:bg-black/70">
        <h2 id={title} className={heading}>Reset your route?</h2>
        <p className="mt-2 text-sm">This clears your line and any stop you marked.</p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button type="button" className={key} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="button" className="min-h-11 cursor-pointer rounded-lg bg-accent-bright px-3 py-2 text-sm font-semibold text-bg hover:bg-[#ffcd68]" onClick={() => {
            dialog.current?.close();
            props.reset();
          }}>Reset route</button>
        </div>
      </dialog>
    </section>
  );
}

function Route({ field, actions, scripted = false }: { field: Field; actions: Attempt; scripted?: boolean }) {
  const title = scripted ? "Scripted route" : "Your route";
  return (
    <section className="mt-4 border-t border-border pt-3">
      <h2 className="flex items-center gap-2 font-medium">
        <span aria-hidden="true" className={"w-7 border-t-[3px] " + (scripted ? "border-dashed border-[#82ebc4]" : "border-accent-bright")} />
        {title}
      </h2>
      {actions.length === 0 ? (
        <p className="mt-2 text-sm text-text-dim">Tap a segment on the diagram or choose a button to start.</p>
      ) : (
        <ol aria-label={title} className="mt-2 list-decimal space-y-1 pl-6 text-sm marker:text-text-dim">
          {actions.map((action, i) => {
            if (action.kind === "stop") return <li key={i}>Stop at {place(field, action.at).label}</li>;
            const segment = edge(field, action.edge);
            return (
              <li key={i}>
                {segment.crosses ? `${segment.via} across Runway ${segment.crosses}` : segment.via}
                <span className="text-text-dim"> → {place(field, segment.to).label}</span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

export function Routes(props: TraceProps) {
  return (
    <>
      <Route field={props.field} actions={props.attempt} />
      {props.phase === "review" && <Route field={props.field} actions={props.reference} scripted />}
    </>
  );
}
