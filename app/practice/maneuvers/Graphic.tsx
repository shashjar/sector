import { useId } from "react";
import type { ManeuverId } from "@/lib/practice/maneuvers";

const gold = "#ffbb33";
const aqua = "#92e6eb";
const descriptions: Record<ManeuverId, string> = {
  climb: "Climb profile leading into level flight",
  descent: "Descent profile leading into level flight",
  steep: "Banked wings against a level horizon",
  slow: "A level flight path with the nose slightly raised",
  "power-off": "An airplane descending on an approach-like path",
  "power-on": "An airplane climbing on a departure-like path",
  rectangle: "Overhead view of a rectangular course around a field",
  "s-turns": "Two opposing arcs crossing a vertical reference line",
  point: "A circular ground track around one reference point",
  instruments: "Simplified instrument panel with attitude, altitude and heading references",
};

function Track({ id }: { id: "point" | "s-turns" | "rectangle" }) {
  const shape = {
    rectangle: "M47 23H151Q176 23 176 48V72Q176 97 151 97H49Q24 97 24 72V48Q24 23 49 23Z",
    point: "M144 60a44 44 0 1 1 -88 0a44 44 0 1 1 88 0",
    "s-turns": "M51 16H100a22 22 0 0 1 0 44a22 22 0 0 0 0 44H149",
  }[id];
  return (
    <>
      <path d="M-8 88L72 88L92 -4M76 70L186 84L193 46M145 79L137 126M58 86V124" fill="none" stroke="#2f5862" strokeWidth="1.5" />
      {id === "s-turns" && <path d="M100 0V120" stroke={aqua} strokeWidth="2" />}
      {id === "point" && <circle cx="100" cy="60" r="4" fill={aqua} />}
      {id === "rectangle" && <rect x="48" y="42" width="104" height="36" rx="2" stroke={aqua} fill="#183d42" />}
      <path d={shape} stroke={gold} strokeWidth="2.5" strokeDasharray="5 3" fill="none" />
      <path d="M-14 -5L-8 -2L-3 -2L-5 -13L0 -13L5 -2H10Q17 0 10 2H5L0 13H-5L-3 2H-8L-14 5L-12 0Z"
        transform={`translate(${id === "s-turns" ? 76 : 100} ${id === "rectangle" ? 23 : 16})`}
        fill={gold} stroke="#0b191f" strokeWidth="2" paintOrder="stroke" />
    </>
  );
}

function Panel() {
  return (
    <g>
      <circle cx="100" cy="60" r="40" fill="#18455c" stroke="#688694" strokeWidth="2" />
      <path d="M61 60a39 39 0 0 0 78 0Z" fill="#463627" />
      <path d="M61 60H139M88 48H112M93 36H107M88 72H112M93 84H107" stroke="#d2e5e8" strokeWidth="1.3" opacity="0.8" />
      <path d="M70 60H90L100 66L110 60H130" stroke={gold} strokeWidth="4" fill="none" />
      {[25, 175].map((x) => (
        <g transform={`translate(${x} 60)`} key={x}>
          <rect x="-13" y="-36" width="26" height="72" rx="3" fill="#0b1c28" stroke="#42606a" />
          {[-24, -12, 12, 24].map((y) => <path key={y} d={`M-4 ${y}H4`} stroke="#9ebac9" />)}
          <rect x="-16" y="-6" width="32" height="12" rx="2" fill="#0b1c28" stroke={aqua} />
        </g>
      ))}
    </g>
  );
}

function Profile({ id }: { id: "power-on" | "power-off" | "climb" | "descent" | "slow" }) {
  const rising = id === "climb" || id === "power-on";
  const y = id === "slow" ? 60 : rising ? 94 : 26;
  const exit = 120 - y;
  const pitch = { climb: -23, descent: 18, slow: -8, "power-on": -28, "power-off": 9 }[id];
  return (
    <>
      <path d="M0 60H200" stroke="#5c818d" opacity=".65" />
      <path d={`M0 ${y}H17 Q27 ${y} 46 ${y + (exit - y) * 0.12}L154 ${exit - (exit - y) * 0.12} Q173 ${exit} 183 ${exit}H200`}
        stroke={aqua} strokeDasharray="5 4" strokeWidth="2" fill="none" />
      <g transform={`translate(100 60) rotate(${pitch})`} fill={gold}>
        <path d="M-40 -16L-30 -15L-20 -5L-8 -5L0 -12H15L23 -5L35 -3Q41 0 35 4L13 8L-29 3L-37 1Z" />
        <path d="M5 -10H14L19 -5H5ZM-18 0H11L-1 4H-17Z" fill="#102630" />
        <path d="M40 -13V13" stroke={gold} strokeWidth="2.5" strokeLinecap="round" />
      </g>
    </>
  );
}

export function Graphic({ id, decorative = false }: { id: ManeuverId; decorative?: boolean }) {
  const grid = useId();
  return (
    <svg viewBox="0 0 200 120" role={decorative ? undefined : "img"} aria-hidden={decorative}
      aria-label={decorative ? undefined : descriptions[id] + ", schematic"} className="w-full rounded-lg">
      <defs>
        <pattern id={grid} width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M20 0H0V20" fill="none" stroke="#638699" strokeWidth=".8" opacity=".27" />
        </pattern>
      </defs>
      <rect width="200" height="120" fill="#102630" />
      <rect width="200" height="120" fill={`url(#${grid})`} />
      {id === "instruments" ? <Panel />
        : id === "point" || id === "s-turns" || id === "rectangle" ? <Track id={id} />
          : id === "steep" ? (
            <>
              <path d="M0 60H200" stroke={aqua} strokeDasharray="5 3" strokeWidth="2" />
              <g transform="translate(100 60) rotate(-40)" fill={gold}>
                <path d="M-4 -10L-1 -30H1L4 -10M-68 -9L-10 -12H10L68 -9V-6L10 -5H-10L-68 -6Z" />
                <path d="M-40 -7L-10 8M40 -7L10 8" fill="none" stroke={gold} strokeWidth="2" />
                <path d="M-12 -7Q-9 -17 0 -17Q9 -17 12 -7V6Q10 15 0 15Q-10 15 -12 6Z" />
                <path d="M-7 -7L-4 -13H4L7 -7Z" fill="#102630" />
                <circle cy="4" r="4" fill="#102630" />
              </g>
            </>
          ) : <Profile id={id} />}
    </svg>
  );
}
