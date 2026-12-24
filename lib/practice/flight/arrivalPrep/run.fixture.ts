// Pilot inputs shared by independent desk checks. No production module imports this.
import type { ComControl } from "../com";
import { frame, resume, stepMs, submit } from "../session";
import {
  atis, blank, observePreparation, reviewPreparation, startPreparation,
  type Command, type Draft, type Trial,
} from ".";

export const copy: Draft = {
  values: { field: "Alder Bend", code: "Alfa", time: "1800Z", wind: "Calm", visibility: "10", sky: "Clear",
    setting: "29.92", runway: "27", notice: "Birds near river" },
  plan: "27", reason: "",
};
export const partial = { ...blank, values: { ...blank.values, setting: "29.91" }, reason: "Traffic first" };
export const com = (action: ComControl): Command => ({ kind: "instrument", action: { kind: "com", action } });
export const monitor = (on: boolean) => com({ kind: "monitor", com: 2, on });
export const flip = (n: 1 | 2) => com({ kind: "transfer", com: n });
export const stage = com({ kind: "standby", com: 1, value: "119.850" });
export const readback = "Contact Alder Bend Tower 119.850, Skyhawk 734KT";

export class Run {
  s: ReturnType<typeof startPreparation>;
  constructor(trial: Trial = "cruise") { this.s = startPreparation("demo", trial); }
  get world() { return this.s.world!; }
  get seat() { return observePreparation(this.world); }
  get review() { return reviewPreparation(this.world); }
  get com() { return this.seat.reading.readings.com; }
  get atis() { return this.seat.captions.filter(c => c.channelKHz === atis); }
  at(tick: number, ...commands: Command[]) {
    if (this.s.status !== "running") this.s = resume(this.s, 0);
    const step = () => { this.s = frame(this.s, this.s.anchor / 1000 + stepMs); };
    if (tick <= this.s.tick) throw new Error("Expected future tick");
    while (this.s.tick < tick - 1 && this.s.status === "running") step();
    if (this.s.status !== "running") throw new Error("Stopped at " + this.s.tick + " " + this.seat.stop);
    for (const c of commands) this.s = submit(this.s, this.s.ticket, c).session!;
    step();
  }
  setup() {
    this.at(40, stage);
    this.at(60, com({ kind: "tune", com: 2, dial: "kHz", direction: 1 }));
    this.at(100, flip(2));
  }
  call(text: string): Command { return { kind: "call", text, turn: this.seat.turn }; }
  save(draft = copy, deferred = false): Command { return { kind: "copy", draft, deferred, version: this.seat.notes.length }; }
  handoff(text = readback) {
    this.at(2240);
    this.at(2241, this.call(text));
    this.at(2341, flip(1));
    this.at(2400);
    this.at(2401, this.call("Alder Bend Tower, Skyhawk 734KT, inbound"));
  }
}
