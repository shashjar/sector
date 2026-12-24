// Private Playwright entry via tests/flight-fixture/mount. Never a route.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import type { Pose } from "@/lib/practice/flight/projection";
import { field } from "@/lib/practice/flight/fixtures/localLesson";
import { prepareWeather } from "@/lib/practice/flight/weather";
import { changing } from "@/lib/practice/flight/weather/fixtures";
import OutsideView from "@/app/practice/flight/outside/OutsideView";

const prepared = prepareWeather(changing);
if (!prepared.ok) throw new Error(prepared.path);
const weather = prepared.timeline;
const poses: Record<string, Pose> = {
  Ramp: { positionM: [...field.points.park, 0], headingTrueDeg: 90, pitchDeg: 0, bankDeg: 0 },
  Hold: { positionM: [-95, -260, 0], headingTrueDeg: 90, pitchDeg: 0, bankDeg: 0 },
  Stop: { positionM: [...field.points.west, 0], headingTrueDeg: 90, pitchDeg: 0, bankDeg: 0 },
  Fork: { positionM: [212.2, -260, 0], headingTrueDeg: 90, pitchDeg: 0, bankDeg: 0 },
  Lineup: { positionM: [...field.points.line27, 0], headingTrueDeg: 270, pitchDeg: 0, bankDeg: 0 },
  Downwind: { positionM: [...field.pattern.midpoint, 304.8], headingTrueDeg: 90, pitchDeg: 1, bankDeg: 0 },
  Final: { positionM: [...field.pattern.final, 154], headingTrueDeg: 270, pitchDeg: 4.8, bankDeg: 0 },
  Approach: { positionM: [1400, 0, 38], headingTrueDeg: 270, pitchDeg: 4.8, bankDeg: 0 },
  Flare: { positionM: [711.498, 0, 2.462709], headingTrueDeg: 270, pitchDeg: 4.798631, bankDeg: 0 },
  Bank: { positionM: [1330, -1800, 304.8], headingTrueDeg: 320, pitchDeg: 3, bankDeg: -22 },
  Outbound: { positionM: [-6000, 0, 750], headingTrueDeg: 270, pitchDeg: 3, bankDeg: 0 },
};

function Fixture() {
  const [pose, select] = useState("Ramp");
  const [distance, sample] = useState(500);
  const [mounted, mount] = useState(true);
  const [changed, change] = useState(false);
  const [review, show] = useState(false);
  const approach: Pose = { ...poses.Approach, positionM: [900 + distance, 0, 12 + distance * Math.tan(Math.PI / 60)] };
  return (
    <main className="h-dvh overflow-auto">
      <header className="flex min-h-11 flex-wrap items-center gap-x-4 px-3 text-sm">
        <strong className="text-accent-bright">Simulation</strong> Fictional field
        <select aria-label="Position" value={pose} onChange={event => select(event.target.value)} className="ml-auto bg-surface">
          {Object.keys(poses).map(name => <option key={name}>{name}</option>)}
        </select>
      </header>
      {mounted && <OutsideView pose={pose === "Approach" ? approach : poses[pose]} weather={weather[Number(changed)]} review={review} />}
      <footer className="flex flex-wrap items-center gap-4 px-3 text-sm">
        <button type="button" className="min-h-11" onClick={() => change(!changed)}>Change weather</button>
        <button type="button" className="min-h-11" onClick={() => show(!review)}>Review</button>
        <button type="button" className="min-h-11" onClick={() => mount(!mounted)}>{mounted ? "Remove" : "Mount"}</button>
        {pose === "Approach" && <input aria-label="Distance" type="range" min="100" max="2800" value={distance}
          onChange={event => sample(event.target.valueAsNumber)} />}
      </footer>
    </main>
  );
}

createRoot(document.getElementById("fixture")!).render(<Fixture />);
