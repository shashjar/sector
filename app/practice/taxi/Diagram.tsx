import { useId } from "react";
import styles from "./diagram.module.css";

// Shared contract in docs/product/taxi.md. Switch to domain imports in SEC-011.
type Point = readonly [number, number];
type Runway = "18" | "27";
type Place = Readonly<{ id: string; label: string; xy: Point }>;
type Edge = Readonly<{
  id: string; from: string; to: string; via: "Alpha" | "Bravo" | "Charlie"; crosses?: Runway;
}>;
export type Field = Readonly<{
  start: string; places: readonly Place[]; edges: readonly Edge[];
}>;
export type Action =
  | { readonly kind: "trace"; readonly edge: string }
  | { readonly kind: "stop"; readonly at: string };
export type Attempt = readonly Action[];
export type TraceProps = Readonly<{ field: Field; attempt: Attempt } & (
  | { phase: "edit"; append: (action: Action) => void }
  | { phase: "review"; reference: Attempt }
)>;

// The exercise supplies a validated field and connected traces.
export function place(field: Field, id: string) {
  return field.places.find(p => p.id === id)!;
}

export function edge(field: Field, id: string) {
  return field.edges.find(e => e.id === id)!;
}

export function position({ field, attempt }: TraceProps) {
  const last = attempt.at(-1);
  const id = !last ? field.start : last.kind === "stop" ? last.at : edge(field, last.edge).to;
  const stopped = last?.kind === "stop";
  const choices = stopped ? [] : field.edges.filter(e => e.from === id);
  return { here: place(field, id), stopped, choices };
}

function HoldingMarks({ transform }: { transform: string }) {
  // Solid pair on the approach side, dashed pair toward the runway.
  return (
    <g transform={transform} stroke="#ffdc75" strokeWidth="2.5">
      <path d="M-7 -17V17M-2.5 -17V17" />
      <path d="M2.5 -17V17M7 -17V17" strokeDasharray="6 3" />
    </g>
  );
}

// Fixed schematic for the fictional field. All selectable paths come from its edges.
function Airfield() {
  const grid = useId();
  return (
    <>
      <defs>
        <pattern id={grid} width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M0 24V0H24" fill="none" stroke="#365564" opacity=".5" />
        </pattern>
      </defs>
      <rect width="480" height="360" fill="#10232c" />
      <rect width="480" height="360" fill={`url(#${grid})`} />
      <g fill="#283c46" stroke="#63808c" strokeWidth="1.5">
        <path d="M16 304V243H52L70 261V304Z" />
        <path d="M70 267H275V132H301V267H383V24H409V293H70" />
      </g>
      <path d="M16 81H201V12H239V81H464V119H239V348H201V119H16Z" fill="#091117" stroke="#c2d0d7" strokeWidth="2" />
      <path d="M220 49V311M58 100H422" fill="none" stroke="#9aaaaf" strokeWidth="2" strokeDasharray="11 9" />
      <g fontSize="22" fill="#f2f6fa" fontWeight="600" textAnchor="middle">
        <text x="220" y="37">18</text>
        <text x="220" y="341">36</text>
        <text x="37" y="108">09</text>
        <text x="443" y="108">27</text>
      </g>
      <HoldingMarks transform="translate(181 280)" />
      <HoldingMarks transform="translate(259 280) rotate(180)" />
      <HoldingMarks transform="translate(288 138) rotate(-90)" />
      <HoldingMarks transform="translate(396 138) rotate(-90)" />
      <HoldingMarks transform="translate(396 62) rotate(90)" />
      <g fill="#c4d3db" fontSize="19">
        <text x="16" y="331">West ramp</text>
        <path d="M34 16L25 44L34 38L43 44Z" />
        <text x="34" y="67" textAnchor="middle">N</text>
      </g>
      {[["A", 99, 241], ["A", 342, 319], ["B", 437, 219], ["C", 329, 219]].map(([letter, x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`} fill="#ffdc75">
          <rect x="-15" y="-15" width="30" height="30" rx="2" fill="#0b1219" stroke="#ffdc75" strokeWidth="2" />
          <text fontSize="22" fontWeight="600" y="8" textAnchor="middle">{letter}</text>
        </g>
      ))}
    </>
  );
}

function RouteLine({ field, actions, scripted = false }: { field: Field; actions: Attempt; scripted?: boolean }) {
  const points = [place(field, field.start).xy];
  for (const action of actions) {
    if (action.kind === "trace") points.push(place(field, edge(field, action.edge).to).xy);
  }
  const [x, y] = points.at(-1)!;
  const path = points.map(p => p.join(",")).join(" ");
  return (
    <g fill="none" strokeLinejoin="round">
      {points.length > 1 && (
        <>
          <polyline points={path} className={scripted ? styles.dash : undefined} stroke="#071015" strokeWidth={scripted ? 7 : 15} />
          <polyline points={path} className={scripted ? styles.dash : undefined} stroke={scripted ? "#82ebc4" : "var(--accent-bright)"} strokeWidth={scripted ? 4 : 12} />
        </>
      )}
      {scripted && actions.at(-1)?.kind === "stop" && (
        <rect x={x - 15} y={y - 15} width="30" height="30" stroke="#82ebc4" strokeWidth="3" />
      )}
    </g>
  );
}

export function Diagram(props: TraceProps) {
  const { field, attempt } = props;
  const { here, choices, stopped } = position(props);
  const [x, y] = here.xy;
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 text-xs text-text-dim sm:text-sm">Fictional field · Schematic · Not for navigation</figcaption>
      <svg viewBox="0 0 480 360" className="w-full rounded-xl font-mono select-none" role="img"
        aria-label="North up. Alpha runs east from West ramp across Runway 18. Charlie branches north from Alpha and ends before Runway 27. Farther east, Bravo runs north across Runway 27.">
        <Airfield />
        <g fill="#10232c" stroke="#9aafb9" strokeWidth="2">
          {field.places.map(({ id, xy }) => <circle key={id} cx={xy[0]} cy={xy[1]} r="5" />)}
        </g>
        <RouteLine field={field} actions={attempt} />
        {props.phase === "review" ? <RouteLine field={field} actions={props.reference} scripted /> : choices.map(choice => {
          const [tx, ty] = place(field, choice.to).xy;
          // Only the outer two thirds are targets so perpendicular branches
          // cannot share a tap. EditControls offers the same choices as buttons.
          return (
            <g key={choice.id} className={styles.choice} onClick={() => props.append({ kind: "trace", edge: choice.id })}>
              <circle cx={tx} cy={ty} r="10" stroke="#92e6eb" strokeWidth="3" fill="#10232c" />
              <line x1={x + (tx - x) / 3} y1={y + (ty - y) / 3} x2={tx} y2={ty} stroke="transparent" strokeWidth="72" />
            </g>
          );
        })}
        {/* Keep the learner’s endpoint legible even under a matching reference. */}
        <g fill="var(--accent-bright)" stroke="#071015" strokeWidth="3">
          {stopped
            ? <rect x={x - 12} y={y - 12} width="24" height="24" />
            : <circle cx={x} cy={y} r="9" />}
        </g>
      </svg>
      <div className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-xs text-text-dim sm:gap-x-4 sm:text-sm">
        {["Alpha", "Bravo", "Charlie"].map(name => (
          <span key={name}><span className="font-mono text-[#ffdc75]">{name[0]}</span> · {name}</span>
        ))}
        <span className="inline-flex gap-2 sm:ml-auto sm:gap-4">
          <span><span className="text-accent-bright">●</span> Position</span>
          <span><span className="text-accent-bright">■</span> Stop</span>
        </span>
      </div>
    </figure>
  );
}
