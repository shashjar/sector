import { describe, expect, it } from "vitest";
import { CENTER, hit, MAX_MARKERS, movePoint, photoPoint, radius, shuffleMarkers, validMarkers, type Marker } from "./panel";
import { photoHeader, readPanelPhoto } from "./panelPhoto";

const marker: Marker = { ...CENTER, size: "medium", label: "Radio knob" };

describe("cockpit practice", () => {
  it("normalizes photo-relative coordinates after zooming and panning", () => {
    expect(photoPoint(20, 100, { left: -80, top: 50, width: 400, height: 100 })).toEqual({ x: 0.25, y: 0.5 });
    expect(photoPoint(-5, 501, { left: 5, top: 0, width: 100, height: 500 })).toEqual({ x: 0, y: 1 });
    expect(movePoint(CENTER, "ArrowUp", false)).toEqual({ x: 0.5, y: 0.49 });
    expect(movePoint(CENTER, "ArrowRight", true)).toEqual({ x: 0.55, y: 0.5 });
    expect(movePoint({ x: 1, y: 0.99 }, "ArrowDown", true)).toEqual({ x: 1, y: 1 });
    expect(movePoint(CENTER, "Enter", false)).toBeNull();
  });

  it("scores the same circle on wide, portrait and zoomed photos including the boundary", () => {
    for (const image of [{ width: 1000, height: 250 }, { width: 500, height: 1000 }, { width: 2000, height: 2000 }]) {
      const limit = radius(marker, image);
      expect(hit({ ...CENTER, x: CENTER.x - limit / image.width }, marker, image)).toBe(true);
      expect(hit({ ...CENTER, y: CENTER.y + limit / image.height }, marker, image)).toBe(true);
      expect(hit({ ...CENTER, x: CENTER.x + (limit + 1) / image.width }, marker, image)).toBe(false);
      expect(hit({ x: CENTER.x + limit / image.width, y: CENTER.y + limit / image.height }, marker, image)).toBe(false);
    }
  });

  it("reviews each marker once and keeps the original study order", () => {
    const markers = [marker, { ...marker, label: "Upper dial" }, { ...marker, label: "Display" }];
    const shuffled = shuffleMarkers(markers);
    expect(shuffled).not.toBe(markers);
    expect(shuffled).toHaveLength(markers.length);
    expect(new Set(shuffled)).toEqual(new Set(markers));
    expect(markers[0]).toBe(marker);
  });

  it("rejects malformed saved coordinates, target sizes and labels", () => {
    expect(validMarkers([marker])).toBe(true);
    for (const invalid of [{ x: NaN }, { x: -1 }, { y: 1.1 }, { size: "__proto__" }, { label: " " }, { label: "x".repeat(65) }]) {
      expect(validMarkers([{ ...marker, ...invalid }])).toBe(false);
    }
    expect(validMarkers(Array(MAX_MARKERS + 1).fill(marker))).toBe(false);
  });
});

describe("local photo preflight", () => {
  const png = [0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82];
  const jpeg = [255, 216, 255, 225, 0, 4, 0, 0, 255, 194, 0, 8, 8, 2, 0, 4, 0, 3];
  const inspect = (bytes: number[]) => photoHeader(new DataView(Uint8Array.from(bytes).buffer));

  it("recognizes PNG and JPEG after metadata and bounds dimensions before decoding", () => {
    expect(inspect([...png, 0, 0, 4, 0, 0, 0, 2, 0])).toEqual({ type: "image/png", width: 1024, height: 512 });
    expect(inspect(jpeg)).toEqual({ type: "image/jpeg", width: 1024, height: 512 });
    expect(() => inspect([...png, 0, 0, 24, 0, 0, 0, 24, 0])).toThrow(/smaller image/);
    expect(() => inspect([...jpeg.slice(0, 13), 255, 255, 1, 0, 3])).toThrow(/smaller image/);
  });

  it("rejects truncation, false file types, oversized files and non-image bytes", async () => {
    for (let i = 0; i < jpeg.length; i++) expect(() => inspect(jpeg.slice(0, i))).toThrow(/JPEG/);
    expect(() => inspect([255, 216, 255, 225, 0, 0])).toThrow(/JPEG/);
    const svg = new Blob(["<svg />"], { type: "image/png" });
    const mismatch = new Blob([Uint8Array.from(jpeg)], { type: "image/png" });
    for (const blob of [svg, mismatch, new Blob()]) await expect(readPanelPhoto(blob)).rejects.toThrow(/JPEG/);
    await expect(readPanelPhoto({ size: 16 * 1024 * 1024 } as Blob)).rejects.toThrow(/15 MB/);
  });
});
