"use client";

import { lazy, useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { mhz } from "@/lib/practice/avionics";
import { MAX_CALL_LENGTH, parseCall } from "@/lib/practice/flight/calls";
import {
  contactReadbacks, observeContact, startContact, type ContactCommand, type ContactEvent, type ContactSeat, type ContactWorld,
} from "@/lib/practice/flight/firstContact";
import { seatedLesson } from "./seat/Lesson";
import { busyLesson } from "./ParkedLesson";
import { ReviewLink } from "./review/ReviewLink";
import { clock, FlightRoom, LessonFocus, LessonPlaceholder, Slot, type FlightControls, type FlightLesson, type FlightReview } from "./FlightRoom";

// Decorative side elevation for the brief. No airport or instrument cues.
function Skyhawk() {
  return (
    <svg aria-hidden="true" className="w-full" viewBox="0 0 480 200" strokeLinejoin="round" fill="none">
      <g stroke="#283744">
        <path d="M0 175h480M64 12v176M226 12v176M434 12v176M0 98h480" strokeDasharray="3 5" />
        <path d="M36 175h406M53 171v8m11-8v8m162-8v8m208-8v8" />
      </g>
      <g stroke="#a7bfcc" strokeWidth="1.5" fill="#152631">
        <path d="M60 103q-4-32 4-47l2 47q4 32-4 47z" />
        <path d="M66 94q-15 3-18 9 4 6 18 6z" />
        <path d="M121 126l-3 37h7l2-35M195 133l19 29h7l-14-29" />
        <path d="M67 94q7-9 70-10l34-27h78l44 28 76 8q14-3 36-70h24l10 91-88 4-126 22h-74l-62-12q-21-5-22-19z" />
        <path d="M352 99l39-8 54 1 3 6-38 4zM165 60q-18-2-13-7 13-6 88 0l18 6z" />
        <path d="M144 84l28-21h8l-7 21zm42-21h33q4 0 4 4v17h-45zm44 1h18l27 20h-45z" fill="#0a121a" />
        <path d="M217 51l-7-14m208-15v-5M185 61l-16 68h55V61m-8 31h-9M84 96h22m-22 6h17m-16 6h11M140 85l-7 51m68-2h31" />
        {[122, 220].map(x => (
          <g key={x}>
            <circle cx={x} cy="164" r="11" fill="#091016" /><circle cx={x} cy="164" r="4" />
          </g>
        ))}
        <path d="M404 27h24l1 11h-29zM68 109h84l81-15h136l-133 6-78 15-87-3z" stroke="none" fill="#f0a202" />
        <path d="M189 60h6l-16 75h-6z" />
      </g>
      <text x="251" y="119" fontSize="16" fontWeight="600" letterSpacing="1" fill="#bcd3dc" className="font-mono">N734KT</text>
    </svg>
  );
}

type Controls = FlightControls<ContactSeat, ContactCommand>;
const primary = "min-h-[44px] rounded-md bg-accent-bright px-3 py-2 text-sm font-semibold text-bg cursor-pointer hover:bg-[#ffcd68] disabled:cursor-default disabled:opacity-60";
const secondary = "min-h-[44px] rounded-md border border-border-strong px-3 py-2 text-sm font-medium cursor-pointer hover:bg-surface-2";
const layout = "grid gap-3 md:grid-cols-[minmax(14rem,1fr)_minmax(0,2fr)] md:items-start md:gap-5";

function Airplane({ seat }: { seat: ContactSeat }) {
  return (
    <aside aria-label="Your airplane" className="overflow-hidden rounded-lg border border-border bg-surface">
      <div className="hidden border-b border-border bg-linear-to-b from-surface to-bg p-3 md:block"><Skyhawk /></div>
      <div className="flex flex-wrap justify-between gap-2 px-3 py-2 md:gap-4 md:p-4">
        <div>
          <p className="label">Skyhawk</p>
          <p className="mt-1 font-mono text-base text-[#edf3f8]">{seat.callsign}</p>
        </div>
        <div>
          <p className="label">Position</p>
          <p className="mt-1">{seat.position}</p>
          <p className="text-xs text-text-dim">{seat.parkingBrake && "Parking brake set"}</p>
        </div>
      </div>
    </aside>
  );
}

function Receiver({ seat, attemptNumber, channel }: { seat: ContactSeat; attemptNumber: number; channel: string }) {
  return (
    <div className="top-0 z-10 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-t-lg border-b border-border-strong bg-surface-2 px-[12px] py-[8px] @min-[17rem]:sticky sm:px-5 sm:py-3">
      <div>
        <h2 className="text-sm font-semibold text-[#edf3f8] sm:text-base">{seat.station}</h2>
        <p className="text-xs text-text-dim">Try {attemptNumber} · {channel}</p>
      </div>
      <div className="font-mono">
        <p className="text-sm text-[#b9f4f2] sm:text-lg">{mhz(seat.channelKHz)} <span className="text-xs">MHz</span></p>
        <p className="text-xs text-text-dim">COM {seat.transmitter} · <abbr title="Transmit selected" className="no-underline">TX</abbr></p>
      </div>
    </div>
  );
}

function RecordLine({ line }: { line: ContactSeat["journal"][number] }) {
  const ground = line.source === "ground";
  return (
    <div className="flex flex-col items-baseline gap-2 border-b border-border py-3 last:border-0 @min-[17rem]:flex-row sm:gap-4">
      <div className="flex shrink-0 items-baseline gap-x-2 text-xs @min-[17rem]:block @min-[17rem]:w-[3.5em]">
        <p className={ground ? "font-medium text-[#b9f4f2]" : "font-medium text-text-dim"}>{ground ? "Ground" : "You"}</p>
        <p className="mt-1 font-mono text-text-faint">{clock(line.tick)}</p>
      </div>
      <p className={"min-w-0 whitespace-pre-wrap " + (ground ? "font-medium text-[#edf3f8]" : "text-sm")}>{line.text}</p>
    </div>
  );
}

// This is the one live region for received words. Keep the full conversation
// accessible when a long attempt no longer fits above the editor.
function Exchange({ seat }: { seat: ContactSeat }) {
  const log = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [seat.journal.length]);
  return (
    <div ref={log} role="log" aria-label="Radio calls" tabIndex={seat.journal.length ? 0 : -1}
      className="max-h-[max(9rem,28dvh)] overflow-y-auto px-[12px] sm:max-h-[max(10rem,43dvh)] sm:px-5">
      {!seat.journal.length && (
        <div className="py-4 sm:py-8">
          <p className="text-lg font-medium tracking-tight text-[#edf3f8] sm:text-xl">Ask Ground for taxi.</p>
          <p className="mt-1 text-sm text-text-dim">Use your own words. Opening a draft pauses the clock.</p>
        </div>
      )}
      {seat.journal.map(line => <RecordLine key={line.turn + line.source} line={line} />)}
    </div>
  );
}

function Radio({ seat, editing, edit, cancel, resume, send, review, retry, running, submitting, attemptNumber }: Controls) {
  // An interruption between submitting and the first simulation step can
  // cancel a call. Retain the draft until the seat confirms a new turn.
  const [draft, setDraft] = useState({ turn: 0, text: "" });
  const text = draft.turn === seat.turn ? draft.text : "";
  const textarea = useRef<HTMLTextAreaElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const station = useRef<HTMLElement>(null);
  const restore = useRef(false);
  const waiting = submitting || seat.pending;
  const done = seat.phase === "matched" || seat.phase === "ended";
  const channel = submitting ? "Sending" : seat.pending ? (running ? "Listening" : "Call pending") : "Channel idle";
  useLayoutEffect(() => {
    if (!editing && restore.current && !waiting) {
      restore.current = false;
      if (document.activeElement === document.body) {
        station.current?.scrollIntoView({ block: "nearest" });
        action.current?.focus();
      }
    }
  }, [editing, waiting]);
  useLayoutEffect(() => {
    if (!editing) return;
    restore.current = true;
    const field = textarea.current!;
    function showDraft() {
      // A touch keyboard can resize only the visual viewport. Keep the
      // send and cancel actions together when they fit, else favor the text.
      const form = field.form!;
      const height = window.visualViewport?.height ?? window.innerHeight;
      const header = document.querySelector("header")?.offsetHeight ?? 0;
      if (form.offsetHeight <= height - header) form.scrollIntoView({ block: "nearest" });
      else field.scrollIntoView({ block: "center" });
    }
    field.focus({ preventScroll: true });
    showDraft();
    window.visualViewport?.addEventListener("resize", showDraft);
    return () => window.visualViewport?.removeEventListener("resize", showDraft);
  }, [editing]);
  return (
    <div className={layout}>
      <Airplane seat={seat} />
      <section ref={station} aria-label="Ground radio" className="@container min-w-0 scroll-my-3 rounded-lg border border-border-strong bg-surface">
        <Receiver seat={seat} attemptNumber={attemptNumber} channel={channel} />
        <Exchange seat={seat} />
        {seat.notice && <p role="status" className="px-3 pb-3 text-sm text-accent-bright sm:px-5">{seat.notice}</p>}
        <div className="border-t border-border px-[12px] py-[8px] sm:px-5 sm:py-4">
          {done ? (
            <div className="flex flex-wrap items-center gap-2">
              {seat.phase === "matched" && <p role="status" className="mr-auto text-sm font-medium text-[#b9f4f2]">Matches this script · Still parked</p>}
              <button ref={action} className={primary} onClick={review}>Review</button>
              {retry && <button className={secondary} onClick={retry}>Try again</button>}
            </div>
          ) : editing ? (
            <form autoComplete="off" className="scroll-mb-[10px]" onSubmit={event => {
              event.preventDefault();
              if (text.trim()) send({ kind: "call", text, turn: seat.turn });
            }} onKeyDown={event => {
              if (event.key === "Escape" && !event.nativeEvent.isComposing) cancel();
            }}>
              <div className="flex flex-wrap items-center justify-between gap-x-2">
                <label htmlFor="draft" className="text-sm font-medium">Your call</label>
                <button type="button" onClick={cancel} className="min-h-[44px] min-w-[44px] cursor-pointer text-sm hover:underline">Cancel</button>
              </div>
              <textarea ref={textarea} id="draft" rows={2} autoComplete="off" autoCorrect="off" autoCapitalize="off"
                spellCheck={false} maxLength={MAX_CALL_LENGTH} value={text}
                onChange={event => setDraft({ text: event.target.value, turn: seat.turn })}
                className="block w-full rounded-md border border-border-strong bg-bg p-2 text-base text-[#edf3f8] sm:min-h-24" />
              {text.length > MAX_CALL_LENGTH - 100 && <p className="text-xs text-text-dim">{MAX_CALL_LENGTH - text.length} characters left</p>}
              <div className="mt-[8px] flex flex-wrap gap-[8px]">
                <button type="submit" disabled={!text.trim()} className={primary + " max-sm:flex-[1_1_7rem] max-sm:px-[6px] max-sm:py-[4px]"}>Send and resume</button>
                <button type="button" className={secondary + " max-sm:flex-[1_1_7rem] max-sm:px-[6px] max-sm:py-[4px]"} onClick={() => {
                  setDraft({ turn: seat.turn, text: "" });
                  resume();
                }}>Discard and resume</button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              {text && !submitting && <p className="w-full whitespace-pre-wrap text-sm text-text-dim">Unsent draft · {text}</p>}
              <button ref={action} disabled={waiting} className={primary} onClick={edit}>Your call</button>
              <p className="text-xs text-text-dim">{waiting
                ? running ? "Listening…" : "Resume to keep listening."
                : "Text only · You have the radio"}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

type Reply = ReturnType<typeof contactReadbacks>[number];
const detailNames = {
  runway: "the departure runway", taxiway: "the taxi route",
  cross: "where to cross", holdShort: "the hold short instruction",
};
const detailList = new Intl.ListFormat("en");

function describeDetails(fields: Reply["reopened"]) {
  if (fields.length === 1 && fields[0] === "cross") return "the crossing and its location";
  return detailList.format(fields.map(field => detailNames[field]));
}

function replyNote({ outcome, fields, open, reopened }: Reply) {
  if (!open) return "You stopped before the reply arrived.";
  const hold = fields.find(f => f.field === "holdShort");
  const holdOnly = hold?.status === "equivalent"
    && fields.every(f => !f.spans.length || ["station", "aircraft", "holdShort"].includes(f.field))
    ? hold.spans[0]?.value : null;
  if (outcome === "matched") return holdOnly
    ? "The script combined this hold with the other details from earlier replies."
    : "This resolved the remaining details in the script. The airplane stayed parked.";
  const remaining = describeDetails(open.filter(field => !reopened.includes(field)));
  const check = [
    reopened.length ? `Check ${describeDetails(reopened)} again.` : "",
    remaining && `The script still needs ${remaining}.`,
  ].filter(Boolean).join(" ");
  if (outcome === "clarify") return `The script couldn’t interpret this wording. ${check}`;
  if (fields.some(f => f.field === "order")) return `Review the order of the route, crossing and stop. ${check}`;
  if (holdOnly) return `The hold alone names Runway ${holdOnly} as your stop. ${check}`;
  if (reopened.some(name => fields.some(f => f.field === name && f.status === "conflicting"))) {
    return `This differs from your earlier readback. ${check}`;
  }
  if (reopened.length) return check;
  if (open.length === 1 && hold?.status === "missing" && open[0] === "holdShort") {
    return "The script heard no complete hold. A runway number alone doesn’t say where you’ll stop.";
  }
  if (fields.some(f => f.status === "conflicting")) return `Compare ${remaining} with the instruction you heard.`;
  return check;
}

function Comparison({ seat }: { seat: ContactSeat }) {
  const [open, setOpen] = useState(false);
  const first = seat.journal.find(line => {
    if (line.source !== "pilot") return false;
    const call = parseCall(line.text);
    return call.aircraft === seat.callsign && call.intent === "request";
  });
  if (!first) return null;
  const replies = contactReadbacks(seat);
  return (
    <div className="space-y-2 border-t border-border py-4">
      <p className="font-medium text-[#edf3f8]">{replies.length
        ? "Which words changed where you’d stop?" : "What did Ground know about your position?"}</p>
      <button className={secondary} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide comparison" : "Show comparison"}
      </button>
      {open && (
        <div className="space-y-3 pt-2 text-sm leading-relaxed [overflow-wrap:anywhere]">
          <p className="label">Your taxi request</p>
          <p className="whitespace-pre-wrap">{first.text}</p>
          {!!replies.length && (
            <ol aria-label="Your readbacks" className="space-y-4">
              {replies.map((reply, index) => (
                <li key={reply.turn} className="space-y-1 border-l-2 border-border-strong pl-3">
                  <p className="text-xs text-text-dim">Your reply {index + 1} · {clock(reply.tick)}</p>
                  <p className="whitespace-pre-wrap">{reply.text}</p>
                  {reply.ground && (
                    <p className="text-[#b9f4f2]">
                      <span className="block pt-1 text-xs">Ground · {clock(reply.ground.tick)}</span>
                      {reply.ground.text}
                    </p>
                  )}
                  <p className="pt-1 text-text-dim">{replyNote(reply)}</p>
                  {reply.interruptedBy && (
                    <div className="mt-3 border-t border-border pt-2">
                      <p className="text-xs text-text-dim">Intervening call · {clock(reply.interruptedBy.tick)}</p>
                      <p className="whitespace-pre-wrap">{reply.interruptedBy.text}</p>
                      <p className="text-text-dim">After this call the script needed a fresh readback.</p>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          <p className="label">One way to say it</p>
          <p>“Alder Bend Ground, Skyhawk 734KT, West ramp, request taxi.”</p>
          <p className="text-text-dim">Compare the station, aircraft, position and request with your call.</p>
          {!!replies.length && (
            <>
              <p>“Runway 27 via Alpha, cross 18 on Alpha, Bravo, hold short of Runway 27, Skyhawk 734KT.”</p>
              <p className="text-text-dim">The crossing is for 18 at Alpha. The stop is before 27. Naming a runway alone leaves the stop out.</p>
            </>
          )}
          <p>Ask an instructor what would help you notice a changed limit while looking outside.</p>
          <p className="text-xs text-text-dim">Fictional dialogue · FAA AIM, Change 3, July 9, 2026, §§ 4-2, 4-3-18 and 4-4-7. No clearance or flight credit.</p>
        </div>
      )}
    </div>
  );
}

function ReviewRecord({ seat, attemptNumber }: { seat: ContactSeat; attemptNumber: number }) {
  return (
    <div className="@container rounded-lg border border-border-strong bg-surface">
      <Receiver seat={seat} attemptNumber={attemptNumber} channel="Review" />
      <div className="px-3 sm:px-5">
        {!seat.journal.length && <p className="py-4 text-sm text-text-dim">No calls sent.</p>}
        {seat.journal.map(line => <RecordLine key={line.turn + line.source} line={line} />)}
        {seat.pending && <p className="pb-3 text-sm text-text-dim">Stopped before the reply.</p>}
        {seat.notice && <p className="pb-3 text-sm text-text-dim">{seat.notice}</p>}
        <Comparison seat={seat} />
      </div>
    </div>
  );
}

function Review(review: FlightReview<ContactSeat>) {
  const { seat, attemptNumber, previous } = review;
  return (
    <div className={layout}>
      <Airplane seat={seat} />
      <div className="min-w-0 space-y-3">
        <ReviewLink from="contact" attempt={{ seat, attemptNumber, tick: review.tick, history: review.history, truncated: review.truncated }} />
        <ReviewRecord seat={seat} attemptNumber={attemptNumber} />
        {previous.toReversed().map(item => (
          <details key={item.attemptNumber}>
            <summary className="min-h-[44px] cursor-pointer py-3 text-sm">Earlier attempt {item.attemptNumber} · {item.seat.turn} sent</summary>
            <ReviewRecord {...item} />
          </details>
        ))}
      </div>
    </div>
  );
}

const west: FlightLesson<ContactWorld, ContactCommand, ContactEvent, ContactSeat> = {
  title: "Alder Bend",
  briefing: "Ask Ground for taxi from West ramp. Listen for the reply in text and read back what you heard. Skyhawk N734KT stays parked. Start paused · About 5 minutes.",
  start: startContact,
  observe: observeContact,
  retryFromEntry: true,
  slots: { radio: Radio, review: Review },
};

const Outbound = lazy(() => import("./Outbound"));
const GroundLesson = lazy(() => import("./GroundLesson"));
const Preparation = lazy(() => import("./arrivalPrep"));
const CrossCountry = lazy(() => import("./crossCountry"));
const LandingLesson = lazy(() => import("./landingLesson"));

const options = [
  { id: "west", name: "First call", cue: "Taxi request" },
  { id: "busy", name: "Busy channel", cue: "Two radios" },
  { id: "seat", name: "Left seat", cue: "3D cockpit" },
  { id: "ramp", name: "Ramp to hold", cue: "Taxi & run-up" },
  { id: "local", name: "Local flight", cue: "Depart & return" },
  { id: "prep", name: "Arrival prep", cue: "Weather & ATIS" },
  { id: "cross", name: "Cross-country", cue: "Change of plan" },
  { id: "land", name: "Landing practice", cue: "Full stops & return" },
] as const;
type Choice = typeof options[number]["id"];

function Picker({ choice, choose, restoreRef, waiting }: {
  choice: Choice;
  choose: (id: Choice) => void;
  restoreRef: RefObject<"exit" | "lesson" | null>;
  waiting?: "Loading…" | "Unavailable";
}) {
  const group = useId();
  const selected = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    // A lazy lesson replaces the fieldset twice. Continue native arrow
    // navigation across both mounts, without focusing on initial entry.
    const radio = selected.current;
    if (!radio || restoreRef.current !== "lesson") return;
    if (!waiting) restoreRef.current = null;
    if (document.activeElement === document.body) radio.focus({ preventScroll: true });
    if (document.activeElement === radio) radio.parentElement?.scrollIntoView({ block: "nearest" });
  }, [choice, restoreRef, waiting]);

  return (
    <fieldset aria-label="Choose a lesson" className="mt-3 grid min-w-0 grid-cols-1 gap-1.5 @min-[16rem]:grid-cols-2 @min-[25rem]:grid-cols-6">
      {options.map(({ id, name, cue }) => (
        <label key={id} className={(id === "cross" || id === "land" ? "@min-[25rem]:col-span-3 " : "@min-[25rem]:col-span-2 ") + "relative flex min-h-14 min-w-0 cursor-pointer flex-col justify-center rounded-md border border-border-strong bg-surface px-2 py-1.5 text-[13px] hover:bg-surface-2 @min-[27rem]:text-sm has-checked:border-[#7fdce4] has-checked:bg-[#10323a] has-checked:text-[#acf2ff] has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent-bright"}>
          <input type="radio" name="lesson" className="sr-only" checked={choice === id}
            ref={choice === id ? selected : undefined}
            aria-labelledby={group + id} aria-describedby={group + id + "-cue"}
            onFocus={() => { if (waiting) restoreRef.current = "lesson"; }}
            onChange={() => { restoreRef.current = "lesson"; choose(id); }} />
          <span className="flex items-center gap-1 font-medium" id={group + id}>
            {name}
            {choice === id && <svg aria-hidden="true" className="ml-auto size-3.5 shrink-0" viewBox="0 0 16 16">
              <path d="M2.5 8l3.6 3.6L13.5 4" fill="none" stroke="currentColor" strokeWidth="2" />
            </svg>}
          </span>
          <span className="mt-0.5 text-xs text-text-dim" id={group + id + "-cue"}>
            {choice === id && waiting ? waiting : cue}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function Rehearsal() {
  const [choice, choose] = useState<Choice>("west");
  const restoreRef = useRef<"exit" | "lesson" | null>(null);
  const selection = { choice, choose, restoreRef };
  const chooser = <Picker {...selection} />;
  const Lesson = choice === "land" ? LandingLesson : choice === "cross" ? CrossCountry
    : choice === "local" ? Outbound : choice === "prep" ? Preparation : choice === "ramp" ? GroundLesson : null;
  if (Lesson) {
    return <LessonFocus value={restoreRef}>
      <Slot key={choice} name={options.find(o => o.id === choice)!.name}
        placeholder={(message, failed) => (
          <LessonPlaceholder chooser={<Picker {...selection} waiting={failed ? "Unavailable" : "Loading…"} />}>
            {message}
          </LessonPlaceholder>
        )}>
        <Lesson chooser={chooser} />
      </Slot>
    </LessonFocus>;
  }
  const entry = { chooser, illustration: <Skyhawk /> };
  if (choice === "seat") return <FlightRoom lesson={{ ...seatedLesson, ...entry }} />;
  return choice === "busy" ? <FlightRoom lesson={{ ...busyLesson, ...entry }} />
    : <FlightRoom lesson={{ ...west, ...entry }} />;
}
