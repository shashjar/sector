import type { TargetImage } from "./trafficIcon";
import { buildAirportIcons } from "./airportSymbols";

/** Compact symbols for the chart legend and the map, distinct from aircraft. */
export function buildChartIcons(): TargetImage[] {
  const navigation = ["navaid", "fix"].map((id) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 40;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(2, 2);
    ctx.translate(10, 10);
    const nav = id === "navaid";
    const sides = nav ? 6 : 3;
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const angle = i * 2 * Math.PI / sides - (nav ? 0 : Math.PI / 2);
      ctx.lineTo(7 * Math.cos(angle), 7 * Math.sin(angle));
    }
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.fillStyle = "#09131c";
    ctx.fill();
    ctx.strokeStyle = "#09131c";
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.strokeStyle = nav ? "#83e3e5" : "#c4cdd8";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    if (nav) {
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, 2 * Math.PI);
      ctx.fill();
    }
    return { id, pixelRatio: 2, data: ctx.getImageData(0, 0, 40, 40) };
  });
  return [...navigation, ...buildAirportIcons()];
}
