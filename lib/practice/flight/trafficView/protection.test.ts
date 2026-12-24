import { expect, it } from "vitest";
import { startNeighbors, stepNeighbors } from "../neighbors";
import { contact, protection, type Observer } from "./protection";

function own(tick: number, eastM: number, northM: number, h: number, height = 0): Observer {
  return { tick, onGround: height === 0, pose: {
    positionM: [eastM, northM, height], headingTrueDeg: h, pitchDeg: 0, bankDeg: 0,
  } };
}

it("counts nose, tail and wingtips, withholding an edge even 1 µm before a clean exit", () => {
  for (const delta of [-0.000001, 0, 0.000001]) {
    const status = !delta ? "edge" : delta > 0 ? "outside" : "overlap";
    expect(contact(own(0, -62 - delta, -260, 90).pose, "18")).toBe(status);
    expect(contact(own(0, 60 + 6.2 + delta, -260, 90).pose, "18")).toBe(status);
    expect(contact(own(0, 880, -60 - 5.4 - delta, 270).pose, "27")).toBe(status);
  }
});

it("distinguishes an oblique near miss from an actual corner overlap", () => {
  // Nose points southwest. At 3 m beyond each edge, projections on
  // east and north overlap but a 2 m nose cannot span the 4.24 m diagonal.
  for (const [offset, expected] of [[3, "outside"], [Math.SQRT2, "edge"], [1, "overlap"]] as const) {
    expect(contact(own(0, 60 + offset, 660 + offset, 225).pose, "18")).toBe(expected);
    expect(contact(own(0, 960 + offset, 60 + offset, 225).pose, "27")).toBe(expected);
  }
});

it.each(["D", "E"] as const)("independently measures every 50 ms sample including late exit %s", exit => {
  const origin = 65;
  let scene = startNeighbors(origin, exit);
  const pilot = own(origin, 880, -70, 0);
  const changes: [number, string, string][] = [];
  let previous: string | undefined;
  for (let i = 0; i <= 8051; ++i) {
    if (i) scene = stepNeighbors(scene, origin + i).neighbors;
    const result = protection(scene, { ...pilot, tick: origin + i });
    const ids = (runway: "18" | "27") => {
      const measured = result[runway];
      const occupants = [...measured.overlap, ...measured.touching].join();
      const neighbors = scene.tracks.filter(n => n.occupies.includes(runway)).map(n => n.callsign).join();
      if (measured.unknown || measured.conflict || occupants !== neighbors) throw new Error("Disagree at " + i);
      return occupants;
    };
    const a = ids("18"), b = ids("27");
    if (previous !== a + "|" + b) changes.push([i / 20, a, b]);
    previous = a + "|" + b;
  }
  expect(changes).toEqual([
    [0, "", "N347KT"], [30, "", ""], [250.45, "", "N743KT"],
    [271.70, "N743KT", "N743KT"], [278.85, "", "N743KT"],
    [exit === "D" ? 315 : 402.50, "", ""],
  ]);
});

it("detects simultaneous use independently of reports and cached occupancy", () => {
  const t = startNeighbors();
  const traffic = { ...t, tracks: [{ ...t.tracks[0], occupies: ["18" as const] }, { ...t.tracks[1], occupies: [] }] as const };
  const both = protection(traffic, own(0, 0, 0, 90));
  expect(both["18"]).toMatchObject({ overlap: ["N734KT"], conflict: null });
  expect(both["27"]).toMatchObject({ overlap: ["N734KT", "N347KT"], conflict: "simultaneous" });
  const airborne = own(0, 0, 0, 90, 0.001);
  expect(protection(traffic, airborne)["27"].conflict).toBeNull();
  expect(protection(traffic, { ...airborne, checking: "27" })["27"].conflict).toBe("demand");
  expect(protection(traffic, { ...airborne, onGround: true })["27"].unknown).toBe(true);
  expect(protection(traffic, own(1, 0, 0, 0))["27"].unknown).toBe(true);
  expect(protection(traffic, own(0, 0, 0, NaN))["27"].unknown).toBe(true);
  expect(protection(traffic, own(0, 0, 0, 0, -1))["27"].unknown).toBe(true);
});
