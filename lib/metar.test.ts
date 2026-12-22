import { describe, expect, it } from "vitest";

import {
  categoryFrom,
  ceilingFrom,
  groupObservations,
  normalizeObservation,
  observationFreshness,
  parseVisibility,
  presentWeather,
  runwayWinds,
  skyWithoutCeiling,
  type RawMetar,
} from "./metar";

/** KSFO as the Aviation Weather Center returned it, trimmed to fields we read. */
const KSFO: RawMetar = {
  icaoId: "KSFO",
  obsTime: 1786312560,
  rawOb: "KSFO 092200Z 30020G27KT 10SM FEW015 21/14 A2984",
  temp: 20.6,
  dewp: 14.4,
  wdir: 300,
  wspd: 20,
  wgst: 27,
  visib: "10+",
  altim: 1010.6,
  fltCat: "VFR",
  clouds: [{ cover: "FEW", base: 1500 }],
};

describe("visibility", () => {
  it("reads plain numbers and the ten-or-more marker", () => {
    expect(parseVisibility(3)).toBe(3);
    expect(parseVisibility("10+")).toBe(10);
    expect(parseVisibility("6")).toBe(6);
  });

  it("reads the fractions low visibility is reported in", () => {
    expect(parseVisibility("1/2")).toBe(0.5);
    expect(parseVisibility("1/4")).toBe(0.25);
    expect(parseVisibility("1 1/2")).toBe(1.5);
    expect(parseVisibility("2 3/4")).toBe(2.75);
  });

  it("rejects anything it cannot read", () => {
    expect(parseVisibility(null)).toBeNull();
    expect(parseVisibility(undefined)).toBeNull();
    expect(parseVisibility("")).toBeNull();
    expect(parseVisibility("M")).toBeNull();
    expect(parseVisibility("1/0")).toBeNull();
    expect(parseVisibility("1 1/0")).toBeNull();
    expect(parseVisibility(-1)).toBeNull();
  });
});

describe("present weather", () => {
  it.each([
    ["-RA BR", "Light rain · Mist"],
    ["VCSH", "Showers in the vicinity"],
    ["+TSRAGR", "Thunderstorm with heavy rain, hail"],
    ["-FZDZ", "Light freezing drizzle"],
    ["+SHRASNPL", "Heavy rain showers, snow, ice pellets"],
    ["+FC", "Tornado or waterspout"],
    ["BCFG", "Patches of fog"],
    ["FZXX", "FZXX"],
    ["TS", "Thunderstorm"],
  ])("decodes %s while retaining unknown groups", (codes, description) => {
    expect(presentWeather(codes)).toBe(description);
  });
});

describe("ceiling", () => {
  it("is the lowest broken or overcast layer", () => {
    expect(
      ceilingFrom([
        { cover: "FEW", baseFt: 1000 },
        { cover: "BKN", baseFt: 3500 },
        { cover: "OVC", baseFt: 8000 },
      ]),
    ).toBe(3500);
  });

  it("ignores few and scattered however low they sit", () => {
    // A pilot can climb through scattered clouds; it is not a ceiling, and
    // treating it as one would report an open field as IFR.
    expect(
      ceilingFrom([
        { cover: "FEW", baseFt: 200 },
        { cover: "SCT", baseFt: 400 },
      ]),
    ).toBeNull();
  });

  it("counts vertical visibility as a ceiling", () => {
    // An obscured sky has no layer above it to climb into.
    expect(ceilingFrom([{ cover: "VV", baseFt: 200 }])).toBe(200);
  });

  it("uses the decoded layer in feet even when the METAR vertical field is in hundreds", () => {
    const observation = normalizeObservation({
      icaoId: "KIAH", obsTime: 1797952260, cover: "OVX", vertVis: 2, visib: 0.5,
      clouds: [{ cover: "OVX", base: 200 }],
      rawOb: "SPECI KIAH 221511Z 14005KT 1/2SM FG VV002 19/19 A2979 RMK AO2 T01890189",
    });
    expect(observation).toMatchObject({
      ceilingFt: 200, visibilitySm: 0.5, category: "LIFR", clouds: [{ cover: "OVX", baseFt: 200 }],
    });
  });

  it.each([2, 200])("checks stand-alone vertical visibility %d against the VV group", (vertVis) => {
    const observation = normalizeObservation({
      ...KSFO, rawOb: "SPECI KSFO 221511Z 14005KT 3SM BR VV002", cover: "OVX", vertVis, visib: 3, clouds: [], fltCat: null,
    });
    expect(observation).toMatchObject({
      ceilingFt: 200, visibilitySm: 3, category: "LIFR", clouds: [{ cover: "VV", baseFt: 200 }],
    });
    expect(normalizeObservation({
      ...KSFO, rawOb: "SPECI KSFO 221511Z 14005KT 1/4SM FG VV000", vertVis: 0, clouds: [{ cover: "VV", base: null }], fltCat: null,
    })).toMatchObject({ ceilingFt: 0, clouds: [{ cover: "VV", baseFt: 0 }] });
  });

  it.each([null, -1, NaN, 2])("keeps unconfirmed vertical visibility unknown (%s)", (vertVis) => {
    expect(normalizeObservation({
      ...KSFO, rawOb: "KSFO 221511Z VV/// RMK VV002", cover: "OVX", vertVis, clouds: [], fltCat: null,
    })).toMatchObject({ ceilingFt: null, category: "UNKNOWN" });
  });

  it("is absent for a clear sky", () => {
    expect(ceilingFrom([])).toBeNull();
    expect(ceilingFrom([{ cover: "CLR", baseFt: null }])).toBeNull();
  });
});

describe("flight category", () => {
  it("applies the regulatory thresholds", () => {
    expect(categoryFrom(5000, 10)).toBe("VFR");
    expect(categoryFrom(2000, 10)).toBe("MVFR");
    expect(categoryFrom(800, 10)).toBe("IFR");
    expect(categoryFrom(300, 10)).toBe("LIFR");
  });

  it("uses visibility when the sky is explicitly clear", () => {
    const clear = [{ cover: "SKC", baseFt: null }];
    expect(categoryFrom(null, 4, clear)).toBe("MVFR");
    expect(categoryFrom(null, 2, clear)).toBe("IFR");
    expect(categoryFrom(null, 0.5, clear)).toBe("LIFR");
  });

  it("takes whichever of ceiling and visibility is worse", () => {
    // A clear sky does not rescue a field sitting in fog.
    expect(categoryFrom(10000, 0.5)).toBe("LIFR");
    expect(categoryFrom(300, 10)).toBe("LIFR");
  });

  it("needs both visibility and a known sky to derive a category", () => {
    expect(categoryFrom(null, 10)).toBe("UNKNOWN");
    expect(categoryFrom(5000, null)).toBe("UNKNOWN");
    expect(categoryFrom(null, null, [{ cover: "CLR", baseFt: null }])).toBe("UNKNOWN");
  });

  it("is unknown when the station reports neither", () => {
    expect(categoryFrom(null, null)).toBe("UNKNOWN");
  });
});

describe("normalizing observations", () => {
  it("reads a full report", () => {
    const observation = normalizeObservation(KSFO);
    expect(observation).toMatchObject({
      icao: "KSFO",
      windDirDeg: 300,
      windSpeedKt: 20,
      windGustKt: 27,
      visibilitySm: 10,
      visibilityAtLeast: true,
      ceilingFt: null,
      category: "VFR",
    });
    // Seconds upstream, milliseconds everywhere here.
    expect(observation?.observedAt).toBe(1786312560 * 1000);
  });

  it("converts the altimeter from hectopascals to inches", () => {
    // 1010.6 hPa is 29.84 inHg — the number a pilot actually sets.
    expect(normalizeObservation(KSFO)?.altimeterInHg).toBeCloseTo(29.84, 2);
  });

  it("distinguishes variable wind from missing or invalid directions", () => {
    expect(normalizeObservation({ ...KSFO, wdir: "VRB" })).toMatchObject({
      windDirDeg: null, windVariable: true,
    });
    for (const wdir of [null, 999, -1]) {
      expect(normalizeObservation({ ...KSFO, wdir })).toMatchObject({
        windDirDeg: null, windVariable: false,
      });
    }
  });

  it("computes a category when the upstream omits one", () => {
    const partial = normalizeObservation({
      ...KSFO,
      fltCat: null,
      visib: 2,
      clouds: [{ cover: "OVC", base: 700 }],
    });
    expect(partial?.category).toBe("IFR");
  });

  it("preserves a published category even when inputs are missing", () => {
    expect(normalizeObservation({ ...KSFO, visib: null, fltCat: "IFR" })?.category).toBe("IFR");
  });

  it("leaves KHAF unclassified when visibility and fltCat are absent", () => {
    const haf = normalizeObservation({
      icaoId: "KHAF",
      obsTime: 1797898500,
      rawOb: "METAR KHAF 220015Z AUTO 34017G26KT SCT033 BKN040 BKN046 12/06 A3005 RMK AO2",
      clouds: [{ cover: "SCT", base: 3300 }, { cover: "BKN", base: 4000 }, { cover: "BKN", base: 4600 }],
    });
    expect(haf).toMatchObject({ ceilingFt: 4000, visibilitySm: null, category: "UNKNOWN" });
  });

  it.each(["SKC", "CLR"])("recognizes top-level %s with no layers", (cover) => {
    const report = normalizeObservation({ ...KSFO, clouds: [], cover, fltCat: null })!;
    expect(skyWithoutCeiling(report.clouds)).toBe("clear");
    expect(report.category).toBe("VFR");
  });

  it.each(["FEW", "SCT"])("distinguishes %s from a clear or unknown sky", (cover) => {
    const report = normalizeObservation({ ...KSFO, clouds: [{ cover, base: 900 }], fltCat: null })!;
    expect(skyWithoutCeiling(report.clouds)).toBe("no ceiling");
    expect(report.category).toBe("VFR");
  });

  it.each([
    { clouds: undefined }, { clouds: [] }, { clouds: [{ cover: "///" }] },
    { clouds: [{ cover: "BKN" }, { cover: "OVC", base: 5000 }] },
    { clouds: [{ cover: "VV", base: null }] },
  ])("treats missing sky or unknown ceiling heights as unknown: %j", ({ clouds }) => {
    const report = normalizeObservation({ ...KSFO, clouds, fltCat: null })!;
    expect(skyWithoutCeiling(report.clouds)).toBe("unknown");
    expect(report.ceilingFt).toBeNull();
    expect(report.category).toBe("UNKNOWN");
  });

  it("rejects records with no station or no time", () => {
    expect(normalizeObservation({ ...KSFO, icaoId: undefined })).toBeNull();
    expect(normalizeObservation({ ...KSFO, obsTime: undefined })).toBeNull();
  });
});

describe("reducing a batch", () => {
  const now = 1786312560 * 1000;

  it("ages hourly reports independently of fetch time", () => {
    expect(observationFreshness(now - 75 * 60_000, now)).toBe("current");
    expect(observationFreshness(now - 75 * 60_000 - 1, now)).toBe("stale");
    expect(observationFreshness(now - 180 * 60_000, now)).toBe("stale");
    expect(observationFreshness(now - 180 * 60_000 - 1, now)).toBe("expired");
  });

  it("separates each station's newest observation from earlier reports in reverse time order", () => {
    // Requesting an hours window returns several reports per station, because
    // the default lookback drops any field that has not reported recently.
    const { observations, history } = groupObservations([
      { ...KSFO, obsTime: 1786309000, rawOb: "older" },
      { ...KSFO, obsTime: 1786312560, rawOb: "newest" },
      { ...KSFO, obsTime: 1786311000, rawOb: "middle" },
      { ...KSFO, obsTime: 1786311000, rawOb: "duplicate" },
      { ...KSFO, obsTime: 1786301700, rawOb: "expired" },
      { ...KSFO, icaoId: "KSQL", obsTime: 1786312000 },
    ], now);

    expect(observations).toHaveLength(2);
    expect(observations.find((o) => o.icao === "KSFO")?.raw).toBe("newest");
    expect(history.KSFO.map((report) => report.raw)).toEqual(["middle", "older"]);
    expect(history.KSQL).toBeUndefined();
  });

  it("survives an empty or unusable batch", () => {
    expect(groupObservations([], now)).toEqual({ observations: [], history: {} });
    expect(groupObservations([{ rawOb: "junk" }], now)).toEqual({ observations: [], history: {} });
  });
});

describe("runway wind components", () => {
  const sql = [
    { ident: "12", headingTrue: 138 },
    { ident: "30", headingTrue: 318 },
  ];

  function wind(windDirDeg: number | null, windSpeedKt: number | null, windGustKt: number | null = null) {
    return { windDirDeg, windSpeedKt, windGustKt };
  }

  it("changes ends when the wind reverses", () => {
    const result = runwayWinds(wind(320, 11), sql)!;
    expect(result.favored.map((end) => end.ident)).toEqual(["30"]);
    expect(result.favored[0].headwindKt).toBeCloseTo(11, 1);
    expect(result.favored[0].crosswindKt).toBeLessThan(1);
    expect(result.favored[0].gustHeadwindKt).toBeNull();
    expect(result.favored[0].gustCrosswindKt).toBeNull();
    expect(runwayWinds(wind(140, 11), sql)?.favored[0].ident).toBe("12");
  });

  it("projects steady and gust speeds onto both ends across the 360° wrap", () => {
    const [tail, head] = runwayWinds(wind(3, 20, 30), sql)!.ends;
    expect(head.offsetDeg).toBeCloseTo(45, 6);
    expect(head.crosswindFrom).toBe("right");
    expect(tail.crosswindFrom).toBe("left");
    expect(head.headwindKt).toBeCloseTo(14.14, 2);
    expect(head.crosswindKt).toBeCloseTo(14.14, 2);
    expect(head.gustHeadwindKt).toBeCloseTo(21.21, 2);
    expect(head.gustCrosswindKt).toBeCloseTo(21.21, 2);
    expect(tail.headwindKt).toBeCloseTo(-14.14, 2);
    expect(tail.gustHeadwindKt).toBeCloseTo(-21.21, 2);
    expect(tail.crosswindKt).toBeCloseTo(head.crosswindKt);
    expect(tail.gustCrosswindKt).toBeCloseTo(21.21, 2);
  });

  it("keeps direction separate from the crosswind magnitude", () => {
    const left = runwayWinds(wind(318 - 40, 15), sql)!.favored[0];
    const right = runwayWinds(wind(318 + 40, 15), sql)!.favored[0];
    expect(left.crosswindKt).toBeGreaterThan(0);
    expect(left.crosswindKt).toBeCloseTo(right.crosswindKt, 6);
    expect(left.crosswindFrom).toBe("left");
    expect(right.crosswindFrom).toBe("right");
    expect(runwayWinds(wind(318, 15), sql)!.ends.map((end) => end.crosswindFrom)).toEqual([null, null]);
  });

  it("shows a direct crosswind with no preference in either input order", () => {
    const ends = [{ ident: "09", headingTrue: 90 }, { ident: "27", headingTrue: 270 }];
    const result = runwayWinds(wind(360, 10, 17), ends)!;
    expect(result.favored).toEqual([]);
    expect(result.ends).toHaveLength(2);
    for (const end of result.ends) {
      expect(end).toMatchObject({ headwindKt: 0, gustHeadwindKt: 0, crosswindKt: 10, gustCrosswindKt: 17 });
    }
    expect(runwayWinds(wind(0, 10, 17), ends.reverse())).toEqual(result);
  });

  it("groups ties without favoring a weaker runway", () => {
    const ends = [
      { ident: "28R", headingTrue: 298 }, { ident: "28L", headingTrue: 298 },
      { ident: "01L", headingTrue: 28 },
    ];
    const result = runwayWinds(wind(300, 15), ends)!;
    expect(result.favored.map((end) => end.ident)).toEqual(["28L", "28R"]);
    expect(runwayWinds(wind(300, 15), ends.reverse())).toEqual(result);
  });

  it("withholds preferences for light wind, near-zero headwind and tailwind only", () => {
    expect(runwayWinds(wind(320, 2), sql)?.favored).toEqual([]);
    expect(runwayWinds(wind(48.01, 10), sql)?.favored).toEqual([]);
    expect(runwayWinds(wind(320, 10), sql.slice(0, 1))?.favored).toEqual([]);
  });

  it("withholds components for calm, variable or missing wind and unusable geometry", () => {
    expect(runwayWinds(wind(320, 0), sql)).toBeNull();
    expect(runwayWinds(wind(null, 10), sql)).toBeNull();
    expect(runwayWinds(wind(320, null), sql)).toBeNull();
    expect(runwayWinds(wind(320, 10), [])).toBeNull();
    expect(runwayWinds(wind(320, 10), [{ ident: "12", headingTrue: NaN }])).toBeNull();
  });
});
