import { expect, it } from "vitest";

import { findFeed } from "./feeds";
import { mapLinkUrl, parseMapLink } from "./mapLink";
import { DEFAULT_MAP_VIEW } from "./mapView";

const location = new URL("https://sector.example/?private=foo#history");
const view = { ...DEFAULT_MAP_VIEW, basemap: "street" as const, pitch: 23, bearing: -36.25, zoom: 11.5 };

it("puts camera data in the fragment only, without copying private state", () => {
  const url = new URL(mapLinkUrl(location, { view }));
  expect(url.search).toBe("");
  expect(url.hash).not.toMatch(/history|airport|feed/);
  expect(parseMapLink(url.hash)).toEqual({ view });
});

it("round trips selected airport and a separate catalog receiver", () => {
  const linked = { view: DEFAULT_MAP_VIEW, airport: "KJFK", feed: findFeed("ksfo_twr")! };
  const url = new URL(mapLinkUrl(location, linked));
  expect(parseMapLink(url.hash)).toEqual(linked);
});

it.each([
  "", "#top", "#map=,,&layer=street", "#map=NaN,0,2&layer=street",
  "#map=90,0,10&layer=street", "#map=0,180,10&layer=constructor",
  "#map=0,10,4&layer=street&layer=sectional", "#map=0,10,4&layer=street&feed=a&feed=b",
  "#map=0,10,4,30&layer=street", "#map=1,2,3,4,75&layer=street",
])("discards invalid map links %s", (hash) => expect(parseMapLink(hash)).toBeNull());

it("discards unverifiable receiver paths and malformed airport IDs", () => {
  const link = parseMapLink("#map=1,2,3&layer=street&feed=https://example.test/&airport=<script>");
  expect(link?.view.zoom).toBe(3);
  expect(link?.feed).toBeUndefined();
  expect(link?.airport).toBeUndefined();
});
