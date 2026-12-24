import { useLayoutEffect, useRef } from "react";
import { mhz } from "@/lib/practice/avionics";
import { services as alder } from "@/lib/practice/flight/fixtures/localLesson";
import type { CrossView, CrossCommand } from "@/lib/practice/flight/crossCountry";
import type { HomeRadio } from "@/lib/practice/flight/crossCountry/homeRadio";
import { working } from "@/lib/practice/flight/crossCountry/center";
import { services as copper } from "@/lib/practice/flight/crossCountry/copper/field";
import { key } from "../../avionics/styles";
import { clock, type FlightControls } from "../FlightRoom";
import { localLayout } from "../outbound/FlightDeck";
import { AirborneHandling } from "../outbound/Handling";
import { SharedDeck, type Layout } from "../outbound/SharedDeck";
import { ChannelPanel, workingRadio } from "../outbound/Radio";
import { AdditionalRegion } from "../outside/Region";
import { Chart, airports, degrees } from "./Chart";
import { CopperCard, CopperChart, CopperPriority, CopperStrip } from "./Copper";
import { region } from "./scenery";
import { PastPlan, TransitCard } from "./Transit";

type Controls = FlightControls<CrossView, CrossCommand>;
type Remote = Extract<CrossView, { stage: "transit" | "copper" }>;

const name = (channel: number) => channel === working ? "Center" : channel === copper.ground.channelKHz ? "Ground" : "Tower";
type Service = HomeRadio["lastHeard"] | null;

// One cue for Radio and Card. Only a received instruction or reply
// changes this text. Selecting a frequency cannot advance the exchange.
const handoff: Record<HomeRadio["lastHeard"], string> = {
  tower: "Request a frequency change from Alder Bend Tower.",
  center: "Alder Tower’s instruction received. Check your readback before calling Lake Center.",
  enroute: "Lake Center heard. Monitor for the next frequency change.",
  transferred: "Center’s instruction received. Check your readback and the Copper Lake Tower frequency.",
};
const returning = (view: Remote) => view.trip.destination === "copper" && !view.trip.decision;

function channels({ stage, seat, trip }: Remote, service: Service) {
  const cruise = stage === "transit";
  const towerFirst = service === "tower" || service === "center";
  const primary = towerFirst ? alder.tower.channelKHz : cruise ? working : copper.tower.channelKHz;
  const taxi = !cruise && !seat.inFlight;
  const secondary = service ? towerFirst ? working : alder.tower.channelKHz : taxi ? copper.ground.channelKHz : null;
  const tuning = workingRadio(seat, primary, secondary, name);
  const tower = (trip.destination === "alder" ? alder : copper).tower.channelKHz;
  const towerSelected = cruise && tuning.transmit?.channelKHz === tower ? tower : null;
  const first = seat.beganAt;
  const calls = seat.captions.filter(c => (c.channelKHz === primary || c.channelKHz === secondary) && c.tick >= first).reverse();
  const title = service ? "Alder Tower and Center" : cruise ? "Center" : taxi ? "Taxi" : "Tower";
  const atisKHz = (trip.destination === "alder" ? alder : copper).atis.channelKHz;
  const other: keyof typeof airports = trip.destination === "copper" ? "alder" : "copper";
  const alternateKHz = (other === "alder" ? alder : copper).atis.channelKHz;
  const offPlan = cruise ? seat.captions.findLast(c => c.channelKHz === alternateKHz && (!service || c.tick >= first)) : undefined;
  const empty = service === "tower" ? "Still with Alder Bend Tower. Plan your turn on Card."
    : service ? "No recent Tower or Center messages displayed."
    : cruise ? "Stay with Lake Center for the handoff. Monitor the destination ATIS on a second receiver. Check Chart for frequencies."
    : "Check the transmitter and Copper Lake ATIS. Call Tower from Mill.";
  return { tuning, towerSelected, first, calls, offPlan, other, multi: taxi || !!service, service, title: title + " radio", atisKHz, atisField: airports[trip.destination], empty };
}

function OtherField({ panel }: { panel: ReturnType<typeof channels> }) {
  const { offPlan, other } = panel;
  if (!offPlan) return null;
  return <details className="space-y-2 border-l-2 border-[#ad854c] pl-2 text-sm">
    <summary className="min-h-11 cursor-pointer py-2 text-[#f3c580]">
      Other field · {airports[other]} · {mhz(offPlan.channelKHz)} · {clock(offPlan.tick)}
      {offPlan.notice && " · Incomplete"}
    </summary>
    <p>{[offPlan.notice, offPlan.text].filter(Boolean).join(" · ")}</p>
    <p className="text-xs text-text-dim">Received on the other frequency. Your active copy is for {panel.atisField}.</p>
  </details>;
}

// These are templates, never a proposed transmission. They depend only
// on the desk in front of the pilot. Unknown positions and words stay blank.
function CallHelp({ view, service }: { view: Remote; service: Service }) {
  const { seat, stage } = view;
  const attempt = seat.ground.journal.some(r => r.source === "pilot" && r.tick >= seat.beganAt);
  return <details className="text-sm leading-5 text-text-dim">
    <summary className="min-h-11 cursor-pointer py-3 text-[#acf2ff]">Calling {service ? "Tower and Center" : stage === "transit" ? "Center" : "Copper Lake"}</summary>
    <p>Use your own words first. This desk understands a small set of calls. If a reply is missing, check the transmitter and listen again before retrying.</p>
    {service ? <p className="mt-2">
      Request the change from Alder Bend Tower and read it back. Tune Lake Center and request service to Copper Lake.
      Wait for a new handoff before changing to Copper Lake Tower.
    </p> : stage === "transit" ? <p className="mt-2">
      The plan on Card is separate from your transmissions. Report any diversion to Lake Center. Wait for the frequency change and read it back before leaving.
    </p> : <p className="mt-2">
      Listen for traffic with a similar callsign. Report your actual position and intentions. Give the station name on each new request.
    </p>}
    {attempt && <div className="mt-2 space-y-2 border-l-2 border-border-strong pl-2">
      <h3 className="text-text">Patterns this script can recognize</h3>
      <p>[Station], Skyhawk 734KT, say again.</p>
      {stage === "transit" ? <>
        {service && <>
          <p>Alder Bend Tower, Skyhawk 734KT, request frequency change to Lake Center.</p>
          <p>Lake Center [frequency], Skyhawk 734KT.</p>
        </>}
        <p>Lake Center, Skyhawk 734KT, request [destination].</p>
        <p>[Field] Tower [frequency], report over [point], N734KT.</p>
      </> : seat.inFlight ? <>
        <p>Copper Lake Tower, Skyhawk 734KT, over [landmark], full stop with [information].</p>
        <p>Read back the assigned entry, runway and requested report with your callsign.</p>
        <p>Copper Lake Tower, Skyhawk 734KT, [position] Runway [number].</p>
      </> : <>
        <p>Read back the exit, Ground frequency and when to switch, then give your callsign.</p>
        <p>Copper Lake Ground, Skyhawk 734KT, clear of Runway [number] at [exit], request [destination].</p>
      </>}
      <p>Substitute only what you heard or can verify. A matched phrase alone gives no authority.</p>
    </div>}
  </details>;
}

function Receiver({ controls, panel, radio }: {
  controls: FlightControls<Remote, CrossCommand>; panel: ReturnType<typeof channels>; radio: () => void;
}) {
  const { seat: view, review, tick } = controls;
  const { seat, stage } = view;
  const { calls, tuning, atisKHz, multi, towerSelected } = panel;
  const end = stage === "copper" && view.seat.copper.end;
  const action = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (end && document.activeElement === document.body) action.current?.focus();
  }, [end]);
  const latest = calls[0];
  const atis = seat.captions.findLast(c => c.channelKHz === atisKHz);
  const receipt = panel.service ? "Tower and Center" : multi ? "taxi" : stage === "transit" ? "Center" : "Tower";
  const going = stage === "copper" && view.seat.copper.goingAround;
  return <div className="flex flex-wrap items-center justify-between gap-x-2 px-2 text-sm">
    {end || seat.limitation ? <>
      {seat.limitation ? <p className="flex-1 basis-44 py-1 text-accent-bright" role="alert">{seat.limitation}</p>
        : <p role="status" className="text-[#a8f4fb]">
          {end === "secured" ? "Lake apron · Airplane secured" : "Positive climb · Go-around ended the exercise"}
        </p>}
      <button type="button" className="min-h-11 px-2 underline" ref={action} onClick={review}>Review flight</button>
    </> : <>
      {going && <p role="status" className="text-accent-bright">Go-around · No landing authority</p>}
      <button type="button" className="min-h-11 min-w-0 flex-1 basis-44 py-1 text-left" onClick={radio}>
        <span role="log" aria-label={"Latest " + receipt + " channel receipt"}>
          {latest && tick - latest.tick < 400 ? <span key={latest.tick + "/" + latest.channelKHz}>
            <span className="mr-2 font-mono text-xs text-[#acf2ff]">Heard {clock(latest.tick)} · {name(latest.channelKHz)}</span>
            {[latest.notice, latest.text].filter(Boolean).join(" · ")}
          </span> : <span className="text-[#acf2ff]">{towerSelected ? "Tower " + mhz(towerSelected) + " selected · Still in cruise" : tuning.station + " · Open Radio"}</span>}
        </span>
      </button>
      {stage === "transit" && <button type="button" onClick={radio} className="min-h-11 text-left text-xs text-[#f3c580]">
        {atis ? panel.atisField + " · ATIS " + clock(atis.tick) + (atis.notice ? " · Incomplete" : "")
          : "ATIS " + mhz(atisKHz)}
      </button>}
      <span role="log" aria-label="Destination ATIS" className="sr-only">
        {atis && <span>{[panel.atisField, atis.notice, atis.text].filter(Boolean).join(" · ")}</span>}
      </span>
      {stage === "transit" && <span role="log" aria-label="Other field ATIS" className="sr-only">
        {panel.offPlan && <span>{[airports[panel.other], panel.offPlan.notice, panel.offPlan.text].filter(Boolean).join(" · ")}</span>}
      </span>}
      {seat.notice && <span className="py-1 text-accent-bright" role="status">{seat.notice}</span>}
    </>}
  </div>;
}

function remote(controls: Controls, view: Remote, service: Service): Layout {
  const { seat, trip, stage } = view;
  const { input, tick } = controls;
  const panel = channels(view, service);
  const copper = stage === "copper" ? { ...controls, seat: view.seat } : null;
  const finished = !!seat.limitation || !!copper?.seat.copper.end;
  const onGround = !seat.inFlight;
  const guided = !!copper && copper.seat.copper.guide !== "off";
  const course = trip.course;
  return {
    controls: { ...controls, seat },
    priority: copper && <CopperPriority {...copper} />,
    assistance: guided ? "leg" : course !== null ? "heading" : seat.leveling ? "level" : undefined,
    handling: copper?.seat.endChecks ? "shutdown" : onGround ? "surface" : copper ? "approach" : "flight",
    radio: (stack, editing) => <ChannelPanel key={stage + trip.destination} controls={{ ...controls, seat, editing }}
      stack={stack} {...panel} finished={finished}>
      <OtherField panel={panel} />
      {service && <p className="text-sm leading-5 text-[#acf2ff]">{handoff[service]}</p>}
      {panel.towerSelected && <p className="text-sm leading-5 text-[#acf2ff]">
        {service === "tower" || service === "center"
          ? "Copper Lake Tower selected early. Wait for the handoff from Lake Center."
          : "Tower selected · If you missed the handoff, return to Center. Tower calls open after you begin arrival on Card."}
      </p>}
      {!finished && !copper?.seat.copper.goingAround && <CallHelp view={view} service={service} />}
    </ChannelPanel>,
    chartPage: stage,
    cardPage: copper ? copper.seat.copper.phase : trip.destination,
    chart: copper ? <>
      <CopperChart surface={seat.surface} />
      <details><summary className="min-h-11 cursor-pointer py-3 text-sm">En route chart</summary><Chart returnLeg={returning(view)} /></details>
    </> : <Chart returnLeg={returning(view)} />,
    card: editing => view.stage === "transit"
      ? <TransitCard key={trip.destination} handoff={service && handoff[service]} controls={{ ...controls, seat: view, editing }} />
      : <div className="space-y-3"><CopperCard controls={{ ...controls, seat: view.seat, editing }} /><PastPlan trip={trip} /></div>,
    receiver: radio => <Receiver controls={{ ...controls, seat: view }} panel={panel} radio={radio} />,
    strip: (binding, open) => !finished && <>
      {course !== null && <div role="group" aria-label="Heading assistance"
        className="flex flex-wrap items-center justify-between gap-1 border-t border-border bg-surface px-2 py-1 text-sm">
        <span className="text-[#a8f4fb]">Assist · {degrees(course)} · 3,000 ft MSL</span>
        <button className={key} type="button" disabled={!input}
          onClick={() => input?.enqueue({ kind: "course", magnetic: null })}>Release heading</button>
      </div>}
      {copper && <CopperStrip controls={copper} open={open} />}
      {!onGround && <AirborneHandling tick={tick} reading={seat.reading} settings={seat.settings} binding={binding}
        leveling={seat.leveling} guided={guided || course !== null} approach={!!copper}
        level={input && (() => input.enqueue({ kind: "wingsLevel" }))} />}
    </>,
  };
}

export function layout(controls: Controls, service: Service = null): Layout {
  const view = controls.seat;
  if (view.stage === "transit" || view.stage === "copper") return remote(controls, view, service);
  const plan = localLayout({ ...controls, ...view });
  return {
    ...plan, chartPage: view.stage, cardPage: view.stage,
    card: editing => <div className="space-y-3">{plan.card(editing)}{!editing && <PastPlan trip={view.trip} />}</div>,
  };
}

export default function Workspace(controls: Controls) {
  return <AdditionalRegion value={region}><SharedDeck {...layout(controls)} /></AdditionalRegion>;
}
