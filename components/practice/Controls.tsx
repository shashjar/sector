import type { ControlId } from "@/lib/practice/lesson";

export const controls = {
  airspeed: "Airspeed indicator", altimeter: "Altimeter", radio: "COM radio",
  yoke: "Yoke", throttle: "Throttle", mixture: "Mixture", flaps: "Flaps", brakes: "Toe brakes",
};

function Gauge({ altitude }: { altitude: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="max-h-28" aria-hidden="true">
      <circle cx="50" cy="50" r="47" stroke="#546776" fill="#090e13" strokeWidth="3" />
      <g stroke="#aab9c4" strokeWidth="1.8">
        {Array.from({ length: 40 }, (_, i) => (
          <path key={i} transform={`rotate(${i * 9} 50 50)`} d={i % 4 ? "M50 8v3" : "M50 8v8"} />
        ))}
      </g>
      {!altitude && (
        <g fill="none" strokeWidth="3">
          <path d="M82 33A36 36 0 0 1 43 85" stroke="#57b87d" />
          <path d="M43 85A36 36 0 0 1 16 62" stroke="#f0a202" />
          <path d="M81 47A31 31 0 0 1 68 75" stroke="white" />
        </g>
      )}
      <text x="50" y="69" textAnchor="middle" fontFamily="monospace" fontSize="10" fill="#d2dfe5">{altitude ? "FT" : "KTS"}</text>
      <path d={altitude ? "M50 50L30 33L51 48L50 15" : "M53 53L23 29L47 47"} stroke="white" strokeWidth="3" />
      <circle cx="50" cy="50" r="4" fill="#566571" />
    </svg>
  );
}

function SymbolFor({ id }: { id: ControlId }) {
  if (id === "airspeed" || id === "altimeter") return <Gauge altitude={id === "altimeter"} />;
  if (id === "radio") return (
    <div className="w-full rounded border border-border-strong bg-black px-1 py-2 font-mono text-[0.68rem] text-[#82ebc4] sm:text-xs">
      COM
      <div className="my-2 border-y border-border-strong py-2">— . —</div>
      <div className="flex justify-between"><i className="size-4 rounded-full border border-slate-400 bg-slate-800" />⇄<i className="size-4 rounded-full border border-slate-400 bg-slate-800" /></div>
    </div>
  );
  if (id === "throttle" || id === "mixture") return (
    <span className={`grid aspect-square w-full max-w-10 place-items-center rounded-full border-4 border-double border-[#819199] font-mono text-[0.7rem] text-white ${id === "mixture" ? "bg-[#9a3024]" : "bg-[#090c0f]"}`}>
      {id === "mixture" ? "M" : "T"}
    </span>
  );
  return (
    <svg viewBox="0 0 100 70" className="max-h-20" aria-hidden="true">
      {id === "yoke" ? (
        <g fill="none" stroke="#7f909d" strokeWidth="10" strokeLinecap="round">
          <path d="M13 10L20 52H80L87 10M50 45V25" />
          <circle cx="50" cy="42" r="12" fill="#12191e" />
        </g>
      ) : id === "brakes" ? (
        [16, 58].map((x) => (
          <g key={x} transform={`translate(${x} 5)`} fill="#455764" stroke="#91a7b5" strokeWidth="2">
            <rect width="26" height="58" rx="5" />
            <path d="M4 9h18M4 15h18M4 21h18M4 43h18M4 49h18" />
          </g>
        ))
      ) : (
        <g>
          <path d="M50 5V65" stroke="#6e818d" strokeWidth="6" />
          <path d="M65 10h12M65 27h12M65 44h12M65 61h12" stroke="#a9beca" strokeWidth="3" />
          <path d="M20 23Q5 6 40 3L85 18L60 23Z" fill="#d6e1e8" />
        </g>
      )}
    </svg>
  );
}

export function Controls({ selected, onSelect, answer }: {
  selected: ControlId | null;
  onSelect: (id: ControlId) => void;
  answer?: ControlId;
}) {
  function control(id: ControlId, span: string) {
    const chosen = selected === id;
    return (
      <button type="button" aria-label={controls[id]} aria-pressed={chosen} disabled={!!answer}
        onClick={() => onSelect(id)}
        className={`${span} flex min-h-14 items-center justify-center rounded-lg border bg-[#18222b] p-1 enabled:hover:border-text-dim ${answer === id
          ? "border-[#82ebc4] ring-1 ring-[#82ebc4]" : chosen ? "border-accent ring-1 ring-accent" : "border-border-strong"}`}>
        <SymbolFor id={id} />
      </button>
    );
  }
  return (
    <>
      <div className="grid grid-cols-6 items-stretch gap-1.5 rounded-xl border border-border-strong bg-bg p-2 sm:gap-2 sm:p-3">
        {control("airspeed", "col-span-2")}
        {control("altimeter", "col-span-2")}
        {control("radio", "col-span-2")}
        {control("yoke", "col-span-3")}
        {control("throttle", "")}
        {control("mixture", "")}
        {control("flaps", "")}
        {control("brakes", "col-start-1 col-span-3")}
        <span className="col-span-3 self-center px-2 text-xs leading-relaxed text-text-dim">Generic panel<br />Positions vary by aircraft.</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-sm" aria-live="polite">
        <span className="text-accent-bright">{selected ? `Selected · ${controls[selected]}` : "Select a control or instrument"}</span>
        {answer && <span className="text-[#82ebc4]">Reference · {controls[answer]}</span>}
      </div>
    </>
  );
}
