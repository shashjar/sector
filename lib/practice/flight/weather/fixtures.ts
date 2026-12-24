import { weather } from "../fixtures/localLesson";
import { freeze } from "../fixtures/localLesson/freeze";

// Only calm is the full lesson start. The others are isolated component
// cases. UTC can roll over during authored daylight. No geographic clock.
export const calm = freeze({ startUtcSec: 18 * 3600, issues: [{ tick: 0, conditions: weather }] });
export const crosswind = freeze({
  startUtcSec: 18 * 3600,
  issues: [{ tick: 0, conditions: {
    ...weather, wind: { kind: "directional", fromTrueDeg: 360, speedKt: 10 },
  } }],
});
export const changing = freeze({
  startUtcSec: 86399,
  issues: [
    { tick: 0, conditions: weather },
    { tick: 20, conditions: {
      ...weather, revision: 2, visibilitySm: 6, altimeterInHg: 30.02,
      sky: { cover: "broken", baseFtAgl: 2200 },
      wind: { kind: "directional", fromTrueDeg: 278, speedKt: 12, gustKt: 18 },
      notice: "Birds reported near the departure end of Runway 27.",
    } },
  ],
});
