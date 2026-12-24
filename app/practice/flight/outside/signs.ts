import { CanvasTexture, Float32BufferAttribute } from "three";
import { field, type Point } from "@/lib/practice/flight/fixtures/localLesson";
import { worldPoint } from "@/lib/practice/flight/projection";
import { Faces } from "./faces";

const { signs, holds } = field;
const basic = ["18-36", "36-18", "9-27", "27-9", "C", "B", "D", "E", "boundary", "back"];
export type Board = { point: Point; facingTrueDeg: number; label: "9-27" | "L" };
const black = "#191d20", yellow = "#ffcc29", red = "#bb2622";
const width = 512, height = 128;

// One local atlas. No fetched typeface or pre-printed images.
function atlas(faces: readonly string[]) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height * faces.length;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("Sign drawing unavailable");
  const letter = (text: string, color: string, left: number, right: number) => {
    pen.save();
    pen.font = "bold 112px Arial, sans-serif";
    const box = pen.measureText(text);
    const scale = signs.letterHeightM * height / (box.actualBoundingBoxAscent + box.actualBoundingBoxDescent);
    pen.translate((left + right) / 2, height / 2);
    pen.scale(Math.min(scale, (right - left) / box.width), scale);
    pen.fillStyle = color;
    pen.fillText(text, -box.width / 2, (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
    pen.restore();
  };
  for (const text of faces) {
    const runway = text.includes("-");
    pen.fillStyle = runway ? red : text === "back" ? "#404546" : yellow;
    pen.fillRect(0, 0, width, height);
    if (runway) {
      letter(text, "#fffdf8", 16, width - 16);
    } else if (text === "boundary") {
      pen.fillStyle = black;
      for (let i = 0; i < 4; i++) {
        for (let x = 0; x < width; x += 80) pen.fillRect(x, 16 + i * 28, i < 2 ? 48 : 80, 12);
      }
    } else if (text !== "back") {
      const alpha = text === "C" || text === "B";
      const start = alpha ? 60 : 126;
      pen.fillStyle = black;
      pen.fillRect(start, 55, 106, 18);
      pen.beginPath();
      pen.moveTo(start - 34, 64);
      pen.lineTo(start + 24, 24);
      pen.lineTo(start + 24, 104);
      pen.fill();
      letter(text, black, start + 114, start + 250);
      if (alpha) {
        pen.fillRect(346, 0, 166, height);
        pen.strokeStyle = yellow;
        pen.lineWidth = 4;
        pen.strokeRect(354, 7, 150, height - 14);
        letter("A", yellow, 365, 490);
      }
    }
    pen.translate(0, height);
  }
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}

export function signBoards(extra: readonly Board[] = []) {
  const faces = [...new Set([...basic, ...extra.map(s => s.label)])];
  const boards = new Faces(worldPoint), uv: number[] = [];
  function board(point: Point, facing: number, face: string, reverse: string) {
    const half = signs.widthM / 2, mid = signs.centerHeightM;
    for (const side of [1, -1]) {
      const a = facing * Math.PI / 180;
      const corner = (x: number, z: number) => [
        point[0] + side * (0.04 * Math.sin(a) - x * Math.cos(a)),
        point[1] + side * (0.04 * Math.cos(a) + x * Math.sin(a)), mid + z,
      ] as const;
      boards.face(0xffffff, corner(-half, -0.5), corner(half, -0.5), corner(half, 0.5), corner(-half, 0.5));
      const i = faces.indexOf(side === 1 ? face : reverse);
      const top = 1 - (i + 0.01) / faces.length, bottom = 1 - (i + 0.99) / faces.length;
      uv.push(0, bottom, 1, bottom, 1, top, 0, top);
    }
  }
  for (const hold of Object.values(holds)) {
    const text = { 270: "18-36", 90: "36-18", 180: "9-27", 0: "27-9" }[hold.facingTrueDeg];
    board(hold.sign, hold.facingTrueDeg, text, "boundary");
  }
  for (const name of ["B", "C", "D", "E"] as const) {
    const { point, facingTrueDeg } = signs[name];
    board(point, facingTrueDeg, name, "back");
  }
  for (const { point, facingTrueDeg, label } of extra) {
    board(point, facingTrueDeg, label, label.includes("-") ? "boundary" : "back");
  }
  const geometry = boards.geometry();
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  return { geometry, atlas: atlas(faces) };
}
