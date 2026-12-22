import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync("app/globals.css", "utf8");

function luminance(token: string) {
  const rgb = css.match(new RegExp(`--${token}: #([a-f0-9]{6});`, "i"))?.[1];
  if (!rgb) throw new Error(`Missing color token: ${token}`);
  const [r, g, b] = [0, 2, 4].map((offset) => {
    const value = parseInt(rgb.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

it.each(["bg", "surface", "surface-2", "accent-wash"])("maintains 4.5:1 normal text contrast on %s", (surface) => {
  for (const token of ["text", "text-dim", "text-faint", "vfr", "mvfr", "ifr", "lifr", "accent", "accent-bright"]) {
    const ratio = (luminance(token) + 0.05) / (luminance(surface) + 0.05);
    expect(ratio, token).toBeGreaterThanOrEqual(4.5);
  }
});
