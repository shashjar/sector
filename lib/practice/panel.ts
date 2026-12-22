export interface Point {
  x: number;
  y: number;
}

export interface Dimensions {
  width: number;
  height: number;
}

export interface Marker extends Point {
  label: string;
  size: keyof typeof RADII;
}

/** Marker radius as a fraction of the shorter side of the original image. */
const RADII = { small: 0.035, medium: 0.065, large: 0.11 };
export const MAX_MARKERS = 60;
export const LABEL_LIMIT = 64;
export const CENTER = { x: 0.5, y: 0.5 };

function clamp(value: number) {
  return Math.max(0, Math.min(1, value));
}

export function photoPoint(clientX: number, clientY: number, bounds: Dimensions & { left: number; top: number }) {
  return { x: clamp((clientX - bounds.left) / bounds.width), y: clamp((clientY - bounds.top) / bounds.height) };
}

export function movePoint(point: Point, key: string, fast: boolean) {
  const delta = fast ? 0.05 : 0.01;
  switch (key) {
    case "ArrowRight": return { ...point, x: clamp(point.x + delta) };
    case "ArrowLeft": return { ...point, x: clamp(point.x - delta) };
    case "ArrowUp": return { ...point, y: clamp(point.y - delta) };
    case "ArrowDown": return { ...point, y: clamp(point.y + delta) };
    default: return null;
  }
}

export function radius(marker: Marker, image: Dimensions) {
  return Math.min(image.width, image.height) * RADII[marker.size];
}

/** Use the same image-space circle for drawing and scoring at every zoom. */
export function hit(point: Point, marker: Marker, image: Dimensions) {
  return Math.hypot((point.x - marker.x) * image.width, (point.y - marker.y) * image.height)
    <= radius(marker, image) + 1e-8;
}

export function validMarkers(value: unknown): value is Marker[] {
  return Array.isArray(value) && value.length <= MAX_MARKERS && value.every(item =>
    item && typeof item.label === "string" && item.label.trim() && item.label.length <= LABEL_LIMIT &&
    typeof item.size === "string" && Object.hasOwn(RADII, item.size) && Number.isFinite(item.x) && item.x >= 0 && item.x <= 1 &&
    Number.isFinite(item.y) && item.y >= 0 && item.y <= 1,
  );
}

export function shuffleMarkers(markers: Marker[]) {
  const order = [...markers];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
