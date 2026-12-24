import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

const entry = "tests/flight-fixture/takeoff.tsx";
function bench(page: Page, touch = false) {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const main = page.locator("main");
  async function act(...commands: string[]) {
    for (const name of commands) {
      if (touch) await button(name).tap();
      else await button(name).press("Enter");
      expect(await main.evaluate(m => m.scrollWidth - m.clientWidth)).toBeLessThanOrEqual(0);
    }
  }
  return { act, button, main, flight: page.getByRole("combobox", { name: "Flight" }) };
}

test("a keyboard pilot chooses the pull, pauses at measured release and reviews an actual climb", async ({ page }) => {
  await mountFlight(page, entry);
  const { main, button, act } = bench(page);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("combobox")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button("Panel")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button("Stay stopped")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button("Begin roll")).toBeFocused();
  await page.keyboard.press("Enter");
  await act("Roll", "Roll", "Roll", "Roll");
  await expect(main).toContainText("1498 m ahead");
  await act("Rotate", "Keep pull");
  await expect(main).toContainText("Mains released");
  await expect(button("Reject")).toHaveCount(0);
  await expect(button("Full pull")).toBeFocused();
  await act("Panel", "Forward", "Full pull", "Full pull", "Full pull", "Full pull");
  await expect(main).toContainText("Flight paused");
  await act("Review flight");
  await expect(page.getByRole("heading", { name: "Flight review" })).toBeFocused();
  await expect(main).toContainText("Mains released at 18.90 s");
  await expect(main).toContainText("49.1 m above the field");
  await expect(main).not.toContainText("Same decision");
});

test("unavailable graphics retain an explicit hold, a line-up-only dispute and an actual stop", async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value(this: HTMLCanvasElement, kind: string, options: unknown) {
        return kind === "webgl2" ? null : Reflect.apply(get, this, [kind, options]);
      },
    });
  });
  await mountFlight(page, entry);
  const { main, flight, act, button } = bench(page);
  await expect(main).toContainText("3D view unavailable");
  await flight.selectOption("C");
  await expect(main).toContainText("line up and wait");
  await act("Stay stopped", "Review flight");
  await expect(main).toContainText("No takeoff roll");
  await act("Retry flight", "Begin roll");
  await expect(button("Rotate")).toHaveCount(0);
  await expect(main).toContainText("still rolling");
  await act("Reject", "Review flight");
  await expect(main).toContainText("Roll without takeoff authority");
  await expect(main).toContainText("First motion at 0.05 s");
});

test.describe("phone", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 600 } });

  test("late received words leave braking focused and latched, with no advance or early explanation", async ({ page }) => {
    await mountFlight(page, entry);
    expect(await page.evaluate(() => window.innerWidth)).toBe(320);
    const { button, flight, main, act } = bench(page, true);
    await flight.selectOption("B");
    await expect(button("Begin roll")).toBeInViewport({ ratio: 1 });
    await act("Begin roll", "Roll", "Roll");
    await expect(main).not.toContainText(/Same decision|overrun|say intentions/i);
    await expect(main).toContainText("1200");
    await expect(page.getByRole("table")).toContainText("2550");
    await expect(main).toContainText("1676 m ahead");
    await expect(button("Rotate")).toBeInViewport({ ratio: 1 });
    await expect(button("Reject")).toBeInViewport({ ratio: 1 });
    await button("Reject").focus();
    await act("Reject");
    await expect(main).toContainText("say intentions when able");
    await expect(main).toContainText("Still moving");
    await expect(button("Finish braking")).toBeFocused();
    await expect(button("Finish braking")).toBeInViewport({ ratio: 1 });
    await expect(button("Roll")).toHaveCount(0);
    await expect(main).not.toContainText(/Same decision|overrun/i);
    await page.keyboard.press("Enter");
    await expect(main).toContainText("Stopped on 27");
    await act("Review flight");
    await expect(main).toContainText("Same decision at 12 s");
    await expect(main).toContainText("1647.6 m ahead");
    await expect(main).toContainText("Overrun at 90.50 s");
    await act("Retry flight");
    await expect(main).toContainText("00:00");
    await expect(main).not.toContainText(/Same decision|overrun|say intentions/i);
    await expect(button("Stay stopped")).toBeFocused();
  });
});
