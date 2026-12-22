import { expect, it } from "vitest";
import { studyRouteGpx } from "./gpxPlan";
import type { Checkpoint } from "./route";

const start: Checkpoint = {
  position: [179.999999999, 0.0000001], name: "Bay & <Bridge> 🛩️", reason: "Private rationale",
};
const end: Checkpoint = {
  position: [-179, -0.0000001], name: "", reason: "Private notes",
};

it("exports a study-only GPX route in travel order, never private explanations", () => {
  const xml = studyRouteGpx([start, end, start]);
  expect(xml).toContain('xmlns="http://www.topografix.com/GPX/1/1" version="1.1"');
  expect(xml).toContain("Do not use for navigation");
  expect(xml).toContain('<rtept lat="0.0000001" lon="-180.0000000"><name>Bay &amp; &lt;Bridge&gt; 🛩️</name>');
  expect(xml).toContain('<rtept lat="-0.0000001" lon="-179.0000000"><name>Checkpoint 2</name>');
  expect(xml.match(/<rtept /g)).toHaveLength(3);
  expect(xml).not.toMatch(/Private|<ele>|<time>|<trk>/);
});

it("keeps names as plain XML text even with control characters, lone surrogates and injected tags", () => {
  const name = "</name><ele>900</ele><name>a\u0001b\ud83d";
  const xml = studyRouteGpx([{ ...start, name }, end]);
  expect(xml).toContain("&lt;/name&gt;&lt;ele&gt;900&lt;/ele&gt;&lt;name&gt;a�b�");
  expect(xml).not.toContain("<ele>");
});

it("refuses incomplete, invalid and oversized plans without silently truncating the route", () => {
  expect(() => studyRouteGpx([start])).toThrow(/2 to 200/);
  expect(() => studyRouteGpx([start, start])).toThrow(/too close/);
  expect(() => studyRouteGpx([{ ...start, position: [0, NaN] }, end])).toThrow(/inside/);
  expect(() => studyRouteGpx(Array.from({ length: 201 }, (_, i) => i % 2 ? start : end))).toThrow(/2 to 200/);
});
