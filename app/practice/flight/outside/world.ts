import type { Region } from "./Region";
import {
  Color, DataTexture, DoubleSide, FrontSide, LinearFilter, LinearMipmapLinearFilter, Mesh,
  RedFormat, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, Vector3,
} from "three";
import { field } from "@/lib/practice/flight/fixtures/localLesson";
import { worldPoint, type Position } from "@/lib/practice/flight/projection";
import type { Weather } from "@/lib/practice/flight/weather";
import { Faces } from "./faces";
import { Ground, paintField } from "./ground";
import { signBoards } from "./signs";
import { buildings, landscape, seeded } from "./terrain";

// The same local observation drives the windsock, daylight ceiling and
// radial sight limit in every direction, including the corners of wide views.
function atmosphere() {
  const uniforms = {
    haze: { value: new Color(0xe8e5d8) },
    rangeM: { value: 0 },
    ceilingM: { value: 0 },
    overcast: { value: false },
    decoration: { value: true },
  };
  const sky = new Mesh(new SphereGeometry(2, 32, 16), new ShaderMaterial({
    uniforms, side: DoubleSide, depthWrite: false, depthTest: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform vec3 haze;
      uniform bool overcast, decoration;
      void main() {
        vec3 d = normalize(ray);
        float h = max(d.y, 0.);
        vec3 blue = mix(vec3(.22, .48, .75), vec3(.052, .2, .4), h);
        vec3 daylight = overcast ? vec3(.48, .54, .57) : blue;
        float sun = max(dot(d, normalize(vec3(-.45, .6, -.9))), 0.);
        if (decoration && !overcast) daylight += vec3(.55, .39, .23) * pow(sun, 12.);
        gl_FragColor = vec4(mix(haze, daylight, 1. - exp(-5. * h)), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  // Ground paints overlapping markings without writing depth. Draw sky first.
  sky.renderOrder = -2;
  return { uniforms, sky };
}

function noise() {
  const random = seeded(817);
  // Bake soft variation and fine grit into the same tile. On a software GPU
  // the view can cover several overlapping layers of pavement and paint.
  const size = 512;
  const randoms = Uint8Array.from({ length: size * size }, () => random() * 256);
  const data = new Uint8Array(randoms.length);
  function sample(x: number, y: number, step: number) {
    const dx = x % step / step, dy = y % step / step;
    const x0 = x - x % step, x1 = (x0 + step) % size;
    const y0 = (y - y % step) * size, y1 = (y0 + step * size) % data.length;
    const a = randoms[x0 + y0] * (1 - dx) + randoms[x1 + y0] * dx;
    const b = randoms[x0 + y1] * (1 - dx) + randoms[x1 + y1] * dx;
    return a * (1 - dy) + b * dy;
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      data[i] = 0.56 * randoms[i] + 0.27 * sample(x, y, 4) + 0.17 * sample(x, y, 32);
    }
  }
  const map = new DataTexture(data, size, size, RedFormat);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  return map;
}

function sockMesh() {
  const sleeve = new Faces(worldPoint);
  for (let band = 0; band < 5; band++) {
    const point = (i: number, ring: number): Position => {
      const radius = 0.36 - ring * 0.04;
      return [Math.sin(i * Math.PI / 8) * radius, ring * 0.62, Math.cos(i * Math.PI / 8) * radius];
    };
    for (let i = 0; i < 16; i++) {
      const orange = band % 2 === 0;
      const color = i < 4 || i >= 12 ? (orange ? 0xff661d : 0xfff9f0) : (orange ? 0xd84914 : 0xd2d1cd);
      sleeve.face(color, point(i, band), point(i + 1, band), point(i + 1, band + 1), point(i, band + 1));
    }
  }
  return sleeve.geometry();
}

function fixtures(g: Ground) {
  const props = new Faces(worldPoint);
  const [x, y] = field.landmarks.windsock;
  for (let i = 0; i < 32; i++) {
    const edge = (j: number, radius: number): Position => [
      x + Math.sin(j * Math.PI / 16) * radius, y + Math.cos(j * Math.PI / 16) * radius, 0,
    ];
    g.face(0xecead9, edge(i, 7), edge(i + 1, 7), edge(i + 1, 7.5), edge(i, 7.5));
  }
  props.face(0x9aa1a4, [x - 0.07, y, 0], [x + 0.07, y, 0], [x + 0.05, y, 6], [x - 0.05, y, 6]);
  props.face(0x828789, [x, y - 0.07, 0], [x, y + 0.07, 0], [x, y + 0.05, 6], [x, y - 0.05, 6]);
  const direction = [field.signs.B, field.signs.C, field.signs.D, field.signs.E];
  const mandatory = Object.values(field.holds).map(({ sign, facingTrueDeg }) => ({ point: sign, facingTrueDeg }));
  for (const { point: [e, n], facingTrueDeg } of [...direction, ...mandatory]) {
    const horizontal = facingTrueDeg % 180 === 0;
    const at = (s: number, h: number): Position => [e + (horizontal ? s : 0), n + (horizontal ? 0 : s), h];
    for (const s of [-1.42, 1.42]) props.face(0x414346, at(s, 0), at(s + 0.12, 0), at(s + 0.12, 0.4), at(s, 0.4));
    g.rect(0x626754, e - (horizontal ? 2 : 0.2), n - (horizontal ? 0.2 : 2), e + (horizontal ? 2.4 : 0.6), n + (horizontal ? 0.7 : 2.5));
  }
  return props.geometry();
}

/** A static exterior layer for the supplied world camera. No animation loop,
 * lesson state or network. Dispose this instance when the view is removed. */
export function createOutside(region?: Region) {
  const scene = new Scene();
  const { sky, uniforms } = atmosphere();
  const { geometry, atlas } = signBoards(region?.signs);
  const grain = noise();
  function surface(kind: "ground" | "board" | "solid") {
    return new ShaderMaterial({
      uniforms: { ...uniforms, grain: { value: grain }, atlas: { value: atlas } },
      vertexColors: true, side: kind === "board" ? FrontSide : DoubleSide,
      depthWrite: kind !== "ground",
      defines: { [kind.toUpperCase()]: 1 },
      vertexShader: `
        varying vec3 point, tint;
        varying vec2 label;
        void main() {
          point = (modelMatrix * vec4(position, 1.)).xyz;
          tint = color;
          label = uv;
          gl_Position = projectionMatrix * viewMatrix * vec4(point, 1.);
        }`,
      fragmentShader: `
        varying vec3 point, tint;
        varying vec2 label;
        uniform vec3 haze;
        uniform float rangeM, ceilingM;
        uniform sampler2D grain, atlas;
        uniform bool decoration;
        void main() {
          float d = length(point - cameraPosition);
          if (d > rangeM || max(point.y, cameraPosition.y) >= ceilingM) discard;
          vec3 base = tint;
          #ifdef GROUND
            float speckle = decoration ? texture2D(grain, point.xz * .04).r : .5;
            base *= .58 + .82 * speckle;
            base = mix(base, vec3(.17), .12 * smoothstep(.4, .75, base.r) * (.5 + speckle));
          #endif
          #ifdef SOLID
            base *= .92 + .16 * texture2D(grain, point.xz * .04 + point.y * .074).r;
          #endif
          #ifdef BOARD
            base = pow(texture2D(atlas, label).rgb, vec3(2.2));
          #endif
          float fog = d / rangeM;
          gl_FragColor = vec4(mix(base, haze, mix(fog, smoothstep(0., 1., fog), .25)), 1.);
          #include <colorspace_fragment>
        }`,
    });
  }
  const g = new Ground();
  const solid = surface("solid");
  const land = new Mesh(landscape(g, region), solid);
  paintField(g);
  const hangar = new Mesh(buildings(g), solid);
  const objects = new Mesh(fixtures(g), solid);
  const floor = new Mesh(g.geometry(), surface("ground"));
  floor.renderOrder = -1;
  const boards = new Mesh(geometry, surface("board"));
  const socks = [field.landmarks.windsock, ...(region?.socks ?? [])].map(point => {
    const sock = new Mesh(sockMesh(), solid);
    sock.position.copy(worldPoint([...point, 6]));
    return sock;
  });
  const parts = [floor, land, hangar, objects, ...socks, boards, sky];
  scene.add(...parts);

  function update({ view, sock: wind }: Weather) {
    scene.visible = view.kind === "daylight" && view.rangeM > 0;
    if (view.kind !== "daylight") return;
    uniforms.rangeM.value = view.rangeM;
    uniforms.overcast.value = view.ceilingFtMsl !== null;
    uniforms.ceilingM.value = view.ceilingFtMsl === null ? 100000 : (view.ceilingFtMsl - field.elevationFtMsl) * 0.3048;
    for (const sock of socks) sock.visible = wind !== null;
    if (!wind) return;
    const axis = new Vector3(0, -1, 0);
    if (wind.kind === "directional") {
      const a = wind.towardTrueDeg * Math.PI / 180;
      axis.set(Math.sin(a), -1 / wind.speedKt, -Math.cos(a)).normalize();
    }
    for (const sock of socks) sock.quaternion.setFromUnitVectors(new Vector3(0, 0, -1), axis);
  }

  function dispose() {
    scene.clear();
    for (const part of parts) part.geometry.dispose();
    for (const material of new Set(parts.map(part => part.material))) material.dispose();
    grain.dispose();
    atlas.dispose();
  }
  function decorate(on: boolean) {
    uniforms.decoration.value = on;
  }
  return { scene, update, decorate, dispose, hangar };
}
