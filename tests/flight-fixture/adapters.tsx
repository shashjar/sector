// No browser voice or scenario load. Registration is held open until the
// test deliberately resolves the pending adapter, including after teardown.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { FlightRoom, type FlightLesson } from "@/app/practice/flight/FlightRoom";
import { parked, parkedSession } from "@/lib/practice/flight/session";
import { adapter, type Listener } from "@/lib/practice/flight/session/adapters";

type World = typeof parked.world;
const pending: (() => void)[] = [];
const log: string[] = [];
let interruption: "blur" | "pagehide" | undefined;
const root = createRoot(document.getElementById("fixture")!);
Reflect.set(window, "adapterTest", {
  interrupt: (type: typeof interruption) => { interruption = type; },
  log, next: () => pending.shift()?.(), unmount: () => root.unmount(),
});
let sequence = 0;
function Surface() {
  const [failure, breakSurface] = useState(false);
  if (failure) throw new Error("Synthetic station failure");
  return <button onClick={() => breakSurface(true)}>Lose station</button>;
}
const failAt = Reflect.get(window, "flightStation");
const lesson: FlightLesson<World, never, never, string> = {
  title: "Local fixture", briefing: "A stationary airplane.", start: parkedSession,
  observe: world => world.position, retryFromEntry: true,
  adapters: {
    variant: adapter((world: World) => world.position, ({ branch }) => {
      const id = ++sequence;
      log.push(`enter ${id} branch ${branch}`);
      if (interruption) {
        const type = interruption;
        interruption = undefined;
        window.dispatchEvent(new Event(type));
      }
      return {
        read: (_, tick) => log.push(`variant ${id} tick ${tick}`),
        dispose: () => log.push(`end ${id}`),
      };
    }),
    voice: adapter((world: World) => world.transmitter, ({ signal }) => {
      const id = sequence;
      signal.addEventListener("abort", () => log.push(`abort ${id}`), { once: true });
      return new Promise<Listener<number>>(resolve => pending.push(() => resolve({
        read: (_, tick) => log.push(`voice ${id} tick ${tick}`),
        dispose: () => log.push(`close ${id}`),
      })));
    }),
  },
  workspace: failAt === "Cockpit" ? Surface : undefined,
  slots: {
    radio: failAt === "Radio" ? Surface : ({ seat, editing, edit, resume }) => <>
      <p>{seat}</p>
      {editing ? <button onClick={resume}>Finish edit</button> : <button onClick={edit}>Type note</button>}
    </>,
    review: ({ tick }) => <p>Review tick {tick}</p>,
  },
};

root.render(<FlightRoom lesson={lesson} />);
