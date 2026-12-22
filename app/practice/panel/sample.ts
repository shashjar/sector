import type { Marker } from "@/lib/practice/panel";

// Original schematic for trying the trainer without a photograph. Its
// instruments deliberately have no readings or operational markings.
export const sampleMarkers: Marker[] = [
  { x: 146 / 1080, y: 174 / 540, label: "Left dial", size: "large" },
  { x: 400 / 1080, y: 174 / 540, label: "Horizon display", size: "large" },
  { x: 654 / 1080, y: 174 / 540, label: "Right dial", size: "large" },
  { x: 916 / 1080, y: 157 / 540, label: "Radio screen", size: "large" },
  { x: 450 / 1080, y: 414 / 540, label: "Blue switch", size: "medium" },
  { x: 974 / 1080, y: 414 / 540, label: "Right radio knob", size: "medium" },
];

export function drawSample(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d")!;
  c.setTransform(2, 0, 0, 2, 0, 0);
  function box(x: number, y: number, w: number, h: number, r: number, fill: string, stroke = "#50606e") {
    c.beginPath();
    if (c.roundRect) c.roundRect(x, y, w, h, r);
    else c.rect(x, y, w, h);
    c.fillStyle = fill;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = stroke;
    c.stroke();
  }
  function disk(x: number, y: number, r: number, fill: string, stroke = "#435262") {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
    c.strokeStyle = stroke;
    c.lineWidth = 2;
    c.stroke();
  }
  function line(x: number, y: number, a: number, b: number, width: number, color = "#c5d5df") {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(a, b);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  c.fillStyle = "#0b1016";
  c.fillRect(0, 0, 1080, 540);
  box(10, 10, 1060, 520, 42, "#1f2b36");
  for (const x of [146, 400, 654]) {
    box(x - 117, 51, 234, 246, 36, "#121921", "#34404d");
    disk(x, 174, 108, "#0a0f14");
    disk(x, 174, 97, "#111923", "#263646");
    c.save();
    c.translate(x, 174);
    const horizon = x === 400;
    if (horizon) {
      disk(0, 0, 83, "#3d6b89");
      c.beginPath();
      c.arc(0, 0, 83, 0, Math.PI);
      c.fillStyle = "#815441";
      c.fill();
      line(-83, 0, 83, 0, 3);
      for (const y of [-44, -24, 24, 44]) line(-16, y, 16, y, 3);
      line(-60, 3, -23, 3, 8, "#ffbb33");
      line(23, 3, 60, 3, 8, "#ffbb33");
    } else {
      for (let i = 0; i < 50; i++) {
        line(0, -88, 0, i % 5 ? -81 : -68, i % 5 ? 2 : 4);
        c.rotate(Math.PI / 25);
      }
      line(0, 0, x === 146 ? -47 : 30, -57, 6);
      if (x === 654) line(0, 0, 34, 24, 8);
    }
    disk(0, 0, 8, horizon ? "#ffbb33" : "#a1b2bd", "#10171d");
    c.restore();
  }
  box(37, 335, 726, 160, 16, "#141e28");
  for (let i = 0; i < 7; i++) {
    const x = 90 + i * 90;
    box(x - 26, 372, 52, 84, 8, "#060a0e");
    box(x - 20, 380, 40, 64, 6, i === 4 ? "#529dd9" : "#4a5d6e");
    line(x - 12, 394, x + 12, 394, 3, "#d3e0e8");
  }
  disk(705, 414, 32, "#080c11");
  disk(705, 414, 21, "#ba6143");
  box(793, 51, 247, 444, 18, "#111922");
  box(813, 81, 206, 153, 9, "#091216");
  for (let i = 0; i < 10; i++) {
    const x = 838 + i * 17;
    line(x, 191, x, 178 - (i * 27) % 64, 9, "#76c7bb");
  }
  for (let i = 0; i < 5; i++) box(817 + i * 42, 262, 30, 31, 4, "#334454");
  for (const x of [858, 974]) {
    disk(x, 414, 46, "#070a0e");
    disk(x, 414, 37, "#334454");
    line(x, 398, x, 380, 5, "#ffbb33");
  }
}
