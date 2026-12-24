import { Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector2, Vector3 } from "three";
import { afterAll, describe, expect, it } from "vitest";
import { panelOrigin, panelRake, parts } from "@/lib/practice/flight/interior/inspection";
import { cabinPoint, scan, type Body } from "@/lib/practice/flight/projection";
import { sample } from "@/tests/flight-fixture/interior/bench";
import { firstSolid } from "../outside/describe";
import { cabinLining, fascia } from "./enclosure";
import { createHardware } from "./hardware";

const hardware = createHardware();
const controls = sample("Ready").controls;
const panel = new Mesh(fascia(), new MeshBasicMaterial());
const lining = cabinLining().join(new Group(), panel.material, "Cabin");
panel.position.copy(panelOrigin);
panel.rotation.x = panelRake;
panel.updateMatrixWorld(true);
afterAll(() => {
  hardware.dispose();
  panel.geometry.dispose();
  lining.geometry.dispose();
  panel.material.dispose();
});

function firstHit(target: Body, eye = scan.eyeM) {
  hardware.group.updateMatrixWorld(true);
  const start = cabinPoint(eye);
  return new Raycaster(start, cabinPoint(target).sub(start).normalize())
    .intersectObjects([hardware.group, panel, lining])[0]?.object.name;
}

describe("solid hardware, Trainer A deck revision 1", () => {
  it("has real openings with a continuous surface between the six primary gauges", () => {
    const normal = new Vector3(0, 0.2, 1).normalize();
    const probe = (r: number, u: number) => {
      const origin = cabinPoint([0.56 + 0.20 * (u - 1.1), r, u]).addScaledVector(normal, 0.1);
      return new Raycaster(origin, normal.clone().negate()).intersectObject(panel)[0];
    };
    for (const { r, u } of parts) expect(probe(r, u)).toBeUndefined();
    for (const r of [-0.34, -0.22, -0.10]) {
      for (const u of [1.25, 1.31, 1.37]) expect(probe(r, u).distance).toBeCloseTo(0.1, 5);
    }
  });

  it("blocks the key with the rotated crossbar, then the shaft before the center clears", () => {
    hardware.update(sample("Yoke").controls);
    const key = [0.515, -0.28, 0.99] as const;
    expect(firstHit(key)).toBe("Yoke");
    expect(firstHit(key, [0, -0.18, 1.70])).toBe("Yoke shaft");
    expect(firstHit(key, [0.06, -0.15, 1.64])).toBe("Ignition");
  });

  it("requires a lean to see the pedal behind the yoke and valve behind trim", () => {
    hardware.update(controls);
    const pedal = [0.55, -0.39, 0.66] as const;
    expect(firstHit(pedal)).toBe("Yoke");
    expect(firstHit(pedal, [0.09, -0.28, 1.70])).toBe("Left pedal");
    const fuel = [0.20, 0.08, 0.72] as const;
    expect(firstHit(fuel)).toBe("Trim wheel");
    expect(firstHit(fuel, [0.05, -0.15, 1.655])).toBe("Fuel selector");
  });

  it("moves the wheel and transmit switch together, leaving the throttle and mixture independent", () => {
    hardware.update({ ...controls, pitch: 1, roll: 1, ptt: true, throttle: 0, mixture: "run",
      rudder: 1, brake: 1, trim: 1, flapsDeg: 20, parkingBrake: false });
    const object = (name: string) => hardware.group.getObjectByName(name)!;
    const origin = object("Transmit button").getWorldPosition(new Vector3());
    expect(origin.distanceTo(cabinPoint([0.254, -0.19, 1.215]))).toBeLessThan(0.0001);
    expect(object("Throttle").position.z).toBe(-0.445);
    expect(object("Mixture").position.z).toBe(-0.525);
    expect(object("Flap selector").position.y).toBeCloseTo(0.95);
    expect(object("Right pedal").position.z).toBeCloseTo(-0.60);
    expect(object("Left pedal").position.z).toBeCloseTo(-0.50);
    expect(object("Left pedal").rotation.x).toBeCloseTo(-Math.PI / 12);
    const up = object("Trim position").position.y;
    hardware.update({ ...controls, trim: -1 });
    expect(object("Trim position").position.y - up).toBeCloseTo(0.072);
  });

  it("does not pick a hidden control or one behind a solid, but passes clear layers", () => {
    const camera = new PerspectiveCamera();
    const scene = new Group();
    const hidden = new Group();
    hidden.visible = false;
    const part = () => {
      const body = new Mesh(panel.geometry, panel.material);
      body.position.x = 0.10; // keep the ray on solid metal between cutouts
      return body;
    };
    const front = part(), face = part(), back = part();
    front.position.z = -0.2;
    face.position.z = -0.25;
    back.position.z = -0.3;
    scene.add(front, hidden, back);
    hidden.add(face);
    scene.updateMatrixWorld(true);
    const hit = () => firstSolid(camera, scene, new Vector2(0, 0))?.id;
    expect(hit()).toBe(front.id);
    front.userData.transparent = true;
    expect(hit()).toBe(back.id);
    hidden.visible = true;
    expect(hit()).toBe(face.id);
  });
});
