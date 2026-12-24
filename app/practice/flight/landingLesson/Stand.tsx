import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Plan } from "@/lib/practice/flight/landingLesson/types";
import { field, key, primary } from "../../avionics/styles";
import { clock } from "../FlightRoom";
import { keepFieldVisible } from "../Ground";
import { decisions, type Controls } from "./controls";

const destination = { pattern: "One more circuit", home: "Return to Copper Lake" };
const prompt = {
  pattern: "What will you do differently on this full stop?",
  home: "Where will you change frequency? How will you find Mill and plan the arrival?",
};

function Turnaround({ controls, editing, own }: {
  controls: Controls; editing: boolean; own: (value: boolean) => void;
}) {
  const { seat: { station }, edit, submitting, tick } = controls;
  const [route, select] = useState<Plan["route"]>("home");
  const [drafts, setDrafts] = useState({
    pattern: { reason: "", next: "" },
    home: { reason: "", next: "" },
  });
  const { reason, next } = drafts[route];
  function change(field: "reason" | "next", value: string) {
    setDrafts(d => ({ ...d, [route]: { ...d[route], [field]: value } }));
  }
  const form = useRef<HTMLFormElement>(null);
  // The form replaces both buttons. Restore the newly mounted choice on cancel.
  const trigger = useRef<HTMLButtonElement>(null);
  const restore = useRef(false);
  function cancel() { restore.current = true; own(false); controls.cancel(); }
  useLayoutEffect(() => {
    const editor = form.current;
    if (editing && editor) {
      editor.querySelector("textarea")?.focus();
      return keepFieldVisible(editor);
    }
    if (restore.current && !submitting) {
      restore.current = false;
      if (document.activeElement === document.body) trigger.current?.focus();
    }
  }, [editing, submitting]);
  const ready = !!reason.trim() && !!next.trim() && !submitting;
  if (editing) return <form ref={form} className="space-y-3" autoComplete="off"
    onKeyDown={e => { if (e.key === "Escape" && !e.nativeEvent.isComposing) { e.preventDefault(); cancel(); } }}
    onSubmit={e => {
      e.preventDefault();
      if (ready && decisions(controls)({ kind: "continueFromWest", plan: { route, reason, next } })) own(false);
    }}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-base font-medium">{destination[route]}</h2>
      <button type="button" className={key} onClick={cancel}>Cancel</button>
    </div>
    <p className="text-xs text-text-dim">West · Paused at {clock(tick)}</p>
    <label className="block">Why continue? Consider fuel, workload and conditions.
      <textarea rows={2} className={field + " mt-1 block py-2"} maxLength={400} value={reason} spellCheck={false}
        onChange={e => change("reason", e.currentTarget.value)} />
    </label>
    <label className="block">Revised arrival plan · {prompt[route]}
      <textarea rows={3} className={field + " mt-1 block py-2"} maxLength={400} value={next} spellCheck={false}
        onChange={e => change("next", e.currentTarget.value)} />
    </label>
    <p>Resume at the stand with the same settings. Check the brake and request new taxi instructions. No movement is authorized by this plan.</p>
    <button type="submit" className={primary + " w-full"} disabled={!ready}>Save plan and resume</button>
  </form>;

  const choices: Plan["route"][] = station.kind === "circuit" ? ["home"] : ["pattern", "home"];
  return <section aria-label="Next flight" className="space-y-2">
    <h2 className="font-medium text-[#a8f4fb]">West ramp · Fly again?</h2>
    <p>To finish here, secure the airplane below. To continue, plan the next departure before shutting down or checking an item.</p>
    <div className="flex flex-wrap gap-1.5">
      {choices.map(choice => <button key={choice} type="button" className={key + " grow"}
        ref={choice === route ? trigger : undefined} disabled={submitting} onClick={() => {
          select(choice);
          own(true);
          edit();
        }}>{destination[choice]}</button>)}
    </div>
  </section>;
}

export function Stand({ controls, editing, card }: {
  controls: Controls; editing: boolean; card: (editing: boolean) => ReactNode;
}) {
  const [planning, own] = useState(false);
  const planEditor = editing && planning;
  const { station, checks: { event, enabled }, canConfigure } = controls.seat;
  const question = useRef<HTMLHeadingElement>(null);
  const promptId = useId();
  // A check lower on the card can leave the new question scrolled out of
  // sight. Announce it once, without taking focus again on switch changes.
  useLayoutEffect(() => {
    const heading = question.current;
    if (!heading?.getClientRects().length) return;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: "start" });
  }, [event?.tick]);
  const west = station.kind === "circuit" || station.kind === "route" && station.view.stage === "home";
  return <div className="space-y-3 text-sm leading-5">
    {west && canConfigure && <div hidden={editing && !planning}>
      <Turnaround controls={controls} editing={planEditor} own={own} />
    </div>}
    {!editing && <>
      {canConfigure && <label className="flex min-h-11 items-center gap-3 border-y border-border py-2">
        <input type="checkbox" checked={enabled} className="size-5 accent-[#a8f4fb]"
          disabled={controls.submitting} onChange={e => {
            decisions(controls)({ kind: "interrupt", enabled: e.target.checked }, controls.running ? undefined : "step");
          }} />
        Interrupt my end checks
      </label>}
      {event && !event.resumed && <div className="space-y-1 border-l-2 border-[#e8b46d] pl-3">
        <h2 ref={question} tabIndex={-1} aria-describedby={promptId}
          className="scroll-mt-2 text-[#f3c580]">A question from the instructor</h2>
        <div id={promptId} className="space-y-1">
          <p>“Which call took priority on arrival?”</p>
          <p>That can wait. Find your place and resume checks.</p>
        </div>
      </div>}
    </>}
    <div hidden={planEditor}>{card(editing && !planning)}</div>
  </div>;
}
