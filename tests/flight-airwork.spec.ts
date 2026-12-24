import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";
import { waitForControls } from "./flight-fixture/seat/ready";

// The private mount builds the 3D seat from source in each browser context.
test.setTimeout(90_000);

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const press = (page: Page, name: string) => button(page, name).press("Enter");
const slider = (page: Page, name: string) => page.getByRole("slider", { name });
const capture = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(name + ".png") });

async function mount(page: Page) {
  const time = new Date("2026-12-24T17:00:00Z");
  await page.clock.install({ time });
  await mountFlight(page, "tests/flight-fixture/airwork.tsx");
  await expect(page.getByRole("heading", { name: "Straight climb" })).toBeVisible();
  await page.clock.pauseAt(new Date(time.getTime() + 60_000));
}

async function fly(page: Page, ms: number) {
  // Exercise the unmodified room clock without bypassing its long-frame guard.
  while (ms >= 200) {
    await page.clock.fastForward(200);
    ms -= 200;
  }
  if (ms) await page.clock.runFor(ms);
}

async function fits(page: Page, width: number) {
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width);
  expect(await page.locator("main").evaluate(main =>
    [main, ...main.querySelectorAll("main > div")].every(e => e.scrollWidth <= e.clientWidth + 1))).toBe(true);
}

async function presentedHorizon(page: Page) {
  await waitForControls(page, 'canvas[role="img"]');
  await expect(page.getByRole("img", { name: /horizon/i })).toBeVisible();
}

test("the seated view scans either side, loses graphics safely and preserves held input boundaries", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 832 });
  await mount(page);
  await capture(page, "brief");
  await press(page, "Enter simulation");
  await expect(page.getByRole("img", { name: "Loading cockpit view" })).toBeVisible();
  await presentedHorizon(page);
  await expect(slider(page, "Throttle")).toHaveAttribute("aria-disabled", "true");
  await capture(page, "seat");
  for (const look of ["Left", "Right", "Ahead"]) {
    await press(page, look);
    await expect(button(page, look)).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("img", { name: "Loading cockpit view" })).toBeVisible();
    await presentedHorizon(page);
  }
  await press(page, "Resume");
  await button(page, "Pull nose up").focus();
  await page.keyboard.down("ArrowDown");
  await page.keyboard.press("t");
  await page.clock.runFor(96);
  await expect(button(page, "Pull nose up")).toHaveAttribute("aria-pressed", "true");
  await expect(slider(page, "Trim")).toHaveAttribute("aria-valuenow", "1");
  await page.locator("canvas").evaluate(canvas =>
    (canvas as HTMLCanvasElement).getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
  await page.clock.runFor(128);
  await expect(page.getByText(/3D view lost/)).toBeVisible();
  await expect(page.getByRole("img", { name: /^Forward horizon/ })).toBeVisible();
  await expect(button(page, "Resume")).toBeVisible();
  await expect(button(page, "Pull nose up")).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.up("ArrowDown");
  await press(page, "Resume");
  await fly(page, 200);
  await expect(button(page, "Pull nose up")).toHaveAttribute("aria-pressed", "false");
  await expect(slider(page, "Trim")).toHaveAttribute("aria-valuenow", "1");
  await press(page, "Stop");
  await expect(page.getByRole("heading", { name: "Rehearsal stopped" })).toBeVisible();
  await expect(page.getByText(/too soon to measure/)).toBeVisible();
  await fits(page, 1280);
});

test("climb, raise the nose, respond, level off, reflect, compare and retry with the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 832 });
  await mount(page);
  await press(page, "Enter simulation");
  await press(page, "Sketch");
  await press(page, "Resume");
  const power = slider(page, "Throttle");
  const trim = slider(page, "Trim");
  await power.focus();
  for (const step of ["PageUp", "PageUp", "PageUp", "PageUp", ...Array(5).fill("ArrowLeft")]) {
    await page.keyboard.press(step);
    await page.clock.runFor(64);
  }
  await expect(power).toHaveAttribute("aria-valuenow", "85");
  await button(page, "Pull nose up").focus();
  await page.keyboard.down("ArrowDown");
  await fly(page, 7000);
  await page.keyboard.up("ArrowDown");
  for (let i = 0; i < 14; i++) await page.keyboard.press("t");
  await fly(page, 2400);
  await expect(trim).toHaveAttribute("aria-valuenow", "14");
  await expect(button(page, "Request trim change")).toBeEnabled();
  await press(page, "Request trim change");
  await fly(page, 6000);
  await expect(trim).toHaveAttribute("aria-valuenow", "24");
  await capture(page, "decline");
  await trim.press("PageDown");
  await fly(page, 200);
  await trim.press("PageDown");
  await fly(page, 200);
  await trim.press("ArrowLeft");
  await fly(page, 200);
  await trim.press("ArrowLeft");
  await fly(page, 6600);
  await press(page, "Mark level-off");
  await button(page, "Push nose down").focus();
  await page.keyboard.down("ArrowUp");
  await fly(page, 2000);
  await page.keyboard.up("ArrowUp");
  for (let i = 0; i < 14; i++) await page.keyboard.press("g");
  for (let i = 0; i < 7; i++) {
    await page.keyboard.press("-");
    await page.clock.runFor(64);
  }
  await fly(page, 9600);
  await expect(power).toHaveAttribute("aria-valuenow", "50");
  await expect(trim).toHaveAttribute("aria-valuenow", "0");
  await press(page, "Discontinue");
  const action = page.getByRole("button", { name: /Next input · Trim 20/ });
  await expect(action).toBeVisible();
  await expect(page.getByRole("button", { name: /Marked level-off at/ })).toBeVisible();
  await expect(page.getByText("Same altitude, different speed")).toHaveCount(0);
  const track = slider(page, "Replay instrument readings");
  await action.press("Enter");
  await expect(action).toHaveAttribute("aria-pressed", "true");
  const at = (await action.locator("span").last().innerText());
  expect(await track.getAttribute("aria-valuetext")).toContain(at);
  await expect(page.getByText(/Forward reconstruction/)).toContainText(at);
  await capture(page, "moment");
  await track.press("Home");
  await expect(track).toHaveAttribute("aria-valuetext", /^0 s, 3,000 feet MSL, 87.5 knots/);
  await track.press("End");
  await page.getByRole("combobox").selectOption("I described a plan");
  await page.getByRole("textbox").fill("Speed was falling. I reduced trim and ended after leveling.");
  await capture(page, "response");
  await press(page, "Compare flights");
  await expect(page.getByText("Same altitude, different speed")).toBeVisible();
  await expect(page.getByText("82.1 → 80.2")).toBeVisible();
  await expect(page.getByText("3,328 ft")).toBeVisible();
  await press(page, "+20 s");
  await expect(page.getByText("3,332 ft")).toBeVisible();
  await press(page, "Try again");
  await expect(page.getByRole("timer")).toHaveText("00:00");
  await expect(trim).toHaveAttribute("aria-valuenow", "0");
  await expect(button(page, "Mark level-off")).toBeDisabled();
  await press(page, "Stop");
  await expect(page.getByText(/Previous attempt/)).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveValue("");
  await expect(page.getByText("Same altitude, different speed")).toHaveCount(0);
});

test.describe("phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 640 }, reducedMotion: "reduce" });

  test("fly by touch on a narrow screen, review the recovery and zoom the text", async ({ page }) => {
    await mount(page);
    await fits(page, 320);
    const tap = (name: string) => button(page, name).tap();
    await tap("Enter simulation");
    await presentedHorizon(page);
    await capture(page, "phone-seat");
    await expect(page.locator("canvas")).toBeInViewport({ ratio: 1 });
    await tap("Sketch");
    await tap("Resume");
    const set = async (name: string, amount: number) => {
      const range = slider(page, name);
      await expect(range).toBeInViewport({ ratio: 1 });
      const rect = (await range.boundingBox())!;
      await page.touchscreen.tap(rect.x + 12 + (rect.width - 24) * amount, rect.y + rect.height / 2);
      await fly(page, 200);
    };
    await set("Throttle", 0.85);
    await set("Trim", 38 / 48);
    await fly(page, 9800);
    await fits(page, 320);
    await capture(page, "phone-climb");
    const trim = slider(page, "Trim");
    await expect(trim).toHaveAttribute("aria-valuenow", "14");
    await tap("Request trim change");
    await fly(page, 6000);
    await expect(page.getByText("Horizon sketch")).toBeInViewport({ ratio: 1 });
    await expect(page.getByLabel("Indicated readings")).toBeInViewport({ ratio: 1 });
    await expect(trim).toHaveAttribute("aria-valuenow", "24");
    await slider(page, "Throttle").scrollIntoViewIfNeeded();
    await set("Trim", 0.5);
    await tap("Mark level-off");
    await set("Throttle", 0.5);
    await fly(page, 5200);
    await tap("Discontinue");
    await fits(page, 320);
    await capture(page, "phone-history");
    await expect(page.getByRole("button", { name: /Next input/ })).toBeVisible();
    await tap("I’m unsure · Show comparisons");
    const comparisons = page.getByRole("region", { name: "Reference flights" });
    await comparisons.evaluate(e => e.scrollIntoView({ block: "start" }));
    await capture(page, "phone-comparison");
    await tap("+5 s");
    await fits(page, 320);
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await fits(page, 320);
    await tap("Try again");
    await presentedHorizon(page);
    await expect(page.locator("canvas")).toBeInViewport({ ratio: 1 });
    await capture(page, "phone-large");
    await fits(page, 320);
    await tap("Stop");
    await fits(page, 320);
  });

  test("landscape keeps the horizon and yoke available together", async ({ page }) => {
    await page.setViewportSize({ width: 568, height: 320 });
    await mount(page);
    await button(page, "Enter simulation").tap();
    await presentedHorizon(page);
    await button(page, "Resume").tap();
    await capture(page, "landscape");
    await fits(page, 568);
    await expect(page.locator("canvas")).toBeInViewport({ ratio: 1 });
    await expect(button(page, "Pull nose up")).toBeInViewport({ ratio: 1 });
    await button(page, "Sketch").tap();
    const yoke = (await button(page, "Pull nose up").boundingBox())!;
    const client = await page.context().newCDPSession(page);
    await client.send("Input.dispatchTouchEvent", { type: "touchStart",
      touchPoints: [{ x: yoke.x + yoke.width / 2, y: yoke.y + yoke.height / 2 }] });
    await fly(page, 400);
    await expect(button(page, "Pull nose up")).toHaveAttribute("aria-pressed", "true");
    await client.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await expect(button(page, "Pull nose up")).toHaveAttribute("aria-pressed", "false");
    await expect(button(page, "Resume")).toBeVisible();
    await client.detach();
  });
});
