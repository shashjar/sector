import { BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, ShapeUtils, Vector2 } from "three";
import type { Casting, XYZ } from "./metalwork";

type Profile = [across: number, height: number, paint: number][];
type Stations = [along: number, breadth: number, depth: number, light: number][];

// Sweep one sewn or molded section through a set of shaping stations.
// Shared normals round the edges. Only static vertex colors carry contact
// shading, no decals above a control or extra passes in the renderer.
function cover(
  shell: Casting, section: Profile, stations: Stations,
  place: (across: number, height: number, along: number, breadth: number, depth: number) => XYZ,
  closed = false,
) {
  const mesh = new BufferGeometry(), points: number[] = [], rgb: number[] = [], triangles: number[] = [];
  const colors = section.map(([, , paint]) => new Color(paint));
  const width = section.length;
  for (const [row, [along, breadth, depth, light]] of stations.entries()) {
    for (const [i, [across, height]] of section.entries()) {
      const p = row * width + i, q = i === width - 1 ? p + 1 - width : p + 1;
      points.push(...place(across, height, along, breadth, depth));
      const tint = colors[i];
      rgb.push(tint.r * light, tint.g * light, tint.b * light);
      if (row && (closed || i + 1 < width)) triangles.push(p - width, p, q, q, q - width, p - width);
    }
  }
  if (closed) {
    // The seam valleys make this outline concave. Give both end panels
    // their own flat normals and triangulate around those recesses.
    const faces = ShapeUtils.triangulateShape(section.map(([x, h]) => new Vector2(x, h)), []);
    for (const row of [0, stations.length - 1]) {
      const start = points.length / 3, first = row * width * 3;
      points.push(...points.slice(first, first + width * 3));
      rgb.push(...rgb.slice(first, first + width * 3));
      for (const [a, b, c] of faces) {
        if (row) triangles.push(start + a, start + b, start + c);
        else triangles.push(start + c, start + b, start + a);
      }
    }
  }
  mesh.setAttribute("position", new Float32BufferAttribute(points, 3));
  mesh.setAttribute("color", new Float32BufferAttribute(rgb, 3));
  mesh.setIndex(triangles);
  mesh.computeVertexNormals();
  shell.piece(0, mesh, [0, 0, 0]);
}

// Cloth insert, pressed welt, rolled vinyl bolster and the upholstered
// underside form one continuous section around the seat frame.
const bolster: Profile = [
  [0.064, 0.051, 0x928a7d], [0.112, 0.049, 0x888075], [0.127, 0.046, 0x645d55],
  [0.131, 0.042, 0x312e2b], [0.135, 0.048, 0x514941], [0.146, 0.057, 0x635b52],
  [0.15, 0.060, 0xbfa788], [0.153, 0.061, 0x625951], [0.171, 0.067, 0x69615a],
  [0.186, 0.0675, 0x635b54], [0.207, 0.059, 0x514b45], [0.22, 0.042, 0x484340],
  [0.229, 0.018, 0x43403e], [0.23, 0.004, 0x373536], [0.227, 0.001, 0x211e1d],
  [0.229, -0.003, 0x413e3b], [0.224, -0.023, 0x303033], [0.197, -0.044, 0x25282a],
];
const pad: Profile = [[0, 0.05, 0x898175], ...bolster];
for (const [x, y, color] of bolster) pad.unshift([-x, y, color]);

function seat(shell: Casting, r: number) {
  cover(shell, pad, [
    [-0.155, 0.77, 0.22, 0.24], [-0.149, 0.865, 0.52, 0.48], [-0.132, 0.944, 0.8, 0.85],
    [-0.102, 0.987, 0.966, 1], [-0.06, 1, 1, 0.98], [0.05, 1, 0.91, 0.76],
    [0.148, 0.989, 0.95, 0.58], [0.204, 0.96, 0.94, 0.17], [0.265, 0.88, 0.5, 0.09],
  ], (x, h, z, width, fill) => [r + width * x, 0.85 + fill * h, z], true);
  cover(shell, pad, [
    [0.86, 0.95, 0.78, 0.14], [0.922, 0.97, 0.95, 0.4], [1.02, 1, 1.06, 0.74],
    [1.123, 0.996, 1, 0.83], [1.13, 0.995, 0.94, 0.52], [1.14, 0.993, 0.98, 0.9],
    [1.29, 1, 1, 0.92], [1.443, 1, 1, 0.96], [1.483, 0.996, 1, 0.94],
    [1.498, 0.985, 0.98, 0.91], [1.511, 0.961, 0.858, 0.84], [1.522, 0.922, 0.646, 0.77],
    [1.53, 0.864, 0.437, 0.68], [1.537, 0.79, 0.284, 0.53], [1.54, 0.72, 0.12, 0.29],
  ], (x, h, y, width, fill) => [r + width * x, y, 0.265 - fill * h], true);
  for (const offset of [-0.154, 0.154]) {
    shell.box(0x242526, [0.045, 0.34, 0.27], [r + offset, 0.651, 0.063]);
    shell.box(0x424447, [0.06, 0.016, 0.41], [r + offset, 0.491, 0.058]);
  }

  // Stowed shoulder webbing on the empty right seat only.
  if (r < 0) return;
  cover(shell, [
    [-0.022, -0.001, 0x161719], [-0.023, 0, 0x191a1b], [-0.021, 0.001, 0x5f605e], [-0.019, 0.001, 0x2a2d30],
    [0, 0.002, 0x383b3c], [0.019, 0.001, 0x28292b], [0.021, 0.001, 0x5c5a54],
    [0.023, 0, 0x17181a], [0.022, -0.001, 0x161719],
  ], [
    [0.894, 0.154, 0.182, 0.28], [1.035, 0.199, 0.201, 0.8], [1.285, 0.278, 0.211, 0.92],
    [1.48, 0.34, 0.21, 1], [1.51, 0.35, 0.217, 1], [1.53, 0.354, 0.237, 1],
    [1.539, 0.355, 0.251, 0.97], [1.542, 0.356, 0.267, 0.87],
    [1.536, 0.357, 0.285, 0.75], [1.507, 0.359, 0.294, 0.59],
  ], (x, h, y, center, z) => {
    const turn = Math.max(z - 0.21, 0) / 0.09 * Math.PI;
    return [center + x, y + h * Math.sin(turn), z - h * Math.cos(turn)];
  }, true);
  const buckle = (color: number, size: XYZ, pos: XYZ) =>
    shell.piece(color, new BoxGeometry(...size).rotateZ(-0.31), pos);
  buckle(0x181b1d, [0.056, 0.045, 0.012], [0.175, 0.959, 0.185]);
  buckle(0xa3a5a4, [0.048, 0.015, 0.005], [0.177, 0.968, 0.177]);
  buckle(0x777c80, [0.024, 0.029, 0.004], [0.166, 0.931, 0.183]);
}

function lining(shell: Casting, side: number) {
  const panel = (section: Profile, stations: Stations) => {
    // Mirror winding too, so the lit face always points into the cabin.
    cover(shell, side < 0 ? section.reverse() : section, stations,
      (r, u, z, end, rise) => [side * Math.min(0.619, r + end), u + rise, z]);
  };
  // Coved kick panel laps the firewall, floor and the front of the door.
  // It stays outboard of both pedals at full travel.
  panel([
    [0.518, 0.481, 0x141618], [0.526, 0.506, 0x1a1c1e], [0.53, 0.577, 0x25282a],
    [0.53, 0.851, 0x37393b], [0.534, 0.893, 0x26272a], [0.55, 0.93, 0x171a1c],
  ], [
    [-0.676, 0, 0, 0.11], [-0.55, 0.004, 0, 0.27], [-0.475, 0.021, 0, 0.75],
    [-0.437, 0.046, 0, 0.86], [-0.4, 0.076, 0, 0.24], [-0.35, 0.082, 0, 0.18],
  ]);
  panel([
    [0.611, 0.48, 0x131517], [0.592, 0.513, 0x242629], [0.59, 0.593, 0x35393b],
    [0.598, 0.768, 0x4b4c4c], [0.591, 0.859, 0x535350], [0.586, 0.893, 0x1f2323],
    [0.58, 0.90, 0x49433c], [0.575, 0.915, 0x695f52], [0.574, 1.021, 0x7a7062],
    [0.576, 1.076, 0x342f29], [0.577, 1.128, 0x655d54], [0.576, 1.161, 0x857a6c],
    [0.576, 1.167, 0xb8a78e], [0.577, 1.17, 0x665e56], [0.578, 1.189, 0x565049],
    [0.582, 1.206, 0x211f1d],
  ], [
    [-0.46, 0.025, 0, 0.23], [-0.44, 0.011, 0, 0.38], [-0.409, 0.002, 0, 0.78],
    [-0.355, 0, 0, 0.97], [-0.283, 0, 0, 1], [-0.224, 0, 0, 0.86], [0.202, 0, 0, 0.71],
    [0.334, 0, 0, 0.81], [0.478, 0, 0, 0.68], [0.518, 0.017, 0, 0.24],
  ]);
  panel([
    [0.58, 1.064, 0x201e1c], [0.54, 1.073, 0x272725], [0.534, 1.081, 0x353434],
    [0.533, 1.098, 0x4c4641], [0.534, 1.104, 0x8b7c69], [0.536, 1.107, 0x544d46],
    [0.542, 1.113, 0x5f554b], [0.559, 1.116, 0x696058], [0.58, 1.114, 0x43403c],
  ], [
    [-0.279, 0.05, 0.002, 0.57], [-0.269, 0.025, 0, 0.87], [-0.246, 0.006, 0, 0.99],
    [-0.19, 0, 0, 1], [0.17, 0, -0.003, 0.92], [0.22, 0.007, -0.005, 0.82],
    [0.245, 0.028, -0.006, 0.67], [0.257, 0.049, -0.006, 0.4],
  ]);
  panel([
    [0.606, 1.18, 0x11171a], [0.575, 1.198, 0x131618], [0.57, 1.206, 0x1b1d1e],
    [0.57, 1.216, 0x313638], [0.575, 1.222, 0x525656], [0.588, 1.225, 0x403f3e],
    [0.59, 1.225, 0x171918], [0.592, 1.228, 0x262a2d], [0.604, 1.229, 0x121619],
  ], [[-0.48, 0, 0, 0.28], [-0.39, 0, 0, 1], [0.41, 0, 0, 0.91], [0.56, 0, 0, 0.38]]);
}

function heelMat(shell: Casting, r: number) {
  const section: Profile = [[-0.211, 0.4825, 0x121618], [-0.204, 0.49, 0x4a5051], [-0.195, 0.49, 0x303536]];
  for (let i = -7; i <= 7; ++i) {
    const x = i * 0.025;
    section.push([x - 0.008, 0.488, 0x22262a], [x - 0.003, 0.492, 0x424649], [x + 0.003, 0.492, 0x4b5051]);
  }
  section.push([0.195, 0.49, 0x303536], [0.204, 0.49, 0x4a5051], [0.211, 0.4825, 0x121618]);
  cover(shell, section, [
    [-0.606, 0.95, 0, 0.28], [-0.528, 1, 1, 0.42], [-0.438, 1, 1, 0.86],
    [-0.31, 1, 1, 0.94], [-0.209, 1, 1, 0.59], [-0.173, 0.95, 0, 0.29],
  ], (x, y, z, breadth, height) => [r + x * breadth, 0.4825 + (y - 0.4825) * height, z]);
}

export function furnish(shell: Casting, side: number) {
  seat(shell, side * 0.28);
  lining(shell, side);
  heelMat(shell, side * 0.28);
}
