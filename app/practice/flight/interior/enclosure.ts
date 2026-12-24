import {
  BoxGeometry, CanvasTexture, CylinderGeometry, ExtrudeGeometry, Group, MathUtils, Mesh, MeshPhongMaterial, Path,
  PlaneGeometry, Quaternion, Shape, SRGBColorSpace, Vector3,
} from "three";
import { instrumentLayout, panelY, stackLayout } from "@/lib/practice/flight/interior/panel";
import { panelOrigin, panelRake } from "@/lib/practice/flight/interior/inspection";
import { Casting, freeGeometry, satin } from "./metalwork";
import { label, print } from "./instruments/hardware";

const half = 0.55, top = panelY(1.46), bottom = panelY(0.93);

function rectangle(path: Path, x: number, y: number, width: number, height: number) {
  path.moveTo(x, y);
  path.lineTo(x, y + height);
  path.lineTo(x + width, y + height);
  path.lineTo(x + width, y);
  path.closePath();
}

/** True cutouts keep each glass, pointer and face behind its own bezel. */
export function fascia() {
  const face = new Shape();
  rectangle(face, -half, bottom, 2 * half, top - bottom);
  for (const { r, u, diameter } of instrumentLayout) {
    const hole = new Path();
    hole.absarc(r, panelY(u), diameter / 2, 0, 2 * Math.PI, false);
    face.holes.push(hole);
  }
  for (const { r, u, width, height } of stackLayout) {
    const hole = new Path();
    rectangle(hole, r - width / 2, panelY(u) - height / 2, width, height);
    face.holes.push(hole);
  }
  const geometry = new ExtrudeGeometry(face, { depth: 0.009, bevelEnabled: false, curveSegments: 32 });
  geometry.translate(0, 0, -0.009);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, (position.getX(i) + half) / (2 * half), (position.getY(i) - bottom) / (top - bottom));
  }
  return geometry;
}

// Printed matter only. Canvas coordinates are millimeters on the raked face.
// Every movable part and its mounting hardware has separate geometry.
function engraving() {
  const canvas = document.createElement("canvas");
  canvas.width = 3072;
  canvas.height = Math.round(canvas.width * (top - bottom) / (2 * half));
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("Panel lettering unavailable");
  const scale = canvas.width / 1100;
  pen.scale(scale, scale);
  const coat = pen.createLinearGradient(0, 0, 0, (top - bottom) * 1000);
  for (const [fraction, color] of [[0, "#141b23"], [0.17, "#424c53"], [0.48, "#394249"],
    [0.73, "#293136"], [0.76, "#495155"], [0.93, "#323b3e"], [1, "#161c20"]] as const) {
    coat.addColorStop(fraction, color);
  }
  pen.fillStyle = coat;
  pen.fillRect(0, 0, 1100, 560);
  const seam = pen.createLinearGradient(0, 0, 1100, 0);
  for (const stop of [0, 1]) {
    seam.addColorStop(stop, "rgba(0,0,0,.9)");
    seam.addColorStop(stop ? 0.98 : 0.02, "rgba(0,0,0,.27)");
    seam.addColorStop(stop ? 0.92 : 0.08, "rgba(0,0,0,0)");
  }
  pen.fillStyle = seam;
  pen.fillRect(0, 0, 1100, 560);
  pen.translate(550, top * 1000);
  const y = (u: number) => -1000 * panelY(u);
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  const label = (title: string, r: number, u: number, mm = 7) => {
    pen.font = "bold " + mm + "px Arial, sans-serif";
    pen.fillStyle = "#e1dfd2";
    pen.fillText(title, r, y(u));
  };

  for (const { r, u, diameter } of instrumentLayout) {
    const x = r * 1000, cy = y(u), radius = 500 * diameter;
    const shadow = pen.createRadialGradient(x + 1, cy + 3, radius, x + 1, cy + 3, radius + 10);
    shadow.addColorStop(0, "rgba(0,0,0,.87)");
    shadow.addColorStop(1, "rgba(0,0,0,0)");
    pen.fillStyle = shadow;
    pen.fillRect(x - 60, cy - 60, 120, 120);
  }
  pen.fillStyle = "#171e22";
  pen.fillRect(-49, y(1.452), 169, y(1.031) - y(1.452));
  for (const [left, width, height] of [[-524, 188, 89], [-327, 101, 89], [-220, 79, 89], [-130, 182, 89], [68, 91, 94]]) {
    pen.fillStyle = "#454b4e";
    pen.fillRect(left, y(1.032), width, height);
    pen.fillStyle = "#1c2226";
    pen.fillRect(left, y(1.033), width, height);
  }
  for (const x of [-490, -430, -370, -280, -180, -80, 5]) {
    const center = y(0.984);
    const shadow = pen.createRadialGradient(x, center, 12, x, center, 30);
    shadow.addColorStop(0, "rgba(0,0,0,0.82)");
    shadow.addColorStop(1, "rgba(0,0,0,0)");
    pen.fillStyle = shadow;
    pen.fillRect(x - 31, center - 31, 62, 62);
  }
  for (const [name, r] of [["BAT", -490], ["ALTR", -430], ["AVIONICS", -370],
    ["PARK BRAKE", -180], ["THROTTLE", -80], ["MIXTURE", 5], ["FLAPS", 105]] as const) label(name, r, 1.022);
  for (const [name, r] of [["OFF", -315], ["RUN", -280], ["START", -244]] as const) {
    label(name, r, r === -280 ? 1.022 : 1.012, 6.7);
  }
  label("IGNITION", -280, 0.952);
  label("PULL ON", -180, 1.012, 6.5);
  label("PUSH OPEN", -80, 1.012, 6.5);
  label("PULL CUTOFF", 5, 1.012, 6.5);
  label("ON", -515, 1.003, 5.8);
  label("OFF", -515, 0.978, 5.8);
  for (let i = 0; i < 3; i++) {
    const u = 0.99 - 0.02 * i;
    pen.fillRect(122, y(u) - 0.5, 9, 1);
    label(i * 10 + "°", 143, u, 8);
  }

  pen.fillStyle = "#1b2226";
  pen.fillRect(384, y(1.406), 126, 43);
  pen.strokeStyle = "#7a8384";
  pen.lineWidth = 0.75;
  pen.strokeRect(387, y(1.403), 120, 37);
  label("TRAINER A", 447, 1.391, 11);
  label("SECTOR    /    SIMULATION", 447, 1.377, 6.2);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function pedestalLabels(parent: Group) {
  // Coordinates in millimeters on each plate. Keep the markings on the
  // physical surfaces, including when the trim wheel hides the selector.
  const deck = print(172, 200, 512);
  deck.ctx.fillStyle = "#33383b";
  deck.ctx.fillRect(-86, -100, 172, 200);
  deck.ctx.fillStyle = "#1d2225";
  deck.ctx.beginPath();
  deck.ctx.arc(44, 0, 37, 0, 2 * Math.PI);
  deck.ctx.fill();
  label(deck.ctx, "OFF", 44, -47, 7);
  label(deck.ctx, "ON", 74, 23, 7);
  label(deck.ctx, "FUEL", 44, 48, 8);
  label(deck.ctx, "TRIM", -20, 72, 8);
  const plate = new Mesh(new PlaneGeometry(0.172, 0.20), deck.material);
  plate.position.set(0.036, 0.7003, -0.20);
  plate.rotation.x = -Math.PI / 2;

  const tape = print(96, 142, 384);
  tape.ctx.fillStyle = "#171b1e";
  tape.ctx.fillRect(-48, -71, 96, 142);
  label(tape.ctx, "NOSE", -20, -20, 8);
  label(tape.ctx, "DN", -20, -53, 8);
  label(tape.ctx, "UP", -20, 19, 8);
  tape.ctx.fillStyle = "#e1dfd2";
  for (let i = -4; i <= 4; ++i) tape.ctx.fillRect(0, 9 * i - 17.7, i % 4 ? 7 : 14, 1.4);
  const scale = new Mesh(new PlaneGeometry(0.096, 0.142), tape.material);
  scale.rotation.y = -Math.PI / 2;
  scale.position.set(-0.0113, 0.785, -0.229);
  parent.add(plate, scale);
  return () => {
    for (const print of [deck, tape]) {
      print.material.dispose();
      print.texture.dispose();
    }
  };
}

function upholstery(shell: Casting, side: number) {
  const r = 0.28 * side;
  shell.box(0x2b3438, [0.46, 0.092, 0.42], [r, 0.85, 0.055], 0.045);
  shell.box(0x323e43, [0.46, 0.68, 0.084], [r, 1.20, 0.265], 0.042);
  for (const offset of [-0.18, 0.18]) {
    const edge = r + offset, piping = edge - Math.sign(offset) * 0.021;
    shell.box(0x4c565b, [0.082, 0.093, 0.38], [edge, 0.864, 0.066], 0.035);
    shell.box(0x4c565b, [0.082, 0.61, 0.107], [edge, 1.218, 0.251], 0.035);
    shell.drum(0x736f67, 0.0016, 0.31, [piping, 0.907, 0.064], "z", 8);
    shell.drum(0x736f67, 0.0016, 0.54, [piping, 1.218, 0.201], "y", 8);
  }
  for (let i = -2; i <= 2; i++) {
    shell.box(0x424d52, [0.049, 0.019, 0.316], [r + 0.053 * i, 0.891, 0.024], 0.009);
    shell.box(0x414c51, [0.049, 0.535, 0.019], [r + 0.053 * i, 1.217, 0.224], 0.009);
  }
  // Stowed belt on the unoccupied right seat. The left remains open for
  // the pilot and preserves all of the documented pedal sightlines.
  if (side > 0) {
    const across = (x: number, height: number) => new BoxGeometry(x, height, 0.004).rotateZ(-0.31);
    shell.piece(0x222529, across(0.046, 0.581), [-0.028 + r, 1.219, 0.197]);
    shell.piece(0x636264, across(0.002, 0.575), [-0.011 + r, 1.213, 0.194]);
    shell.piece(0x15191b, across(0.052, 0.048), [-0.11 + r, 0.960, 0.192]);
    shell.piece(0x94918c, across(0.044, 0.015), [-0.105 + r, 0.969, 0.189]);
  }
}

export function cabinLining() {
  const shell = new Casting();
  // Opaque firewall, kick board, rolled returns, brow and footwell mats.
  shell.box(0x23292d, [1.22, 0.002, 1.22], [0, 0.481, -0.055]);
  shell.box(0x11171c, [1.10, 1.00, 0.024], [0, 0.976, -0.674]);
  shell.box(0x22282d, [1.12, 0.019, 0.068], [0, 1.4685, -0.637], 0.005);
  shell.box(0x111417, [1.11, 0.004, 0.024], [0, 1.46, -0.618], 0.0015);
  shell.box(0x101315, [1.136, 0.033, 0.13], [0, 0.906, -0.59], 0.008);
  shell.box(0x1e2428, [1.12, 0.022, 0.064], [0, 0.925, -0.541], 0.006);
  for (const side of [-1, 1]) {
    shell.piece(0x292f32, new ExtrudeGeometry(returnProfile(), {
      depth: 0.018, bevelEnabled: false,
    }).rotateY(Math.PI / 2), [0.558 * side - 0.009, 0, 0]);
    const reveal = (color: number, r: number, offset: number, radius: number) => {
      shell.piece(color, new BoxGeometry(radius * 2, top - bottom, 0.012).rotateX(panelRake),
        [r * side, 1.195, -0.579 + offset]);
    };
    reveal(0x121619, 0.55, 0.002, 0.005);
    reveal(0x49545a, 0.554, 0.003, 0.0015);
    shell.box(0x20272b, [0.435, 0.008, 0.40], [0.28 * side, 0.486, -0.37], 0.004);
    for (let j = 0; j < 19; j++) {
      shell.box(0x363c3e, [0.004, 0.002, 0.35], [0.28 * side - 0.18 + j * 0.02, 0.491, -0.37]);
    }
    shell.box(0x252d31, [0.041, 0.29, 0.89], [0.597 * side, 1.054, 0], 0.018);
    shell.box(0x465058, [0.068, 0.043, 0.50], [0.575 * side, 1.102, 0], 0.018);
    shell.box(0x161d21, [0.034, 0.028, 1.02], [0.598 * side, 1.213, 0.05], 0.008);
    shell.box(0x41484e, [0.016, 0.009, 1.02], [0.588 * side, 1.219, 0.05], 0.004);
    shell.drum(0x21282c, 0.022, 0.016, [0.60 * side, 1.222, -0.46], "y");
    const start = new Vector3(0.596 * side, 1.221, -0.461);
    const end = new Vector3(0.551 * side, 1.48, -0.591);
    const direction = end.clone().sub(start);
    const gasket = new CylinderGeometry(0.012, 0.01, direction.length(), 16);
    gasket.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize()));
    shell.piece(0x22292d, gasket, start.lerp(end, 0.5).toArray());
    shell.box(0x20282c, [0.025, 0.057, 0.13], [side * 0.554, 1.457, -0.623], 0.011);
    upholstery(shell, side);
  }
  const pedestal = new Shape();
  pedestal.moveTo(0.10, 0.48);
  pedestal.lineTo(0.10, 0.70);
  pedestal.lineTo(0.30, 0.70);
  pedestal.lineTo(0.526, 0.93);
  pedestal.lineTo(0.526, 0.48);
  pedestal.closePath();
  shell.piece(0x3b4143, new ExtrudeGeometry(pedestal, { depth: 0.172, bevelEnabled: false })
    .rotateY(Math.PI / 2), [-0.05, 0, 0]);
  return shell;
}

function returnProfile() {
  const profile = new Shape();
  profile.moveTo(0.529, 0.93);
  profile.lineTo(0.635, 1.46);
  profile.lineTo(0.664, 1.46);
  profile.lineTo(0.664, 0.93);
  profile.closePath();
  return profile;
}

export function createEnclosure() {
  const group = new Group(), panel = new Group();
  panel.position.copy(panelOrigin);
  panel.rotation.x = panelRake;
  group.add(panel);
  const map = engraving();
  const coating = new MeshPhongMaterial({ map, specular: 0x121212, shininess: 14 });
  const face = new Mesh(fascia(), coating);
  face.name = "Fascia";
  panel.add(face);
  const finish = satin();
  const lining = cabinLining().join(group, finish, "Lining and seats");
  const { position, color } = lining.geometry.attributes;
  // Ambient falloff in the covered footwell, baked into static vertices.
  for (let i = 0; i < position.count; i++) {
    const shade = 1 - 0.84 * MathUtils.smoothstep(-position.getZ(i), 0.16, 0.58)
      * (1 - MathUtils.smoothstep(position.getY(i), 0.54, 1.10));
    color.setXYZ(i, shade * color.getX(i), shade * color.getY(i), shade * color.getZ(i));
  }
  const fixings = new Casting();
  for (const r of [-0.535, -0.452, -0.103, 0.171, 0.372, 0.535]) {
    for (const u of [1.443, 1.047, 0.945]) {
      fixings.drum(0x1c2327, 0.005, 0.001, [r, panelY(u), 0.0005]);
      fixings.drum(0x808991, 0.0039, 0.001, [r, panelY(u), 0.0015]);
      fixings.box(0x1c2023, [0.0058, 0.001, 0.0005], [r, panelY(u), 0.002]);
    }
  }
  fixings.join(panel, finish, "Panel fixings");
  const releaseLabels = pedestalLabels(group);
  return { group, panel, dispose() {
    freeGeometry(group);
    finish.dispose();
    map.dispose();
    coating.dispose();
    releaseLabels();
  } };
}
