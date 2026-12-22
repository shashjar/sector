import { expect, test, type Page } from "@playwright/test";
import { simulatedReceiver } from "./clips";

const call = "Cessna five four three two Lima, hold short runway 30.";
const reply = "Holding short runway 30, Cessna five four three two Lima.";

async function capturePair(page: Page) {
  let first = true;
  const emit = await simulatedReceiver(page, () => {
    if (!first) return reply;
    first = false;
    return call;
  }, [{
    id: "abc123", callsign: "N5432L", type: "C172", registration: "N5432L",
    lat: 37.513, lon: -122.25, altitudeFt: 0, onGround: true, trackDeg: null,
    groundSpeedKt: null, verticalRateFpm: null, squawk: null, positionAgeSec: 1,
  }]);
  await page.route("**/api/ground", route => {
    const { transcript } = route.request().postDataJSON();
    const pilot = transcript === reply;
    return route.fulfill({ json: { transmissions: [{
      original: transcript, speaker: pilot ? "aircraft" : "controller", callsign: "N5432L", match: "matched",
      callsignQuote: "Cessna five four three two Lima", corrected: null, confidence: 0.95, runwayUnverified: false,
      instructions: [{ type: pilot ? "readback" : "hold_short", runway: "30", headingDeg: null,
        altitudeFt: null, speedKt: null, squawk: null, frequencyMhz: null }],
    }] } });
  });
  await expect(page.getByRole("button", { name: /Aircraft display · 1 contact/ })).toBeVisible();
  await emit(3);
  await expect(page.getByRole("list").getByRole("button", { name: /N5432L/ })).toBeVisible();
  // End the second two-second capture after the first, with a small pre-roll.
  await page.waitForTimeout(1400);
  await emit(2);
  const open = page.getByRole("button", { name: "Practice this readback" });
  await expect(open).toBeVisible();
  return open;
}

test("review a likely pair, play the two clips separately and unpair them by flagging one", async ({ page }) => {
  const open = await capturePair(page);
  await page.getByRole("button", { name: /Likely readback/ }).click();
  const dialog = page.getByRole("dialog", { name: "Practice a readback" });
  await expect(dialog).toContainText(call);
  await expect(dialog).not.toContainText(reply);
  await dialog.getByText("Play controller").click();
  await expect(dialog.getByText("Stop controller")).toBeVisible();
  await page.setViewportSize({ width: 320, height: 570 });
  await dialog.getByText("Reveal pilot reply").click();
  await expect(dialog).toContainText(reply);
  await dialog.getByText("Play pilot").click();
  await expect(dialog.getByText("Stop pilot")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.getByRole("list").getByRole("button", { name: "Replay" })).toHaveCount(2);
  await page.getByRole("button", { name: "Flag an error" }).first().click();
  await page.getByLabel("Incorrect callsign").check();
  await page.getByText("Save flag").click();
  await expect(open).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Likely readback/ })).toHaveCount(0);
});
