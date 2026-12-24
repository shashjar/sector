import { DoubleSide, Mesh, MeshBasicMaterial } from "three";
import { trainer } from "@/lib/practice/flight/fixtures/localLesson";
import { cabinPoint, type Body } from "@/lib/practice/flight/projection";
import { Faces } from "./faces";

// Opaque portions of Trainer A, deck revision 1. Clear panes have no mesh.
// Use this same mesh to reject lines of sight behind cockpit structure.
export function createShell({ backing = true }: { backing?: boolean } = {}) {
  const shell = new Faces(cabinPoint);
  const { glareShield: [lip, half, top], cowling: [nose, width, high], pillars } = trainer;
  const tip = [trainer.noseM, 0, 1.17] as const;
  for (const side of [-1, 1]) {
    const edge = half * side, rim = width * side;
    // Tapered enamel cowl with a fine longitudinal seam and darker returns.
    const root: Body = [lip, edge, top], far: Body = [nose, rim, high];
    const band: Body = [lip, side * 0.003, top], end: Body = [nose, side * 0.003, high];
    shell.face([0x879296, 0x98a6a9, 0xf5f2e4, 0xdddcd1], root, band, end, far);
    shell.face(0x7e8e94, band, [lip, 0, top], [nose, 0, high], end);
    shell.face(0xc4c5ba, far, [nose, 0, high], tip);
    shell.face([0x405261, 0x9cb2bd, 0x879296, 0x657682], root, far, [nose, rim, 0.9], [lip, edge, 0.9]);
    shell.face(0x73828c, far, tip, [nose, rim, 0.9]);
    const cowl = (f: number, r: number): Body => [f, r * side, top + (high - top) * (f - lip) / (nose - lip) + 0.0002];
    for (const f of [1.036, 1.493]) {
      const end = half + (width - half) * (f - lip) / (nose - lip);
      shell.face(0x83959d, cowl(f, 0.004), cowl(f + 0.003, 0.004), cowl(f + 0.003, end), cowl(f, end));
      for (const r of [0.04, 0.14, 0.24, 0.34]) {
        shell.face(0x879ca4, cowl(f + 0.014, r), cowl(f + 0.022, r - 0.004),
          cowl(f + 0.03, r), cowl(f + 0.022, r + 0.004));
      }
    }

    const wall = side * 0.62;
    // Sidewall, sill, aft jamb, roof rail and high wing underside.
    shell.face([0x333f49, 0x536474, 0x19212a, 0x1d2631],
      [-0.56, wall, 1.205], [0.48, wall, 1.205], [0.48, wall, 0.48], [-0.56, wall, 0.48]);
    const inner = side * 0.594;
    shell.face([0x25313c, 0x25313c, 0x4f5a65, 0x4f5a65],
      [-0.56, inner, 1.23], [0.48, inner, 1.23], [0.48, wall, 1.205], [-0.56, wall, 1.205]);
    shell.face(0x67727a, [-0.56, inner, 1.23], [0.48, inner, 1.23], [0.48, wall, 1.23], [-0.56, wall, 1.23]);
    shell.face(0x485665, [-0.56, wall, 1.23], [-0.52, wall, 1.23], [-0.52, wall, 1.98], [-0.56, wall, 1.98]);
    shell.face([0x55616a, 0x748089, 0x39404a, 0x2f3842],
      [-0.56, wall, 1.92], [0.48, wall, 1.92], [0.48, wall, 1.98], [-0.56, wall, 1.98]);
    shell.face(0x303941, [-0.56, wall, 1.92], [0.48, wall, 1.92], [0.48, inner, 1.924], [-0.56, inner, 1.924]);
    shell.face([0x4e565a, 0x4e565a, 0x7a8183, 0x7a8183],
      [-0.56, inner, 1.924], [0.48, inner, 1.924], [0.48, inner, 1.965], [-0.56, inner, 1.965]);
    const wing = trainer.halfSpanM * side;
    shell.face([0x737e85, 0x8c999f, 0xb6c1c2, 0xb3bdbf],
      [-1.1, wall, 2.02], [0.45, wall, 2.02], [0.45, wing, 2.02], [-1.1, wing, 2.02]);
    for (const f of [-0.86, -0.12, 0.33]) {
      shell.face(0x74828a, [f, wall, 2.019], [f + 0.008, wall, 2.019], [f + 0.008, wing, 2.019], [f, wing, 2.019]);
    }

    const cheek: Body = [0.46, 0.6 * side, 1.23];
    shell.face([0x27333f, 0x72808b, 0x414f5a, 0x23303d], cheek, root, [lip, edge, 0.48], [0.46, wall, 0.48]);
    shell.face(0x293844, cheek, [0.46, wall, 1.23], [0.46, wall, 0.48]);
    const guard: Body = [0.59, edge, 1.485];
    shell.face([0x212d38, 0x525e66, 0x414f58], cheek, root, guard);
    shell.face([0x17232d, 0x343f49, 0x151c25, 0x172029], cheek, guard, [0.59, edge, 0.48], [0.46, wall, 0.48]);
  }

  for (const center of pillars.rightM) {
    const ring = (i: number, height: number): Body => {
      const angle = Math.PI * i / 16;
      const radius = pillars.widthM / 2;
      return [pillars.forwardM + radius * Math.cos(angle), center + radius * Math.sin(angle), height];
    };
    const color = (i: number, shade: number) => {
      const tone = Math.round(shade * (24 + 90 * (0.5 + Math.sin(Math.PI * i / 16) * Math.sign(center) * 0.5) ** 2));
      return tone * 0x010101 + 0x02090f;
    };
    const bands = [[pillars.bottomM, 0.65], [1.3, 1], [1.84, 1], [1.89, 0.75], [1.892, 0.2],
      [1.894, 1.3], [1.92, 1.2], [1.922, 0.4], [1.93, 1.1], [pillars.topM, 0.55]];
    for (let j = 1; j < bands.length; j++) {
      const [z1, a] = bands[j - 1], [z2, b] = bands[j];
      for (let i = 0; i < 32; i++) {
        shell.face([color(i, a), color(i + 1, a), color(i + 1, b), color(i, b)],
          ring(i, z1), ring(i + 1, z1), ring(i + 1, z2), ring(i, z2));
      }
    }
  }

  function across(c1: number, c2: number, f1: number, z1: number, f2: number, z2: number, span: number = half) {
    shell.face([c1, c1, c2, c2], [f1, -span, z1], [f1, span, z1], [f2, span, z2], [f2, -span, z2]);
  }
  across(0x272d32, 0x50585e, -0.56, 0.48, -0.56, 1.98, 0.62);
  across(0x5c6063, 0x9c9b93, -0.56, 1.98, 0.41, 1.98, 0.62);
  across(0x9c9b93, 0x736f68, 0.41, 1.98, 0.443, 1.975, 0.62);
  across(0x595d5c, 0x363e42, 0.443, 1.975, 0.445, 1.969, 0.62);
  across(0x64707a, 0x3f4b52, 0.445, 1.969, 0.45, 1.954, 0.62);
  across(0x3f4b52, 0x1d262c, 0.45, 1.954, 0.46, 1.95, 0.62);
  for (const r of [-0.53, -0.19, 0.19, 0.53]) {
    const bolt = (i: number): Body => [0.445, r + 0.004 * Math.cos(i * Math.PI / 4), 1.961 + 0.004 * Math.sin(i * Math.PI / 4)];
    shell.face([0x272f34, 0x243239, 0x17202a, 0x1f2a30, 0x56616b, 0xb3b7b5, 0x868b8b, 0x525d60],
      ...Array.from({ length: 8 }, (_, i) => bolt(i)));
  }
  across(0x222d36, 0x334452, -0.56, 0.48, lip, 0.48, 0.62);
  // Blank backing behind the separately fitted instrument panel.
  if (backing) across(0x11191f, 0x243039, lip, 0.48, lip, 1.477);
  across(0x25313b, 0x141c24, 0.59, 1.477, lip, 1.477);
  across(0x17212a, 0x1a232f, 0.59, 1.477, 0.59, 1.49);
  across(0x1a232f, 0x44515d, 0.59, 1.49, 0.594, 1.497);
  across(0x44515d, 0x5b6873, 0.594, 1.497, 0.6, top);
  across(0x495760, 0x303a44, 0.6, top, lip, top);

  const mesh = new Mesh(shell.geometry(), new MeshBasicMaterial({ side: DoubleSide, vertexColors: true }));
  mesh.name = "Trainer A windshield and cowl";
  return mesh;
}
