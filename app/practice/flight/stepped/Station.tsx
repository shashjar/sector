import { stepMs } from "@/lib/practice/flight/session";
import { LowerPanel } from "../cockpit/Cockpit";
import { hold, key, keys, line, readout, row, Trim } from "../cockpit/Handling";
import { TextPanel } from "../interior/TextPanel";
import { available, Equivalent } from "../reach/ReachDeck";
import { TextStack } from "../stack/StackDock";
import { useStack } from "../stack/useStack";
import type { DeckProps } from "./Deck";
import { Glance } from "./Glance";

const summary = "min-h-11 cursor-pointer content-center font-medium text-[#acf2ff]";
const group = "border-t border-border px-2.5 sm:px-4";
const assist = {
  heading: "Heading assistance can move power, trim and yoke. Release heading to fly manually.",
  leg: "Leg assistance can move power, trim, flaps and yoke. Use Take control in Leg assistance to fly manually.",
  turn: "Turn assist holds a pedal. Choose Cancel on the control strip to steer manually.",
  level: "Level wings is using the yoke. A manual bank input ends that assistance.",
};

function Controls(props: DeckProps & { holdTicks: number }) {
  const { settings, input, handling, seat, controlsBinding: binding, holdTicks } = props;
  const { controls } = seat;
  const assisted = settings.assist === "yoke";
  const percent = Math.round(controls.throttle * 100);
  const power = (delta: number) => Math.min(100, Math.max(0, percent + delta));
  const lower = available("battery", handling);
  const bank = !handling || handling === "taxi" || handling === "roll" ? 1 : .2;
  return <div className="mx-auto max-w-3xl space-y-3 pb-4">
    <p>Press once, even when the guide says to hold. A pedal, yoke or spring switch stays applied for {holdTicks * stepMs / 1000} s.
      Release adds {stepMs / 1000} s. A setting takes one {stepMs / 1000} s step.</p>
    <div className="grid gap-3 @min-[36rem]:grid-cols-2">
      <div className="space-y-3">
        <div role="group" aria-label="Throttle adjustments" className="space-y-1.5">
          <div className={line}>Throttle <span className={readout}>{percent}%</span></div>
          <div className="grid grid-cols-4 gap-1">
            {[-5, -1, 1, 5].map(delta => (
              <button key={delta} {...binding.button({ kind: "set", control: "throttle", value: power(delta) / 100 }, keys)}
                disabled={!input || percent === power(delta)} className={key}
                aria-label={"Throttle " + (delta > 0 ? "plus " : "minus ") + Math.abs(delta) + "%"}>
                {delta > 0 ? "+" : "−"}{Math.abs(delta)}%
              </button>
            ))}
          </div>
        </div>
        <div role="group" aria-label="Yoke" className="space-y-1.5">
          <div className={line}>
            <span>{assisted ? "Yoke assisted" : "Yoke"}</span>
            {!handling && <button type="button" className={key} disabled={!input}
              onClick={() => {
                if (input && !input.signal.aborted && !input.enqueue({ kind: "handoff", yoke: assisted ? "pilot" : "assist" })) input.pause();
              }}>{assisted ? "Take yoke" : "Assist yoke"}</button>}
          </div>
          <fieldset className={row} disabled={assisted}>
            <button {...binding.button(hold("pitch", -1), keys)} className={key}>Full push</button>
            {lower && <button {...binding.button(hold("pitch"), keys)} className={key}>Full pull</button>}
            <button {...binding.button(hold("roll", -bank), keys)} className={key}>{bank === 1 ? "Full left" : "Fine left"}</button>
            <button {...binding.button(hold("roll", bank), keys)} className={key}>{bank === 1 ? "Full right" : "Fine right"}</button>
          </fieldset>
        </div>
        {available("trim", handling) && <Trim controls={controls} input={binding} />}
        {!lower && available("flapsDeg", handling) && <div role="group" aria-label="Flap selector" className="space-y-1.5">
          <div className={line}>Flap selector <span className={readout}>{controls.flapsDeg}° selected</span></div>
          <Equivalent id="flapsDeg" binding={binding} seat={seat} assisted={assisted} />
        </div>}
      </div>
      {lower && <div className="space-y-1.5">
        <LowerPanel input={binding} seat={{ ...settings, controls }} />
        <p className="text-text-dim">Transmit moves the switch only. Use Your call on Radio for text.</p>
      </div>}
    </div>
  </div>;
}

export default function Station(props: DeckProps & { holdTicks: number }) {
  const { seat, traffic, initialLook, stack, input, handling, assistance } = props;
  const radios = useStack(stack, seat.indications, input);
  return <section aria-label="Trainer A cockpit" className="@container bg-bg text-sm text-text [overflow-wrap:anywhere]">
    <div className="relative space-y-2 p-2.5 sm:p-4">
      <Glance seat={seat} traffic={traffic} initialLook={initialLook} />
      {assistance && <p className="text-[#acf2ff]">{assist[assistance]}</p>}
      {handling === "shutdown" ? <p>Use Card to work the switches and check the indications.</p>
        : handling === "surface" && <p>Simulated pilot handling. Use Chart for position and Card for the route.</p>}
    </div>
    {handling !== "surface" && handling !== "shutdown" && (
      <details className={group}>
        <summary className={summary}>Aircraft controls</summary>
        <Controls {...props} />
      </details>
    )}
    {radios && <details className="border-t border-border">
      <summary className={summary + " px-2.5 sm:px-4"}>Radio stack controls</summary>
      <TextStack binding={radios} />
    </details>}
    <details className="border-y border-border">
      <summary className={summary + " px-2.5 sm:px-4"}>Instrument and switch readings</summary>
      <TextPanel seat={seat} />
    </details>
    <p className="p-2.5 leading-5 text-text-dim sm:p-4">Use the descriptions to make decisions.
      These steps leave visual recognition, reach and continuous control untested.</p>
  </section>;
}
