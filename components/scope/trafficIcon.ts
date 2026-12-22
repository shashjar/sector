/**
 * Target symbols.
 *
 * Drawn at runtime rather than shipped as a file.
 *
 * A chevron points along the reported track. A dot implies no direction.
 */

const SIZE = 22;
const SCALE = 2;

export interface TargetImage {
  id: string;
  data: ImageData;
  pixelRatio: number;
}

function drawTarget(hasTrack: boolean, fill: string): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE * SCALE;
  canvas.height = SIZE * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2d canvas unavailable — cannot build target symbol");

  ctx.scale(SCALE, SCALE);
  ctx.translate(SIZE / 2, SIZE / 2);

  // Points north; MapLibre rotates it to the reported track.
  ctx.beginPath();
  if (hasTrack) {
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-6, 7);
  } else {
    ctx.arc(0, 0, 5, 0, 2 * Math.PI);
  }
  ctx.closePath();

  ctx.lineJoin = "round";
  ctx.strokeStyle = "#05080b";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = fill;
  ctx.fill();

  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export const TARGET_ICON = "target-chevron";
export const TARGET_ICON_SELECTED = "target-chevron-selected";

export const DOT_ICON = "target-dot";
export const DOT_ICON_SELECTED = "target-dot-selected";

export function buildTargetIcons(): TargetImage[] {
  return [
    { id: TARGET_ICON, data: drawTarget(true, "#dce6f0"), pixelRatio: SCALE },
    { id: TARGET_ICON_SELECTED, data: drawTarget(true, "#f0a202"), pixelRatio: SCALE },
    { id: DOT_ICON, data: drawTarget(false, "#dce6f0"), pixelRatio: SCALE },
    { id: DOT_ICON_SELECTED, data: drawTarget(false, "#f0a202"), pixelRatio: SCALE },
  ];
}
