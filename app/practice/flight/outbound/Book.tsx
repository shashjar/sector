import { useId, useState, type ReactNode } from "react";
import { briefLimit, noteVersions } from "@/lib/practice/flight/parkedLesson";
import { field, key, primary } from "../../avionics/styles";
import { clock } from "../FlightRoom";
import { Update } from "../diversion/Card";
import { Draft } from "../ParkedLesson";
import { FinishCard } from "../Finish";
import type { Controls, Station } from "./FlightDeck";
import { Guide } from "./Guide";
import { PatternCard, ReturnChoice } from "../Inbound";
import { PatternPlate } from "./PatternPlate";
import { Plan } from "./Plan";

export function Route({ controls }: { controls: Controls }) {
  const { seat: { inFlight, notebook }, input } = controls;
  if (controls.stage === "inbound") return <section className="space-y-4" aria-label="Arrival chart">
    <PatternPlate circuit={controls.circuit} />
    {!controls.circuit && <details>
      <summary className="min-h-11 cursor-pointer content-center text-sm text-[#acf2ff]">Area chart</summary>
      <Plan />
    </details>}
  </section>;
  return <section className="space-y-3" aria-label="Pilotage">
    <Plan />
    <details>
      <summary className="min-h-11 cursor-pointer content-center text-sm text-[#acf2ff]">Return reference · Alder Bend</summary>
      <PatternPlate />
    </details>
    <p className="text-sm text-text-dim">Mark what you can identify in flight. A mark records your observation. Check the measured pass after you stop.</p>
    {(["bridge", "dam"] as const).map(landmark => {
      const last = notebook.marks.findLast(m => m.landmark === landmark);
      return <fieldset key={landmark} className="space-y-1" disabled={!input || !inFlight || !!notebook.plan || notebook.marks.length >= 16}>
        <legend className="text-sm font-semibold capitalize">{landmark}</legend>
        {last && <p className="text-sm text-[#acf2ff]">{last.seen ? "Reported in sight" : "Uncertain"} · {clock(last.tick)}</p>}
        <div className="flex flex-wrap gap-1.5">
          {[true, false].map(seen => <button key={String(seen)} className={key + " flex-1"}
            onClick={() => input?.enqueue({ kind: "mark", landmark, seen })}>{seen ? "In sight" : "Unsure"}</button>)}
        </div>
      </fieldset>;
    })}
    {notebook.marks.length >= 16 && <p className="text-sm">Mark limit reached.</p>}
  </section>;
}

type Editor = "brief" | "note" | "plan" | "descent";

const hints = {
  brief: ["Climb brief", "How will you check for traffic, hold a reference, manage speed and decide when to stop?"],
  note: ["Pilot note", "Write what you want to remember on this flight."],
  descent: ["Descent plan", "When will you start down? What will you verify before joining? What would make you go around?"],
  plan: ["Return plan", "Where will you turn, what will you check and who do you expect to contact?"],
};
const button = key + " w-full";

export function Card({ controls, departureCard }: { controls: Station; departureCard?: ReactNode }) {
  const { editing, seat, stage, submitting, input } = controls;
  const { notebook: book, notes } = seat;
  const prompt = useId();
  const [editor, select] = useState<Editor>("note");
  const [text, change] = useState<Record<Editor, string>>({ note: "", plan: "", brief: "", descent: "" });
  const [floor, altitude] = useState("");
  const [copied, save] = useState(-1);
  const validFloor = !floor || (/^\d{1,5}$/.test(floor) && Number(floor) <= 60000);
  const closed = seat.limitation || (controls.stage === "inbound" && controls.seat.arrival.landed)
    || (controls.stage === "home" && controls.seat.home.end);
  const available = !closed && !submitting;
  const airborne = seat.inFlight && available && !book.plan;
  const last = notes.at(-1);
  // Preserve interrupted or cancelled text. Retire a note draft only once
  // this session has actually recorded it, even if a pause drops the send.
  if (copied >= 0 && notes.length > copied) {
    change({ ...text, note: "" });
    save(-1);
  }
  function open(id: Editor) {
    select(id);
    controls.edit();
  }
  function update(value: string) { change({ ...text, [editor]: value }); }
  function commit() {
    if (editor === "brief") {
      controls.send({ kind: "climbBrief", text: text.brief, shelfFt: floor ? Number(floor) : null });
    } else if (editor === "descent") {
      controls.send({ kind: "descent", text: text.descent });
    } else if (editor === "plan") {
      controls.send({ kind: "return", text: text.plan });
    } else if (controls.send({ kind: "note", after: notes.length, text: text.note })) {
      save(notes.length);
    }
  }
  const form = editing && <Draft label={editor === "plan" ? "Save plan and resume" : "Save and resume"}
    valid={!!text[editor].trim() && (editor !== "brief" || validFloor) && available}
    cancel={controls.cancel} commit={commit}
    discard={() => { update(""); if (editor === "brief") altitude(""); controls.resume(); }}>
    <p className="text-xs text-accent-bright">Paused for entry</p>
    <label className="mt-2 block text-sm">
      <span className="font-semibold" id={prompt}>{hints[editor][0]}</span>
      <span className="my-1 block text-text-dim" id={prompt + "-hint"}>{hints[editor][1]}</span>
      <textarea aria-labelledby={prompt} aria-describedby={prompt + "-hint"} className={field + " mb-3 block"} autoComplete="off" spellCheck={false} maxLength={briefLimit}
        onChange={e => update(e.currentTarget.value)} rows={3} value={text[editor]} />
    </label>
    {editor === "brief" && <label className="mb-3 block text-sm">Shelf floor · ft MSL
      <input inputMode="numeric" className={field + " mt-1 block"} value={floor} maxLength={5}
        onChange={e => altitude(e.currentTarget.value)} aria-invalid={!validFloor} />
      <span className="text-xs text-text-dim">{validFloor ? "Leave blank if unsure." : "Use whole feet up to 60,000."}</span>
    </label>}
    {editor === "plan" && <p className="mb-3 text-sm text-text-dim">Saving closes the exercise and keeps you flying. Any unfinished goals stay open in review.</p>}
  </Draft>;
  // A note temporarily hides the card. Keep the uncommitted taxi brief
  // mounted so cancelling cannot silently restore an older route.
  const card = <div hidden={editing} className="space-y-4 text-sm leading-5 wrap-anywhere">
    <Update />
    {controls.stage === "home" ? <FinishCard controls={controls} />
      : controls.stage === "inbound" ? <PatternCard controls={controls} plan={() => open("descent")} />
      : departureCard ?? <>
      <Guide />
      {book.plan ? <section className="space-y-2">
        <h2 className="font-semibold">Return planned · {clock(book.plan.tick)}</h2>
        <p className="whitespace-pre-wrap">{book.plan.text}</p>
        <ReturnChoice controls={controls} />
        <button className={button} onClick={controls.review}>Stop and review</button>
      </section> : <section className="space-y-2">
        <h2 className="text-base font-semibold">Straight climb · 3,300 ft MSL</h2>
        <p>Pass within ¼ NM of the dam. Begin inside the area, level near 3,000 ft at about 87 kt. Check for traffic and brief before you begin.</p>
        {book.climbBrief && <p className="whitespace-pre-wrap border-l-2 border-[#427983] pl-2">
          {book.climbBrief.text} · Shelf floor {book.climbBrief.shelfFt ?? "unknown"}{book.climbBrief.shelfFt !== null && " ft"}
        </p>}
        {book.skipped ? <p className="text-accent-bright">Exercise set aside at {clock(book.skipped)}</p> : <>
          {book.began ? <div className="space-y-2">
            <p>Mark when you intend to level off. Adjust power, pressure and trim yourself. Settle for five seconds within 50 ft of the target.</p>
            {book.level ? <p className="text-[#acf2ff]">Level-off marked · {clock(book.level)}</p>
              : stage === "exercise" && <button className={primary} disabled={!input}
                onClick={() => input?.enqueue({ kind: "level" })}>Mark level-off</button>}
          </div> : <>
            <button className={button} disabled={!airborne} onClick={() => open("brief")}>
              {book.climbBrief ? "Edit climb brief" : "Brief the climb"}
            </button>
            <button className={primary + " w-full"} disabled={!airborne || !input || !book.climbBrief}
              onClick={() => input?.enqueue({ kind: "beginClimb" })}>Begin exercise</button>
          </>}
          {(!book.began || stage === "exercise") && <button className={button} disabled={!airborne || !input}
            onClick={() => input?.enqueue({ kind: "skip" })}>{book.began ? "Discontinue exercise" : "Skip exercise"}</button>}
        </>}
        <button className={button} disabled={!airborne} onClick={() => open("plan")}>Plan return</button>
        {!seat.inFlight && <p className="text-text-dim">These actions are available in flight. You can return early.</p>}
      </section>}
    </>}
    {(!closed || last) && <section className="space-y-2 border-t border-border pt-3">
      <h2 className="font-semibold">Kneeboard · {notes.length}/{noteVersions}</h2>
      {last && <p className="whitespace-pre-wrap"><span className="font-mono text-xs text-[#acf2ff]">{clock(last.tick)} </span>{last.text}</p>}
      {!closed && <button className={button} disabled={!available || notes.length >= noteVersions} onClick={() => open("note")}>
        {text.note ? "Continue note" : "Add note"}
      </button>}
      {notes.length > 1 && <details>
        <summary className="min-h-11 cursor-pointer py-2 text-text-dim">Earlier notes</summary>
        {notes.slice(0, -1).reverse().map((note, i) => <p key={i} className="py-1 whitespace-pre-wrap">{clock(note.tick)} · {note.text}</p>)}
      </details>}
    </section>}
  </div>;
  return <>{form}{card}</>;
}
