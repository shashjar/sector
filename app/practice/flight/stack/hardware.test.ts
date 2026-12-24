import { Group, Mesh, PerspectiveCamera, Vector2, Vector3 } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stackControls } from "@/lib/practice/flight/indications";
import { selection, stackPositions, startStack } from "@/lib/practice/flight/indications/stack";
import { inspection, panelOrigin, panelRake } from "@/lib/practice/flight/interior/inspection";
import { panelSample, panelY, stackLayout } from "@/lib/practice/flight/interior/panel";
import { scan, setCabinCamera, viewport } from "@/lib/practice/flight/projection";
import { isControl, isKey, type StackPaint } from "@/lib/practice/flight/stack";
import { stackContact } from "@/lib/practice/flight/stack/contact";
import { createUnit } from "../interior/instruments/stack";
import { firstSurface } from "../outside/describe";

const p = panelSample("ready");
const stack = startStack(p.com);
const paint: StackPaint = {
  positions: stackPositions(stack), pressed: null, avionics: "ready", selector: selection(stack),
};

// Only print calls are recorded. Exercise the real geometry, material
// changes, seated camera, nearest solid and pick frames without WebGL.
function build() {
  const labels: string[] = [];
  const stub = () => {};
  const ink = {
    setTransform: stub, beginPath: stub, fill: stub, fillRect: stub, lineTo: stub, moveTo: stub,
    restore: stub, rotate: stub, save: stub, scale: stub, stroke: stub, translate: stub,
    createLinearGradient: () => ({ addColorStop: stub }), measureText: () => ({ actualBoundingBoxAscent: 70 }),
    fillText: (text: string) => labels.push(text),
  };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ink }) });
  const panel = new Group();
  panel.position.copy(panelOrigin);
  panel.rotation.x = panelRake;
  const units = stackLayout.map(part => {
    const { group, update } = createUnit(part.id, part.u, part.height * 1000);
    group.position.set(part.r, panelY(part.u), 0);
    group.scale.setScalar(0.001);
    panel.add(group);
    return { part, group, update };
  });
  afterEachPanel.push(panel);
  return { panel, units, labels };
}
const afterEachPanel: Group[] = [];
afterEach(() => {
  vi.unstubAllGlobals();
  for (const panel of afterEachPanel.splice(0)) panel.traverse(child => {
    if (child instanceof Mesh) {
      child.geometry.dispose();
      child.material.map?.dispose();
      child.material.dispose();
    }
  });
});

describe("the stack as seen from the left seat", () => {
  it("exposes exactly the supported 32 controls on the first solid, even after moving each cap", () => {
    const { panel, units } = build();
    const seen: string[] = [];
    for (const { group, update, part } of units) {
      const camera = new PerspectiveCamera();
      const area = viewport(948, 374);
      const lens = inspection(part, scan.eyeM, area);
      area.focal = lens.focalPx;
      setCabinCamera(camera, lens.look, area);
      const origin = { x: 65, y: 103 };
      function ray(point: Vector3) {
        const ndc = point.project(camera);
        return {
          x: origin.x + area.left + (1 + ndc.x) * area.width / 2,
          y: origin.y + area.top + (1 - ndc.y) * area.height / 2,
          hit: firstSurface(camera, panel, new Vector2(ndc.x, ndc.y))!,
          camera, area, origin,
        };
      }
      for (const cap of group.children) {
        const id: unknown = cap.userData.controlId;
        if (!isControl(id)) continue;
        seen.push(id);
        const key = isKey(id);
        const single = stackControls[id].kind === "selector";
        const inner = id.endsWith("inner");
        const radius = key ? 0 : single ? 7 : inner ? 4.5 : 10.5;
        const z = key ? 5.25 : single ? 20.45 : inner ? 28.45 : 16.45;
        const at = (x: number, y: number) => ray(group.localToWorld(
          new Vector3(cap.position.x + x, cap.position.y + y, cap.position.z + z)));
        for (const moved of [false, true]) {
          update(p, !moved ? paint : isKey(id) ? { ...paint, pressed: id } : {
            ...paint, positions: { ...paint.positions, [id]: paint.positions[id] + stackControls[id].stepDeg },
          });
          panel.updateMatrixWorld(true);
          const hit = at(-radius, 0);
          expect(hit.hit.object.userData.controlId, id).toBe(id);
          expect(stackContact(hit, part.id === "audio" ? "com2" : "audio")).toBeNull();
          const grasp = stackContact(hit, part.id)!;
          expect(grasp.id).toBe(id);
          if (grasp.kind === "key") {
            expect(cap.position.z).toBe(moved ? -2 : 0);
            expect(grasp.inside(hit.x, hit.y)).toBe(true);
            const edge = at(8, 0);
            expect(grasp.inside(edge.x, edge.y)).toBe(false);
          } else {
            const base = paint.positions[grasp.id];
            const offset = moved ? stackControls[grasp.id].stepDeg : 0;
            expect(cap.rotation.z).toBeCloseTo(-(base + offset) * Math.PI / 180);
            const left = grasp.bearing(hit.x, hit.y)!;
            expect(left).toBeCloseTo(grasp.initial!, 5);
            const bottom = at(0, -radius);
            expect(Math.abs(grasp.bearing(bottom.x, bottom.y)! - left) % 180).toBeCloseTo(90, -1);
            const middle = at(0, 0);
            expect(grasp.bearing(middle.x, middle.y)).toBeNull();
          }
        }
      }
      const bezel = ray(group.localToWorld(new Vector3(-72, part.height * 400, 0.51)));
      expect(stackContact(bezel, part.id)).toBeNull();
      if (part.id === "audio") {
        // The near wall of the mic selector hides this point on the panel.
        const wall = ray(group.localToWorld(new Vector3(-70, 0, 0.51)));
        expect(stackContact(wall, "audio")?.id).toBe("mic");
      }
    }
    expect(seen.sort()).toEqual(Object.keys(stackControls).sort());
  });

  it("repaints the navigator only when its displayed digits or state change", () => {
    const { labels, units } = build();
    const { update } = units.find(u => u.part.id === "navigator")!;
    const route = ["DAM", "QUARRY"];
    const sample = {
      ...p, source: "GPS" as const, loaded: route, draft: route, leg: 0, deviation: 0,
      gpsDistanceNm: 2.69258, gpsBearingMagDeg: 65.19859,
    };
    update(sample, paint);
    expect(labels).toEqual(expect.arrayContaining(["DAM → QUARRY", "2.69 NM", "BRG", "065°M"]));
    labels.length = 0;
    update({ ...sample, gpsDistanceNm: 2.691, gpsBearingMagDeg: 65.1, deviation: .02 }, paint);
    expect(labels).toEqual([]);
    const nearer = { ...sample, gpsDistanceNm: 2.682 };
    update(nearer, paint);
    expect(labels).toContain("2.68 NM");
    labels.length = 0;
    update({ ...nearer, gpsBearingMagDeg: 64.4 }, paint);
    expect(labels).toContain("064°M");
    labels.length = 0;
    update({ ...sample, gpsPassed: true, deviation: null, gpsBearingMagDeg: null, gpsDistanceNm: null }, paint);
    expect(labels).toContain("END 1");
    expect(labels).toContain("LEG END    FLAG");
    expect(labels).not.toContain("BRG");
    labels.length = 0;
    update({ ...sample, gpsPassed: true, source: "NAV" }, paint);
    expect(labels).toEqual(expect.arrayContaining(["END 1", "NAV"]));
    expect(labels.join(" ")).not.toMatch(/ACT 1|FLAG|BRG/);
    labels.length = 0;
    update({ ...sample, com: panelSample("cold").com }, paint);
    expect(labels.join(" ")).not.toMatch(/DAM|QUARRY|BRG|GPS|NM|°M/);
  });

  it("updates a fix and flag even with unchanged route text and no change to the selection lamps", () => {
    const { labels, units } = build();
    const { update } = units.find(u => u.part.id === "navigator")!;
    const invalid = { ...p, deviation: null };
    labels.length = 0;
    update(invalid, paint);
    expect(labels).toEqual(expect.arrayContaining(["DAM", "FLAG"]));
    labels.length = 0;
    update(invalid, { ...paint, pressed: "navigator-src" });
    expect(labels).toEqual([]);
    const next = { ...paint, selector: { ...paint.selector!, fix: "QUARRY" } };
    update(invalid, next);
    expect(labels).toContain("QUARRY");
    labels.length = 0;
    update({ ...p, deviation: 0 }, next);
    expect(labels).toContain("QUARRY");
    expect(labels).not.toContain("FLAG");
    labels.length = 0;
    update(panelSample("cold"), next);
    expect(labels).not.toContain("QUARRY");
  });
});
