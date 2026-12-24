import { expect, it } from "vitest";
import { pageView } from "./pageView";

const origin = "https://sector.example";

it("counts the page without shared map, receiver, query or extra event data", () => {
  const e = { type: "pageview", url: origin + "/?call=N123#map=37,-122", details: "private" } as const;
  expect(pageView(e, origin)).toEqual({ type: "pageview", url: origin + "/" });
  expect(pageView({ type: "pageview", url: "/practice/ksql#notes" }, origin)?.url)
    .toBe(origin + "/practice/ksql");
});

it("discards custom events, unknown pages and off-site or invalid URLs", () => {
  expect(pageView({ type: "event", url: "/" }, origin)).toBeNull();
  for (const url of ["/practice/aircraft/N123", "/practice/atis", "/practice/flight", "/practice/traffic", "/practice/readback", "/api/wx", "//example.com/", "http://["]) {
    expect(pageView({ type: "pageview", url }, origin)).toBeNull();
  }
});
