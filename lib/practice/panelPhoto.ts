import type { Dimensions } from "./panel";

export interface Photo extends Dimensions {
  blob: Blob;
}

const MAX_BYTES = 15 * 1024 * 1024;
const MAX_PIXELS = 24_000_000;
const LONG_EDGE = 2560;
export const PHOTO_LIMITS = "JPEG or PNG · up to 15 MB and 24 megapixels";
const FORMAT_ERROR = "Choose a valid JPEG or PNG photo.";

function dimensions(width: number, height: number) {
  if (!width || !height) throw new Error(FORMAT_ERROR);
  if (width * height > MAX_PIXELS || Math.max(width, height) > 10_000) {
    throw new Error("Choose a smaller image, up to 24 megapixels and 10,000 pixels per side.");
  }
  return { width, height };
}

/** Read dimensions before asking the browser to allocate a decoded bitmap.
 * Never trust a file extension, MIME label or dimensions from local storage. */
export function photoHeader(bytes: DataView) {
  const n = bytes.byteLength;
  if (n >= 24 && bytes.getUint32(0) === 0x89504e47 && bytes.getUint32(4) === 0x0d0a1a0a &&
      bytes.getUint32(8) === 13 && bytes.getUint32(12) === 0x49484452) {
    return { type: "image/png", ...dimensions(bytes.getUint32(16), bytes.getUint32(20)) };
  }
  if (n >= 4 && bytes.getUint16(0) === 0xffd8) {
    let p = 2;
    while (p + 4 <= n && bytes.getUint8(p) === 0xff) {
      while (p < n && bytes.getUint8(p) === 0xff) p++;
      if (p + 3 > n) break;
      const marker = bytes.getUint8(p++);
      const length = bytes.getUint16(p);
      if (marker === 0xda || marker === 0xd9 || length < 2 || p + length > n) break;
      // Baseline, extended sequential or progressive JPEG start of frame.
      if (marker >= 0xc0 && marker <= 0xc2 && length >= 8) {
        return { type: "image/jpeg", ...dimensions(bytes.getUint16(p + 5), bytes.getUint16(p + 3)) };
      }
      p += length;
    }
  }
  throw new Error(FORMAT_ERROR);
}

export async function canvasPhoto(canvas: HTMLCanvasElement): Promise<Photo> {
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.93));
  if (!blob || blob.size > MAX_BYTES) throw new Error("Unable to prepare that image. Try a smaller photo.");
  return { blob, width: canvas.width, height: canvas.height };
}

export async function readPanelPhoto(file: Blob, saved = false): Promise<Photo> {
  if (!file.size) throw new Error(FORMAT_ERROR);
  if (file.size > MAX_BYTES) throw new Error("Choose a photo under 15 MB.");
  const header = photoHeader(new DataView(await file.arrayBuffer()));
  if (file.type && file.type !== header.type) throw new Error(FORMAT_ERROR);
  const blob = file.slice(0, file.size, header.type);
  const source = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = source;
    await image.decode().catch(() => { throw new Error(FORMAT_ERROR); });
    // naturalWidth/Height reflect the orientation of a phone photo.
    const { width, height } = dimensions(image.naturalWidth, image.naturalHeight);
    if (saved) return { blob, width, height };
    // Persist only a bounded, flattened copy without the original file's
    // name, location metadata or additional animation frames.
    const scale = Math.min(1, LONG_EDGE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image editing is unavailable in this browser.");
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await canvasPhoto(canvas);
  } finally {
    URL.revokeObjectURL(source);
  }
}
