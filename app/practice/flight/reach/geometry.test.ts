import { afterAll, describe, expect, it } from "vitest";
import { Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector2, Vector3 } from "three";
import { inspection, lowerControls, panelOrigin, panelRake } from "@/lib/practice/flight/interior/inspection";
import { scan, setCabinCamera, viewport, type Body } from "@/lib/practice/flight/projection";
import { grip } from "@/lib/practice/flight/reach";
import { contact, type Contact, type Hardware, type Local } from "@/lib/practice/flight/reach/contact";
import { sample } from "@/tests/flight-fixture/interior/bench";
import { createHardware } from "../interior/hardware";
import { cabinLining, fascia } from "../interior/enclosure";
import { firstSurface } from "../outside/describe";

const hardware = createHardware();
const ready = sample("Ready").controls;
const panel = new Mesh(fascia(), new MeshBasicMaterial());
panel.position.copy(panelOrigin);
panel.rotation.x = panelRake;
const scene = new Group().add(panel, hardware.group);
const lining = cabinLining().join(scene, panel.material, "Cabin");
afterAll(() => {
  hardware.dispose();
  panel.geometry.dispose();
  panel.material.dispose();
  lining.geometry.dispose();
});

const lean: Body = [0.06, -0.15, 1.64];
const pedals: Body = [0.09, -0.28, 1.70];
function pick(id: Hardware, where: Local, eye = scan.eyeM, controls = ready, phone = false,
  frame?: typeof lowerControls[number]) {
  hardware.update(controls);
  scene.updateMatrixWorld(true);
  const area = phone ? viewport(296, 408) : viewport(960, 600);
  const camera = new PerspectiveCamera();
  const part = hardware.group.children.flatMap(item => [item, ...item.children])
    .find(item => item.userData.control === id)!;
  const target = part.localToWorld(new Vector3(...where));
  const lens = inspection(frame ?? lowerControls[2], eye, area);
  if (frame) area.focal = lens.focalPx;
  setCabinCamera(camera, lens.look, area);
  // Unframed checks aim a ray directly at the real solid. A named
  // inspection must also put that ray inside the presented image.
  const ndc = target.project(camera);
  if (frame) expect(Math.max(Math.abs(ndc.x), Math.abs(ndc.y), Math.abs(ndc.z))).toBeLessThan(1);
  const hit = firstSurface(camera, scene, new Vector2(ndc.x, ndc.y));
  if (!hit) throw new Error("Missing solid " + id);
  return contact(hit, camera, area, { x: 33, y: 85 })!;
}

function drag(hit: Contact, c = ready, canStart = true) {
  const result = grip(hit, c, false, canStart);
  if (!("drag" in result) || !result.drag) throw new Error("No travel on " + hit.control);
  return (to: Local) => result.drag!(hit.screen(to))[0];
}

describe("Reaching the first visible surface", () => {
  it.each([false, true])("leans around hardware without removing it, phone %s", phone => {
    const [, feet, switches, , floor] = lowerControls;
    const cold = sample("Cold").controls;
    expect(switches.leanEyeM).toEqual(lean);
    expect(feet.leanEyeM).toEqual(pedals);
    expect(floor.leanEyeM).toEqual([0.05, -0.15, 1.655]);
    const key = (y: number, eye: Body) => pick("ignition", [0, y, 0.028], eye, cold, phone, switches);
    expect(key(-0.008, scan.eyeM).control).toBe("fixed");
    expect(key(-0.008, switches.leanEyeM).control).toBe("ignition");
    // The shaft still masks the far end of the angled key.
    expect(key(0.011, switches.leanEyeM).control).toBe("fixed");
    for (const id of ["leftPedal", "rightPedal"] as const) {
      expect(pick(id, [0, 0, 0.01], scan.eyeM, cold, phone, feet).control).toBe("yoke");
      for (const y of [0, 0.04]) {
        expect(pick(id, [0, y, 0.01], feet.leanEyeM, cold, phone, feet).control).toBe(id);
      }
    }
    // At full push the ray meets the bar 73 mm left and 73 mm below
    // its pivot. Turning the wheel left 45° masks the pedal again.
    const moved = { ...cold, pitch: -1, roll: -0.5 };
    expect(pick("leftPedal", [0, 0, 0.01], feet.leanEyeM, moved, phone, feet).control).toBe("yoke");
    const valve = (eye: Body, fuelValve: boolean) =>
      pick("fuelValve", [0, 0.009, -0.015], eye, { ...cold, fuelValve }, phone, floor);
    expect(valve(scan.eyeM, false).control).toBe("trim");
    for (const open of [false, true]) expect(valve(floor.leanEyeM, open).control).toBe("fuelValve");
  });

  it("blocks the ignition center behind the shaft, but permits a lean", () => {
    const hidden = pick("ignition", [0, 0, 0]);
    expect(hidden.control).toBe("fixed");
    expect(grip(hidden, ready, false)).toHaveProperty("unavailable");
    const key = pick("ignition", [0, 0.007, 0.028], lean);
    expect(key.control).toBe("ignition");
    expect(grip(key, { ...ready, ignition: "start" }, false)).toHaveProperty("unavailable");
    const rotate = drag(key);
    const [x, y, z] = key.point;
    expect(rotate([y, -x, z])).toEqual({ kind: "hold", control: "start", value: 1 });
    expect(rotate([x, y, z])).toEqual({ kind: "set", control: "ignition", value: "run" });
    expect(rotate([-y, x, z])).toEqual({ kind: "set", control: "ignition", value: "off" });
  });

  it("lets a pilot turn the key off at shutdown without reaching Start", () => {
    const key = pick("ignition", [0, 0.007, 0.028], lean);
    const rotate = drag(key, ready, false);
    const [x, y, z] = key.point;
    expect(rotate([y, -x, z])).toEqual({ kind: "set", control: "ignition", value: "run" });
    expect(drag(key, ready, false)([-y, x, z])).toEqual({ kind: "set", control: "ignition", value: "off" });
  });

  it("can return from a partial rotation and cannot press START by crossing the axis", () => {
    const key = pick("ignition", [0, 0.006, 0.028], lean);
    const rotate = drag(key);
    const [x, y, z] = key.point;
    expect(rotate([0, 0, z])).toMatchObject({ value: "run" });
    expect(rotate([-x, -y, z])).toMatchObject({ value: "run" });
    // Cross straight back without a sample at the center.
    expect(rotate([x, y, z])).toMatchObject({ value: "run" });
  });

  it("distinguishes the two ends of a rocker and rechecks the same moving part on release", () => {
    const top = pick("battery", [0, 0.006, 0.005]);
    const bottom = pick("battery", [0, -0.006, 0.005]);
    const neighbor = pick("alternator", [0, 0.006, 0.005]);
    const next = grip(top, ready, false);
    if (!("sameTarget" in next)) throw new Error("Missing tap");
    expect(next.initial).toEqual([{ kind: "set", control: "battery", value: true }]);
    expect(next.sameTarget!(top)).toBe(true);
    expect(next.sameTarget!(neighbor)).toBe(false);
    expect(next.sameTarget!(bottom)).toBe(false);
    expect(grip(bottom, ready, false)).toMatchObject({ initial: [{ value: false }] });
  });

  it("projects throttle in meters and freezes its axis across changing frame transforms", () => {
    for (const eye of [scan.eyeM, lean]) {
      for (const phone of [false, true]) {
        const hit = pick("throttle", [0, 0, 0.013], eye, ready, phone);
        const move = drag(hit);
        hardware.update({ ...ready, throttle: 1 });
        scene.updateMatrixWorld(true);
        const [x, y, z] = hit.point;
        for (const amount of [-0.4, 0, 0.25, 0.63, 1, 1.5]) {
          const result = move([x, y, z - amount * 0.08]);
          expect(result).toMatchObject({ kind: "set", control: "throttle" });
          expect("value" in result && result.value).toBeCloseTo(Math.max(0, Math.min(1, amount)), 6);
        }
      }
    }
  });

  it("separates adjacent levers, including pulls and flap detents", () => {
    for (const [control, delta, value] of [
      ["mixture", 0.08, "cutoff"], ["parkingBrake", -0.03, false],
    ] as const) {
      const hit = pick(control, [0, 0, 0.01]);
      const [x, y, z] = hit.point;
      expect(drag(hit)([x, y, z + delta])).toEqual({ kind: "set", control, value });
    }
    const flap = pick("flapsDeg", [0, 0, 0.009]);
    const [x, y, z] = flap.point;
    const move = drag(flap);
    for (const value of [10, 20, 10, 0]) {
      expect(move([x, y - value * 0.002, z])).toEqual({ kind: "set", control: "flapsDeg", value });
    }
  });

  it("links both toes, protects the hidden pedal and leaves a yoke assist in command", () => {
    const hidden = pick("leftPedal", [0, 0, 0]);
    expect(hidden.control).toBe("yoke");
    expect(grip(hidden, ready, true)).toHaveProperty("unavailable");
    const gripAt = (id: Hardware, height: number) => grip(pick(id, [0, height, 0.01], pedals), ready, false);
    for (const id of ["leftPedal", "rightPedal"] as const) {
      expect(gripAt(id, 0.04)).toMatchObject({ initial: [{ control: "brake", value: 1 }] });
      expect(gripAt(id, 0)).toMatchObject({ initial: [{ control: "rudder", value: id === "leftPedal" ? -1 : 1 }] });
    }
    expect(grip(pick("transmit", [0, 0, 0.002]), ready, true)).toMatchObject({ initial: [{ control: "transmit" }] });
  });

  it("turns trim through a full revolution without wrapping, and operates the separate fuel handle", () => {
    const hit = pick("trim", [0, 0, 0.059]);
    const [x, y, z] = hit.point;
    const move = drag(hit);
    for (let step = 1; step <= 26; step++) {
      const angle = step * Math.PI / 12;
      const action = move([x, y * Math.cos(angle) - z * Math.sin(angle), y * Math.sin(angle) + z * Math.cos(angle)]);
      expect(action).toEqual({ kind: "set", control: "trim", value: Math.min(1, step / 24) });
    }
    const fuel = pick("fuelValve", [0, 0.009, -0.015], lean);
    const [a, b, c] = fuel.point;
    expect(drag(fuel)([c, b, -a])).toEqual({ kind: "set", control: "fuelValve", value: false });
  });
});
