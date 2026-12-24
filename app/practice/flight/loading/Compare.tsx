import { cruise, fuel, markMoment, parkedL, phases, plannedL, ramp, referenceM, relativeToMark, reserveL, solution, usableL, type Bag } from "@/lib/practice/flight/loading/sheet";
import { fields, question, startSheet, type Study } from "@/lib/practice/flight/loading/study";
import { action, card, link, muted, row, secondary, split, title } from "./shared";

type Reviewed = Extract<Study, { attempt: unknown }>;

function Figures({ bag, attempt }: Reviewed) {
  const calculated = solution(bag);
  return (
    <section className="@container min-w-0" aria-label="Your estimates and the calculation">
      <div aria-hidden="true" className="hidden grid-cols-[1.6fr_1fr_1fr] gap-2 pb-2 text-right text-xs text-text-dim @min-[23rem]:grid">
        <span className="text-left">Figure</span><span>Yours</span><span>Calculated</span>
      </div>
      <dl className="tnum divide-y divide-border border-y border-border text-sm">
        {fields.map(({ name, label, unit, places }) => (
          <div key={name} className="grid grid-cols-2 items-baseline gap-x-2 gap-y-1 py-[8px] @min-[23rem]:grid-cols-[1.6fr_1fr_1fr]">
            <dt className="col-span-full @min-[23rem]:col-span-1">{label} <span className="text-xs text-text-dim">· {unit}</span></dt>
            <dd className="@min-[23rem]:text-right">
              <span className="block text-xs text-text-dim @min-[23rem]:sr-only">Yours </span>
              {attempt[name] ?? "Unknown"}
            </dd>
            <dd className="text-right font-medium text-[#a8f4fb]">
              <span className="block text-xs font-normal text-text-dim @min-[23rem]:sr-only">Calculated </span>
              {calculated[name].toFixed(places)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Ruler({ bag }: { bag: Bag }) {
  const { mass, moment, cg } = ramp(bag);
  // Magnify a short section of the paper ruler, one tick every 5 mm.
  const x = (value: number) => 10 + (value - 1.15) * 8000;
  const mark = x(referenceM);
  return (
    <section className={card} aria-label="Center of gravity ruler">
      <h2 className={title}>Balance on paper</h2>
      <figure>
        <div className="flex flex-wrap justify-between gap-x-2 text-xs text-text-dim">
          <span>Nose · 1.150 m</span><span>Aft · 1.190 m</span>
        </div>
        <svg aria-hidden="true" viewBox="0 0 340 54" className="w-full">
          <path d="M10 27H330" stroke="#637585" />
          {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${10 + i * 40} 20v14`} stroke="#637585" />)}
          <path d={`M${mark} 4v46`} stroke="#ffc457" strokeDasharray="4 2" strokeWidth="2" />
          {bag === 28 && <>
            <circle cx={x(ramp(8).cg)} cy={27} r={6} fill="#10161c" stroke="#b2c4d2" strokeWidth="2" />
            <path d={`M${x(ramp(8).cg) + 7} 27H${x(cg) - 10}`} stroke="#a8f4fb" strokeWidth="2" />
          </>}
          <circle cx={x(cg)} cy={27} r={7} stroke="#07101a" strokeWidth="2" fill="#a8f4fb" />
        </svg>
        <figcaption className="text-sm">
          <span className="font-medium text-[#a8f4fb]">Solid dot · {cg.toFixed(3)} m</span>
          {bag === 28 && <span> · About {Math.round((cg - ramp(8).cg) * 1000)} mm aft of the open dot for the 8 kg bag.</span>}
        </figcaption>
      </figure>
      <p className={muted}>Dashed line · {referenceM} m reference only. Operating limits are unknown.</p>
      {bag === 28 && <p className="text-sm">The rounded numbers look equal. At the mark, {mass} × {referenceM} = {markMoment(mass).toFixed(3)} kg·m.
        The calculated {moment}&nbsp;kg·m puts the center {relativeToMark(mass, moment)} that mark.</p>}
    </section>
  );
}

function Working({ bag }: { bag: Bag }) {
  const { load, mass, moment, cg } = ramp(bag);
  const printed = cg.toFixed(3);
  const relation = Number(printed) === cg ? "=" : "≈";
  return (
    <section className={card + " tnum text-sm"} aria-labelledby="paper-work">
      <h2 id="paper-work" className={title}>Trace the arithmetic</h2>
      <p>{fuel.totalL} − {fuel.unusableL} = {usableL} L usable. At {fuel.densityKgL} kg/L this adds {usableL * fuel.densityKgL} kg, including the reserve.</p>
      <dl className="space-y-1 text-text-dim">
        {load.map(r => <div className="flex flex-wrap justify-between gap-x-2" key={r.label}>
          <dt>{r.label}</dt>
          <dd>{r.kg} × {r.armM.toFixed(2)} = {r.moment.toFixed(1)} kg·m</dd>
        </div>)}
      </dl>
      <p className="font-medium">{moment} kg·m ÷ {mass} kg {relation} {printed} m aft of the firewall.</p>
      {bag === 28 && <p>The extra 20 kg at 2.40 m added 48 kg·m. The fuel plan stayed the same.</p>}
      <h3 className="border-t border-border pt-3 font-medium">Planned use · {plannedL} L</h3>
      <p>{fuel.distanceNm} NM at {fuel.tasKt} kt in calm air takes {cruise.minutes} min. At {fuel.flowLph} L/h the level leg uses {cruise.litres} L.</p>
      <dl className="space-y-1 text-text-dim">
        {phases.map(phase => <div className="flex flex-wrap justify-between gap-x-2" key={phase.label}>
          <dt>{phase.through}</dt><dd>{phase.litres} L</dd>
        </div>)}
      </dl>
      <p>{usableL} − {plannedL} = {parkedL} L at shutdown. That includes the {reserveL} L set aside ({fuel.reserveMin} min at {fuel.flowLph} L/h). Reserve is counted once, as fuel still aboard.</p>
    </section>
  );
}

export function Compare({ sheet, set }: { sheet: Reviewed; set: (state: Study) => void }) {
  const { bag } = sheet;
  const prompt = question(sheet);
  return (
    <div className={split}>
      <div className="min-w-0 space-y-[16px]">
        <Figures {...sheet} />
        {prompt && <p className="border-l-2 border-accent pl-[12px] text-sm text-accent-bright">{prompt}</p>}
        <Ruler bag={bag} />
        <div className={row}>
          {bag === 8
            ? <button type="button" className={action} onClick={() => set(startSheet(28))}>Add a 20 kg kit</button>
            : <button type="button" className={action} onClick={() => set({ ...sheet, page: "evidence" })}>Check fuel and runway</button>}
          <button type="button" className={secondary} onClick={() => set(startSheet(bag))}>Try again</button>
        </div>
        {bag === 8
          ? <p className={muted}>The kit goes in the bag at the same arm. Predict the shift. Adding it clears all six estimates.</p>
          : <button type="button" className={link} onClick={() => set(startSheet())}>Restart with 8 kg</button>}
      </div>
      <div className="space-y-4">
        <Working bag={bag} />
        <p className={muted}>Ask your instructor which empty mass, fuel record, station arms and approved limits apply to the aircraft you fly.</p>
      </div>
    </div>
  );
}
