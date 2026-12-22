import { useLayoutEffect, useRef, useState } from "react";
import {
  blankResponses, compare, comparison, keys, prompts, type Pick, type Responses, type Station,
} from "@/lib/practice/walkaround";
import { Board } from "./Board";
import { card, field, hint, kicker, note, primary, secondary } from "./styles";

interface Result {
  station: Station;
  pick: Pick;
  notes: Responses;
  retry: boolean;
}

function Sources() {
  return (
    <div className="mt-3 grid gap-1 text-xs leading-relaxed text-text-dim">
      <a href="https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/airplane_handbook/03_afh_ch2.pdf"
        target="_blank" rel="noreferrer" className="w-fit py-2 underline underline-offset-4 hover:text-text">FAA Airplane Flying Handbook · Ch. 2 ↗</a>
      <a href="https://www.faa.gov/training_testing/testing/acs/private_airplane_acs_6.pdf#page=19"
        target="_blank" rel="noreferrer" className="w-fit py-2 underline underline-offset-4 hover:text-text">FAA Private Pilot ACS · II.A ↗</a>
    </div>
  );
}

function StationRound({ station, last, finish }: {
  station: Station;
  last: boolean;
  finish: (result: Result) => void;
}) {
  const [notes, setNotes] = useState(blankResponses);
  const [pick, setPick] = useState<Pick | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [practice, setPractice] = useState(false);
  const view = useRef<HTMLDivElement>(null);
  const outcome = compare(station, pick ?? "unsure");
  const retry = outcome !== "matched" && outcome !== "unmarked";
  const userPoint = pick && typeof pick === "object" ? pick : undefined;
  const illustration = station.picture.kind === "illustration";

  useLayoutEffect(() => {
    if (!revealed) return;
    view.current?.focus({ preventScroll: true });
    view.current?.scrollIntoView({ block: "start" });
  }, [revealed]);

  return (
    <div className="grid items-start gap-5 md:grid-cols-[1.55fr_1fr]">
      <div ref={view} tabIndex={-1} className="min-w-0 scroll-mt-10 focus-visible:outline-none">
        <h2 className="mb-3 text-xl font-medium tracking-tight text-[#edf3f8] sm:text-2xl">{station.name}</h2>
        <Board key={revealed ? "compare" : "inspect"} station={station} reveal={revealed} pick={revealed ? undefined : setPick} guess={userPoint} />
        {!revealed ? (
          <>
            <p className={`mt-2 ${note}`}>Mark one area you’d investigate. Some views may have no planted clue.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(["none", "unsure"] as const).map(key => (
                <button key={key} aria-pressed={pick === key} className={`${secondary} aria-pressed:border-accent aria-pressed:text-accent-bright`}
                  onClick={() => setPick(key)}>{key === "none" ? "No planted clue" : "I’m unsure"}</button>
              ))}
            </div>
            {userPoint && <p role="status" className={`mt-3 ${hint}`}>Your mark is blue. Tap again to move it.</p>}
          </>
        ) : (
          <>
            <h3 className="mt-3 text-lg font-medium text-accent-bright" role="status">{comparison[outcome]}</h3>
            <p className={`mt-1 ${note}`}>
              {station.clue === "none" ? "The exercise has no target here. A real issue could still be present." : "Amber shows the exercise area."}
              {" "}{userPoint ? "Blue shows your mark." : pick === "none" ? "You chose no planted clue." : "You marked this as uncertain."}
            </p>
          </>
        )}
        <p className={`mt-4 ${hint}`}>{illustration ? "Illustration" : "Study photo · May include a simulated mark"} · A view cannot establish the condition of an aircraft.</p>
      </div>
      <section className={`${card} grid gap-4`}>
        <div>
          <h3 className="font-medium">{revealed ? illustration ? "Study comparison" : "Exercise author’s notes" : "Explain your scan"}</h3>
          {!revealed && <p className={`mt-1 ${hint}`}>Speak your answers or write notes below. Only the location is compared.</p>}
        </div>
        {keys.map(key => revealed ? (
          <div key={key}>
            <h4 className="text-sm font-medium">{prompts[key]}</h4>
            {notes[key].trim() && <p className="mt-2 border-l border-border-strong pl-2 text-sm whitespace-pre-wrap text-text-dim">You · {notes[key]}</p>}
            <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{station.guide[key]}</p>
          </div>
        ) : (
          <label key={key} className="min-w-0 text-sm">
            {prompts[key]}
            <textarea className={field} rows={2} autoComplete="off" maxLength={360} spellCheck={false} value={notes[key]}
              onChange={event => setNotes({ ...notes, [key]: event.target.value })} />
          </label>
        ))}
        {revealed && (
          <div className="border-t border-border pt-2">
            <Sources />
            {retry ? <p className="mt-3 text-sm text-accent-bright">Included in retry</p> : (
              <label className="mt-2 flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                <input className="size-4 accent-accent" type="checkbox" checked={practice} onChange={event => setPractice(event.target.checked)} />
                Practice this station again
              </label>
            )}
          </div>
        )}
        {!revealed ? (
          <button className={primary} disabled={!pick} onClick={() => setRevealed(true)}>Reveal comparison</button>
        ) : (
          <button className={primary} onClick={() => finish({ station, pick: pick!, notes, retry: retry || practice })}>
            {last ? "See debrief" : "Next station →"}
          </button>
        )}
      </section>
    </div>
  );
}

export function Rehearsal({ stations, edit }: { stations: Station[]; edit?: () => void }) {
  const [active, setActive] = useState(stations);
  const [results, setResults] = useState<Result[]>([]);
  const area = useRef<HTMLDivElement>(null);
  const index = results.length;
  const pending = results.filter(result => result.retry).map(result => result.station);
  useLayoutEffect(() => {
    area.current?.focus({ preventScroll: true });
    area.current?.scrollIntoView({ block: "start" });
  }, [index]);

  function restart(items: Station[]) {
    setResults([]);
    setActive(items);
  }

  if (index < active.length) {
    return (
      <div ref={area} key={index} tabIndex={-1} className="scroll-mt-4 focus-visible:outline-none">
        <p className={`mb-2 ${kicker}`}>Station {index + 1} of {active.length} · Simulation</p>
        <StationRound station={active[index]} last={index + 1 === active.length} finish={result => setResults([...results, result])} />
      </div>
    );
  }
  return (
    <div ref={area} tabIndex={-1} className="mx-auto max-w-2xl scroll-mt-4 focus-visible:outline-none">
      <p className={kicker}>Walkaround debrief</p>
      <h2 className="mt-2 text-2xl font-medium tracking-tight">Discuss with your instructor</h2>
      <p className={`mt-2 ${note}`}>
        Compare what you noticed with the exercise notes. Explain what a photo leaves out and who could resolve uncertainty.
        Starting another round or editing stations clears these answers.
      </p>
      <div className="my-5 flex flex-wrap gap-2">
        {!!pending.length && <button className={primary} onClick={() => restart(pending)}>Retry flagged ({pending.length})</button>}
        <button className={pending.length ? secondary : primary} onClick={() => restart(stations)}>Practice all again</button>
        {edit && <button className={secondary} onClick={edit}>Edit stations</button>}
      </div>
      <div className="grid gap-3">
        {results.map(({ station, notes, pick, retry }, i) => (
          <details key={i} className={card}>
            <summary className="cursor-pointer">
              {i + 1} · {station.name}{retry && <span className="ml-2 text-xs text-accent-bright">Flagged</span>}
            </summary>
            <p className={`mt-2 ${note}`}>{comparison[compare(station, pick)]}</p>
            {keys.map(key => (
              <div key={key} className="mt-3 text-sm leading-relaxed">
                <h3 className="font-medium">{prompts[key]}</h3>
                {notes[key].trim() && <p className="mt-1 whitespace-pre-wrap text-text-dim">You · {notes[key]}</p>}
                <p className="mt-1 whitespace-pre-wrap">{station.guide[key]}</p>
              </div>
            ))}
          </details>
        ))}
      </div>
      <Sources />
    </div>
  );
}
