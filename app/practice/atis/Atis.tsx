"use client";

import { useRef, useState } from "react";
import { RadioHeader } from "@/components/practice/RadioHeader";
import { usePracticeVoice } from "@/components/practice/usePracticeVoice";
import { broadcast, fields, order, reports, type Notes } from "@/lib/practice/atis";
import { Receiver } from "./Receiver";
import { Review } from "./Review";

const input = "mt-1.5 block min-h-11 w-full min-w-0 resize-y rounded-md border border-border-strong bg-bg px-3 py-2 text-base text-text sm:text-sm";
const heading = "text-lg font-medium text-[#edf3f8]";
const help = "text-sm leading-relaxed text-text-dim";
const aim = "https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap4_section_";

function References() {
  return (
    <details className="mt-5 border-t border-border py-2 text-sm text-text-dim">
      <summary className="min-h-11 cursor-pointer py-3">About ATIS and this simulation</summary>
      <p className="max-w-3xl leading-relaxed">
        The Automatic Terminal Information Service repeats recorded airport information. Listen for the code word that identifies the update.
        The scripts here are fictional. A device voice may pronounce words differently from a real broadcast.
        Discuss local procedures with your instructor. This exercise gives no taxi clearance.
      </p>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
        <span>FAA AIM · July 9, 2026</span>
        <a className="underline underline-offset-4" target="_blank" rel="noreferrer" href={aim + "1.html"}>4-1-13 · ATIS ↗</a>
        <a className="underline underline-offset-4" target="_blank" rel="noreferrer" href={aim + "2.html"}>4-2-3–4 · First contact and call signs ↗</a>
      </div>
    </details>
  );
}

function Exercise({ index, next }: { index: number; next: (advance: boolean) => void }) {
  const report = reports[index];
  const script = broadcast(report);
  const player = usePracticeVoice(script.lines);
  const [copy, setCopy] = useState<Notes>({});
  const [call, setCall] = useState("");
  const [spoken, setSpoken] = useState(false);
  const [review, setReview] = useState(false);
  const copied = order.some(key => copy[key]?.trim());
  const ready = copied && (spoken || call.trim().length > 0);

  if (review) {
    return <Review index={index} copy={copy} call={call} player={player} next={next} />;
  }

  return (
    <form autoComplete="off" spellCheck={false}
      className="grid min-w-0 items-start gap-4 @min-[42rem]:grid-cols-[1fr_1.18fr] @min-[42rem]:grid-rows-[auto_1fr] @min-[42rem]:gap-5"
      onSubmit={event => {
        event.preventDefault();
        if (!ready) return;
        player.stop();
        setReview(true);
      }}>
      <div className="min-w-0 space-y-3">
        <Receiver player={player} lines={script.lines} />
        <p className="px-1 text-xs leading-relaxed text-text-dim">
          Only the script goes to a local device voice. No receiver or microphone.
          Your notes clear on retry or exit.
        </p>
      </div>
      <section className="@container/copy min-w-0 rounded-xl border border-border bg-surface p-4 sm:p-5 @min-[42rem]:col-start-2 @min-[42rem]:row-span-2 @min-[42rem]:row-start-1">
        <h2 className={heading}>Your copy</h2>
        <p className={help + " mt-1"}>Write what you catch. Leave anything uncertain blank.</p>
        <div className="mt-4 grid grid-cols-1 @min-[15rem]/copy:grid-cols-2 gap-3">
          {order.map(key => (
            <label key={key} className={"min-w-0 text-xs text-text-dim " + (key === "notice" ? "col-span-full" : "")}>
              {fields[key]}
              <input className={input + " font-mono"} maxLength={key === "notice" ? 160 : 60} value={copy[key] ?? ""}
                onChange={event => setCopy({ ...copy, [key]: event.target.value })} />
            </label>
          ))}
        </div>
        <details className="mt-2 text-sm text-text-dim">
          <summary className="min-h-11 cursor-pointer py-3">Copy tips</summary>
          <p>Use the first letter or full code word. Write the UTC time with four digits. For the altimeter, enter all four digits with or without the decimal.</p>
          <p className="mt-2">Listen for “tree” (3), “fife” (5) and “niner” (9). Wind is in knots (kt) and visibility in statute miles (sm).</p>
        </details>
      </section>
      <section className="min-w-0 px-1">
        <h2 className={heading}>Call Juniper Ground</h2>
        <p className={help + " mt-1"}>
          You’re in <strong className="font-medium text-text">Cessna N724LS</strong> on the north ramp.
          Request taxi for a west departure using the information you copied.
        </p>
        <label className="mt-3 block text-xs text-text-dim">
          Your first call
          <textarea className={input} rows={2} maxLength={500} value={call} onChange={event => setCall(event.target.value)} />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-accent" checked={spoken} onChange={event => setSpoken(event.target.checked)} />
          I said my call aloud
        </label>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <button disabled={!ready} className="min-h-11 cursor-pointer rounded-lg bg-accent-bright px-4 text-sm font-semibold text-bg hover:bg-[#ffcd68] disabled:cursor-not-allowed disabled:bg-border-strong disabled:text-text">Compare notes</button>
          {!ready && <p className="text-xs text-text-dim">{copied ? "Type your call or mark it spoken." : "Copy at least one item first."}</p>}
        </div>
      </section>
    </form>
  );
}

export function Atis() {
  const [round, setRound] = useState({ index: 0, attempt: 0 });
  const pane = useRef<HTMLDivElement>(null);

  function restart(advance: boolean) {
    setRound({ index: (round.index + Number(advance)) % reports.length, attempt: round.attempt + 1 });
    pane.current?.scrollTo(0, 0);
    pane.current?.focus({ preventScroll: true });
  }

  return (
    <main className="flex h-dvh flex-col">
      <RadioHeader>Report {round.index + 1} of {reports.length}</RadioHeader>
      <div ref={pane} tabIndex={-1} className="relative min-h-0 flex-1 overflow-y-auto focus:outline-none">
        <div className="@container mx-auto max-w-5xl wrap-anywhere px-3 py-4 sm:px-6 sm:py-8">
          <h1 className="text-2xl font-medium tracking-tight text-[#edf3f8] sm:text-3xl">ATIS practice</h1>
          <p className={help + " mt-1 mb-5"}>Listen to the airport broadcast or read it, then rehearse your first call.</p>
          <Exercise key={round.attempt} index={round.index} next={restart} />
          <References />
        </div>
      </div>
    </main>
  );
}
