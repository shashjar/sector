import { expect, test } from "@playwright/test";

import type { TranscriptTurn } from "../components/scope/useTranscripts";
import { simulatedReceiver } from "./clips";

const hold: TranscriptTurn = {
  speaker: "controller", match: "matched", callsign: "N5432L", confidence: 1, runwayUnverified: false,
  original: "Three two Lima, hold short runway three zero.",
  corrected: "N5432L, hold short runway 30.",
  instructions: [{
    type: "hold_short", runway: "30", headingDeg: null, altitudeFt: null,
    speedKt: null, squawk: null, frequencyMhz: null,
  }],
};
const takeoff: TranscriptTurn = {
  ...hold, original: "United ninety, runway one two, cleared for takeoff.",
  corrected: "UAL90, runway 12, cleared for takeoff.", callsign: "UAL90",
  instructions: [{ ...hold.instructions[0], type: "takeoff_clearance", runway: "12" }],
};

test("search one verified callsign, combine with text, clear and retune", async ({ page }) => {
  let turns: TranscriptTurn[] = [
    hold, takeoff,
    { ...hold, callsign: "N4432L", confidence: 0.6, match: "low_confidence", corrected: null },
  ];
  await page.route("**/api/ground", (route) => route.fulfill({ json: { transmissions: turns } }));
  const receive = await simulatedReceiver(page, () => turns.map((turn) => turn.original).join(" "));
  const panel = page.getByRole("complementary", { name: "Transmissions" });
  const list = panel.getByRole("list");
  await receive(2);
  await expect(list).toContainText("Low confidence");
  await panel.getByRole("button", { name: "Search transcript" }).click();
  const search = panel.getByRole("searchbox");
  const filter = panel.getByRole("combobox", { name: "Filter transcript" });
  await expect(search).toBeFocused();
  await expect(filter.getByRole("option", { name: "N4432L" })).toHaveCount(0);
  await filter.selectOption({ label: "N5432L" });
  await expect(list).toContainText(hold.corrected!);
  await expect(list).not.toContainText("UAL90");
  await expect(list).not.toContainText("Low confidence");
  await search.fill("takeoff");
  await expect(panel.getByText("No matching clips")).toBeVisible();
  await expect(list).toHaveCount(0);

  turns = [{ ...takeoff, callsign: "N5432L", corrected: "N5432L, runway 12, cleared for takeoff." }];
  await receive(1.2);
  await expect(panel).toContainText("1 of 2 clips");
  await expect(list).toContainText(turns[0].corrected!);
  await filter.selectOption({ label: "Runway 30" });
  await expect(panel).toContainText("No matching clips");
  await search.fill("rwy30");
  await expect(list).toContainText(hold.corrected!);
  await filter.selectOption({ label: "Cleared for takeoff" });
  await expect(panel).toContainText("0 of 2 clips");
  await panel.getByRole("button", { name: "Clear" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(2);

  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByRole("button", { name: /Transcript 2/ }).click();
  await filter.selectOption({ label: "Hold short" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(panel.getByRole("button", { name: "Clear" })).toBeInViewport({ ratio: 1 });
  expect(await panel.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.getByRole("contentinfo").getByRole("button", { name: "Stop" }).click();
  await expect(panel).toContainText("1 of 2 clips");
  await search.press("Escape");
  await expect(search).toHaveCount(0);
  await expect(list.getByRole("listitem")).toHaveCount(2);

  await panel.getByRole("button", { name: "Search transcript" }).click();
  await search.fill("runway");
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.getByRole("combobox", { name: /Search airports/ }).fill("KSFO");
  await page.getByRole("option", { name: "Tune KSFO Tower" }).click();
  await expect(search).toHaveCount(0);
  await expect(list).toHaveCount(0);
});

test("new search results follow live except while reading older matches at the clip limit", async ({ page }) => {
  let n = 0;
  await page.route("**/api/ground", (route) => route.fulfill({ json: { transmissions: [] } }));
  const receive = await simulatedReceiver(page, () => "Tower call " + ++n);
  const panel = page.getByRole("complementary", { name: "Transmissions" });
  const list = panel.getByRole("list");
  const matches = list.getByText(/^Tower call \d+$/);
  for (let batch = 1; batch <= 10; batch++) {
    await receive(...Array(6).fill(1));
    await expect(matches).toHaveCount(batch * 6);
  }
  await panel.getByRole("button", { name: "Search transcript" }).click();
  await panel.getByRole("searchbox").fill("tower");
  await receive(2);
  await expect(list).toContainText("Tower call 61");
  await expect(panel).toContainText("60 of 60 clips");
  await expect(matches.last()).toBeInViewport();
  await list.evaluate((node) => { node.scrollTop = 400; });
  const latest = panel.getByRole("button", { name: /Latest/ });
  await expect(latest).toBeVisible();
  await receive(2);
  await expect(list).toContainText("Tower call 62");
  await expect(matches.last()).not.toBeInViewport();
  await latest.click();
  await expect(matches.last()).toBeInViewport();
});

test("compare the original and corrected words for just one turn on a phone", async ({ page }) => {
  const uncertain = { ...takeoff, corrected: null, match: "low_confidence", confidence: 0.5 };
  const turns = [hold, uncertain];
  await page.route("**/api/ground", route => route.fulfill({ json: { transmissions: turns } }));
  const receive = await simulatedReceiver(page, () => turns.map(turn => turn.original).join(" "));
  await receive(3);
  await page.setViewportSize({ width: 320, height: 655 });
  await page.getByRole("button", { name: /Transcript 1/ }).click();
  const compare = page.getByRole("button", { name: "Compare wording" });
  await expect(compare).toHaveCount(1);
  await compare.click();
  const group = page.getByRole("group", { name: "Transcript comparison" });
  const [left, right] = await group.locator("p").all();
  await expect(left).toHaveText(hold.original);
  await expect(right).toHaveText(hold.corrected!);
  await expect(right.locator("mark")).toHaveText(["N5432L,", "30."]);
  expect((await left.boundingBox())!.x).toBeLessThan((await right.boundingBox())!.x);
  await expect(group).toBeInViewport({ ratio: 1 });
  await expect(page.getByText(/Low confidence/)).toBeVisible();
  await page.getByRole("button", { name: "Close comparison" }).click();
  await expect(group).toHaveCount(0);
  await expect(page.getByText(hold.corrected!, { exact: true })).toBeVisible();
});

test("find a flagged exchange by its original words and replay the whole clip on a phone", async ({ page }) => {
  const reply: TranscriptTurn = {
    ...hold, speaker: "aircraft", original: "Holding short, Three two Lima.",
    corrected: "Holding short, N5432L.", instructions: [],
  };
  const raw = hold.original + " " + reply.original;
  let turns = [hold, reply];
  await page.route("**/api/ground", route => route.fulfill({ json: { transmissions: turns } }));
  const receive = await simulatedReceiver(page, () => turns.map(turn => turn.original).join(" "), [{
    id: "abc123", callsign: "N5432L", type: "C172", registration: "N5432L",
    lat: 37.513, lon: -122.25, altitudeFt: 0, onGround: true, trackDeg: null,
    groundSpeedKt: null, verticalRateFpm: null, squawk: null, positionAgeSec: 1,
  }]);
  const panel = page.getByRole("complementary", { name: "Transmissions" });
  const list = panel.getByRole("list");
  const button = (name: string) => panel.getByRole("button", { name, exact: true });
  const search = panel.getByRole("searchbox");
  const filter = panel.getByRole("combobox", { name: "Filter transcript" });
  await expect(page.getByRole("button", { name: /Aircraft display · 1 contact/ })).toBeVisible();
  await receive(12);
  await expect(button("N5432L")).toHaveCount(2);
  turns = [takeoff];
  await receive(2);
  await expect(list).toContainText(takeoff.corrected!);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByRole("button", { name: /Transcript 2/ }).click();

  const requests: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST" || /\/api\/(transcribe|ground)/.test(request.url())) requests.push(request.url());
  });
  const storage = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  const before = await storage();
  await button("Flag an error").first().click();
  await page.getByLabel("Incorrect callsign").check();
  await page.getByLabel("Transcript error").check();
  await page.getByRole("button", { name: "Save flag" }).click();
  await button("Search transcript").press("Enter");
  await search.press("Tab");
  await expect(filter).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(filter.locator("option:checked")).toHaveText("Flagged by me");
  await expect(panel).toContainText("1 of 2 clips");
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list).toContainText("Flagged · Callsign and transcript errors");
  await expect(list).toContainText(raw);
  await expect(panel).not.toContainText(/N5432L|Runway 30/);
  await expect(button("Compare wording")).toHaveCount(0);
  await expect(button("Clear")).toBeInViewport({ ratio: 1 });
  expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);

  await search.fill("holding");
  await expect(list).toContainText(raw);
  await button("Replay").click();
  await expect(panel.getByRole("slider", { name: "Seek within clip" })).toHaveAttribute("max", "12");
  await search.fill("N5432L");
  await expect(panel).toContainText("No matching clips");
  await button("Stop replay · clip outside results").click();
  await expect(button("Stop replay · clip outside results")).toHaveCount(0);
  await search.fill("");
  await button("Edit error flag").click();
  await page.getByRole("button", { name: "Clear flag" }).click();
  await expect(panel).toContainText("No matching clips");
  await expect(filter.locator("option:checked")).toHaveText("Flagged by me");
  await button("Clear").press("Enter");
  await expect(search).toBeFocused();
  await expect(list.getByRole("listitem")).toHaveCount(2);
  expect(await storage()).toBe(before);
  expect(requests).toEqual([]);
});

test("flagged search resets in Listen first and stays empty after the last match expires", async ({ page }) => {
  await page.route("**/api/ground", route => route.fulfill({ json: { transmissions: [] } }));
  const receive = await simulatedReceiver(page, () => "Radio check");
  const panel = page.getByRole("complementary", { name: "Transmissions" });
  const search = panel.getByRole("button", { name: "Search transcript" });
  const filter = panel.getByRole("combobox", { name: "Filter transcript" });
  await receive(3);
  await panel.getByRole("button", { name: "Flag an error" }).click();
  await page.getByLabel("Transcript error").check();
  await page.getByRole("button", { name: "Save flag" }).click();
  await search.click();
  await filter.selectOption({ label: "Flagged by me" });
  await panel.getByRole("button", { name: "Listen first" }).click();
  await expect(filter).toHaveCount(0);
  await expect(panel).not.toContainText("Radio check");
  await panel.getByRole("button", { name: "Exit practice" }).click();
  await search.click();
  await expect(filter).toHaveValue("");
  await filter.selectOption({ label: "Flagged by me" });
  await panel.getByRole("switch", { name: "Transcribe" }).click();
  await receive(...Array(60).fill(1));
  await expect(panel).toContainText("0 of 60 clips");
  await expect(panel).toContainText("No matching clips");
  await expect(filter.locator("option:checked")).toHaveText("Flagged by me");
  await expect(panel.getByRole("button", { name: "Clear", exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: /Search airports/ }).fill("KSFO");
  await page.getByRole("option", { name: "Tune KSFO Tower" }).click();
  await expect(filter).toHaveCount(0);
});
