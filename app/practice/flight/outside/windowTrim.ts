import { trainer } from "@/lib/practice/flight/fixtures/localLesson";
import type { Body } from "@/lib/practice/flight/projection";
import type { Faces } from "./faces";

// Flush, recessed retainers. Keep the same body-space faces for sight tests
// and inspection. Trim never covers the clear opening.
function retainer(shell: Faces, point: (horizontal: number, up: number, lift: number) => Body) {
  function disc(radius: number, lift: number, paint: number | number[]) {
    shell.face(paint, ...Array.from({ length: 8 }, (_, i) => {
      const a = i * Math.PI / 4;
      return point(radius * Math.cos(a), radius * Math.sin(a), lift);
    }));
  }
  disc(0.005, 0, 0x202124);
  disc(0.004, 0.0003, [0x696b6c, 0x434648, 0x555558, 0x777879, 0xa7aaab, 0xdedbd3, 0xbebfbb, 0x838685]);
  disc(0.0016, 0.0006, 0x24282a);
}

function shade(hex: number, factor: number) {
  return (Math.round((hex >> 16) * factor) << 16) |
    (Math.round(((hex >> 8) & 255) * factor) << 8) | Math.round((hex & 255) * factor);
}

type Profile = [offset: number, height: number, paint: number][];
type Stations = [along: number, light: number][];

// Join the corners of each strip, shading once in both directions.
function trim(
  shell: Faces, profile: Profile, stations: Stations,
  place: (along: number, r: number, u: number) => Body,
) {
  for (let i = 1; i < stations.length; ++i) {
    const [f, a] = stations[i - 1], [g, b] = stations[i];
    for (let j = 1; j < profile.length; ++j) {
      const [r, u, left] = profile[j - 1], [s, v, right] = profile[j];
      shell.face([shade(left, a), shade(right, a), shade(right, b), shade(left, b)],
        place(f, r, u), place(f, s, v), place(g, s, v), place(g, r, u));
    }
  }
}

export function windshieldPosts(shell: Faces) {
  const { pillars } = trainer;
  // The powder-coated posts are structural. Model the highlights, dark
  // rubber glazing strip and pressed collars on the original cylinder.
  const bands: Stations = [
    [pillars.bottomM, 0.53], [1.268, 1.14], [1.27, 0.37],
    [1.274, 0.91], [1.36, 1], [1.82, 1], [1.887, 0.81], [1.889, 0.3], [1.892, 1.25],
    [1.919, 0.46], [1.922, 0.91], [pillars.topM, 0.41],
  ];
  const radius = pillars.widthM / 2;
  const profile: Profile = Array.from({ length: 33 }, (_, i) => {
    const a = Math.PI * i / 16;
    const sky = (0.5 - 0.5 * Math.sin(a)) ** 2;
    const sheen = (0.5 + 0.5 * Math.cos(a - 2.98)) ** 24;
    const tint = i === 9 ? 0x13191d : i === 10 ? 0x434448 : 0x202429;
    const paint = tint + 0x010101 * Math.round(72 * sky + 32 * sheen);
    return [radius * Math.cos(a), radius * Math.sin(a), paint];
  });
  for (const center of pillars.rightM) {
    const sign = -Math.sign(center);
    trim(shell, profile, bands, (u, f, r) => [pillars.forwardM + f, center + sign * r, u]);
    // Follow the post curvature around the inboard face.
    for (const height of [1.254, 1.904]) {
      retainer(shell, (x, y, lift) => {
        const a = 2.26 + x / radius, r = radius + lift;
        return [pillars.forwardM + r * Math.cos(a), center + sign * r * Math.sin(a), height + y];
      });
    }
  }
}

export function windowFrame(shell: Faces, side: number) {
  const wall = side * 0.62;
  // The jamb lands behind the seal, never in front of the aft window edge.
  shell.face([0x373a3c, 0x6f7779, 0x1c2024, 0x1e2427],
    [-0.56, wall, 1.205], [0.48, wall, 1.205], [0.48, wall, 0.48], [-0.56, wall, 0.48]);
  shell.face([0x4a4c4c, 0x84817a, 0x7b7974, 0x403e3a],
    [-0.56, wall, 1.23], [-0.52, wall, 1.23], [-0.52, wall, 1.98], [-0.56, wall, 1.98]);
  shell.face(0x2b3034, [-0.52, wall, 1.92], [0.48, wall, 1.92], [0.48, wall, 1.98], [-0.52, wall, 1.98]);
  // Shade the aft bulkhead down into the close space behind the seat.
  const panels: Stations = [[0, 0.87], [0.24, 0.72], [0.43, 0.75], [0.51, 0.94], [0.588, 1], [0.62, 0.48]];
  trim(shell, [
    [-0.56, 0.48, 0x161719], [-0.56, 1.15, 0x343331], [-0.56, 1.42, 0x484744],
    [-0.56, 1.57, 0x63615d], [-0.56, 1.72, 0x77756c], [-0.56, 1.916, 0x8b877c], [-0.56, 1.98, 0x605e57],
  ], panels, (r, f, u) => [f, side * r, u]);

  function rail(profile: Profile) {
    trim(shell, profile, [
      [-0.56, 0.43], [-0.46, 0.95], [0.35, 1], [0.44, 0.74], [0.48, 0.3],
    ], (f, r, u) => [f, side * r, u]);
  }
  rail([
    [0.62, 1.205, 0x192127], [0.594, 1.23, 0x292d30], [0.597, 1.23, 0x8a8d8a],
    [0.612, 1.23, 0x63696c], [0.614, 1.23, 0x1c2429], [0.62, 1.23, 0x272e33],
  ]);
  rail([
    [0.62, 1.92, 0x34393a], [0.594, 1.924, 0x14181b], [0.594, 1.93, 0x343a3c],
    [0.594, 1.933, 0x989b98], [0.594, 1.95, 0xb0aca1], [0.594, 1.958, 0x76756f],
    [0.594, 1.961, 0x3b3a39], [0.594, 1.964, 0x89867f], [0.594, 1.98, 0x595955],
  ]);
  for (const f of [-0.495, -0.2, 0.10, 0.413]) {
    retainer(shell, (x, y, lift) => [f + x, (0.5937 - lift) * side, 1.944 + y]);
  }
}

// A shallow molded hem turns into the rail. Bake the soft occlusion from
// both ends of the headliner, including the reveal at the windshield.
export function headliner(shell: Faces) {
  const stations: Stations = [
    [-0.56, 0.51], [-0.30, 0.82], [0.16, 0.97], [0.166, 0.90], [0.169, 0.77],
    [0.172, 0.99], [0.245, 1], [0.38, 0.98], [0.404, 0.88], [0.41, 0.77],
  ];
  const lining: Profile = [
    [0, 1.98, 0xbcb7a9], [0.415, 1.98, 0xb2ada2], [0.43, 1.98, 0xa5a196],
    [0.434, 1.979, 0x78756c], [0.438, 1.978, 0xc7c2b0], [0.446, 1.977, 0xb7b2a2],
    [0.558, 1.971, 0xb1ac9d], [0.597, 1.96, 0x69665d],
  ];
  for (const side of [-1, 1]) {
    trim(shell, lining, stations, (f, r, u) => [f, side * r, u]);
    // Close the front edge of the hem against the windshield header.
    for (let j = 1; j < lining.length; ++j) {
      const [r, u] = lining[j - 1], [s, v] = lining[j];
      if (v === 1.98) continue;
      const edge: Body[] = [[0.41, side * r, u], [0.41, side * s, v], [0.41, side * s, 1.98]];
      if (u < 1.98) edge.push([0.41, side * r, 1.98]);
      shell.face(0x67635c, ...edge);
    }
  }
  for (const r of [-0.53, -0.19, 0.19, 0.53]) {
    retainer(shell, (x, y, lift) => [0.447 - y / 3 - lift, r + x, 1.961 + y]);
  }
}
