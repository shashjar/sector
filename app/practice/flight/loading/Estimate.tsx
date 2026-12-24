import { useLayoutEffect, useRef } from "react";
import { fuel, phases, stations, type Bag } from "@/lib/practice/flight/loading/sheet";
import { fields, submit, type Field, type Study } from "@/lib/practice/flight/loading/study";
import { field } from "../../avionics/styles";
import { action, card, muted, split, title } from "./shared";

function Load({ bag }: { bag: Bag }) {
  return (
    <section aria-labelledby="paper-load" className={card}>
      <h2 id="paper-load" className={title}>Ramp manifest</h2>
      {bag === 28 && <p className="text-sm text-accent-bright">The observer added a camera kit. The bag went from 8 to 28 kg at the same station. Recheck every estimate.</p>}
      <table className="tnum w-full text-left text-sm [&_th]:font-normal [&_th]:py-1">
        <thead className="border-b border-border text-xs text-text-dim">
          <tr><th scope="col">Station</th><th scope="col" className="text-right">kg</th><th scope="col" className="pl-[8px] text-right whitespace-nowrap">Arm · m</th></tr>
        </thead>
        <tbody>
          {stations(bag).map(station => (
            <tr key={station.label} className={station.label === "Baggage" ? "text-[#a8f4fb]" : ""}>
              <th scope="row">{station.label}</th>
              <td className="pl-[6px] text-right whitespace-nowrap">{station.kg}</td>
              <td className="pl-[6px] text-right whitespace-nowrap">{station.armM.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={muted}>Arms increase aft from the firewall (0.00 m). You and your instructor sit up front.</p>
      <div className="space-y-1 border-t border-border pt-3 text-sm">
        <p className="font-medium text-white">{fuel.totalL} L total · {fuel.unusableL} L unusable</p>
        <p>Empty mass includes unusable fuel. For usable fuel, assume {fuel.densityKgL}&nbsp;kg/L at {fuel.armM.toFixed(2)}&nbsp;m aft.</p>
        <p className={muted}>Usable fuel remains unverified in your brief.</p>
      </div>
    </section>
  );
}

function Plan() {
  return (
    <section className={card} aria-labelledby="paper-plan">
      <h2 id="paper-plan" className={title}>From start to shutdown</h2>
      <dl className="space-y-2 text-sm">
        {phases.map(phase => (
          <div key={phase.label} className="flex flex-wrap items-baseline justify-between gap-x-2">
            <dt>{phase.label}</dt>
            <dd className="tnum text-[#a8f4fb]">{phase.kind === "leg" ? <>{fuel.distanceNm} NM · {fuel.tasKt} kt TAS</> : <>{phase.litres} L</>}</dd>
          </div>
        ))}
      </dl>
      <p className={muted}>Calm air · {fuel.flowLph}&nbsp;L/h on the level leg. TAS is true airspeed.</p>
      <p className="border-t border-border pt-3 text-sm">Keep {fuel.reserveMin} minutes at {fuel.flowLph}&nbsp;L/h aboard at shutdown. This is a paper reserve only. No regulatory comparison.</p>
    </section>
  );
}

export function Estimate({ sheet, set }: {
  sheet: Extract<Study, { page: "estimate" }>;
  set: (state: Study) => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const compare = useRef<HTMLButtonElement>(null);
  const inputs = useRef<Partial<Record<Field, HTMLInputElement>>>({});
  const { draft, error } = sheet;

  useLayoutEffect(() => {
    if (!error) return;
    const target = inputs.current[error.field];
    target?.focus({ preventScroll: true });
    target?.parentElement?.scrollIntoView({ block: "start" });
  }, [error]);

  useLayoutEffect(() => {
    function reveal() {
      const active = document.activeElement;
      if (!(active instanceof HTMLInputElement) || !form.current?.contains(active)) return;
      // A keyboard can shrink the viewport after validation has focused
      // the field. Keep the explanation and label with an invalid input.
      if (active.getAttribute("aria-invalid") === "true") active.parentElement?.scrollIntoView({ block: "start" });
      else active.scrollIntoView({ block: "nearest" });
    }
    window.addEventListener("resize", reveal);
    return () => window.removeEventListener("resize", reveal);
  }, []);

  function estimate({ name, label, unit }: typeof fields[number]) {
    const problem = error?.field === name;
    return (
      <div key={name} className="min-w-0">
        <label htmlFor={"estimate-" + name} className="mb-1 block text-sm text-text">
          {label} <span className="text-text-dim">· {unit}</span>
        </label>
        <input id={"estimate-" + name} ref={node => { if (node) inputs.current[name] = node; }}
          inputMode="decimal" enterKeyHint="next" spellCheck={false} autoComplete="off" maxLength={20}
          onKeyDown={event => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (event.repeat) return;
            const next = fields[fields.findIndex(f => f.name === name) + 1];
            (next ? inputs.current[next.name] : compare.current)?.focus();
          }}
          aria-invalid={problem} aria-describedby={problem ? "estimate-error" : "estimate-help"}
          value={draft[name]} className={field + " tnum min-h-[44px]! scroll-my-[8px] bg-surface py-[4px] text-base! transition-none"}
          onChange={event => set({ ...sheet, draft: { ...draft, [name]: event.currentTarget.value }, error: undefined })} />
        {problem && <p role="alert" id="estimate-error" className="mt-1 text-sm text-[#ffb5aa]">{error.message}</p>}
      </div>
    );
  }

  return (
    <form ref={form} className="space-y-[16px]" onSubmit={event => { event.preventDefault(); set(submit(sheet)); }}>
      <div className={split}>
        <Load bag={sheet.bag} />
        <section className="min-w-0 space-y-[10px]" aria-labelledby="paper-entries">
          <h2 id="paper-entries" className={title}>Your estimates</h2>
          <p id="estimate-help" className={muted}>Use a decimal point and no commas. Leave a blank for an unknown. Try at least one figure.</p>
          {fields.slice(0, 4).map(estimate)}
        </section>
      </div>
      <div className={split}>
        <Plan />
        <div className="min-w-0 space-y-[10px]">
          {fields.slice(4).map(estimate)}
          <button ref={compare} type="submit" className={action}
            onKeyDown={event => { if (event.repeat && event.key === "Enter") event.preventDefault(); }}>
            Compare estimates
          </button>
          <details>
            <summary className="min-h-[44px] cursor-pointer py-2 text-sm text-[#a8f4fb]">How to work the sheet</summary>
            <p className={muted}>Multiply each mass by its arm. Divide total moment by total mass for the center of gravity. On the level leg, divide distance by speed for hours. Count each phase once.</p>
          </details>
        </div>
      </div>
    </form>
  );
}
