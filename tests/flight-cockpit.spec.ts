import { expect, type Locator, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
// Keep worktree contention out of the 250 ms lag guard. Advance through
// real animation-frame callbacks, including at least one physical step.
const advance = (page: Page, milliseconds = 64) => page.clock.runFor(milliseconds);
async function pressed(page: Page, name: string, value = true) {
  await advance(page);
  await expect(button(page, name)).toHaveAttribute("aria-pressed", String(value));
}
const capture = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(name + ".png") });
async function center(locator: Locator) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error("Missing control");
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}
async function fitted(page: Page) {
  const sizes = await page.evaluate(() => {
    const main = document.querySelector("main")!;
    const elements = Array.from(document.querySelectorAll<HTMLElement>('button, [role="slider"]'));
    return {
      overflow: Math.max(main.scrollWidth - main.clientWidth, document.body.scrollWidth - innerWidth),
      targets: elements.filter(b => b.offsetWidth < 44 || b.offsetHeight < 44 || b.scrollWidth > b.clientWidth)
        .map(b => b.textContent),
    };
  });
  expect(sizes).toEqual({ overflow: 0, targets: [] });
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await mountFlight(page, "tests/flight-fixture/cockpit.tsx");
  await expect(button(page, "Resume")).toBeVisible();
  await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
});

test("keyboard scan, yoke handoff and focus loss", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 850 });
  await button(page, "Ready").click();
  await button(page, "Resume").press("Enter");
  await expect(button(page, "Pause")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(region(page, "Outside reference")).toBeFocused();
  for (const name of ["Look left", "Center", "Look right"]) {
    await page.keyboard.press("Tab");
    await expect(button(page, name)).toBeFocused();
  }
  await page.keyboard.press("Tab");
  await expect(region(page, "Instruments")).toBeFocused();
  await expect(region(page, "Instruments")).toContainText("750");
  await expect(region(page, "Instruments")).toContainText("28 V");
  await button(page, "Trim nose up").press("Space");
  await advance(page);
  await expect(page.getByText("Nose up 15°")).toBeVisible();
  const yoke = button(page, "Yoke");
  await yoke.focus();
  await page.keyboard.down("ArrowRight");
  await page.keyboard.down("ArrowUp");
  await page.keyboard.down("b");
  await page.keyboard.down("q");
  await advance(page);
  await expect(yoke).toContainText("Push 60 mm · Right 90°");
  await pressed(page, "Brake");
  await expect(region(page, "Outside reference")).toContainText("Left · 000°T");
  expect(await yoke.evaluate(el => getComputedStyle(el).outlineWidth)).toBe("2px");
  await fitted(page);
  await capture(page, "desktop");
  await region(page, "Instruments").focus();
  await expect(button(page, "Resume")).toBeVisible();
  await expect(yoke).toContainText("Centered · 0°");
  await pressed(page, "Brake", false);
  await expect(region(page, "Outside reference")).toContainText("Ahead");
  await expect(page.getByText("Nose up 15°")).toBeVisible();
  for (const k of ["ArrowRight", "ArrowUp", "b", "q"]) await page.keyboard.up(k);
  await button(page, "Resume").press("Enter");
  await button(page, "Assist yoke").press("Space");
  await advance(page);
  await expect(yoke).toBeDisabled();
  await expect(yoke).toContainText("Assist holds center");
  const grip = await center(yoke.locator("svg"));
  await page.mouse.click(grip.x, grip.y);
  await advance(page);
  await expect(button(page, "Take yoke")).toBeEnabled();
  await button(page, "Rudder left").focus();
  await page.keyboard.down("ArrowLeft");
  await pressed(page, "Rudder left");
  await page.keyboard.up("ArrowLeft");
  await button(page, "Take yoke").press("Space");
  await advance(page);
  await expect(yoke).toBeEnabled();
});

test("a delayed frame pauses without applying stale actions on return", async ({ page }) => {
  await button(page, "Resume").click();
  const brake = await center(button(page, "Brake"));
  await page.mouse.move(brake.x, brake.y);
  await page.mouse.down();
  await pressed(page, "Brake");
  await page.clock.fastForward(500);
  await expect(page.getByRole("alert")).toContainText("Frame delayed");
  await pressed(page, "Brake", false);
  await page.mouse.up();
  await expect(button(page, "Resume")).toBeVisible();
  await button(page, "Resume").press("Enter");
  await pressed(page, "Brake", false);
  await expect(button(page, "Pause")).toBeVisible();
});

test("cold switches, unpowered flaps and a starter interruption", async ({ page }) => {
  const gauges = region(page, "Instruments");
  await button(page, "Resume").press("Enter");
  await pressed(page, "Battery", false);
  await expect(gauges).toContainText("RPM0");
  await expect(gauges.getByText("Unavailable")).toHaveCount(2);
  await button(page, "20°").press("Enter");
  await pressed(page, "20°");
  await button(page, "Alternator").press("Space");
  await button(page, "Avionics").press("Space");
  await pressed(page, "Avionics");
  await expect(page.getByText("Avionics power off")).toBeVisible();
  await button(page, "Battery").press("Space");
  await advance(page);
  await expect(gauges).toContainText("24 V");
  await expect(page.getByText("Avionics power on")).toBeVisible();
  await expect(gauges.getByText("Unavailable")).toHaveCount(1);
  await advance(page, 1000);
  await expect(gauges).toContainText("Flaps5°");
  await button(page, "10°").press("ArrowUp");
  await pressed(page, "10°");
  await button(page, "10°").press("ArrowUp");
  await pressed(page, "0°");
  await button(page, "Fuel valve open").click();
  await button(page, "Mixture at run").click();
  await pressed(page, "Mixture at run");
  await button(page, "Hold Start").focus();
  await page.keyboard.down("Space");
  await pressed(page, "Hold Start");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.keyboard.up("Space");
  await expect(button(page, "Resume")).toBeVisible();
  await pressed(page, "Hold Start", false);
  await pressed(page, "Run");
  await button(page, "Resume").press("Enter");
  await advance(page, 2600);
  await expect(gauges).toContainText("RPM0");
  await button(page, "Hold Start").focus();
  await page.keyboard.down("Space");
  await advance(page, 1050);
  await expect(gauges).toContainText("28 V");
  await page.keyboard.up("Space");
  await pressed(page, "Run");
  await advance(page, 3200);
  await expect(gauges).toContainText("RPM750");
  await button(page, "Battery").click();
  await advance(page);
  await expect(gauges).toContainText("RPM750");
  await expect(gauges.getByText("Unavailable")).toHaveCount(2);
  await pressed(page, "Avionics");
  await expect(page.getByText("Avionics power off")).toBeVisible();
  await capture(page, "bus-off");
});

test("throttle stops, spring returns and latched controls work across a pause", async ({ page }) => {
  await button(page, "Ready").click();
  await button(page, "Resume").press("Enter");
  const slider = page.getByRole("slider", { name: "Throttle" });
  await slider.press("ArrowUp");
  await advance(page);
  await expect(slider).toHaveAttribute("aria-valuenow", "5");
  await slider.press("PageUp");
  await advance(page);
  await expect(slider).toHaveAttribute("aria-valuetext", "15%");
  await slider.press("ArrowLeft");
  await advance(page);
  await expect(slider).toHaveAttribute("aria-valuenow", "10");
  await slider.press("PageDown");
  await advance(page);
  await expect(slider).toHaveAttribute("aria-valuenow", "0");
  await page.keyboard.down("ArrowRight");
  await advance(page);
  await expect(slider).toHaveAttribute("aria-valuenow", "5");
  await region(page, "Outside reference").focus();
  await expect(button(page, "Resume")).toBeVisible();
  await button(page, "Resume").click();
  await slider.focus();
  await page.keyboard.down("ArrowRight");
  await page.keyboard.up("ArrowRight");
  await button(page, "Trim nose up").click();
  await advance(page);
  await expect(page.getByText("Nose up 15°")).toBeVisible();
  await expect(slider).toHaveAttribute("aria-valuetext", "5%");
  await button(page, "Trim nose down").click();
  await advance(page);
  await expect(page.getByText("Centered", { exact: true })).toBeVisible();
  await slider.press("End");
  await advance(page);
  await expect(slider).toHaveAttribute("aria-valuenow", "100");
  await button(page, "Increase throttle").click();
  await button(page, "Trim nose down").click();
  await advance(page);
  await expect(page.getByText("Nose down 15°")).toBeVisible();
  await expect(slider).toHaveAttribute("aria-valuenow", "100");
  await button(page, "Decrease throttle").click();
  await advance(page);
  await expect(slider).toHaveAttribute("aria-valuenow", "95");
  await slider.press("Home");
  await advance(page);
  await expect(slider).toHaveAttribute("aria-valuenow", "0");
  const point = await center(slider);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await advance(page);
  await expect(slider).toHaveAttribute("aria-valuenow", "50");
  await page.mouse.move(0, point.y);
  await page.mouse.up();
  await advance(page);
  await expect(slider).toHaveAttribute("aria-valuenow", "0");
  await button(page, "Parking brake").press("Space");
  await pressed(page, "Parking brake", false);
  await button(page, "Hold Transmit").focus();
  await page.keyboard.down("Space");
  await pressed(page, "Hold Transmit");
  await page.keyboard.press("p");
  await page.keyboard.up("Space");
  await expect(button(page, "Resume")).toBeVisible();
  await pressed(page, "Hold Transmit", false);
  await pressed(page, "Parking brake", false);
  await expect(page.getByText("Nose down 15°")).toBeVisible();
  await button(page, "Cold").click();
  await expect(page.getByText("Centered", { exact: true })).toBeVisible();
  await pressed(page, "Parking brake");
  await pressed(page, "Battery", false);
});

test.describe("touch deck", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 600 } });
  test("three simultaneous contacts, cancellation and the lower panel", async ({ page }) => {
    await button(page, "Ready").tap();
    await button(page, "Resume").tap();
    const client = await page.context().newCDPSession(page);
    const point = async (target: Locator, id: number) => ({ ...await center(target), id });
    const lever = page.getByRole("slider", { name: "Throttle" });
    const brake = await point(button(page, "Brake"), 1);
    const look = await point(button(page, "Look right"), 2);
    const stick = await point(button(page, "Yoke"), 3);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", ...touchPoints: typeof brake[]) =>
      client.send("Input.dispatchTouchEvent", { type, touchPoints });
    // Start the drag before adding contacts. A pinch must remain available
    // to the browser and cancels the gesture if recognized.
    const pull = { ...stick, x: stick.x - 60, y: stick.y + 48 };
    await touch("touchStart", stick);
    await touch("touchMove", pull);
    await touch("touchStart", pull, brake);
    await touch("touchStart", pull, brake, look);
    await pressed(page, "Brake");
    await pressed(page, "Look right");
    await expect(button(page, "Yoke")).toContainText("Pull 60 mm · Left 90°");
    await expect(button(page, "Yoke")).toBeInViewport({ ratio: 1 });
    await capture(page, "three-touch");
    await touch("touchEnd", look);
    await pressed(page, "Look right", false);
    await pressed(page, "Brake");
    await touch("touchCancel");
    await expect(button(page, "Resume")).toBeVisible();
    await pressed(page, "Brake", false);
    await expect(button(page, "Yoke")).toContainText("Centered · 0°");
    await button(page, "Resume").tap();
    const throttle = await point(lever, 4);
    await touch("touchStart", throttle);
    const leverBox = (await lever.boundingBox())!;
    await touch("touchMove", { ...throttle, x: leverBox.x + leverBox.width + 10 });
    await touch("touchEnd");
    await advance(page);
    await expect(lever).toHaveAttribute("aria-valuenow", "100");
    await button(page, "Trim nose up").tap();
    await advance(page);
    await expect(page.getByText("Nose up 15°")).toBeVisible();
    await button(page, "Parking brake").tap();
    await pressed(page, "Parking brake", false);
    await button(page, "Battery").tap();
    await pressed(page, "Battery", false);
    await button(page, "Mixture at run").tap();
    await pressed(page, "Mixture at run", false);
    await button(page, "Fuel valve open").tap();
    await pressed(page, "Fuel valve open", false);
    await button(page, "10°").tap();
    await pressed(page, "10°");
    await capture(page, "lower-panel");
    await button(page, "Hold Start").scrollIntoViewIfNeeded();
    const start = await point(button(page, "Hold Start"), 5);
    await touch("touchStart", start);
    await pressed(page, "Hold Start");
    await touch("touchCancel");
    await expect(button(page, "Resume")).toBeVisible();
    await pressed(page, "Run");
    await pressed(page, "10°");
    await expect(lever).toHaveAttribute("aria-valuenow", "100");
  });

  test("320 and short landscape fit and remain usable at 200% text", async ({ page }) => {
    await button(page, "Ready").tap();
    await button(page, "Resume").tap();
    await fitted(page);
    await capture(page, "portrait");
    await page.setViewportSize({ width: 568, height: 300 });
    await expect(button(page, "Resume")).toBeVisible();
    await capture(page, "paused-landscape");
    await button(page, "Resume").tap();
    await expect(button(page, "Brake")).toBeInViewport({ ratio: 1 });
    await fitted(page);
    await capture(page, "landscape");
    await page.setViewportSize({ width: 320, height: 600 });
    await button(page, "Resume").tap();
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await fitted(page);
    await capture(page, "enlarged");
    const lever = page.getByRole("slider", { name: "Throttle" });
    await lever.evaluate(el => el.scrollIntoView({ block: "center" }));
    const track = (await lever.locator("span").first().boundingBox())!;
    await page.touchscreen.tap(Math.ceil(track.x + track.width), track.y + track.height / 2);
    await advance(page);
    await expect(lever).toHaveAttribute("aria-valuetext", "100%");
    await page.touchscreen.tap(Math.floor(track.x), track.y + track.height / 2);
    await advance(page);
    await expect(lever).toHaveAttribute("aria-valuetext", "0%");
    await button(page, "Battery").tap();
    await pressed(page, "Battery", false);
    await button(page, "10°").tap();
    await pressed(page, "10°");
    await expect(button(page, "Pause")).toBeInViewport({ ratio: 1 });
    await button(page, "Pause").tap();
    await expect(button(page, "Resume")).toBeInViewport({ ratio: 1 });
  });
});
