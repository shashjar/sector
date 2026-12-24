import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { startSurface } from "@/lib/practice/flight/surface";
import { Overhead } from "./Overhead";

function northbound(northM: number) {
  const aircraft = { ...startSurface(), eastM: 880, northM, headingTrueDeg: 0 };
  return renderToStaticMarkup(createElement(Overhead, { aircraft }));
}

describe("north-up ground reference", () => {
  it("draws the full Bravo widening and labels it without claiming traffic visibility", () => {
    const view = northbound(-150);
    // Field drawing (m): east 856…904, north −190…−120. SVG y increases south.
    expect(view).toContain('<rect x="856" y="120" width="48" height="70"');
    expect(view).toContain("Bravo run-up pad");
    expect(view).toContain("Traffic not shown");
    expect(view).not.toContain("743KT");
  });

  it("withholds a label clipped at the edge of the 35 m forward view", () => {
    expect(northbound(-184)).not.toContain("Bravo run-up pad");
    expect(northbound(-180)).toContain("Bravo run-up pad");
    expect(northbound(-142)).toContain("Bravo run-up pad");
    expect(northbound(-141)).not.toContain("Bravo run-up pad"); // scale bar
    expect(northbound(-120)).not.toContain("Bravo run-up pad");
  });
});
