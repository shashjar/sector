import { useState, type ReactNode } from "react";
import { mhz } from "@/lib/practice/avionics";
import { routeCom } from "@/lib/practice/flight/com";
import { services } from "@/lib/practice/flight/fixtures/localLesson";
import type { Address, OutboundSeat } from "@/lib/practice/flight/outboundPhase";
import { key } from "../../avionics/styles";
import { Com } from "../Com";
import { clock } from "../FlightRoom";
import type { Layout } from "./SharedDeck";
import { AtisCopy, CallEditor } from "../Ground";
import type { StackConnection } from "../stack/useStack";
import type { Station } from "./FlightDeck";

type Caption = OutboundSeat["captions"][number];
const tower = services.tower.channelKHz;
const groundKHz = services.ground.channelKHz;
export const facility = (frequency: number) => frequency === groundKHz ? "Ground" : "Tower";
const labels = { own: "Us", other: "Other", unsure: "Unsure" } as const;
const addresses = Object.keys(labels) as Address[];

// A station can be the same on both legs. Its earlier words never
// become the prompt for this arrival or replace the current ATIS copy.
function since(controls: Station) {
  return controls.stage === "home" ? controls.seat.home.beganAt
    : controls.stage === "inbound" ? controls.seat.arrival.beganAt : controls.seat.beganAt;
}
function onChannel(controls: Station, line: Caption) {
  return line.channelKHz === tower || (controls.stage === "home" && line.channelKHz === groundKHz);
}

export function lastCall(controls: Station) {
  const first = since(controls);
  return controls.seat.captions.findLast(c => onChannel(controls, c) && c.tick >= first);
}

export function channelState({ seat, stage }: Station) {
  return workingRadio(seat, tower, stage === "home" ? groundKHz : null, facility);
}

// Only the pilot's selections and the receiver reach the panel.
export function workingRadio(seat: OutboundSeat, primary: number, ground: number | null, name: (khz: number) => string) {
  const { transmit, receive } = routeCom(seat.com);
  const channel = ground !== null && transmit?.channelKHz === ground ? ground : primary;
  const monitoring = receive.some(row => row.channelKHz === channel);
  const label = !seat.com.powered ? "Radio off" : !monitoring ? name(channel) + " not monitored"
    : seat.busy.includes(channel) ? "Busy" : "Listening";
  const station = monitoring ? name(channel) + " " + mhz(channel) : label;
  return { transmit, monitoring, label, station, channel, name };
}

function Receipt({ controls, line, name, classify, multi }: {
  controls: Layout["controls"]; line: Caption; name: string; classify: boolean; multi: boolean;
}) {
  const { input, seat: { notebook } } = controls;
  const answer = classify && notebook.addresses.find(a => a.tick === line.tick)?.answer;
  return <div className="space-y-1 border-t border-border py-2.5 text-sm">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <span className="font-mono text-xs text-[#acf2ff]">Heard {clock(line.tick)}{multi && " · " + name}</span>
      {answer && <span className="text-xs text-text-dim">You marked “{labels[answer]}”</span>}
    </div>
    {line.notice && <p className="text-accent-bright">{line.notice}</p>}
    {line.text && <p>{line.text}</p>}
    {classify && !answer && line.text && <fieldset>
      <legend className="mb-1 text-xs text-text-dim">About us or another airplane?</legend>
      <div className="flex flex-wrap gap-1">
        {addresses.map(value => <button key={value} className={key + " flex-1"} disabled={!input}
          onClick={() => input?.enqueue({ kind: "address", tick: line.tick, answer: value })}>
          {labels[value]}
        </button>)}
      </div>
    </fieldset>}
  </div>;
}

export function Radio({ controls, stack }: { controls: Station; stack: StackConnection }) {
  const { seat } = controls;
  const { captions } = seat;
  const inbound = controls.stage === "inbound";
  const home = controls.stage === "home";
  const circuit = inbound && controls.circuit;
  const departure = !home && !inbound && controls.departure;
  const finished = !!seat.limitation || (inbound && controls.seat.arrival.landed)
    || (home && !!controls.seat.home.end);
  const first = since(controls);
  const calls = captions.filter(c => onChannel(controls, c) && c.tick >= first).reverse();
  const attempted = (departure || circuit) && seat.ground.journal.some(row => row.source === "pilot" && row.tick >= first);
  const outbound = inbound ? captions.filter(c =>
    c.channelKHz === tower && c.tick >= seat.beganAt && c.tick < first) : [];
  const empty = home ? "No calls received since landing. Stay with Tower until handed off. Check Chart and Card at the stop."
    : circuit ? "No Tower words received this circuit. Keep flying, check the radio and ask again if uncertain."
    : departure ? "Check the channel. Call Tower with your identification, hold position and request for "
      + (departure === "home" ? "a west departure." : "left closed traffic.")
    : "No Tower calls received yet. Check the frequency, identify yourself, " + (inbound
      ? "give your position and intentions." : "give your hold position and request a west departure.");
  return <ChannelPanel controls={controls} stack={stack} tuning={channelState(controls)}
    title={home ? "Taxi radio" : "Tower radio"} first={first} finished={finished}
    atisKHz={services.atis.channelKHz} multi={home} classify={!home && !departure && !circuit} calls={calls} empty={empty}>
    {departure && controls.stage === "hold" && !finished && attempted &&
      <details>
        <summary className="min-h-11 cursor-pointer content-center text-sm text-[#acf2ff]">Example request from Bravo</summary>
        <p className="pb-2 text-sm">Alder Bend Tower, Skyhawk 734KT, holding short of Runway 27 at Bravo,
          ready for departure, request {departure === "home" ? "west departure." : "left closed traffic."}</p>
        <p className="text-sm text-text-dim">This is a request only. Wait for Tower. If you missed words, try “Say again, N734KT.”</p>
      </details>}
    {circuit && !finished && attempted && <details>
      <summary className="min-h-11 cursor-pointer content-center text-sm text-[#acf2ff]">Reporting on downwind</summary>
      <p className="pb-2 text-sm">[Reporting point] [side] downwind Runway [number], full stop, N734KT.</p>
      <p className="text-sm text-text-dim">Report only where you are. A repair needs the whole report while still at the point. A report gives no landing clearance.</p>
    </details>}
    {outbound.length > 0 && <details>
      <summary className="min-h-11 cursor-pointer py-2 text-sm text-text-dim">
        {circuit ? "Before this circuit" : "Before the return"} ({outbound.length})
      </summary>
      {outbound.map(line => <p key={line.tick} className="mb-2 text-sm">
        <span className="font-mono text-xs text-[#acf2ff]">{clock(line.tick)} </span>
        {[line.notice, line.text].filter(Boolean).join(" · ")}
      </p>)}
    </details>}
  </ChannelPanel>;
}

type Panel = {
  controls: Layout["controls"]; stack: StackConnection; tuning: ReturnType<typeof workingRadio>;
  title: string; first: number; finished: boolean; atisKHz: number; atisField?: string;
  multi: boolean; classify?: boolean; calls: Caption[]; empty: string; children?: ReactNode;
};

export function ChannelPanel({ controls, stack, tuning, title, first, finished, atisKHz, atisField, multi,
  classify = false, calls, empty, children }: Panel) {
  const { editing, edit, submitting, tick, input, seat } = controls;
  const { ground, captions, interrupted } = seat;
  const { transmit, monitoring, label, channel, name } = tuning;
  const transmitter = transmit ? "COM " + transmit.com + " · TX " + mhz(transmit.channelKHz) : "No power";
  const [editor, select] = useState<"call" | "copy">("call");
  const latest = calls[0];
  const received = latest && {
    label: "Last heard on " + name(latest.channelKHz) + " · " + clock(latest.tick),
    text: [latest.notice, latest.text].filter(Boolean).join(" · "),
  };
  const atis = captions.findLast(c => c.channelKHz === atisKHz);
  const pilot = ground.journal.filter(e => e.source === "pilot" && e.tick >= first);
  function props(name: typeof editor) {
    return {
      seat: ground, editing: editing && editor === name, edit: () => { select(name); edit(); },
      submitting, send: controls.send, cancel: controls.cancel, resume: controls.resume,
      disabled: editing && editor !== name, finished,
    };
  }
  function receipt(line: Caption) {
    return <Receipt key={line.tick + "/" + line.channelKHz} controls={controls} line={line}
      name={name(line.channelKHz)} classify={classify} multi={multi} />;
  }
  return <section className="@container space-y-3" aria-label={title}>
    <div className="flex flex-wrap items-center justify-between gap-1.5">
      <h2 className="text-sm font-semibold">{name(channel)} · {mhz(channel)}</h2>
      <span className={"text-sm " + (monitoring ? "text-[#acf2ff]" : "text-accent-bright")}>
        {finished ? "End of attempt" : label}
      </span>
    </div>
    {!editing && !input && !finished && <p className="text-sm text-text-dim">Resume to tune{classify && ", mark a call"} or move the controls.</p>}
    {!editing && <details className="group rounded-lg border border-border">
      <summary className="min-h-11 cursor-pointer px-2 py-3 text-sm">
        Audio &amp; COM <span className="ml-1 font-mono text-xs text-[#acf2ff]">{transmitter}</span>
      </summary>
      <fieldset disabled={!input} className="min-w-0">
        <Com state={seat.com} editStandby={id => stack.edit?.(id === 1 ? "com1" : "com2")}
          dispatch={action => input?.enqueue({ kind: "com", action })} />
      </fieldset>
    </details>}
    <div className="overflow-clip rounded-lg border border-border bg-surface">
      {!editing && <p className="px-3 py-2 text-sm font-medium">Skyhawk N734KT</p>}
      {!finished && ground.busy && <p role="status" className="px-3 pb-2 text-sm text-accent-bright">
        {interrupted ? "Transmission interrupted. Wait before calling again." : "Transmitting…"}
      </p>}
      <CallEditor {...props("call")} transmitter={transmitter} tick={tick} received={received} />
    </div>
    {!editing && <>
      {calls.length > 0 ? <>
        {/* Never retarget a held key or touch when the latest call changes. */}
        {receipt(calls[0])}
        {calls.length > 1 && <details>
          <summary className="min-h-11 cursor-pointer py-2 text-sm text-text-dim">{multi ? "Earlier receipts" : "Earlier on " + name(channel)} ({calls.length - 1})</summary>
          {calls.slice(1).map(receipt)}
        </details>}
      </> : !finished && <p className="text-sm leading-5 text-text-dim">{empty}</p>}
      {children}
      {pilot.length > 0 && <details>
        <summary className="min-h-11 cursor-pointer py-2 text-sm text-text-dim">Pilot calls ({pilot.length})</summary>
        {pilot.slice().reverse().map(e => <p key={e.id} className="mb-2 text-sm whitespace-pre-wrap wrap-anywhere">
          <span className="font-mono text-xs text-text-dim">{clock(e.tick)}
            {e.tick <= (controls.suppliedThrough ?? -1) && " · Supplied"} </span>{e.text}
        </p>)}
      </details>}
    </>}
    <div className="overflow-clip rounded-lg border border-border bg-surface">
      {atisField && <p className="px-3 pt-2 text-sm font-medium text-[#acf2ff]">{atisField} · ATIS {mhz(atisKHz)}</p>}
      {atis && <details className="border-b border-border px-3 text-sm">
        <summary className="min-h-11 cursor-pointer py-3 font-mono text-xs text-[#acf2ff]">
          Last ATIS · {mhz(atis.channelKHz)} · {clock(atis.tick)}{atis.notice ? " · Incomplete" : ""}
        </summary>
        <p className="pb-3">{[atis.notice, atis.text].filter(Boolean).join(" ")}</p>
      </details>}
      <AtisCopy {...props("copy")} secondaryAction />
    </div>
  </section>;
}
