import { expect, test } from "@playwright/test";

import type { TranscriptTurn } from "../components/scope/useTranscripts";
import { simulatedReceiver } from "./clips";

test("student notes are optional, specific to each turn and available without another model request", async ({ page }) => {
  const first: TranscriptTurn = {
    speaker: "controller", match: "matched", callsign: "N5432L", confidence: 0.95,
    original: "Three two Lima, hold short runway three zero.", callsignQuote: "Three two Lima",
    corrected: "N5432L, hold short runway 30.", runwayUnverified: false,
    instructions: [{
      type: "hold_short", runway: "30", headingDeg: null, altitudeFt: null,
      speedKt: null, squawk: null, frequencyMhz: null,
    }],
  };
  const reply: TranscriptTurn = {
    speaker: "aircraft", match: "low_confidence", callsign: "N4432L", confidence: 0.5,
    original: "Roger, three two Lima.", corrected: null, runwayUnverified: false, instructions: [],
  };
  let grounding = 0;
  await page.route("**/api/ground", (route) => {
    grounding++;
    return route.fulfill({ json: { transmissions: [first, reply] } });
  });
  let uploads = 0;
  const receive = await simulatedReceiver(page, () => {
    uploads++;
    return first.original + " " + reply.original;
  });
  await receive(2);
  const panel = page.getByRole("complementary", { name: "Transmissions" });
  await expect(panel).toContainText("Low confidence");
  const notes = panel.locator("details").filter({ hasText: "Study notes" });
  await expect(notes).toHaveCount(0);
  const settings = page.getByRole("button", { name: "Settings and guide" });
  const mode = page.getByRole("checkbox", { name: "Student pilot mode" });
  await settings.click();
  await expect(mode).not.toBeChecked();
  await mode.check();
  await page.getByRole("button", { name: "Close settings" }).click();
  await expect(notes).toHaveCount(2);
  const spelling = notes.first().getByText("November fife four tree two Lima");
  await expect(spelling).toBeHidden();
  await notes.first().getByText("Study notes").click();
  await expect(spelling).toBeVisible();
  await expect(notes.first().getByText("Hold short", { exact: true })).toBeVisible();
  await expect(notes.first().getByRole("link", { name: "FAA Pilot/Controller Glossary" }))
    .toHaveAttribute("href", /www\.faa\.gov\/air_traffic\/publications\/atpubs\/pcg_html/);
  await notes.last().getByText("Study notes").click();
  await expect(notes.last().getByText("Roger", { exact: true })).toBeVisible();
  await expect(notes.last()).not.toContainText("Callsign spelling");
  await expect(notes.last()).not.toContainText("Hold short");

  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByRole("contentinfo").getByRole("button", { name: /Transcript/ }).click();
  await expect(panel).toBeVisible();
  await expect(spelling).toBeVisible();
  expect(await notes.first().evaluate((item) => item.scrollWidth <= item.clientWidth)).toBe(true);
  await settings.click();
  await mode.uncheck();
  await page.keyboard.press("Escape");
  await expect(notes).toHaveCount(0);
  expect({ uploads, grounding }).toEqual({ uploads: 1, grounding: 1 });
});
