import { expect, it } from "vitest";
import { record } from "../learning";
import { Run, flip, monitor } from "../arrivalPrep/run.fixture";
import { scanPreparation } from "./scan";

it("keeps an independent flight quiet and records an instructor question only on request", () => {
  const p = new Run();
  p.at(840);
  for (const mode of ["independent", "guided"] as const) {
    const study = record({ mode, scan: scanPreparation }, "demo", 0, 0);
    const scan = () => study.sample(p.seat, 840, "live", false, null);
    const opened = (visible: boolean) => study.guide(scan(), f => f()).show(visible);
    opened(true);
    const help = study.guide(scan(), f => f());
    const guided = mode === "guided";
    expect(help.coach.cue).toBe(guided ? "What could you prepare now?" : null);
    expect(study.review().coaching.filter(c => c.kind === "question")).toHaveLength(guided ? 1 : 0);
    expect(p.seat.calls).toEqual([]);
    expect(study.guide(study.sample(p.seat, 840, "live", true, null), f => f()).coach.cue).toBeNull();
  }
});

it("suppresses questions for radio work, simultaneous receipts, an unresolved call and flight controls", () => {
  const p = new Run();
  p.setup();
  p.at(840, monitor(true));
  expect(scanPreparation(p.seat).radio).toBe(true);
  p.at(1080);
  const both = scanPreparation(p.seat, 1078);
  expect([...(both.earlier ?? []), both.heard].map(row => row?.tick)).toEqual([1080, 1080]);
  p.at(1111, monitor(false));
  expect(scanPreparation(p.seat).task).toBeNull();
  p.at(1341);
  expect(scanPreparation(p.seat).task?.id).toBe("cruise");
  p.at(1342, { kind: "control", frame: { source: "touch", actions: [{ kind: "hold", control: "roll", value: .5 }] } });
  expect(scanPreparation(p.seat).task).toBeNull();
  p.at(1380, { kind: "control", frame: { source: "touch", actions: [{ kind: "hold", control: "roll", value: 0 }] } });
  expect(scanPreparation(p.seat).task).toBeNull();
});

it("never opens the later question from an undelivered or absent traffic resolution", () => {
  for (const trial of ["cruise", "traffic"] as const) {
    const p = new Run(trial);
    if (trial === "cruise") {
      p.at(1261, flip(1));
      p.at(1341, flip(1));
    }
    p.at(1350);
    expect(scanPreparation(p.seat).task).toBeNull();
  }
});
