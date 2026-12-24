import { scheduleAirtime, type Airtime } from "../airtime";
import type { ComState } from "../com";
import { weather } from "../fixtures/localLesson";
import { prepareWeather } from "../weather";
import { services } from "./copper/field";

// Fictional daylight issue. Both fields say Alfa, but the report and
// the carrier belong only to Copper Lake. Never infer a copy from tuning.
const result = prepareWeather({ startUtcSec: 18 * 3600, issues: [
  { tick: 0, conditions: { ...weather, notice: "Lake activity north of the field." } },
] });
if (!result.ok) throw new Error(result.path);
export const copperIssue = result.timeline[0];
const { time, altimeterInHg, runway, notice } = copperIssue.report;
export const copperBroadcastText = "Copper Lake information Alfa. " + time + ". Wind calm. Visibility ten. Sky clear. Altimeter "
  + altimeterInHg!.toFixed(2) + ". Runway " + runway + ". " + notice;

export function copperBroadcast(air: Airtime, tick: number, com: ComState): Airtime {
  if (tick % 240 !== 1) return air;
  return scheduleAirtime(air, {
    id: (air.lastId.atis ?? 0) + 1, source: "atis", channelKHz: services.atis.channelKHz, tick, text: copperBroadcastText,
  }, com);
}
