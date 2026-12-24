import { expect, type Locator, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
test.beforeEach(async ({ page }) => {
  await mountFlight(page, "tests/flight-fixture/input.tsx");
  await expect(button(page, "Take controls")).toBeVisible();
});
const readings = (page: Page, steering = "Center", brake = "Released", view = "Ahead") =>
  expect(page.locator("dd")).toHaveText([steering, brake, view]);
async function center(locator: Locator) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error("Missing control");
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

test("keyboard order, concurrent holds, trim and a repeated switch", async ({ page }) => {
  await button(page, "Take controls").press("Enter");
  await expect(button(page, "Pause")).toBeFocused();
  for (const name of [
    "Steer left", "Brake", "Steer right", "Look left", "Reset view", "Look right", "Yoke",
    "Trim down", "Trim up", "Battery", "Start", "Neutral",
  ]) {
    await page.keyboard.press("Tab");
    await expect(button(page, name)).toBeFocused();
  }
  await button(page, "Battery").focus();
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(button(page, "Battery")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Trim up").press("Space");
  await expect(page.getByText("Trim 15°")).toBeVisible();
  await button(page, "Brake").focus();
  await page.keyboard.down("Space");
  await page.keyboard.down("ArrowLeft");
  await page.keyboard.down("e");
  await readings(page, "Left", "Full", "Right");
  await page.screenshot({ path: test.info().outputPath("desktop.png") });
  await page.keyboard.press("v");
  await readings(page, "Left", "Full");
  await page.keyboard.up("e");
  await page.keyboard.up("ArrowLeft");
  await readings(page, "Center", "Full");
  await page.keyboard.up("Space");
  await readings(page);
  await page.keyboard.down("b");
  await page.keyboard.press("p");
  await expect(page.getByRole("status")).toHaveText("Paused");
  await page.keyboard.up("b");
  await readings(page);
  await expect(page.getByText("Trim 15°")).toBeVisible();
  await expect(page.getByText("Battery on · Starter released")).toBeVisible();
  await button(page, "Resume").click();
  await button(page, "Brake").focus();
  await page.keyboard.down("Space");
  await button(page, "Brake").click(); // A second source cannot take the same control.
  await readings(page, "Center", "Full");
  await button(page, "Neutral").click();
  await readings(page);
  await page.keyboard.up("Space");
  await expect(page.getByRole("status")).toHaveText("Pilot");
});

test("editing, a modal and browser shortcuts never command the aircraft", async ({ page }) => {
  await button(page, "Take controls").click();
  await button(page, "Brake").focus();
  await page.keyboard.down("b");
  const callsign = page.getByRole("textbox", { name: "Callsign" });
  await callsign.click();
  await page.keyboard.up("b");
  await expect(page.getByRole("status")).toHaveText("Paused");
  await page.keyboard.type("N734KT bqevp");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Backspace");
  await expect(callsign).toHaveValue("N734KT bqep");
  await readings(page);
  await button(page, "Resume").click();
  await button(page, "Brake").focus();
  const frames = await page.locator("main").getAttribute("data-frames");
  await page.keyboard.press("Control+b");
  await page.keyboard.press("Shift+ArrowLeft");
  expect(await page.evaluate(() => document.activeElement!.dispatchEvent(
    new KeyboardEvent("keydown", { key: "+", code: "Equal", ctrlKey: true, cancelable: true, bubbles: true }),
  ))).toBe(true);
  await button(page, "Key guide").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator('[role="status"]')).toHaveText("Paused");
  await page.keyboard.press("q");
  await page.keyboard.press("b");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.locator("main")).toHaveAttribute("data-frames", frames!);
  await readings(page);
});

test("losing capture interrupts a yoke drag, a stopped tap cannot operate a switch after handoff", async ({ page }) => {
  await button(page, "Take controls").click();
  const yoke = button(page, "Yoke");
  const point = await center(yoke);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x + 44, point.y - 22);
  await expect(yoke).toContainText("Pitch -50% · Roll 100%");
  await yoke.evaluate(node => node.releasePointerCapture(1));
  await page.mouse.move(point.x + 55, point.y - 30);
  await expect(page.getByRole("status")).toHaveText("Paused");
  await expect(yoke).toContainText("Pitch 0% · Roll 0%");
  await page.mouse.up();
  await button(page, "Resume").click();

  const battery = button(page, "Battery");
  const switchPoint = await center(battery);
  const neighbor = await center(button(page, "Start"));
  // Both are hit regions on one captured surface. Merely checking the
  // surface's bounding box here would latch Battery on top of Start.
  const frames = await page.locator("main").getAttribute("data-frames");
  await page.mouse.move(switchPoint.x, switchPoint.y);
  await page.mouse.down();
  await page.mouse.move(neighbor.x, neighbor.y);
  expect(await page.getByRole("group", { name: "Switches" }).evaluate(el => el.hasPointerCapture(1))).toBe(true);
  await page.mouse.up();
  await expect(page.locator("main")).toHaveAttribute("data-frames", frames!);
  await expect(page.getByText("Battery off · Starter released")).toBeVisible();
  await page.mouse.move(switchPoint.x, switchPoint.y);
  await page.mouse.down();
  await page.mouse.move(2, 2);
  await page.mouse.up();
  await expect(battery).toHaveAttribute("aria-pressed", "false");
  await page.mouse.move(switchPoint.x, switchPoint.y);
  await page.mouse.down();
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await button(page, "Resume").press("Enter");
  await page.mouse.up();
  await expect(battery).toHaveAttribute("aria-pressed", "false");
  await battery.click();
  await expect(battery).toHaveAttribute("aria-pressed", "true");
});

test("missed key-up, device changes and rotation require a deliberate return", async ({ page }) => {
  await button(page, "Take controls").click();
  for (const reason of ["blur", "devicechange", "orientationchange"]) {
    await button(page, "Start").focus();
    await page.keyboard.down("Space");
    await expect(page.getByText("Battery off · Starter held")).toBeVisible();
    await page.evaluate(type => {
      const target = type === "devicechange" ? navigator.mediaDevices : window;
      target.dispatchEvent(new Event(type));
    }, reason);
    await expect(page.getByRole("status")).toHaveText("Paused");
    await expect(page.getByText("Battery off · Starter released")).toBeVisible();
    await button(page, "Resume").click();
    await button(page, "Start").focus();
    await page.keyboard.down("Space"); // Repeat from a key held across the interruption.
    await page.keyboard.up("Space");
    await expect(page.getByText("Battery off · Starter released")).toBeVisible();
  }
});

test("a modal appearing during capture and a disappeared key target release all controls", async ({ page }) => {
  await button(page, "Take controls").click();
  const brake = button(page, "Brake");
  const { x, y } = await center(brake);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await readings(page, "Center", "Full");
  await page.locator("dialog").evaluate((element: HTMLDialogElement) => element.showModal());
  await expect(page.locator('[role="status"]')).toHaveText("Paused");
  await page.mouse.up();
  await page.keyboard.press("Escape");
  await readings(page);
  await button(page, "Resume").click();
  await brake.focus();
  await page.keyboard.down("b");
  await readings(page, "Center", "Full");
  await brake.evaluate(element => element.remove());
  await expect(page.getByRole("status")).toHaveText("Paused");
  await readings(page);
  await page.keyboard.up("b");
});

test.describe("touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 600 } });
  test("portrait drag interruption and external keyboard handoff to a callsign", async ({ page }) => {
    await button(page, "Take controls").tap();
    const yoke = button(page, "Yoke");
    const point = { ...await center(yoke), id: 5 };
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...point, x: point.x - 44 }] });
    await expect(yoke).toContainText("Roll -100%");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await expect(page.getByRole("status")).toHaveText("Paused");
    await expect(yoke).toContainText("Pitch 0% · Roll 0%");
    await button(page, "Resume").tap();
    await button(page, "Brake").focus();
    await page.keyboard.down("b");
    await readings(page, "Center", "Full");
    const field = page.getByRole("textbox", { name: "Callsign" });
    await field.tap();
    await page.keyboard.type("N734KT");
    await expect(field).toHaveValue("N734KT");
    await expect(page.getByRole("status")).toHaveText("Paused");
    await readings(page);
    await button(page, "Resume").tap();
    await page.keyboard.up("b");
    await readings(page);
  });

  for (const action of ["removed", "hidden"] as const) test(`a second held control ${action} while another keeps focus cannot remain stuck`, async ({ page }) => {
    await button(page, "Take controls").tap();
    const brake = { ...await center(button(page, "Brake")), id: 1 };
    const look = button(page, "Look right");
    const right = { ...await center(look), id: 2 };
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [brake] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [brake, right] });
    await readings(page, "Center", "Full", "Right");
    if (action === "removed") await look.evaluate(element => element.remove());
    else await look.evaluate(element => { element.style.display = "none"; });
    await expect(page.getByRole("status")).toHaveText("Paused");
    await readings(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  });
  test("three contacts can steer, brake and look independently at 320 px", async ({ page }) => {
    await button(page, "Take controls").tap();
    await button(page, "Battery").tap();
    await button(page, "Trim up").tap();
    expect(await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth])).toEqual([320, 320]);
    expect(await button(page, "Yoke").evaluate(el => getComputedStyle(el).touchAction)).toBe("pinch-zoom");
    expect(await page.getByRole("button").evaluateAll(nodes => nodes.every(node => {
      const { width, height } = node.getBoundingClientRect();
      return width >= 44 && height >= 44;
    }))).toBe(true);
    const finger = async (name: string, id: number) => ({ ...await center(button(page, name)), id });
    const brake = await finger("Brake", 1);
    const look = await finger("Look left", 2);
    const steer = await finger("Steer right", 3);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchEnd" | "touchCancel", ...touchPoints: typeof brake[]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    await touch("touchStart", brake);
    await touch("touchStart", brake, look);
    await touch("touchStart", brake, look, steer);
    await readings(page, "Right", "Full", "Left");
    await expect(page.locator("main")).toHaveAttribute("data-source", "touch");
    await page.screenshot({ path: test.info().outputPath("phone.png") });
    // Chromium accepts the single lifted contact here. [] lifts all remaining contacts.
    await touch("touchEnd", look);
    await readings(page, "Right", "Full");
    await touch("touchEnd", steer);
    await readings(page, "Center", "Full");
    await touch("touchEnd");
    await readings(page);
    await touch("touchStart", brake);
    await touch("touchStart", brake, look);
    await touch("touchCancel");
    await expect(page.getByRole("status")).toHaveText("Paused");
    await readings(page);
    await expect(page.getByText("Battery on · Starter released")).toBeVisible();
    await expect(page.getByText("Trim 15°")).toBeVisible();
    await page.setViewportSize({ width: 568, height: 300 });
    await expect(button(page, "Resume")).toBeInViewport();
    await button(page, "Resume").tap();
    await expect(button(page, "Pause")).toBeInViewport();
  });
});
