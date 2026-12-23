import { directions, type Choice, type Direction } from "@/lib/practice/traffic";

const sectors = [
  ["N", 50, 14], ["NE", 75, 25], ["E", 86, 50], ["SE", 75, 75],
  ["S", 50, 86], ["SW", 25, 75], ["W", 14, 50], ["NW", 25, 25],
] as const;

function Field() {
  return (
    <svg aria-hidden="true" viewBox="-200 -200 400 400" className="absolute inset-0 w-full" fill="none">
      <circle r="198" stroke="#34424e" fill="#0d1d26" />
      <circle r="191" stroke="#51707e" strokeWidth="6" strokeDasharray="1 9" pathLength="1200" />
      <circle r="140" stroke="#2a4652" />
      <circle r="96" stroke="#2a4652" />
      {directions.map((dir, i) => (
        <g key={dir} transform={`rotate(${i * 45})`}>
          <path d="M0 -198V-186" stroke="#7398ac" strokeWidth="2" />
          <path d="M0 -186V-79" transform="rotate(22.5)" stroke="#375361" strokeDasharray="4 4" />
        </g>
      ))}
      <circle r="74" stroke="#375361" fill="#142932" />
      <g transform="translate(0 -10) rotate(-30)">
        <path d="M-29 0V-22H31V0M-12 -22V0M16 -22V0" stroke="#617b82" strokeWidth="4" />
        <rect x="-47" y="-8" width="94" height="16" fill="#0c151c" stroke="#a6b6c1" strokeWidth="1.5" />
        <path d="M-39 -5V5M-35 -5V5M35 -5V5M39 -5V5" stroke="#edf3f8" strokeWidth="2" />
        <path d="M-26 0H26" stroke="#edf3f8" strokeWidth="1.5" strokeDasharray="6 3" />
      </g>
      <text x="0" y="40" fontSize="15" fill="#b1c7d3" textAnchor="middle" letterSpacing="2">FIELD</text>
    </svg>
  );
}

type Position = { aircraft: string; area?: Choice };

export function Compass({ positions, highlight, place }: {
  positions: Position[];
  highlight?: string;
  place?: (area: Direction) => void;
}) {
  const description = positions.length
    ? "Last reports, " + positions.map(({ aircraft, area }) => aircraft + " " + area).join(", ")
    : "Fictional field, north up";
  return (
    <div className="@container mx-auto w-full max-w-[clamp(16rem,45dvh,26rem)] md:max-w-[26rem] md:col-start-1 md:row-span-2 md:row-start-1"
      role={place ? "group" : "img"} aria-label={place ? "Place " + highlight : description}>
      <div className="relative aspect-square">
        <Field />
        {directions.map((area, i) => {
          const [abbr, x, y] = sectors[i];
          const here = positions.filter(position => position.area === area);
          const active = here.some(position => position.aircraft === highlight);
          const style = { left: x + "%", top: y + "%" };
          const cell = "absolute flex min-h-14 w-[22%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-xl sm:@min-[18rem]:min-h-16 @max-[16rem]:h-[22%] @max-[16rem]:min-h-0";
          const content = (
            <>
              <span className="font-mono text-sm font-medium tracking-wide sm:@min-[18rem]:text-base">{abbr}</span>
              <span className="flex flex-col items-center @max-[16rem]:flex-row @max-[16rem]:gap-0.5">
                {here.map(({ aircraft }) => (
                  <span key={aircraft} className={"flex items-center gap-1 text-xs leading-tight font-medium sm:@min-[18rem]:text-sm " +
                    (aircraft === highlight ? "text-accent-bright" : "text-[#92e6eb]")}>
                    <span className="size-2 shrink-0 rounded-full bg-current @max-[16rem]:size-1" />
                    <span className="@max-[16rem]:hidden">{aircraft}</span>
                  </span>
                ))}
              </span>
            </>
          );
          return place ? (
            <button key={area} style={style} aria-label={area} aria-pressed={active} onClick={() => place(area)}
              className={cell + " border hover:border-accent " + (active
                ? "border-accent bg-accent-wash text-accent-bright"
                : "border-[#416172] bg-[#142932] hover:bg-[#1b3540]")}>
              {content}
            </button>
          ) : (
            <div key={area} style={style} className={cell + (active ? " border border-accent/60 bg-accent-wash" : " text-text-dim")}>
              {content}
            </div>
          );
        })}
      </div>
      {/* When only dots fit, the placement buttons and comparison already
          name each aircraft. Calls need a separate key. */}
      {!place && highlight && (
        <ul className="mt-2 hidden text-sm @max-[16rem]:block">
          {positions.map(({ aircraft, area }) => (
            <li key={aircraft} className={aircraft === highlight ? "text-accent-bright" : "text-[#92e6eb]"}>
              {aircraft} · {area}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
