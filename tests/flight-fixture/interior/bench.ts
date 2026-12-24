import { field } from "@/lib/practice/flight/fixtures/localLesson";
import { panelSample } from "@/lib/practice/flight/interior/panel";
import type { SeatSnapshot } from "@/lib/practice/flight/interior/seat";
import { coldSystems, runningSystems } from "@/lib/practice/flight/systems";
import { prepareWeather } from "@/lib/practice/flight/weather";
import { changing } from "@/lib/practice/flight/weather/fixtures";

export const jigs = ["Cold", "Ready", "Cruise", "Bank", "Approach", "Ceiling", "Yoke"] as const;
export type Jig = typeof jigs[number];

// Original static poses from the Trainer A design. These are independent
// observations, not transitions or a record of an actual flight.
export function sample(jig: Jig): SeatSnapshot {
  const cruise = jig === "Cruise" || jig === "Bank" || jig === "Ceiling";
  const approach = jig === "Approach", cold = jig === "Cold", bank = jig === "Bank";
  const weather = prepareWeather(changing);
  if (!weather.ok) throw new Error(weather.path);
  const indication = panelSample(cruise ? "cruise" : approach ? "approach" : cold ? "cold" : "ready");
  const conditions = weather.timeline[Number(jig === "Ceiling")];
  return {
    tick: conditions.tick,
    pose: {
      positionM: cruise ? [...field.landmarks.dam, 883.92] : approach ? [1800, 0, 60] : [...field.points.park, 0],
      headingTrueDeg: cruise ? 0 : approach ? 270 : 90,
      pitchDeg: cruise ? 3 : approach ? 4.798631 : 0, bankDeg: bank ? 20 : 0,
    },
    weather: conditions,
    controls: {
      ...(cold ? coldSystems() : runningSystems()).controls,
      throttle: cruise ? 0.5 : approach ? 0.1 : 0,
      flapsDeg: approach ? 20 : 0,
      parkingBrake: !cruise && !approach,
      pitch: jig === "Yoke" ? -1 : 0, roll: jig === "Yoke" ? 1 : 0,
      rudder: 0, brake: 0, trim: approach ? 0.272006 : 0, ptt: false,
    },
    indications: bank ? { ...indication, bankDeg: 20, turnRateDegPerSec: 4.54 } : indication,
  };
}
