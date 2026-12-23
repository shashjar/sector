"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { RadioHeader } from "@/components/practice/RadioHeader";
import { usePracticeVoice } from "@/components/practice/usePracticeVoice";
import { compareDetail, readbacks } from "@/lib/practice/readback";

type Attempt = { copy: string[]; compared: boolean };
type Call = typeof readbacks[number];
const blank = (call: Call): Attempt => ({ copy: call.details.map(() => ""), compared: false });

const button = "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium disabled:cursor-not-allowed";
const primary = button + " bg-accent-bright text-bg hover:bg-[#ffcd68] disabled:bg-border-strong disabled:text-text";
const secondary = button + " border border-border-strong hover:bg-surface-2";
const heading = "text-xl font-medium tracking-tight text-[#edf3f8]";
const hint = "text-sm leading-relaxed text-text-dim";

function PlayIcon({ playing }: { playing: boolean }) {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
      {playing ? <rect x="3" y="3" width="10" height="10" rx="1" /> : <path d="M3 2L14 8L3 14Z" />}
    </svg>
  );
}

function Comparison({ call, copy }: { call: Call; copy: string[] }) {
  return (
    <table className="mt-4 w-full table-fixed text-left text-sm wrap-anywhere">
      <thead className="text-xs text-text-dim">
        <tr>{["Detail", "Your copy", "Script"].map(title => <th key={title} className="pb-2 font-normal">{title}</th>)}</tr>
      </thead>
      <tbody>
        {call.details.map((detail, index) => {
          const status = compareDetail(detail, copy[index]);
          return (
            <tr key={detail.label} className="border-t border-border align-top wrap-anywhere">
              <th scope="row" className="py-2.5 pr-2 font-normal">{detail.label}</th>
              <td className="py-2.5 pr-2">
                <bdi>{copy[index].trim() || "—"}</bdi>
                <span className={"mt-0.5 block text-xs " + (status === "Match" ? "text-[#8dddc6]" : "text-accent-bright")}>{status}</span>
              </td>
              <td className="py-2.5 font-medium text-[#edf3f8]">{detail.script}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Exercise({ call, attempt, update, next, complete }: {
  call: Call;
  attempt: Attempt;
  update: (value: Attempt) => void;
  next: () => void;
  complete: boolean;
}) {
  const voice = usePracticeVoice([call.controller, call.reply]);
  const [show, setShow] = useState(false);
  const [played, setPlayed] = useState(false);
  const [reply, setReply] = useState(false);
  const playButton = useRef<HTMLButtonElement>(null);
  const copyHeading = useRef<HTMLHeadingElement>(null);
  const { copy, compared } = attempt;
  const previouslyCompared = useRef(compared);

  useLayoutEffect(() => {
    if (compared && !previouslyCompared.current) {
      copyHeading.current?.focus({ preventScroll: true });
      copyHeading.current?.scrollIntoView({ block: "start" });
    }
    previouslyCompared.current = compared;
  }, [compared]);

  function compare() {
    voice.stop();
    update({ copy, compared: true });
  }

  function retry() {
    voice.stop();
    update(blank(call));
    setShow(false);
    setPlayed(false);
    setReply(false);
    playButton.current?.focus();
  }

  return (
    <div className="mt-3 grid min-w-0 items-start gap-4 @min-[42rem]:mt-6 @min-[42rem]:grid-cols-[2fr_3fr] @min-[42rem]:gap-8">
      <section aria-labelledby="station" className="min-w-0 rounded-xl border border-border-strong bg-surface p-3 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-accent-bright @min-[42rem]:block">
          <div className="flex items-center gap-2">
            <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
              <circle cx="12" cy="10" r="1.6" fill="currentColor" />
              <path d="M8 6a5.7 5.7 0 0 0 0 8m8-8a5.7 5.7 0 0 1 0 8M5 3a10 10 0 0 0 0 14M19 3a10 10 0 0 1 0 14M12 12l-3 9m3-9 3 9m-5-3h4" />
            </svg>
            <span className="hidden font-mono text-[0.68rem] tracking-[.14em] uppercase @min-[42rem]:inline">Controller</span>
          </div>
          <h2 className={heading + " @min-[42rem]:mt-2"} id="station">{call.station}</h2>
        </div>
        <p className={hint + " mt-1"}>{call.context}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <button className={primary + " grow"} ref={playButton} onClick={() => {
            if (voice.line === 0) return voice.stop();
            setPlayed(true);
            setReply(false);
            voice.play(0, true);
          }}>
            <PlayIcon playing={voice.line === 0} />
            {voice.line === 0 ? "Stop call" : played ? "Replay call" : "Play call"}
          </button>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-accent-bright" checked={voice.slow}
              onChange={event => { voice.stop(); voice.setSlow(event.target.checked); }} />
            Slow
          </label>
          <button className="min-h-11 cursor-pointer rounded text-sm text-text-dim hover:text-text"
            aria-expanded={show} onClick={() => setShow(!show)}>
            {show ? "Hide text" : "Show text"}
          </button>
        </div>
        {voice.error && !reply && <p role="status" className={hint + " mt-2"}>{voice.error}</p>}
        {show && <p className="mt-3 border-t border-border pt-3 leading-relaxed">{call.controller}</p>}
      </section>

      <section aria-labelledby="copy" className="min-w-0">
        <h2 id="copy" ref={copyHeading} tabIndex={-1} className={heading + " scroll-mt-4"}>
          {compared ? "Check your copy" : "Your copy"}
        </h2>
        {compared ? (
          <>
            <p className={hint + " mt-1"}>Only the typed details are compared. Other wording may also work.</p>
            <Comparison call={call} copy={copy} />
            <div className="mt-3 rounded-xl border border-border bg-surface px-4 pb-4 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <h3 className="font-medium text-[#edf3f8]">One possible reply</h3>
                <button className="flex min-h-11 cursor-pointer items-center gap-1 text-sm text-accent-bright hover:underline"
                  onClick={() => {
                    setReply(true);
                    if (voice.line === 1) voice.stop();
                    else voice.play(1, true);
                  }}>
                  <PlayIcon playing={voice.line === 1} />
                  {voice.line === 1 ? "Stop reply" : "Hear reply"}
                </button>
              </div>
              {voice.error && reply && <p role="status" className={hint + " mb-2"}>{voice.error}</p>}
              <p className="leading-relaxed">{call.reply}</p>
              <p className={hint + " mt-2"}>{call.takeaway}</p>
            </div>
            <p className="mt-4 text-sm leading-relaxed"><span className="block text-text-dim">Ask your instructor</span>{call.question}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button className={secondary} onClick={retry}>Try again</button>
              <button className={primary} onClick={next}>{complete ? "Review set" : "Next call"} <span aria-hidden="true">→</span></button>
            </div>
          </>
        ) : (
          <>
            <p className={hint + " mt-1"}>Type what you heard and say your reply aloud. Leave uncertain details blank.</p>
            <div className="mt-3 grid items-end gap-3 @min-[22.875rem]:grid-cols-2">
              {call.details.map((detail, index) => (
                <label key={detail.label} className={"min-w-0 text-sm " + (index === 0 && copy.length % 2 ? "min-[390px]:col-span-2" : "")}>
                  {detail.label}
                  <input className="mt-1.5 block min-h-11 w-full min-w-0 rounded-lg border border-border-strong bg-surface px-2 text-base placeholder:text-sm placeholder:text-text-faint sm:px-3"
                    placeholder={detail.hint} autoComplete="off" spellCheck={false} inputMode={detail.mode}
                    maxLength={64} value={copy[index]} onChange={event => {
                      const values = [...copy];
                      values[index] = event.target.value;
                      update({ copy: values, compared: false });
                    }} />
                </label>
              ))}
            </div>
            <button className={primary + " mt-4"} disabled={!copy.some(value => value.trim())} onClick={compare}>Compare details</button>
          </>
        )}
      </section>
    </div>
  );
}

function Recap({ attempts, select, reset }: { attempts: Attempt[]; select: (at: number) => void; reset: () => void }) {
  return (
    <section className="mx-auto mt-5 max-w-2xl" aria-labelledby="recap">
      <h2 className={heading} id="recap" tabIndex={-1} ref={node => node?.focus()}>Details to revisit</h2>
      <p className={hint + " mt-1"}>Open a call to check missing or different details in your latest copy.</p>
      <ul className="my-4 divide-y divide-border">
        {readbacks.map((call, at) => {
          const missed = call.details.filter((detail, i) => compareDetail(detail, attempts[at].copy[i]) !== "Match");
          return (
            <li key={call.title}>
              <button className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 py-3 text-left text-sm hover:text-accent-bright"
                onClick={() => select(at)}>
                <span>
                  <span className="block font-medium">{call.title}</span>
                  <span className={missed.length ? "text-accent-bright" : "text-text-dim"}>
                    {missed.length ? missed.map(detail => detail.label).join(", ") : "All typed details match"}
                  </span>
                </span>
                <span aria-hidden="true">→</span>
              </button>
            </li>
          );
        })}
      </ul>
      <button className={primary} onClick={reset}>Clear and repeat set</button>
    </section>
  );
}

function Sources() {
  const sections = [
    ["4-1-20 · Transponder", 1],
    ["4-2 · Callsigns, numbers and handoffs", 2],
    ["4-3-18 · Taxiing", 3],
    ["4-4-7 · Readbacks", 4],
  ] as const;
  return (
    <details className="mt-6 border-t border-border py-3">
      <summary className="min-h-11 cursor-pointer py-2 text-sm text-text-dim">Practice limits and FAA references</summary>
      <p className={hint + " max-w-3xl"}>
        These fictional calls are for US radio practice only. No operational clearances. The device voice may pronounce
        words differently from a pilot. Write N in place of Cessna when copying a registration.
        Sector checks a few written forms and never evaluates your speech.
      </p>
      <p className="mt-3 text-sm">FAA Aeronautical Information Manual · Change 3, July 9, 2026</p>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
        {sections.map(([title, section]) => (
          <a key={section} href={`https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap4_section_${section}.html`}
            target="_blank" rel="noreferrer" className="py-2 text-sm underline underline-offset-4 hover:text-accent-bright">{title} ↗</a>
        ))}
      </div>
    </details>
  );
}

export function ReadbackDrill() {
  const [index, setIndex] = useState<number | null>(0);
  const [attempts, setAttempts] = useState(() => readbacks.map(blank));
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const pending = attempts.findIndex(attempt => !attempt.compared);

  function select(at: number) {
    setIndex(at);
    tabs.current[at]?.focus();
  }

  function advance() {
    if (pending < 0 || index === null) return setIndex(null);
    const later = attempts.findIndex((attempt, at) => at > index && !attempt.compared);
    select(later < 0 ? pending : later);
  }

  return (
    <main className="flex h-dvh flex-col">
      <RadioHeader>{index === null ? "Recap" : `Call ${index + 1} of ${readbacks.length}`}</RadioHeader>
      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="@container mx-auto max-w-5xl wrap-anywhere px-3 py-4 sm:px-6 sm:py-9">
          <h1 className="text-2xl font-medium tracking-tight text-[#edf3f8] sm:text-3xl">Readback practice</h1>
          <p className={hint + " mt-1"}>Fictional calls. No live radio, mic or saved answers.</p>
          <div role="group" aria-label="Practice calls" className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(100%,4.25rem),1fr))] gap-1 border-b border-border sm:mt-6">
            {readbacks.map((call, at) => (
              <button key={call.title} ref={node => { tabs.current[at] = node; }} onClick={() => select(at)} aria-pressed={index === at}
                className="min-h-11 cursor-pointer border-b-2 border-transparent text-sm text-text-dim hover:text-text aria-pressed:border-accent-bright aria-pressed:text-accent-bright">
                <span aria-hidden="true" className="mr-2 hidden font-mono text-xs sm:inline">0{at + 1}</span>{call.title}
              </button>
            ))}
          </div>
          {index === null ? (
            <Recap attempts={attempts} select={select} reset={() => { setAttempts(readbacks.map(blank)); select(0); }} />
          ) : (
            <Exercise key={index} call={readbacks[index]} attempt={attempts[index]} next={advance} complete={pending < 0}
              update={attempt => setAttempts(attempts.map((value, at) => at === index ? attempt : value))} />
          )}
          <Sources />
        </div>
      </div>
    </main>
  );
}
