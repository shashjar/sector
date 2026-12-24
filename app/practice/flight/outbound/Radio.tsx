import { useState } from "react";
import { mhz } from "@/lib/practice/avionics";
import { routeCom } from "@/lib/practice/flight/com";
import { services } from "@/lib/practice/flight/fixtures/localLesson";
import type { Address, OutboundSeat } from "@/lib/practice/flight/outboundPhase";
import { key } from "../../avionics/styles";
import { Com } from "../Com";
import { clock } from "../FlightRoom";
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
  const { transmit, receive } = routeCom(seat.com);
  // Show the working frequency, never a hidden controller handoff.
  const channel = stage === "home" && transmit?.channelKHz === groundKHz ? groundKHz : tower;
  const monitoring = receive.some(row => row.channelKHz === channel);
  const label = !seat.com.powered ? "Radio off" : !monitoring ? facility(channel) + " not monitored"
    : seat.busy.includes(channel) ? "Busy" : "Listening";
  const station = monitoring ? facility(channel) + " " + mhz(channel) : label;
  return { transmit, monitoring, label, station, channel };
}

function Receipt({ controls, line }: { controls: Station; line: Caption }) {
  const { input, seat: { notebook } } = controls;
  const answer = notebook.addresses.find(a => a.tick === line.tick)?.answer;
  return <div className="space-y-1 border-t border-border py-2.5 text-sm">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <span className="font-mono text-xs text-[#acf2ff]">Heard {clock(line.tick)}{controls.stage === "home" && " · " + facility(line.channelKHz)}</span>
      {answer && <span className="text-xs text-text-dim">You marked “{labels[answer]}”</span>}
    </div>
    {line.notice && <p className="text-accent-bright">{line.notice}</p>}
    {line.text && <p>{line.text}</p>}
    {controls.stage !== "home" && !answer && line.text && <fieldset>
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
  const { editing, edit, submitting, tick, input, seat } = controls;
  const { ground, captions, interrupted } = seat;
  const inbound = controls.stage === "inbound";
  const home = controls.stage === "home";
  const finished = !!seat.limitation || (inbound && controls.seat.arrival.landed)
    || (home && !!controls.seat.home.end);
  const [editor, select] = useState<"call" | "copy">("call");
  const { transmit, monitoring, label, channel } = channelState(controls);
  const transmitter = transmit ? "COM " + transmit.com + " · TX " + mhz(transmit.channelKHz) : "No power";
  const first = since(controls);
  const calls = captions.filter(c => onChannel(controls, c) && c.tick >= first).reverse();
  const outbound = inbound ? captions.filter(c =>
    c.channelKHz === tower && c.tick >= seat.beganAt && c.tick < first) : [];
  const latest = calls[0];
  const received = latest && {
    label: "Last heard on " + facility(latest.channelKHz) + " · " + clock(latest.tick),
    text: [latest.notice, latest.text].filter(Boolean).join(" · "),
  };
  const atis = captions.findLast(c => c.channelKHz === services.atis.channelKHz);
  const pilot = ground.journal.filter(e => e.source === "pilot" && e.tick >= first);
  function props(name: typeof editor) {
    return {
      seat: ground, editing: editing && editor === name, edit: () => { select(name); edit(); },
      submitting, send: controls.send, cancel: controls.cancel, resume: controls.resume,
      disabled: editing && editor !== name, finished,
    };
  }
  return <section className="@container space-y-3" aria-label={home ? "Taxi radio" : "Tower radio"}>
    <div className="flex flex-wrap items-center justify-between gap-1.5">
      <h2 className="text-sm font-semibold">{facility(channel)} · {mhz(channel)}</h2>
      <span className={"text-sm " + (monitoring ? "text-[#acf2ff]" : "text-accent-bright")}>
        {finished ? "End of attempt" : label}
      </span>
    </div>
    {!editing && !input && !finished && <p className="text-sm text-text-dim">Resume to tune{!home && ", mark a call"} or move the controls.</p>}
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
        <Receipt key={calls[0].tick + "/" + calls[0].channelKHz} controls={controls} line={calls[0]} />
        {calls.length > 1 && <details>
          <summary className="min-h-11 cursor-pointer py-2 text-sm text-text-dim">{home ? "Earlier receipts" : "Earlier on Tower"} ({calls.length - 1})</summary>
          {calls.slice(1).map(line => <Receipt key={line.tick + "/" + line.channelKHz} controls={controls} line={line} />)}
        </details>}
      </> : finished ? null : home ? <p className="text-sm leading-5 text-text-dim">
        No calls received since landing. Stay with Tower until handed off. Check Chart and Card at the stop.
      </p> : <p className="text-sm leading-5 text-text-dim">
        No Tower calls received yet. Check the frequency, identify yourself, {inbound
          ? "give your position and intentions." : "give your hold position and request a west departure."}
      </p>}
      {outbound.length > 0 && <details>
        <summary className="min-h-11 cursor-pointer py-2 text-sm text-text-dim">Before the return ({outbound.length})</summary>
        {outbound.map(line => <p key={line.tick} className="mb-2 text-sm">
          <span className="font-mono text-xs text-[#acf2ff]">{clock(line.tick)} </span>
          {[line.notice, line.text].filter(Boolean).join(" · ")}
        </p>)}
      </details>}
      {pilot.length > 0 && <details>
        <summary className="min-h-11 cursor-pointer py-2 text-sm text-text-dim">Pilot calls ({pilot.length})</summary>
        {pilot.slice().reverse().map(e => <p key={e.id} className="mb-2 text-sm whitespace-pre-wrap wrap-anywhere">
          <span className="font-mono text-xs text-text-dim">{clock(e.tick)}
            {e.tick <= (controls.suppliedThrough ?? -1) && " · Supplied"} </span>{e.text}
        </p>)}
      </details>}
    </>}
    <div className="overflow-clip rounded-lg border border-border bg-surface">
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
