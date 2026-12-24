import { describe, expect, it } from "vitest";
import { callHandoff, changeCom, hearHandoff, receiveCom, routeCom, startCom, type ComState } from "./com";

const ready = startCom();
const ground = { station: "Alder Bend Ground", channelKHz: 121700 };
const original = routeCom(ready);
const staged = changeCom(ready, { kind: "standby", com: 1, value: "119.85" });
const transfer = (state: ComState, com: 1 | 2 = 1) => changeCom(state, { kind: "transfer", com });
const tower = transfer(staged);
const ack = "Contact Tower 119.85, Skyhawk 734KT";
const checkIn = "Alder Bend Tower, Skyhawk 734KT, holding short of Runway 27 at Bravo.";
function assignment(mode = "contact") {
  return { ...ground, text: "Skyhawk 734KT, " + mode + " Alder Bend Tower one one niner point eight fife." };
}

describe("Trainer A COM tuning", () => {
  it("keeps both paths on Ground until transfer, with no automatic swap back", () => {
    expect(original).toEqual({
      transmit: { com: 1, channelKHz: 121700 }, receive: [{ com: 1, channelKHz: 121700, generation: 0 }],
    });
    expect(staged.radio[1].standby).toBe("119.850");
    expect(routeCom(staged)).toEqual(original);
    expect(tower.radio[1]).toEqual({ active: 119850, standby: "121.700" });
    expect(routeCom(tower).transmit).toEqual({ com: 1, channelKHz: 119850 });
    expect(transfer(tower).radio).toEqual(staged.radio);
  });

  it.each(["", "119.", "119.849", "119.8500", "1198500", "119.851", "119.85 MHz", "117.975", "137.000", "1e2"])(
    "rejects %j without changing either committed channel", value => {
      expect(changeCom(staged, { kind: "standby", com: 1, value })).toBe(staged);
    });

  it("wraps each independent dial at both edges and never moves the active channel", () => {
    const high = changeCom(ready, { kind: "standby", com: 2, value: "136975" });
    for (const dial of ["MHz", "kHz"] as const) {
      const wrapped = changeCom(high, { kind: "tune", com: 2, dial, direction: 1 });
      expect(wrapped.radio[2]).toEqual({ active: 119850, standby: dial === "MHz" ? "118.975" : "136.000" });
      expect(changeCom(wrapped, { kind: "tune", com: 2, dial, direction: -1 })).toEqual(high);
    }
  });

  it("stages destination ATIS in cruise, hears it after transfer and MON 2, keeps the working TX", () => {
    const cruise = startCom("cruise");
    const tuned = changeCom(cruise, { kind: "tune", com: 2, dial: "kHz", direction: 1 });
    const active = transfer(tuned, 2);
    const listening = changeCom(active, { kind: "monitor", com: 2, on: true });
    expect(tuned.radio[2]).toEqual({ active: 119850, standby: "124.600" });
    expect(routeCom(active)).toEqual(routeCom(cruise));
    expect(routeCom(listening)).toEqual({
      transmit: { com: 1, channelKHz: 122450 },
      receive: [{ com: 1, channelKHz: 122450, generation: 0 }, { com: 2, channelKHz: 124600, generation: 0 }],
    });
    expect(receiveCom(listening, routeCom(active), 124600)).toEqual([]);
    expect(receiveCom(listening, routeCom(listening), 124600)).toHaveLength(1);
  });

  it("retains committed channels on loss of power and distinguishes physical controls from electronic keys", () => {
    const dark = changeCom(staged, { kind: "power", powered: false });
    expect(routeCom(dark)).toEqual({ transmit: null, receive: [] });
    expect(transfer(dark)).toBe(dark);
    expect(changeCom(dark, { kind: "tune", com: 1, dial: "MHz", direction: 1 })).toBe(dark);
    expect(changeCom(dark, { kind: "standby", com: 1, value: "124.600" })).toBe(dark);
    expect(changeCom(dark, { kind: "monitor", com: 1, on: true })).toBe(dark);
    const selected = changeCom(dark, { kind: "mic", com: 2 });
    const restored = changeCom(selected, { kind: "power", powered: true });
    expect(restored.radio).toEqual(staged.radio);
    expect(routeCom(restored).transmit).toEqual({ com: 2, channelKHz: 119850 });
  });

  it("never treats malformed controls at a JS boundary as a transfer or a valid setting", () => {
    for (const action of [
      null, "", { kind: "unknown", com: 1 }, { kind: "transfer" }, { kind: "transfer", com: 3 },
      { kind: "transfer", com: "1" }, { kind: "mic", com: null }, { kind: "standby", com: 1, value: 124600 },
      { kind: "tune", com: 1, dial: "MHz", direction: 2 }, { kind: "tune", com: 1, dial: "kHz", direction: 0.5 },
      { kind: "tune", com: 1, dial: "Hz", direction: 1 }, { kind: "volume", volume: "0" },
      { kind: "monitor", com: 2, on: 1 }, { kind: "power", powered: "off" }, { kind: "receiver", com: 1 },
    ]) {
      expect(changeCom(staged, action as Parameters<typeof changeCom>[1])).toBe(staged);
    }
  });

  it.each([-1, 101, 0.5, NaN])("rejects volume %j outside the modeled detents", volume => {
    expect(changeCom(ready, { kind: "volume", volume })).toBe(ready);
  });
});

describe("interrupted reception", () => {
  it("does not resurrect a pending response on returning to Ground", () => {
    const back = transfer(tower);
    expect(receiveCom(tower, original, 121700)).toEqual([]);
    expect(receiveCom(back, original, 121700)).toEqual([]);
    expect(receiveCom(back, routeCom(back), 121700)).toHaveLength(1);
    expect(hearHandoff(back, original, assignment())).toBeNull();
    expect(hearHandoff(back, routeCom(back), assignment())).toMatchObject({ mode: "contact" });
  });

  it("keeps the transmitter at zero volume or on receiver loss, drops missed calls on recovery", () => {
    const muted = changeCom(ready, { kind: "volume", volume: 0 });
    const failed = changeCom(ready, { kind: "receiver", com: 1, available: false });
    for (const state of [muted, failed]) expect(routeCom(state)).toEqual({ transmit: original.transmit, receive: [] });
    for (const state of [
      changeCom(muted, { kind: "volume", volume: 35 }),
      changeCom(failed, { kind: "receiver", com: 1, available: true }),
      changeCom(changeCom(ready, { kind: "power", powered: false }), { kind: "power", powered: true }),
      changeCom(changeCom(ready, { kind: "mic", com: 2 }), { kind: "mic", com: 1 }),
    ]) {
      expect(receiveCom(state, original, 121700)).toEqual([]);
      expect(receiveCom(state, routeCom(state), 121700)).toHaveLength(1);
    }
    expect(receiveCom(changeCom(ready, { kind: "volume", volume: 1 }), original, 121700)).toHaveLength(1);
  });

  it("keeps a continuous path on a second receiver, never gives it earlier words", () => {
    const both = changeCom(tower, { kind: "monitor", com: 2, on: true });
    const source = routeCom(both);
    expect(source.receive).toHaveLength(2);
    const back = transfer(both);
    expect(receiveCom(back, source, 119850)).toEqual([{ com: 2, channelKHz: 119850, generation: 0 }]);
    expect(receiveCom(back, routeCom(tower), 119850)).toEqual([]);
    const lost = changeCom(back, { kind: "monitor", com: 2, on: false });
    expect(receiveCom(changeCom(lost, { kind: "monitor", com: 2, on: true }), source, 119850)).toEqual([]);
  });
});

describe("a Ground handoff at the 27 hold", () => {
  const contact = hearHandoff(ready, original, assignment())!;
  const acknowledged = callHandoff(staged, contact, ack);
  it("requires the addressed instruction, acknowledgment on Ground, then a separate Tower check-in", () => {
    expect(contact).toEqual({ phase: "assigned", mode: "contact" });
    expect(callHandoff(tower, contact, checkIn)).toBe(contact);
    expect(acknowledged).toEqual({ phase: "acknowledged", mode: "contact" });
    expect(callHandoff(staged, acknowledged, checkIn)).toBe(acknowledged);
    const reached = callHandoff(tower, acknowledged, checkIn);
    expect(reached.phase).toBe("checked-in");
    expect(callHandoff(tower, reached, checkIn)).toBe(reached);
    expect(receiveCom(transfer(tower), routeCom(tower), 119850)).toEqual([]);
  });

  it("can listen without keying Tower and never checks in on a monitor instruction", () => {
    const monitor = hearHandoff(ready, original, assignment("monitor"))!;
    expect(callHandoff(ready, monitor, ack)).toBe(monitor);
    const accepted = callHandoff(ready, monitor, "N734KT, monitor Tower 119.85");
    expect(accepted).toEqual({ phase: "acknowledged", mode: "monitor" });
    const listening = changeCom(ready, { kind: "monitor", com: 2, on: true });
    expect(receiveCom(listening, routeCom(listening), 119850)).toHaveLength(1);
    expect(routeCom(listening).transmit).toEqual(original.transmit);
    expect(callHandoff(tower, accepted, checkIn)).toBe(accepted);
  });

  it("does not confuse monitoring Ground with talking to Ground and recovers by selecting MIC 1", () => {
    const listening = changeCom(changeCom(ready, { kind: "monitor", com: 1, on: true }), { kind: "mic", com: 2 });
    expect(hearHandoff(listening, original, assignment())).toEqual(contact);
    expect(callHandoff(listening, contact, ack)).toBe(contact);
    const corrected = changeCom(listening, { kind: "mic", com: 1 });
    expect(callHandoff(corrected, contact, ack)).toEqual(acknowledged);
  });

  it("rejects other stations, unknown aircraft and a controller turn on the wrong frequency", () => {
    for (const replacement of [{ station: "Birch Ground" }, { channelKHz: 119850 },
      { text: "N743KT, contact Tower 119.85" }, { text: "Contact Tower 119.85" },
      { text: "Skyhawk 734KT, contact Tower 119.85?" }, { text: "N734KT, contact Birch Tower 119.85" }]) {
      expect(hearHandoff(ready, original, { ...assignment(), ...replacement })).toBeNull();
    }
  });

  it.each(["Monitor Tower 119.85", "Contact Ground 119.85", "Contact Tower 119.8", "Unable contact Tower 119.85",
    "Contact Tower 119.85?", "Negative contact Tower 119.85", "Contact Tower 119.85, with Charlie"])(
    "withholds acknowledgment for %s", words => {
      expect(callHandoff(staged, contact, words + ", N734KT")).toBe(contact);
    });

  it.each(["Tower N743KT, holding short 27", "Ground N734KT, holding short 27", "Tower N734KT, holding short 27L",
    "Tower N734KT, holding short 27 at Alpha", "Tower N734KT, cross 27", "Tower N734KT, holding short 27?"])(
    "withholds check-in credit for %s", words => {
      expect(callHandoff(tower, acknowledged, words)).toBe(acknowledged);
    });
});
