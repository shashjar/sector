import { expect, it } from "vitest";
import baseline from "./baseline.json";
import { score } from "./metrics";

it("summarizes the reviewed production run without counting withheld results as correct", () => {
  expect(score(baseline, baseline)).toEqual([
    { field: "callsigns", positives: 6, rawTokens: 0, displayTokens: 4, correctLabels: 5, wrongLabels: 0, withheld: 1, controls: 2, falseLabels: 0 },
    { field: "runways", positives: 7, rawTokens: 0, displayTokens: 6, correctLabels: 6, wrongLabels: 0, withheld: 1, controls: 1, falseLabels: 0 },
  ]);
});

it("rejects changed or missing inputs and counts conflicting, spurious and wrong-side labels", () => {
  const next = structuredClone(baseline);
  next.find(row => row.id === "side")!.runways = ["28L"];
  next.find(row => row.id === "leading-zero")!.runways = ["1R"];
  next.find(row => row.id === "ambiguous")!.callsigns = ["N734SP"];
  next.find(row => row.id === "hold")!.callsigns.push("N124SP");
  const [callsigns, runways] = score(next, baseline);
  expect(callsigns).toMatchObject({ wrongLabels: 1, falseLabels: 1 });
  expect(runways).toMatchObject({ wrongLabels: 1, correctLabels: 6 });
  expect(() => score(next.slice(1), baseline)).toThrow("Incomplete");
  next[0].sha256 = next[1].sha256;
  expect(() => score(next, baseline)).toThrow("changed");
});
