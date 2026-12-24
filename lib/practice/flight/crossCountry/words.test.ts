import { expect, it } from "vitest";
import { centerWords, understand } from "./center";
import { copperWords, copperReply } from "./copper/words";
import { Pilot } from "./replay";

it("recognizes the published calls without a fixed position for the full registration", () => {
  for (const [name, words] of Object.entries(copperWords)) expect(copperReply(words), words).toBe(name);
  for (const [name, words] of Object.entries(centerWords)) expect(understand(words), words).toBe(name);
});

it.each([
  ["inbound", "Copper Lake Tower, Skyhawk N734KT, over the Mill, inbound for a full stop with information Alfa."],
  ["inbound", "Copper Lake Tower, Sky Hawk seven three four Kilo Tango, at Mill, inbound full stop, information Alpha."],
  ["entry", "Entering left downwind for runway two seven, will report final, N734KT."],
  ["entry", "Copper Lake Tower, N734KT, left downwind 27, report final."],
  ["final", "Copper Lake Tower, November Seven Tree Four Kilo Tango, on final for runway 27."],
  ["land", "Cleared to land runway 27, Skyhawk 734KT."],
  ["land", "N734KT, Runway 27 cleared to land."],
  ["exit", "Turn left at Lima, contact Copper Lake Ground on 121.95 when clear, Skyhawk 734 Kilo Tango."],
  ["clear", "Copper Lake Ground, Skyhawk 734KT, clear of 27 at Lima, request taxi to the Lake apron."],
  ["taxi", "Via Lima to Lake apron, N734KT."],
  ["taxi", "Copper Lake Ground, taxi to the Lake apron via Lima, Sky Hawk 734KT."],
  ["repeatTower", "Copper Lake Tower, say again, November 734KT."],
])("understands the complete %s turn — %s", (reply, words) => {
  expect(copperReply(words)).toBe(reply);
});

it.each([
  ["alder", "Lake Center, Skyhawk 734KT, over to Alder Bend Tower on 119.85."],
  ["alder", "Change to Alder Bend Tower 119.850, will report over the Quarry, Skyhawk 734KT."],
  ["copper", "N734KT, changing to Copper Lake Tower 118.65, report Mill."],
  ["copper", "118.650 for Copper Lake Tower, November 734 Kilo Tango."],
  ["copper", "Skyhawk seven three four kilo tango, one one eight point six five Tower."],
  ["divert", "Lake Center, Sky Hawk N734KT, request diversion to Copper Lake."],
])("understands a Center %s call — %s", (reply, words) => {
  expect(understand(words)).toBe(reply);
});

it("never strips unrecognized instructions, other aircraft or uncertainty", () => {
  for (const text of Object.values(copperWords)) {
    for (const corrupt of [
      text.replace("734KT", "743KT"), text.replace("734KT", "734"),
      text.replace("734KT", "734KT, N743KT"), text.replace("734KT", "734KT, N734KT"),
      text.replace("734KT", "734KT, negative"), text.replace("734KT", "734KT, say again"),
      text.replace("Skyhawk 734KT", "734KT"), text.replace("Skyhawk 734KT", ""),
      "Unable " + text, text + " Cross 18", text + "?",
    ]) expect(copperReply(corrupt), corrupt).toBeNull();
  }
});

it("never drops a location, instruction, order, action or qualifier", () => {
  const { inbound, entry, final, land, exit, clear, taxi } = copperWords;
  for (const text of [
    inbound.replace("Tower", "Ground"), inbound.replace("Mill", "Quarry"), inbound.replace("Alfa", "Bravo"),
    inbound.replace("full stop", "touch and go"), inbound.replace(" with Alfa", ""),
    entry.replace("Left", "Right"), entry.replace("report final, ", ""), entry.replace("27", "27 left"),
    final.replace("Tower", "Ground"), final.replace("27", "09"), final.replace("final", "short final?"),
    land.replace("27", "18"), land.replace("to land", "for takeoff"), land.replace("cleared", "not cleared"),
    exit.replace(" when clear", ""), exit.replace("Left", "Right"), exit.replace("950", "700"),
    exit.replace("Ground", "Tower"), exit.replace("Lima", "Bravo"),
    clear.replace("Lima", "Delta"), clear.replace("27", "09"), clear.replace("Lake apron", "West ramp"),
    taxi.replace("Lake apron", "West ramp"), taxi.replace("via Lima", "via Lima and Foxtrot"),
    "Copper Lake Tower, " + taxi,
  ]) expect(copperReply(text), text).toBeNull();
});

it("requires the matching channel, station, caller and one unambiguous action together", () => {
  for (const text of [
    "Skyhawk 734KT, 118.65 for Alder Bend Tower", "119.85 Copper Lake Tower N734KT",
    "Lake Center, Skyhawk 734KT, contact Ground 119.850", "Skyhawk 734KT, 119.850",
    "Contact Tower 119.850 and 118.650 N734KT", "Skyhawk 734KT, changed to Tower 119.850?",
    "N734KT, 118.650 for Tower 119.850", "N734KT N743KT Tower 118.650",
    "N743KT, Tower 118.65", "N734KT, negative Tower 118.65", "118.65 Tower, N734KT standby",
    "Copper Lake Tower 118.65 report Quarry N734KT", "Alder Bend Tower 119.850 report over Mill N734KT",
    "Tower 119.850 will not report over Quarry N734KT", "Tower 119.850 report over Mill and Quarry N734KT",
    "Alder Bend Center, request diversion to Copper Lake, N734KT",
  ]) expect(["unclear", "other"], text).toContain(understand(text));
});

// Exercise the longer turns against the actual key-down position, receiver,
// readback and runway windows. No fixed time or injected controller reply.
const alternate = new Map<string, string>([
  [centerWords.copper, "118.65 for Copper Lake Tower, N734KT."],
  [copperWords.inbound, "Copper Lake Tower, Skyhawk N734KT, over the Mill, inbound for a full stop with information Alfa."],
  [copperWords.entry, "Entering left downwind runway two seven, will report final, N734KT."],
  [copperWords.final, "Copper Lake Tower, November Seven Three Four Kilo Tango, on final for runway 27."],
  [copperWords.land, "Cleared to land runway two seven, Skyhawk 734KT."],
  [copperWords.exit, "Turning left at Lima, contact Copper Lake Ground on 121.95 when clear, Skyhawk 734KT."],
  [copperWords.clear, "Copper Lake Ground, Skyhawk 734KT, clear of 27 at Lima, request taxi to Lake apron."],
  [copperWords.taxi, "Via Lima to Lake apron, November 734KT."],
]);

class ConversationalPilot extends Pilot {
  override say(text: string) { return super.say(alternate.get(text) ?? text); }
}

it("uses the pilot's actual alternate words and airtime through the Copper stand", () => {
  const p = new ConversationalPilot("closure");
  p.viaduct();
  p.divert(true);
  expect(p.transit.radio.transfer?.destination).toBe("copper");
  p.mill();
  p.lima();
  p.lake();
  expect(p.copper.radio.calls.filter(c => c.speaker === "You").map(c => c.text))
    .toEqual([...alternate.values()].slice(1));
  expect(p.copper.wheels?.parkedAt).toBe(p.tick);
}, 60_000);
