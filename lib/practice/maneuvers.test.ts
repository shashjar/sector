import { describe, expect, it } from "vitest";
import { briefKeys, briefPrompts, maneuvers } from "./maneuvers";

describe("maneuver cards", () => {
  it("covers the full deck with stable keys and a distinct developing error per card", () => {
    expect(maneuvers.map(({ id }) => id)).toEqual([
      "climb", "descent", "steep", "slow", "power-off", "power-on", "rectangle", "s-turns", "point", "instruments",
    ]);
    expect(new Set(maneuvers.map(({ change }) => change)).size).toBe(maneuvers.length);
    expect(briefKeys).toEqual(["objective", "clearing", "entry", "outside", "scan", "recovery", "errors"]);
    for (const key of briefKeys) expect(briefPrompts[key].ask).toContain("?");
  });

  it.each(maneuvers)("gives $id a full briefing, scenario and review without prefilled flight targets", (card) => {
    const content = [
      ...briefKeys.map((key) => card.brief[key]), card.manual, card.scene, card.change, card.expected,
      card.recognition, card.correction,
    ];
    for (const text of content) {
      expect(text.trim().length).toBeGreaterThan(10);
      expect(text).not.toMatch(/\d+\s*(?:kt|knots?|fpm|ft|feet|deg|°|rpm|mph)/i);
    }
    expect(card.scene).not.toContain(card.change);
    expect(card.change).not.toContain(card.correction);
    expect(card.sources.length).toBeGreaterThan(0);
    for (const source of card.sources) {
      const url = new URL(source.url);
      expect(url.origin).toBe("https://www.faa.gov");
      expect(url.hash).toMatch(/^#page=\d+$/);
      if (card.id === "instruments") {
        expect(source.edition).toBe("FAA-H-8083-15B");
        expect(url.pathname).toMatch(/FAA-H-8083-15B\.pdf$/);
      } else {
        expect(source.edition).toBe("FAA-H-8083-3C");
        expect(url.pathname.endsWith("_afh_ch" + source.chapter + ".pdf")).toBe(true);
      }
    }
  });

  it("ends both stall recognition exercises at the first warning and directs recovery review to the manual", () => {
    for (const card of maneuvers.filter(({ id }) => id.startsWith("power-"))) {
      expect(card.brief.recovery).toContain("first warning");
      expect(card.brief.recovery).toContain("airplane manual");
      expect(card.correction).toContain("reducing angle of attack");
    }
  });
});
