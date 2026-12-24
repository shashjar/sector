// Only loaded through tests/flight-fixture/mount in the intercepted tab.
import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import Cockpit from "@/app/practice/flight/interior/Cockpit";
import { jigs, sample, type Jig } from "./interior/bench";

function Fixture() {
  const [pose, choose] = useState<Jig>("Approach");
  const [mounted, mount] = useState(true);
  const seat = useMemo(() => sample(pose), [pose]);
  return (
    <main className="h-dvh overflow-auto">
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-1 border-b border-border bg-surface px-3 text-sm">
        <div><strong className="text-accent-bright">Simulation</strong> · Fictional field</div>
        <select aria-label="Condition" className="h-11 rounded bg-surface pl-1" value={pose}
          onChange={event => choose(event.target.value as Jig)}>
          {jigs.map(name => <option key={name}>{name}</option>)}
        </select>
      </header>
      {mounted && <Cockpit seat={seat} />}
      <footer className="flex flex-wrap items-center justify-between gap-2 px-3 text-sm text-text-dim">
        <p>Trainer A · Paused study view · Controls shown only</p>
        <button className="min-h-11" type="button" onClick={() => mount(!mounted)}>{mounted ? "Remove" : "Mount"}</button>
      </footer>
    </main>
  );
}
createRoot(document.getElementById("fixture")!).render(<Fixture />);
