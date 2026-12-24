import type { Page } from "@playwright/test";
import { simulatedReceiver } from "./clips";
import { expect, test } from "./offlineMap";

const call = "Cessna five four three two Lima, hold short runway 30.";
const reply = "Holding short runway 30, Cessna five four three two Lima.";

async function capturePair(page: Page, heading?: { call: string; reply: string }) {
  // Radio tests use the actual receiver controls and captures. Skip unrelated
  // tile animation and regional chart geometry while the clips are processed.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/chart/*.geojson", route =>
    route.fulfill({ json: { type: "FeatureCollection", features: [] } }));
  const instruction = heading?.call ?? call;
  const response = heading?.reply ?? reply;
  let first = true;
  const emit = await simulatedReceiver(page, () => {
    if (!first) return response;
    first = false;
    return instruction;
  }, [{
    id: "abc123", callsign: "N5432L", type: "C172", registration: "N5432L",
    lat: 37.513, lon: -122.25, altitudeFt: 0, onGround: true, trackDeg: null,
    groundSpeedKt: null, verticalRateFpm: null, squawk: null, positionAgeSec: 1,
  }]);
  await page.route("**/api/ground", route => {
    const { transcript } = route.request().postDataJSON();
    const pilot = transcript === response;
    return route.fulfill({ json: { transmissions: [{
      original: transcript, speaker: pilot ? "aircraft" : "controller", callsign: "N5432L", match: "matched",
      callsignQuote: "Cessna five four three two Lima", corrected: null, confidence: 0.95, runwayUnverified: false,
      instructions: [{ type: pilot ? "readback" : heading ? "heading" : "hold_short",
        runway: heading ? null : "30", headingDeg: heading ? 80 : null,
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

const heading = {
  call: "Cessna five four three two Lima, turn left heading 080.",
  reply: "Right heading zero eight zero, Cessna five four three two Lima.",
};

test("reveal the original turns by keyboard and play each distinct clip", async ({ page }) => {
  const open = await capturePair(page, heading);
  await open.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Practice a readback" });
  const comparison = dialog.getByRole("group", { name: "Original transcripts" });
  await expect(dialog).not.toContainText("opposite turns");
  await expect(dialog).not.toContainText(heading.reply);
  await expect(dialog.locator("mark")).toHaveCount(0);
  await dialog.getByText("Reveal pilot reply").press("Space");
  await expect(comparison).toBeFocused();
  await expect(comparison).toHaveAccessibleDescription(/transcripts show opposite turns/);
  await expect(comparison.locator("mark")).toHaveText(["left", "Right"]);
  expect(await comparison.locator("section p").allTextContents()).toEqual([heading.call, heading.reply]);
  await page.keyboard.press("Tab");
  await expect(dialog.getByText("Play controller")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog.getByText("Stop controller")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(dialog.getByText("Play pilot")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(dialog.getByText("Stop pilot")).toBeVisible();
  await expect(dialog.getByText("Play controller")).toBeVisible();
  await dialog.screenshot({ path: test.info().outputPath("turns.png") });
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await open.press("Enter");
  await expect(dialog).not.toContainText(heading.reply);
});

test.describe("touch review", () => {
  test.use({ hasTouch: true });
  test("both turns stay in reach after revealing on a small phone", async ({ page }) => {
    const open = await capturePair(page, heading);
    await open.tap();
    const dialog = page.getByRole("dialog", { name: "Practice a readback" });
    await page.setViewportSize({ width: 320, height: 570 });
    await dialog.getByText("Reveal pilot reply").tap();
    await expect(dialog.getByText(/opposite turns/)).toBeInViewport({ ratio: 1 });
    await expect(dialog.getByText("Play controller")).toBeInViewport({ ratio: 1 });
    await expect(dialog.getByText("Play pilot")).toBeInViewport({ ratio: 1 });
    await dialog.getByText("Play pilot").tap();
    await expect(dialog.getByText("Stop pilot")).toBeVisible();
    await dialog.getByText("Play controller").tap();
    await expect(dialog.getByText("Stop controller")).toBeVisible();
    await expect(dialog.getByText("Play pilot")).toBeVisible();
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath("turns-320.png") });
    await dialog.getByText("Close", { exact: true }).tap();
    await expect(dialog).toHaveCount(0);
  });
});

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
  await expect(dialog.locator("mark")).toHaveCount(0);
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

test("explicit microphone practice uses a local recording, stops tracks and revokes on close", async ({ page }) => {
  await page.addInitScript(() => {
    const create = URL.createObjectURL.bind(URL);
    URL.createObjectURL = data => {
      const url = create(data);
      if (data instanceof Blob && data.type === "audio/wav") document.body.dataset.wav = url;
      return url;
    };
    // Use the real recorder with a generated tone, never a physical microphone.
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: async () => {
      const context = new AudioContext();
      const oscillator = context.createOscillator();
      const destination = context.createMediaStreamDestination();
      oscillator.connect(destination);
      oscillator.start();
      await context.resume();
      const [track] = destination.stream.getAudioTracks();
      const stop = track.stop.bind(track);
      track.stop = () => {
        if (track.readyState === "ended") return;
        stop();
        document.body.dataset.mic = track.readyState;
        void context.close();
      };
      document.body.dataset.mic = track.readyState;
      return destination.stream;
    } } });
  });
  const open = await capturePair(page);
  const sent: string[] = [];
  page.on("request", req => { if (req.method() === "POST") sent.push(req.url()); });
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Practice a readback" });
  await expect(page.locator("body")).not.toHaveAttribute("data-mic");
  await dialog.getByText("Record my reply").click();
  await expect(page.locator("body")).toHaveAttribute("data-mic", "live");
  await expect(dialog.getByText("Play controller")).toBeDisabled();
  await page.waitForTimeout(1000);
  await dialog.getByText("Stop recording").click();
  await expect(page.locator("body")).toHaveAttribute("data-mic", "ended");
  await dialog.getByText("Play my reply").click();
  await expect(dialog.getByText("Stop my reply")).toBeVisible();
  const url = await page.locator("body").getAttribute("data-wav");
  if (!url) throw new Error("No WAV clip");
  expect(url).toMatch(/^blob:/);
  await dialog.getByText("Reveal pilot reply").click();
  await dialog.getByText("Play pilot").click();
  await expect(dialog.getByText("Play my reply")).toBeVisible();
  await dialog.getByText("Close", { exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => page.evaluate(src => fetch(src).then(() => true, () => false), url)).toBe(false);
  expect(sent).toEqual([]);
});

test("denied permission leaves pilot playback and spoken practice available", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: async () => { throw new Error("private device name"); } } });
  });
  await (await capturePair(page)).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Record my reply").click();
  await expect(dialog.getByRole("alert")).toContainText("Microphone unavailable");
  await expect(dialog).not.toContainText("private device name");
  await dialog.getByText("Reveal pilot reply").click();
  await expect(dialog.getByText("Play pilot")).toBeEnabled();
});
