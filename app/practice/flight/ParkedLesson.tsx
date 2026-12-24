import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { fields } from "@/lib/practice/atis";
import { mhz, parseChannel, type Com as RadioId } from "@/lib/practice/avionics";
import { replayCaption, type Caption } from "@/lib/practice/flight/airtime";
import { routeCom } from "@/lib/practice/flight/com";
import { services } from "@/lib/practice/flight/fixtures/localLesson";
import { copyFields } from "@/lib/practice/flight/ground";
import {
  briefLimit, noteVersions, observeParked, startParked, type ParkedCommand, type ParkedSeat,
} from "@/lib/practice/flight/parkedLesson";
import { createRetries, westDecision } from "@/lib/practice/flight/retry";
import { Com } from "./Com";
import { ReviewLink } from "./review/ReviewLink";
import { clock, type FlightControls, type FlightReview } from "./FlightRoom";
import { AtisCopy, CallEditor, keepFieldVisible } from "./Ground";

type Controls = FlightControls<ParkedSeat, ParkedCommand>;
const key = "min-h-[44px] cursor-pointer rounded-md px-3 py-2 text-sm font-medium disabled:cursor-default disabled:opacity-60";
const secondary = key + " border border-border-strong hover:bg-surface-2";
const primary = key + " bg-accent-bright font-semibold text-bg hover:bg-[#ffcd68]";
const input = "my-2 min-h-[44px] w-full min-w-0 rounded-md border border-border-strong bg-bg p-[8px] text-base text-[#edf3f8]";
const small = "font-mono text-xs text-text-dim";

type Channel = "ground" | "atis";
const channelName = (service: Channel) => service === "ground" ? "Ground" : "ATIS";

function receipt(service: Channel, live: Caption) {
  return <div key={service === "atis" ? live.text : live.tick}>
    {live.notice && <p className="my-1 text-sm text-accent-bright">{live.notice}</p>}
    {live.text && <p className="text-[#edf3f8]">{live.text}</p>}
  </div>;
}

// On a taxi leg the radio panel can be hidden while the receiver is on.
// Keep exactly one live owner across station changes. Repeated ATIS text
// stays put, but a new Ground transmission can repeat the same words.
export function TaxiCaptions({ seat }: { seat: ParkedSeat }) {
  return <div className="sr-only">
    {(["ground", "atis"] as const).map(service => {
      const live = seat.captions.findLast(c => c.channelKHz === services[service].channelKHz);
      return <div key={service} role="log" aria-label={channelName(service) + " caption"} aria-atomic="true">
        {live && receipt(service, live)}
      </div>;
    })}
  </div>;
}

function Received({ seat, service, listening, taxi }: { seat: ParkedSeat; service: Channel; listening?: boolean; taxi: boolean }) {
  const { channelKHz } = services[service];
  const name = channelName(service);
  const [replay, setReplay] = useState<Caption | null>(null);
  const selected = replay && replayCaption(seat.playback, replay);
  const live = seat.captions.findLast(c => c.channelKHz === channelKHz);
  const earlier = selected && seat.playback.history.findLast(c => c.channelKHz === channelKHz && c.tick < selected.tick);
  const monitoring = routeCom(seat.com).receive.some(path => path.channelKHz === channelKHz);
  const busy = seat.busy.includes(channelKHz);
  return (
    <div className="px-[12px] pt-[12px]">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h2 className="font-medium text-[#edf3f8]">{name}</h2>
        <span className="font-mono text-sm text-[#b9f4f2]">{mhz(channelKHz)}</span>
        <span className={"ml-auto text-xs " + (busy ? "text-accent-bright" : "text-text-dim")}>
          {!seat.com.powered ? "Radio off" : busy ? "Busy" : monitoring ? "Listening" : "Not monitored"}
        </span>
      </div>
      <div className="mt-2" role={taxi ? undefined : "log"} aria-label={taxi ? undefined : name + " caption"}>
        {live ? receipt(service, live) : (
          <p className="mb-3 text-sm text-text-dim">
            {listening && service === "ground" ? "Cold study · Listen or take notes. Switch to the running trainer in Checks to copy ATIS or transmit."
              : !seat.com.powered ? (service === "ground" ? "Ground cannot hear a call without radio power." : "Check the battery and avionics switches.")
              : service === "ground" ? "Call for taxi with your position and the information code."
              : monitoring ? "Wait for a complete report. ATIS repeats every 12 seconds."
              : "Monitor 124.600 MHz to hear the airport report. Keep Ground on your transmitter."}
          </p>
        )}
      </div>
      {live && (
        <div className="flex flex-wrap items-center justify-between">
          <span className={small}>Last heard {clock(live.tick)}</span>
          <button className={key + " text-[#b9f4f2]"} disabled={!replayCaption(seat.playback, live)}
            onClick={() => setReplay(live)}>Replay {name}</button>
        </div>
      )}
      {selected && (
        <aside aria-label={name + " replay"} className="mb-3 rounded-md border-l-2 border-accent-bright bg-bg p-2 text-sm">
          <div className={small}>Replay · {clock(selected.tick)} · Earlier words only</div>
          <p className="my-1" role="status">{selected.text || selected.notice}</p>
          <div className="flex flex-wrap justify-between gap-1">
            <button className={secondary} disabled={!earlier} onClick={() => setReplay(earlier ?? null)}>Earlier</button>
            <button className={secondary} onClick={() => setReplay(null)}>Close replay</button>
          </div>
        </aside>
      )}
    </div>
  );
}

type Editor = "copy" | "call" | "brief" | "note" | RadioId;

export function Draft({ children, cancel, discard, commit, label, valid }: {
  children: ReactNode; cancel: () => void; discard: () => void; commit: () => void; label: string; valid: boolean;
}) {
  const form = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    const current = form.current!;
    const field = current.querySelector<HTMLInputElement | HTMLTextAreaElement>("input,textarea")!;
    field.focus();
    if (field instanceof HTMLInputElement) field.select();
    else field.setSelectionRange(field.value.length, field.value.length);
    return keepFieldVisible(current);
  }, []);
  return (
    <form ref={form} className="rounded-md bg-surface p-3" autoComplete="off"
      onSubmit={event => { event.preventDefault(); if (valid) commit(); }}
      onKeyDown={event => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          cancel();
        }
      }}>
      {children}
      <div className="flex flex-wrap items-center gap-2">
        <button className={primary} disabled={!valid}>{label}</button>
        <button type="button" className={secondary} onClick={discard}>Discard and resume</button>
        <button type="button" className={key} onClick={cancel}>Cancel</button>
      </div>
    </form>
  );
}

export function ParkedRadio(controls: Controls & { stand?: { brake: boolean }; taxi?: { location: string; brake: boolean; cold: boolean } }) {
  const { seat, editing, edit, submitting, resume, send, review, cancel } = controls;
  const { ground, com, canBrief } = seat;
  const [editor, setEditor] = useState<Editor>("call");
  const [expanded, expand] = useState(false);
  const [brief, write] = useState("");
  const [standby, tune] = useState<{ radio: typeof com.radio[1]; text: string } | null>(null);
  // A powered-down stack forgets unfinished tuning. Calls and written
  // notes stay with the pilot even when both receivers are dark.
  if (!com.powered && standby) tune(null);
  const [scratch, jot] = useState<{ after: number; text: string } | null>(null);
  const lastNote = seat.notes.at(-1);
  const notation = scratch?.after === seat.notes.length ? scratch.text : lastNote?.text ?? "";
  const unsavedNote = notation !== (lastNote?.text ?? "");
  const noteButton = useRef<HTMLButtonElement>(null);
  const tuningId = editing && typeof editor === "number" ? editor : null;
  const tuning = tuningId && standby?.radio === com.radio[tuningId] ? standby.text : "";
  const radios = useRef<HTMLButtonElement>(null);
  const radioPanel = useRef<HTMLDivElement>(null);
  const briefButton = useRef<HTMLButtonElement>(null);
  // Editors temporarily replace their triggers. Restore the newly mounted
  // button, never the detached node that opened the draft.
  const restore = useRef(false);
  const tx = routeCom(com).transmit;
  const transmitter = tx ? "COM " + tx.com + " · TX " + mhz(tx.channelKHz) : "No transmitter · Check radio power";
  const contacted = ground.journal.some(line => line.source === "pilot");
  const listening = controls.taxi?.cold;
  const noCopy = !ground.reportId && !ground.copies.length;
  const needRadio = com.powered && noCopy && !routeCom(com).receive.some(path => path.channelKHz === services.atis.channelKHz);
  const after = seat.brief || ground.ended;
  useLayoutEffect(() => {
    if (!expanded) return;
    // Large text can put the entire panel below the fold. Keep the
    // disclosure button in view with the first part of the panel.
    radioPanel.current?.scrollIntoView({ block: "nearest" });
    radios.current?.scrollIntoView({ block: "nearest" });
  }, [expanded]);
  useLayoutEffect(() => {
    if (after) review();
    else if (editing) restore.current = editor !== "call" && editor !== "copy";
    else if (!submitting && restore.current) {
      const trigger = editor === "note" ? noteButton : editor === "brief" ? briefButton : radios;
      trigger.current?.focus();
      restore.current = false;
    }
  }, [after, review, editing, submitting, editor]);
  function open(name: Editor) {
    setEditor(name);
    edit();
  }
  function props(name: "call" | "copy") {
    return {
      seat: ground, editing: editing && editor === name, edit: () => open(name),
      send, cancel, resume, submitting, disabled: editing && editor !== name,
    };
  }
  const valid = parseChannel(tuning) !== null;
  return (
    <div className="@container min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div>
          <p className="font-medium text-[#edf3f8]">Skyhawk N734KT · {controls.taxi?.location ?? "West ramp"}</p>
          <p className="text-sm text-text-dim">{controls.taxi
            ? "Parking brake " + (controls.taxi.brake ? "set" : "released")
            : controls.stand ? "Fixed stand · Brake " + (controls.stand.brake ? "set" : "released")
            : "Parking brake set · Text only"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className={"font-mono text-sm text-[#b9f4f2]" + ((controls.stand || controls.taxi) && !expanded ? " hidden @min-[43rem]:inline" : "")}>{transmitter}</span>
          <button ref={radios} className={(needRadio && !expanded ? primary : secondary) + " scroll-my-[6px]"}
            disabled={editing} aria-expanded={expanded} aria-controls="parked-radios"
            onClick={() => expand(!expanded)}>{expanded ? "Hide radios" : "Tune radios"}</button>
        </div>
      </div>
      <div ref={radioPanel} id="parked-radios" hidden={!expanded}>
        {tuningId ? (
          <Draft valid={valid} label="Set and resume" cancel={cancel} discard={() => { tune(null); resume(); }}
            commit={() => send({ kind: "com", action: { kind: "standby", com: tuningId, value: tuning } })}>
            <label className="block text-sm">
              COM {tuningId} standby MHz
              <input className={input} inputMode="decimal" autoComplete="off" aria-invalid={!valid}
                value={tuning} onChange={event => tune({ radio: com.radio[tuningId], text: event.target.value })} />
            </label>
            {!valid && <p className="mb-2 text-sm text-accent-bright">Use 118.000–136.975 MHz in 25 kHz steps.</p>}
          </Draft>
        ) : (
          <fieldset className="min-w-0" disabled={editing}>
            <div className="mb-2 text-xs text-text-dim">
              <h2 className="inline font-medium text-text">Frequencies in MHz</h2> · Changing a setting resumes the clock.
            </div>
            <Com state={com} dispatch={action => {
              const command = { kind: "com", action } as const;
              if (controls.input) controls.input.enqueue(command);
              else send(command);
            }}
              editStandby={id => {
                const radio = com.radio[id];
                if (standby?.radio !== radio) tune({ radio, text: radio.standby });
                open(id);
              }} />
          </fieldset>
        )}
      </div>
      <div className="grid gap-3 @min-[43rem]:grid-cols-[minmax(17rem,1fr)_minmax(0,1.35fr)] @min-[43rem]:items-start">
        <section className={"min-w-0 overflow-clip rounded-lg border border-border-strong bg-surface" +
          (controls.taxi && contacted ? " order-last" : "")} aria-label="Airport information">
          <Received seat={seat} taxi={!!controls.taxi} service="atis" />
          {!listening && <div className="border-t border-border">
            <AtisCopy {...props("copy")} secondaryAction={noCopy || contacted} />
          </div>}
        </section>
        <section className="min-w-0 overflow-clip rounded-lg border border-border-strong bg-surface" aria-label="Ground exchange">
          <Received seat={seat} taxi={!!controls.taxi} service="ground" listening={listening} />
          {ground.busy && (
            <p role="status" className="px-3 pb-3 text-sm text-accent-bright">
              {seat.interrupted ? "Transmission interrupted. Wait before calling again." : "Transmitting…"}
            </p>
          )}
          {!listening && <CallEditor {...props("call")} transmitter={transmitter} secondaryAction={canBrief || needRadio} tick={controls.tick} />}
          {!controls.taxi && !editing && !canBrief && contacted && (
            <p className="px-3 pb-3 text-xs text-text-dim">Stay parked. If unsure, ask Ground to repeat the instruction.</p>
          )}
          {editing && editor === "note" ? (
            <Draft valid={!!notation.trim()} label="Save and resume" cancel={cancel}
              discard={() => { jot(null); resume(); }}
              commit={() => send({ kind: "note", after: seat.notes.length, text: notation })}>
              <label className="grid min-w-0 text-sm leading-tight">
                Taxi notes · Private
                <textarea className={input} value={notation} rows={2} maxLength={briefLimit} autoComplete="off"
                  spellCheck={false} autoCorrect="off" onChange={event => jot({ after: seat.notes.length, text: event.target.value })} />
              </label>
            </Draft>
          ) : !(editing && editor === "brief") && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 border-t border-border px-3 py-2">
              {lastNote ? (
                <p className="min-w-0 whitespace-pre-wrap font-mono text-sm wrap-anywhere">{lastNote.text}</p>
              ) : <span className="text-sm text-text-dim">Taxi notes · Private</span>}
              {unsavedNote && !submitting && <span role="status" className="text-sm text-accent-bright">Changes unsaved</span>}
              {seat.notes.length >= noteVersions ? <p className="text-sm">Notebook full</p>
                : <button ref={noteButton} className={key + " text-[#b9f4f2]"} disabled={editing || submitting}
                  onClick={() => open("note")}>
                  {unsavedNote ? "Continue taxi notes" : lastNote ? "Edit taxi notes" : "Add taxi notes"}
                </button>}
            </div>
          )}
          {canBrief && (editing && editor === "brief" ? (
            <Draft valid={!!brief.trim()} label="Save and review" cancel={cancel} discard={() => { write(""); resume(); }}
              commit={() => send({ kind: "brief", text: brief, turn: ground.turn })}>
              {lastNote && <p tabIndex={0} className="max-h-[3rem] overflow-y-auto whitespace-pre-wrap font-mono text-sm text-[#b9f4f2] wrap-anywhere">{lastNote.text}</p>}
              <label className="grid min-w-0 text-sm leading-tight">
                Where will you stop, and what changed?
                <textarea className={input} value={brief} rows={2} maxLength={briefLimit} autoComplete="off"
                  spellCheck={false} autoCorrect="off" onChange={event => write(event.target.value)} />
              </label>
            </Draft>
          ) : (
            <div className="border-t border-border p-3">
              {brief && !submitting && <p role="status" className="mb-2 text-sm text-accent-bright">Stop brief unsaved</p>}
              <button ref={briefButton} className={primary} disabled={editing || submitting}
                onClick={() => open("brief")}>{brief ? "Continue stop brief" : "Brief the stop"}</button>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}

const labels = { ...fields, code: "Information", runway: "Runway", notice: "Notice" };

// Compare a copy only to the complete broadcast associated with its draft.
// A later loop, even one with the same code, cannot fill in a missing report.
function CopySource({ ground, id }: { ground: ParkedSeat["ground"]; id: number | null }) {
  if (id === null) return null;
  const report = ground.journal.find(line => line.id === id && line.source === "atis" && !line.partial);
  if (!report) return null;
  return (
    <div role="note" aria-label="ATIS comparison" className="mt-3 space-y-1 border-t border-border-strong pt-3 text-sm">
      <p className={small}>Received at {clock(report.tick)}</p>
      <p>{report.text}</p>
      <p className="text-text-dim">Which entries would you confirm before using this copy?</p>
    </div>
  );
}

function Attempt({ seat, attemptNumber, from }: Pick<FlightReview<ParkedSeat>, "seat" | "attemptNumber" | "from">) {
  const { brief } = seat;
  const [compare, show] = useState(false);
  return (
    <article className="@container min-w-0 space-y-3">
      <p className={small}>Try {attemptNumber} · N734KT · Parked throughout</p>
      {from && <p className="text-sm text-text-dim">Decision retry · Through {clock(from.tick)} from attempt {from.attemptNumber}</p>}
      <div className="border-l-2 border-accent-bright pl-3">
        <h2 className="text-sm font-medium text-text-dim">Your stop brief</h2>
        {brief ? (
          <>
            <p className="my-2 whitespace-pre-wrap text-[#edf3f8] wrap-anywhere">{brief.text}</p>
            <button className={secondary} aria-expanded={compare} onClick={() => show(!compare)}>
              {compare ? "Hide comparison" : "Show comparison"}
            </button>
            {compare && (
              <div className="mt-3 space-y-2 text-sm">
                <p>Ground replaced the entire route. The new limit is on Alpha, short of Runway 18. The previous crossing and onward taxi no longer apply.</p>
                <p>What would you need to hear before crossing? Discuss the change and your readback with an instructor.</p>
                <p className="text-xs text-text-dim">Alder Bend script · FAA AIM, Change 3, July 9, 2026, §§ 4-2 and 4-3-18. Instructor review pending. No flight credit.</p>
              </div>
            )}
          </>
        ) : <p className="mt-1 text-sm">No stop brief submitted. What would you confirm before moving?</p>}
      </div>
      <RadioRecord seat={seat} compare={compare} />
    </article>
  );
}

export function RadioRecord({ seat, compare }: { seat: ParkedSeat; compare: boolean }) {
  const { ground, captions } = seat;
  const sent = ground.journal.filter(line => line.source === "pilot");
  const turns = [
    ...sent.map(line => ({ ...line, speaker: "You", notice: null })),
    ...captions.filter(c => c.channelKHz === services.ground.channelKHz).map(c => ({ ...c, speaker: "Radio" })),
  ].sort((a, b) => a.tick - b.tick);
  const weather = captions.filter(c => c.channelKHz === services.atis.channelKHz);
  return (
    <>
      {ground.ended && <p role="status">The record filled. This attempt has ended.</p>}
      <div className="grid gap-4 @min-[43rem]:grid-cols-[minmax(0,1.4fr)_minmax(17rem,1fr)]">
        <section className="min-w-0">
          <h2 className="font-medium">Submitted and received</h2>
          {!turns.length && <p className="mt-2 text-sm text-text-dim">No pilot or Ground calls recorded.</p>}
          {turns.map((turn, i) => (
            <div key={i} className="border-b border-border py-3">
              <div className={small}>{clock(turn.tick)} · {turn.speaker} · {mhz(turn.channelKHz)} MHz</div>
              {turn.notice && <p className="mt-1 text-sm text-accent-bright">{turn.notice}</p>}
              <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{turn.text}</p>
            </div>
          ))}
          {ground.busy && <p className="mt-2 text-sm">Stopped during your transmission.</p>}
          {ground.notice && <p className="mt-2 text-sm text-text-dim">{ground.notice}</p>}
        </section>
        <section className="min-w-0">
          <h2 className="font-medium">Your taxi notes</h2>
          {seat.notes.length ? seat.notes.map(note => (
            <div key={note.tick} className="my-3 border-l border-border-strong pl-3">
              <p className={small}>{clock(note.tick)}</p>
              <p className="whitespace-pre-wrap font-mono text-sm wrap-anywhere">{note.text}</p>
            </div>
          )) : <p className="mt-2 text-sm text-text-dim">No taxi notes saved.</p>}
          <h2 className="mt-4 font-medium">Your ATIS notes</h2>
          {!ground.copies.length && <p className="my-2 text-sm text-text-dim">No ATIS notes saved.</p>}
          {ground.copies.map(({ tick, notes, reportId }, i) => (
            <div key={i} className="my-3 rounded-md bg-surface p-3">
              <p className={small}>Copy {i + 1} · {clock(tick)}{reportId === null && " · No complete report linked"}</p>
              <dl className="mt-2 grid grid-cols-2 gap-2">
                {copyFields.map(key => (
                  <div key={key} className="min-w-0">
                    <dt className="text-xs text-text-dim">{labels[key]}</dt>
                    <dd className="whitespace-pre-wrap font-mono text-sm wrap-anywhere">{notes[key] || "—"}</dd>
                  </div>
                ))}
              </dl>
              {compare && <CopySource ground={ground} id={reportId} />}
            </div>
          ))}
          <details>
            <summary className="min-h-[44px] cursor-pointer py-3 text-sm text-[#b9f4f2]">ATIS receptions · {weather.length}</summary>
            {weather.map(report => (
              <div key={report.tick} className="border-t border-border py-3 text-sm">
                <div className={small}>{clock(report.tick)} · {mhz(report.channelKHz)} MHz</div>
                {report.notice && <p className="text-accent-bright">{report.notice}</p>}
                {report.text}
              </div>
            ))}
          </details>
        </section>
      </div>
    </>
  );
}

function Review(review: FlightReview<ParkedSeat>) {
  const { seat, previous, attemptNumber, decisions } = review;
  const attempt = { seat, attemptNumber, tick: review.tick, history: review.history, truncated: review.truncated };
  return (
    <div className="space-y-4">
      {decisions?.length
        ? <ReviewLink from="retries" attempt={attempt} previous={decisions} />
        : <ReviewLink from="ground" attempt={attempt} />}
      <Attempt seat={seat} attemptNumber={attemptNumber} from={review.from} />
      {previous.toReversed().map(earlier => (
        <details key={earlier.attemptNumber}>
          <summary className="min-h-[44px] cursor-pointer py-3 text-sm">Earlier attempt {earlier.attemptNumber}</summary>
          <Attempt {...earlier} />
        </details>
      ))}
    </div>
  );
}

export const busyLesson = {
  title: "Alder Bend",
  briefing: "Copy ATIS and call Ground for taxi. Listen for your callsign and brief the stop. Stay parked · About 8 minutes.",
  start: startParked,
  observe: observeParked,
  retryFromEntry: true,
  decision: (session: ReturnType<typeof startParked>) => createRetries(session, observeParked, westDecision),
  slots: { radio: ParkedRadio, review: Review },
};
