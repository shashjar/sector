// Compositor milliseconds only. Never use this clock to advance the lesson.
export type Finish = "full" | "plain" | "economy";

export function renderBudget() {
  let level: Finish = "full";
  let last = -Infinity, quick = 0, stale = 0, pressure = 0;
  function reset() {
    level = "full";
    quick = stale = pressure = 0;
  }
  return {
    begin(now: number, inspecting: boolean): Finish {
      // One slow draw may just be setup. After repeated slow draws allow
      // deliberate control changes 0.5–1 s apart without reallocating.
      if (now - last > (pressure >= 3 ? 2000 : 400)) reset();
      return inspecting ? "full" : level;
    },
    complete(started: number, now: number, inspecting: boolean, superseded: boolean) {
      last = now;
      const cost = now - started;
      // A still inspection is intentionally full quality. It never
      // contributes to loss or recovery of the live view.
      if (inspecting) {
        stale = 0;
        return false;
      }
      stale = level === "economy" && superseded && cost > 250 ? stale + 1 : 0;
      quick = cost <= 25 ? quick + 1 : 0;
      if (cost > 34) {
        pressure++;
        if (cost > 90) level = "economy";
        else if (level === "full") level = "plain";
      } else if (quick >= 45) reset();
      // There was a newer request behind every late picture, even after
      // reducing decoration and MSAA. Do not fly on a stale view.
      return stale >= 5;
    },
  };
}
