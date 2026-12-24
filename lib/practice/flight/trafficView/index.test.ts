import { expect, it } from "vitest";
import { association, protection, targets, visualCues, type Observation, type Scan } from "./index";
import { observer, recording, studies } from "./study";

const normal = recording("E", false), gap = recording("E", true);

it("preserves a prior complete report after an interrupted word, independently of movement", () => {
  const time = 172.95;
  const complete = normal[time], cut = gap[time];
  expect(complete.caption?.text).toBe("Skyhawk 743KT, final Runway 27.");
  expect(complete.traffic.reports.at(-1)).toMatchObject({ heardTick: 3459, leg: "final" });
  expect(cut.caption?.text).toBe("Skyhawk 743KT, … Runway 27.");
  expect(cut.traffic.reports.at(-1)).toMatchObject({ heardTick: 3167, text: "Skyhawk 743KT, turning final Runway 27." });
  expect(gap[195.35].gap?.text).toBe(cut.caption?.text);
  expect(normal[195.35].caption?.text).toContain("Report traffic in sight");
  for (const study of Object.values(studies)) {
    for (const time of study.times) {
      expect(normal[time].traffic.tick).toBe(time * 20);
      expect(gap[time].traffic.tracks).toEqual(normal[time].traffic.tracks);
    }
  }
});

it("retains the old report when the current track conflicts with requested runway use", () => {
  const own = observer("final", 342.50);
  const early = recording("D", false)[342.50].traffic, late = normal[342.50].traffic;
  expect(early.reports.at(-1)?.text).toBe("Skyhawk 743KT, clear of Runway 27 at Delta.");
  expect(late.reports.at(-1)).toMatchObject({ leg: "final", heardTick: 3459 });
  expect(late.tracks[0].leg).toBe("rollout");
  expect(protection(early, own)["27"].conflict).toBeNull();
  expect(protection(late, own)["27"]).toMatchObject({ overlap: ["N743KT"], conflict: "demand" });
  expect(protection(gap[342.50].traffic, own)).toEqual(protection(late, own));
  expect(protection(late, observer("pass", 342.50))["27"].conflict).toBeNull();
  expect(() => observer("final", 315)).toThrow(RangeError);
});

it("projects no identity through targets or unseen cues and requires an explicit supported claim", () => {
  const { traffic } = normal[195.35];
  const report = traffic.reports.at(-1);
  const visible: Observation = { cue: "Middle left · A pale, winged silhouette.", limit: "shape", relativeDeg: -41, rangeM: 2816 };
  const hidden: Observation = { ...visible, cue: null, limit: "cabin" };
  const mark: Observation = { ...visible, cue: "A small, indistinct mark.", limit: "partial" };
  const scan: Scan = { targets: targets(traffic), pair: [visible, hidden] };
  expect(Object.keys(scan.targets.shapes[0]).sort()).toEqual(["headingTrueDeg", "positionM"]);
  expect(visualCues(scan)).toEqual([visible.cue]);
  expect(visualCues({ ...scan, pair: [hidden, hidden] })).toEqual([]);
  expect(visualCues(null)).toBeNull();
  expect(association(traffic, scan, "caller", report)).toBe("consistent");
  expect(association(traffic, { ...scan, pair: [visible, hidden, hidden] }, "caller", report)).toBe("unavailable");
  for (const claim of ["negative", "unsure"] as const) {
    expect(association(traffic, scan, claim, report)).toBe("unclaimed");
  }
  for (const pair of [[mark, hidden], [visible, mark], [hidden, visible], [hidden, hidden]] as const) {
    expect(association(traffic, { ...scan, pair }, "caller", report)).toBe("unresolved");
  }
  expect(association(traffic, scan, "caller")).toBe("unavailable");
  expect(association(traffic, scan, "caller", gap[195.35].traffic.reports.at(-1))).toBe("unavailable");
  for (const time of [172.95, 195.35]) {
    const stale = { ...scan, targets: targets(gap[time].traffic) };
    expect(association(traffic, stale, "caller", report)).toBe("unavailable");
  }
});
