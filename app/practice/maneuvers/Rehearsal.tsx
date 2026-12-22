import { useRef, useState } from "react";
import { briefKeys, briefPrompts, handbookIndex, type BriefKey, type Maneuver } from "@/lib/practice/maneuvers";
import { Graphic } from "./Graphic";

const stages = { brief: "Brief", picture: "Picture", pause: "Pause", review: "Compare" };
const aircraftFields = {
  model: "Airplane and model",
  source: "Aircraft manual, revision and page",
  targets: "Setup and targets to verify",
  limits: "Limits and stop criteria to review with my instructor",
};
type Aircraft = Record<keyof typeof aircraftFields, string>;
const emptyAircraft: Aircraft = { model: "", source: "", targets: "", limits: "" };

export type Attempt = {
  stage: keyof typeof stages;
  question: number;
  brief: Partial<Record<BriefKey, string>>;
  shown: Partial<Record<BriefKey, boolean>>;
  prediction: string;
  recognition: string;
  correction: string;
  aircraft: Aircraft;
};
export const emptyRehearsal: Attempt = {
  stage: "brief", question: 0, brief: {}, shown: {}, prediction: "", recognition: "", correction: "", aircraft: emptyAircraft,
};

const primary = "inline-flex min-h-11 items-center justify-center rounded-lg bg-accent-bright px-4 py-2 text-sm font-semibold text-[#161207] hover:bg-[#ffcd68]";
const secondary = "min-h-11 rounded-lg border border-border-strong px-3 py-2 text-sm hover:bg-surface-2";
const link = "min-h-10 rounded px-1 text-sm text-text-dim underline underline-offset-4 hover:text-text";
const input = "mt-1.5 block w-full resize-y rounded-lg border border-border-strong bg-bg px-3 py-2 text-base font-normal leading-relaxed placeholder:text-text-faint sm:text-sm";
const heading = "text-xl font-medium leading-snug tracking-tight text-[#edf3f8] sm:text-2xl";

export function AircraftNotes({ card, notes, change }: { card: Maneuver; notes: Aircraft; change: (notes: Aircraft) => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [confirm, setConfirm] = useState(false);
  const hasNotes = Object.values(notes).some((value) => value.trim());
  return (
    <>
      <button className="rounded-lg border border-border-strong px-2 py-2 text-xs hover:bg-surface-2 sm:px-3 sm:text-sm"
        onClick={() => modal.current?.showModal()}>
        {hasNotes && <span aria-hidden="true" className="mr-1 text-accent-bright">•</span>}Aircraft notes
      </button>
      <dialog ref={modal} onClose={() => setConfirm(false)} aria-label="Aircraft notes"
        className="m-auto max-h-[92dvh] w-[30rem] max-w-[94vw] rounded-xl border border-border-strong bg-surface p-4 text-text backdrop:bg-black/75 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-medium">{card.title}</h2>
          <button className="min-h-10 rounded px-2 text-sm hover:bg-surface-2" onClick={() => modal.current?.close()}>Close</button>
        </div>
        <p className="mt-1 text-sm leading-relaxed text-text-dim">
          Bring these notes to your instructor. Verify every value against the applicable flight manual or pilot’s operating handbook.
        </p>
        <div className="my-4 grid gap-3">
          {(Object.keys(aircraftFields) as (keyof Aircraft)[]).map((key) => (
            <label key={key} className="block text-sm">
              {aircraftFields[key]}
              <textarea autoComplete="off" value={notes[key]} maxLength={600} rows={key === "model" || key === "source" ? 1 : 2}
                placeholder={key === "targets" ? card.manual : undefined} className={input}
                onChange={(event) => { setConfirm(false); change({ ...notes, [key]: event.target.value }); }} />
            </label>
          ))}
        </div>
        {(notes.targets.trim() || notes.limits.trim()) && !notes.source.trim() && (
          <p className="mb-2 text-xs leading-relaxed text-accent-bright">No source recorded. Ask your instructor where to verify these details.</p>
        )}
        <p className="text-xs leading-relaxed text-text-dim">
          Sector doesn’t check these values. Notes stay on this card until you leave the maneuver page.
        </p>
        {hasNotes && (
          <div className="mt-2 flex flex-wrap justify-end gap-3">
            {confirm ? (
              <>
                <button className={link} onClick={() => setConfirm(false)}>Cancel</button>
                <button className={link} onClick={() => { change(emptyAircraft); setConfirm(false); }}>Confirm clearing</button>
              </>
            ) : <button className={link} onClick={() => setConfirm(true)}>Clear notes</button>}
          </div>
        )}
      </dialog>
    </>
  );
}

function Sources({ card }: { card: Maneuver }) {
  return (
    <section className="mt-5 border-t border-border pt-4 text-xs leading-relaxed text-text-dim">
      <h2 className="font-medium text-text">FAA study references</h2>
      {card.sources.map(({ book, chapter, edition, topic, url }) => (
        <a key={url} href={url} target="_blank" rel="noreferrer" className="mt-2 block hover:text-text">
          <span className="block text-[#92e6eb] underline underline-offset-4">{topic} ↗</span>
          {book} · Ch. {chapter}<br />{edition} · PDF
        </a>
      ))}
      <a href={handbookIndex} target="_blank" rel="noreferrer" className="mt-3 inline-block underline underline-offset-4 hover:text-text">
        FAA editions and changes ↗
      </a>
    </section>
  );
}

function Notes({ value }: { value?: string }) {
  if (!value?.trim()) return null;
  return <p className="mb-2 rounded-md bg-bg px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap text-text-dim">You · {value}</p>;
}

function Review({ card, attempt }: { card: Maneuver; attempt: Attempt }) {
  return (
    <>
      <h2 className={heading}>Compare your reasoning</h2>
      <p className="mt-2 text-sm leading-relaxed text-text-dim">Use these points for discussion. Your instructor assesses your flying.</p>
      <div className="mt-5 grid gap-4">
        {[
          ["Expected picture", attempt.prediction, card.expected],
          ["Signs of the change", attempt.recognition, card.recognition],
          ["Correction to discuss", attempt.correction, card.correction],
        ].map(([title, answer, reference]) => (
          <section key={title}>
            <h3 className="mb-2 text-sm font-medium text-[#92e6eb]">{title}</h3>
            <Notes value={answer} />
            <p className="leading-relaxed">{reference}</p>
          </section>
        ))}
      </div>
      <details className="mt-5 border-y border-border">
        <summary className="cursor-pointer py-3 text-sm font-medium">Review all seven briefing points</summary>
        <div className="mb-4 grid gap-4">
          {briefKeys.map((key) => (
            <section key={key}>
              <h3 className="mb-1 text-sm font-medium text-accent-bright">{briefPrompts[key].title}</h3>
              <Notes value={attempt.brief[key]} />
              <p className="text-sm leading-relaxed">{card.brief[key]}</p>
            </section>
          ))}
        </div>
      </details>
    </>
  );
}

export function Rehearsal({ card, attempt, update, exit }: {
  card: Maneuver;
  attempt: Attempt;
  update: (change: Partial<Attempt>) => void;
  exit: () => void;
}) {
  const workspace = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [restart, setRestart] = useState(false);
  const { stage, question, brief, shown } = attempt;
  const key = briefKeys[question];
  const last = question === briefKeys.length - 1;
  const ask = key === "outside" && card.id === "instruments"
    ? "What replaces your visual references during this exercise, and who keeps watch outside?" : briefPrompts[key].ask;

  function move(next: Partial<Attempt>) {
    setRestart(false);
    update(next);
    requestAnimationFrame(() => {
      panel.current?.focus({ preventScroll: true });
      workspace.current?.scrollIntoView({ block: "start" });
    });
  }

  function response(label: string, field: "prediction" | "recognition" | "correction") {
    return (
      <label className="mt-5 block text-sm font-medium leading-relaxed">
        {label}
        <textarea rows={2} maxLength={1200} autoComplete="off" className={input} placeholder="Say it aloud or type here"
          value={attempt[field]} onChange={(event) => update({ [field]: event.target.value })} />
      </label>
    );
  }

  return (
    <div ref={workspace} className="mx-auto grid max-w-[61rem] items-start gap-4 px-4 pt-4 pb-10 sm:px-6 md:grid-cols-[14rem_1fr] md:gap-9 md:pt-10">
      <aside className="md:sticky md:top-5">
        <div className="flex items-center gap-4 md:block">
          <div className="w-24 shrink-0 md:mb-4 md:w-full"><Graphic id={card.id} /></div>
          <div>
            <p className="font-mono text-[0.68rem] tracking-wider text-accent-bright uppercase">{card.family}</p>
            <h1 className="mt-1 text-xl font-medium tracking-tight text-[#edf3f8] md:text-2xl">{card.title}</h1>
          </div>
        </div>
        <p className="mt-2 hidden text-sm leading-relaxed text-text-dim md:block">{card.focus}</p>
        <div className="hidden md:block"><Sources card={card} /></div>
      </aside>
      <article ref={panel} tabIndex={-1} className="min-w-0 scroll-mt-5 wrap-anywhere focus:outline-none">
        <ol aria-label="Rehearsal stages" className="mb-4 grid grid-cols-4 gap-1.5 text-xs">
          {Object.entries(stages).map(([value, name], index) => (
            <li key={value} aria-current={stage === value ? "step" : undefined}
              className={`border-t-2 pt-2 ${stage === value ? "border-accent text-accent-bright" : "border-border-strong text-text-dim"}`}>
              {index + 1} · {name}
            </li>
          ))}
        </ol>
        <div className="rounded-xl border border-border-strong bg-surface p-4 sm:p-6">
          {stage === "brief" && (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3">
                <select aria-label="Briefing point" className="min-h-10 min-w-0 rounded-md border border-border-strong bg-bg px-2 text-sm"
                  value={question} onChange={(event) => move({ question: Number(event.target.value) })}>
                  {briefKeys.map((id, i) => <option value={i} key={id}>{i + 1}. {briefPrompts[id].title}</option>)}
                </select>
                <button className={link + " max-sm:text-xs"} onClick={() => move({ stage: "picture" })}>Skip brief</button>
              </div>
              <h2 className={heading}>{ask}</h2>
              <textarea aria-label={"My brief · " + briefPrompts[key].title} key={key} rows={3} autoComplete="off" maxLength={1200}
                placeholder="Say it aloud or type your answer" className={input + " mt-4"} value={brief[key] ?? ""}
                onChange={(event) => update({ brief: { ...brief, [key]: event.target.value } })} />
              <button className={link + " mt-1"} aria-expanded={!!shown[key]} onClick={() => update({ shown: { ...shown, [key]: !shown[key] } })}>
                {shown[key] ? "Hide study point" : "Show study point"}
              </button>
              {shown[key] && <p className="mt-1 border-l-2 border-[#92e6eb] pl-3 text-sm leading-relaxed">{card.brief[key]}</p>}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                {question > 0 ? <button className={secondary} onClick={() => move({ question: question - 1 })}>Previous</button>
                  : <span className="text-xs text-text-dim">1 of {briefKeys.length} points</span>}
                <button className={primary} onClick={() => move(last ? { stage: "picture" } : { question: question + 1 })}>
                  {last ? "Begin maneuver" : "Next point"}
                </button>
              </div>
            </>
          )}
          {stage === "picture" && (
            <>
              <h2 className={heading}>Picture the maneuver</h2>
              <p className="mt-3 leading-relaxed">{card.scene}</p>
              {response(card.id === "instruments" ? "What should the instruments show?" : "What should you see and feel?", "prediction")}
              <div className="mt-5 flex flex-wrap justify-between gap-2">
                <button className={secondary} onClick={() => move({ stage: "brief" })}>Briefing</button>
                <button className={primary} onClick={() => move({ stage: "pause" })}>Reveal change</button>
              </div>
            </>
          )}
          {stage === "pause" && (
            <>
              <h2 className={heading}>Pause here</h2>
              <p className="mt-3 text-sm leading-relaxed text-text-dim">{card.scene}</p>
              <p className="mt-3 border-l-2 border-accent pl-3 leading-relaxed text-[#edf3f8]">{card.change}</p>
              {response("What changed? Which cues reveal the developing error?", "recognition")}
              {response("How would you correct it and check the result?", "correction")}
              <div className="mt-5 flex flex-wrap justify-between gap-2">
                <button className={secondary} onClick={() => move({ stage: "picture" })}>Back</button>
                <button className={primary} onClick={() => move({ stage: "review" })}>Compare</button>
              </div>
            </>
          )}
          {stage === "review" && (
            <>
              <Review card={card} attempt={attempt} />
              {restart ? (
                <div className="mt-5">
                  <p className="text-sm">Clear these answers and begin again? Your aircraft notes will stay on this card.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button className={primary} onClick={() => move({ ...emptyRehearsal, aircraft: attempt.aircraft })}>Clear answers</button>
                    <button className={secondary} onClick={() => setRestart(false)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <div className="mt-5 flex flex-wrap gap-2">
                  <button className={primary} onClick={exit}>Choose a card</button>
                  <button className={secondary} onClick={() => move({ stage: "pause" })}>Revisit pause</button>
                  <button className={link} onClick={() => setRestart(true)}>Restart card</button>
                </div>
              )}
            </>
          )}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-text-dim">
          Ground study only. The sketch is schematic. Use Aircraft notes to record details to check with your instructor and aircraft manual. Nothing here is saved after you leave.
        </p>
        <div className="md:hidden"><Sources card={card} /></div>
      </article>
    </div>
  );
}
