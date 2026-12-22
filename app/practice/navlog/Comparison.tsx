import { differences, type LegValues } from "@/lib/practice/navlog";
import { labels, type Comparison as CheckedLeg, type Review } from "./entry";
import { bearing, decimal, delta, display } from "./format";
import { WindPlot } from "./WindPlot";

const results: (keyof LegValues)[] = ["correction", "heading", "groundspeedKt", "minutes", "fuelGal"];

export function Comparison({ check }: { check: CheckedLeg }) {
  const { answers, triangle } = check;
  const { values, crosswindKt, headwindKt } = triangle;
  const difference = differences(answers, values);
  return (
    <>
      <p className="mt-2 text-sm leading-relaxed text-text-dim">
        {crosswindKt === 0
          ? "There’s no crosswind to correct for."
          : `Correct ${crosswindKt < 0 ? "left" : "right"} for ${decimal(Math.abs(crosswindKt))} kt of crosswind from that side.`}
        {" "}{headwindKt !== 0 && `The ${headwindKt > 0 ? "headwind" : "tailwind"} component is ${decimal(Math.abs(headwindKt))} kt.`}
      </p>
      <table aria-label="Leg comparison" className="tnum mt-4 w-full table-fixed text-right text-xs wrap-anywhere sm:text-sm">
        <thead className="text-text-dim">
          <tr className="border-b border-border-strong">
            <th scope="col" className="w-[31%] pb-2 text-left font-normal">Measure</th>
            <th scope="col" className="pb-2 font-normal">Yours</th>
            <th scope="col" className="w-[27%] pb-2 font-normal">Calculated</th>
            <th scope="col" className="pb-2 font-normal">Diff.</th>
          </tr>
        </thead>
        <tbody>
          {results.map((key) => (
            <tr key={key} className="border-b border-border">
              <th scope="row" className="py-2 pr-1 text-left font-medium">
                {labels[key][0]} <span className="block text-xs text-text-dim sm:inline">{labels[key][1]}</span>
              </th>
              <td>{display(key, answers[key])}</td>
              <td className="font-semibold text-accent-bright">{display(key, values[key])}</td>
              <td>{delta(key, difference[key])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs leading-relaxed text-text-dim">
        Difference is yours minus calculated, using unrounded values. For angles, − means left and + means right.
        Heading differences use the shortest turn. Hand plotting and rounding can give small differences.
      </p>
      <div className="mt-5 grid items-center gap-5 sm:grid-cols-[0.9fr_1fr]">
        <WindPlot check={check} />
        <Method check={check} />
      </div>
    </>
  );
}

function Method({ check }: { check: CheckedLeg }) {
  const { input, triangle } = check;
  const { values, relativeWind, crosswindKt, headwindKt, forwardKt } = triangle;
  const n = (number: number) => decimal(number, 2);
  return (
    <div className="tnum min-w-0 text-[0.8rem] leading-relaxed wrap-anywhere text-text-dim">
      <h3 className="text-sm font-medium text-text">How the numbers work</h3>
      <ol className="mt-2 grid gap-3">
        <li><b className="font-medium text-text">1 · Split the wind into components</b><br />
          {input.windKt > 0 ? <>
            Wind from {input.windFrom}°T relative to course {input.course}°T gives {n(relativeWind)}°.<br />
            Crosswind = {input.windKt} × sin({n(relativeWind)}°) ≈ {n(crosswindKt)} kt<br />
            Headwind = {input.windKt} × cos({n(relativeWind)}°) ≈ {n(headwindKt)} kt
          </> : "Calm wind has no sideways or along-course component."}
        </li>
        <li><b className="font-medium text-text">2 · Correct into the wind</b><br />
          Angle = arcsin({n(crosswindKt)} ÷ {input.tasKt}) ≈ {n(values.correction)}°<br />
          Heading = {input.course}° + ({n(values.correction)}°) ≈ {bearing(values.heading)}°T
        </li>
        <li><b className="font-medium text-text">3 · Find groundspeed</b><br />
          Forward = {input.tasKt} × cos({n(values.correction)}°) ≈ {n(forwardKt)} kt<br />
          {headwindKt < 0 ? "Add tailwind" : "Subtract headwind"}<br />
          {n(forwardKt)} {headwindKt < 0 ? "+" : "−"} {n(Math.abs(headwindKt))} ≈ {n(values.groundspeedKt)} kt
        </li>
        <li><b className="font-medium text-text">4 · Use time to find fuel</b><br />
          Time = {input.distanceNm} ÷ {n(values.groundspeedKt)} × 60 ≈ {n(values.minutes)} min<br />
          Fuel = {input.flowGph} × {n(values.minutes)} ÷ 60 ≈ {n(values.fuelGal)} US gal
        </li>
      </ol>
    </div>
  );
}

export function Blocked({ result }: { result: Extract<Review, { kind: "blocked" }> }) {
  return (
    <p className="mt-2 text-sm leading-relaxed">
      {result.reason === "crosswind"
        ? `The ${decimal(Math.abs(result.crosswindKt), 2)} kt crosswind exceeds true airspeed. Even a 90° correction cannot cancel all the drift.`
        : "After correcting for drift, there is no positive groundspeed along the course."}
      {" "}No time or fuel can be calculated for this leg. Check the wind direction, speed and true airspeed.
    </p>
  );
}
