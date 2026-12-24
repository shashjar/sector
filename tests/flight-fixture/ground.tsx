import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Ground } from "@/app/practice/flight/Ground";
import { changeCom, routeCom, startCom } from "@/lib/practice/flight/com";
import { changeGround, observeGround, startGround, type GroundEvent, type GroundWorld } from "@/lib/practice/flight/ground";

// Isolate the conversation. Give each source a full turn on a working
// receiver except for the one deliberate gap. No timers or inferred motion.
const com = changeCom(changeCom(startCom(), { kind: "transfer", com: 2 }), { kind: "monitor", com: 2, on: true });
const route = routeCom(com);

function exchange(state: GroundWorld, event: GroundEvent, block = false) {
  const tick = state.tick + (event.kind === "update" ? 1200 : 20);
  let next = changeGround(state, event, tick);
  for (const source of ["pilot", "ground", "atis"] as const) {
    const transmission = next.pending[source];
    if (!transmission) continue;
    const status = block ? "blocked" : "received";
    next = changeGround(next, { kind: "delivery", transmission, receipt: { status } }, next.tick + 20);
  }
  return next;
}

function Bench({ retry }: { retry: () => void }) {
  const [world, setWorld] = useState(() => exchange(startGround(), { kind: "broadcast" }));
  const [editing, edit] = useState(false);
  return (
    <main className="mx-auto grid h-dvh gap-3 overflow-y-auto" style={{ alignContent: "start", gridAutoRows: "max-content", maxWidth: 960, padding: 12 }}>
      <Ground seat={observeGround(world)} transmit={route.transmit} activity="COM 2 · MON 124.600 MHz"
        editing={editing} submitting={false} edit={() => edit(true)} cancel={() => edit(false)} resume={() => edit(false)}
        send={command => {
          setWorld(exchange(world, command.kind === "copy" ? command : { ...command, channelKHz: route.transmit!.channelKHz }));
          edit(false);
          return true;
        }} />
      <fieldset disabled={editing} className="flex min-w-0 flex-wrap gap-2 text-sm text-text-dim [&>button]:min-h-11">
        <legend>Scenario steps</legend>
        <button onClick={() => setWorld(exchange(world, { kind: "update" }))}>Next issue</button>
        <button onClick={() => setWorld(exchange(world, { kind: "broadcast" }))}>Hear ATIS</button>
        <button onClick={() => setWorld(exchange(world, { kind: "amend", revision: "G2" }, true))}>Block amendment</button>
        <button onClick={retry}>Try again</button>
      </fieldset>
    </main>
  );
}

function Fixture() {
  const [attempt, setAttempt] = useState(1);
  return <Bench key={attempt} retry={() => setAttempt(attempt + 1)} />;
}
createRoot(document.getElementById("fixture")!).render(<Fixture />);
