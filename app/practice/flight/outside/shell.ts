import { DoubleSide, Mesh, MeshBasicMaterial } from "three";
import { trainer } from "@/lib/practice/flight/fixtures/localLesson";
import { cabinPoint, type Body } from "@/lib/practice/flight/projection";
import { Faces } from "./faces";
import { headliner, windowFrame, windshieldPosts } from "./windowTrim";

// Opaque portions of Trainer A, deck revision 1. Clear panes have no mesh.
// Use this same mesh to reject lines of sight behind cockpit structure.
export function createShell({ backing = true }: { backing?: boolean } = {}) {
  const shell = new Faces(cabinPoint);
  const { glareShield: [lip, half, top], cowling: [nose, width, high] } = trainer;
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
    windowFrame(shell, side);
    const wing = trainer.halfSpanM * side;
    shell.face([0x737e85, 0x8c999f, 0xb6c1c2, 0xb3bdbf],
      [-1.1, wall, 2.02], [0.45, wall, 2.02], [0.45, wing, 2.02], [-1.1, wing, 2.02]);
    for (const f of [-0.86, -0.12, 0.33]) {
      shell.face(0x74828a, [f, wall, 2.019], [f + 0.008, wall, 2.019], [f + 0.008, wing, 2.019], [f, wing, 2.019]);
    }

    const cheek: Body = [0.46, 0.6 * side, 1.23];
    shell.face([0x272a2c, 0x676969, 0x131618, 0x111418], cheek, root, [lip, edge, 0.48], [0.46, wall, 0.48]);
    shell.face(0x191c1f, cheek, [0.46, wall, 1.23], [0.46, wall, 0.48]);
    const guard: Body = [0.59, edge, 1.485];
    shell.face([0x212d38, 0x525e66, 0x414f58], cheek, root, guard);
    shell.face([0x181a1b, 0x535652, 0x161a1e, 0x1f2428], cheek, guard, [0.59, edge, 0.48], [0.46, wall, 0.48]);
  }

  windshieldPosts(shell);
  headliner(shell);

  function across(c1: number, c2: number, f1: number, z1: number, f2: number, z2: number, span: number = half) {
    shell.face([c1, c1, c2, c2], [f1, -span, z1], [f1, span, z1], [f2, span, z2], [f2, -span, z2]);
  }
  across(0xb4afa2, 0x726f68, 0.41, 1.98, 0.443, 1.975, 0.62);
  across(0x595d5c, 0x363e42, 0.443, 1.975, 0.445, 1.969, 0.62);
  across(0x6a6a67, 0x444747, 0.445, 1.969, 0.45, 1.954, 0.62);
  across(0x344045, 0x171f23, 0.45, 1.954, 0.46, 1.95, 0.62);
  across(0x121518, 0x16181a, -0.56, 0.48, lip, 0.48, 0.62);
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
