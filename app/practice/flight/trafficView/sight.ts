import { createContext, type Ref } from "react";
import type { Scan } from "@/lib/practice/flight/trafficView";

// A room may sample its own mounted camera. No sharing between sessions,
// no component state updates on each paint and no saved sighting on retry.
export type ReadSight = () => Scan | null;
export const Sight = createContext<Ref<ReadSight>>(null);

// The optics test assumes an unobstructed canvas. Withhold visual evidence
// on a hidden tab, under a modal or inside a cropped or scrolled container.
// The text alternative can still describe the same view.
export function inView(canvas: HTMLCanvasElement, pixels: readonly { x: number; y: number }[]) {
  if (!canvas.isConnected || document.hidden || !pixels.length) return false;
  if (canvas.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) return false;
  const { left, right, top, bottom, width, height } = canvas.getBoundingClientRect();
  if (width < 2 || height < 2) return false;
  const visible = (x: number, y: number) => document.elementFromPoint(x, y) === canvas;
  return visible(left + 1, top + 1) && visible(right - 1, top + 1)
    && visible(left + 1, bottom - 1) && visible(right - 1, bottom - 1)
    && visible(left + width / 2, top + height / 2)
    // All screen samples used to resolve the silhouette must be exposed,
    // even when a floating control covers just the edge of a wing.
    && pixels.every(p => visible(left + p.x * width / canvas.clientWidth, top + p.y * height / canvas.clientHeight));
}
