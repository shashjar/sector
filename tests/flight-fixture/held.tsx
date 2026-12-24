import { createRoot } from "react-dom/client";
import { useControlInput } from "@/app/practice/flight/ControlInput";
import { FlightRoom, type FlightControls, type FlightLesson } from "@/app/practice/flight/FlightRoom";
import type { ControlFrame } from "@/lib/practice/flight/input";
import { createSession, parked, queueLimit } from "@/lib/practice/flight/session";

type Seat = Readonly<{ brake: boolean; transmit: boolean; changes: number }>;
type Controls = FlightControls<Seat, ControlFrame>;
const neutral = { brake: false, transmit: false };
const brake = { kind: "hold", control: "brake", value: 1 } as const;
const press: ControlFrame = { source: "pointer", actions: [brake] };
// Keep a stale closure even after an attempt is unmounted.
let saved: Controls["input"];
let turn: AbortSignal | undefined;

function Panel({ input, edit, seat, editing, resume, signal, submitting }: Controls) {
  const binding = useControlInput({
    active: !!input, signal: input?.signal,
    send: frame => input?.enqueue(frame) ?? false,
    pause: () => input?.pause(),
  });
  return (
    <>
      <p>{seat.changes} changes · {seat.brake ? "braking" : "released"} · {seat.transmit ? "keyed" : "quiet"}</p>
      <p>{submitting ? "Sending" : "Not sending"}</p>
      <p>{turn?.aborted ? "Turn ended" : "Turn open"}</p>
      <button {...binding.button(brake, { t: { kind: "hold", control: "transmit", value: 1 } })}>Brake</button>
      <button onClick={editing ? resume : edit}>{editing ? "Close draft" : "Type"}</button>
      <button onClick={() => { saved = input; turn = signal; }}>Capture input</button>
      <button onClick={() => signal.addEventListener("abort", () => input?.pause(), { once: true })}>Pause on turn</button>
      <button onClick={() => {
        if (!saved?.signal.aborted || saved.enqueue(press)) throw new Error("Expired input accepted");
        saved.pause();
      }}>Late event</button>
      <button onClick={() => {
        for (let i = 0; i <= queueLimit; i++) {
          if (input?.enqueue(press) !== (i < queueLimit)) throw new Error("Unexpected queue limit");
        }
      }}>Saturate</button>
    </>
  );
}

const lesson: FlightLesson<Seat, ControlFrame, never, Seat> = {
  title: "Held input", briefing: "Brake and transmit.", retryFromEntry: true,
  start: run => createSession<Seat, ControlFrame, never>(run, {
    ...parked, world: { ...neutral, changes: 0 },
    release: world => ({ ...world, ...neutral }),
    change(world, event, tick) {
      // Force a new radio turn in the middle of a two-key hold.
      if (event.source === "step") return { world, invalidateReception: tick === 2 };
      if (event.source !== "pilot") return { world };
      for (const action of event.command.actions) {
        if (action.kind === "hold" || action.kind === "release") {
          world = { ...world, [action.control]: action.kind === "hold", changes: world.changes + 1 };
        }
      }
      return { world };
    },
  }),
  observe: world => world,
  slots: { radio: Panel, review: ({ seat }) => <p>Stopped after {seat.changes} changes</p> },
};
createRoot(document.getElementById("fixture")!).render(<FlightRoom lesson={lesson} />);
