"use client";

import { mhz } from "@/lib/practice/avionics";
import { type parked, parkedSession } from "@/lib/practice/flight/session";
import { FlightRoom, type FlightLesson } from "./FlightRoom";

// Decorative side elevation for the brief. No airport or instrument cues.
function Skyhawk() {
  return (
    <svg aria-hidden="true" className="w-full" viewBox="0 0 480 200" strokeLinejoin="round" fill="none">
      <g stroke="#283744">
        <path d="M0 175h480M64 12v176M226 12v176M434 12v176M0 98h480" strokeDasharray="3 5" />
        <path d="M36 175h406M53 171v8m11-8v8m162-8v8m208-8v8" />
      </g>
      <g stroke="#a7bfcc" strokeWidth="1.5" fill="#152631">
        <path d="M60 103q-4-32 4-47l2 47q4 32-4 47z" />
        <path d="M66 94q-15 3-18 9 4 6 18 6z" />
        <path d="M121 126l-3 37h7l2-35M195 133l19 29h7l-14-29" />
        <path d="M67 94q7-9 70-10l34-27h78l44 28 76 8q14-3 36-70h24l10 91-88 4-126 22h-74l-62-12q-21-5-22-19z" />
        <path d="M352 99l39-8 54 1 3 6-38 4zM165 60q-18-2-13-7 13-6 88 0l18 6z" />
        <path d="M144 84l28-21h8l-7 21zm42-21h33q4 0 4 4v17h-45zm44 1h18l27 20h-45z" fill="#0a121a" />
        <path d="M217 51l-7-14m208-15v-5M185 61l-16 68h55V61m-8 31h-9M84 96h22m-22 6h17m-16 6h11M140 85l-7 51m68-2h31" />
        {[122, 220].map(x => (
          <g key={x}>
            <circle cx={x} cy="164" r="11" fill="#091016" /><circle cx={x} cy="164" r="4" />
          </g>
        ))}
        <path d="M404 27h24l1 11h-29zM68 109h84l81-15h136l-133 6-78 15-87-3z" stroke="none" fill="#f0a202" />
        <path d="M189 60h6l-16 75h-6z" />
      </g>
      <text x="251" y="119" fontSize="16" fontWeight="600" letterSpacing="1" fill="#bcd3dc" className="font-mono">N734KT</text>
    </svg>
  );
}

type Parked = typeof parked.world;
type Seat = Pick<Parked, "callsign" | "position" | "station" | "transmitter" | "channelKHz" | "parkingBrake">;

function Instruments({ seat }: { seat: Seat }) {
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-4 rounded-lg border border-border-strong bg-surface p-4">
      <div>
        <p className="label">Skyhawk</p>
        <p className="mt-1 font-mono text-lg text-[#edf3f8]">{seat.callsign}</p>
      </div>
      <div>
        <p className="label">Position</p>
        <p className="mt-1 text-lg">{seat.position}</p>
        <p className="text-xs text-text-dim">{seat.parkingBrake && "Parking brake set"}</p>
      </div>
      <div className="sm:ml-auto">
        <p className="label">COM {seat.transmitter} · TX selected</p>
        <p className="mt-1 font-mono text-lg text-[#b9f4f2]">{mhz(seat.channelKHz)} <span className="text-xs">MHz</span></p>
        <p className="text-xs text-text-dim">{seat.station}</p>
      </div>
    </div>
  );
}

// SEC-044 registers the local Ground model and radio here. No lesson lookup by URL.
const west: FlightLesson<Parked, never, never, Seat> = {
  title: "Alder Bend",
  briefing: "Take the left seat of Skyhawk N734KT on the West ramp. The airplane stays parked. This preview starts paused.",
  illustration: <Skyhawk />,
  instruments: Instruments,
  start: parkedSession,
  observe: ({ callsign, position, station, transmitter, channelKHz, parkingBrake }) =>
    ({ callsign, position, station, transmitter, channelKHz, parkingBrake }),
  slots: {},
};

export function Rehearsal() {
  return <FlightRoom lesson={west} />;
}
