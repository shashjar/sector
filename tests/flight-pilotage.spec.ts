import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

test.setTimeout(100_000);
const fixture = "tests/flight-fixture/pilotage.tsx";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const input = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const capture = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(name + ".png") });

async function hidden(page: Page) {
  const main = page.getByRole("main");
  const denied = /075\.8|068\.2|3\.09|4\.76|0\.67|0\.72|Quarry missed|Quarry reached|ground track|heading error|recorded path/i;
  await expect(main).not.toContainText(denied);
  expect(await main.ariaSnapshot()).not.toMatch(denied);
  await expect(page.locator("[data-layer=recording]")).toHaveCount(0);
}

test("predict and compare without an aircraft cue, then explain the drift and revise", async ({ page }) => {
  await page.setViewportSize({ width: 1380, height: 920 });
  await mountFlight(page, fixture);
  const press = async (name: string) => button(page, name).press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await hidden(page);
  await expect(page.getByRole("main")).not.toContainText("3:37");
  await expect(page.getByText("Left · 10×")).toBeVisible();
  await capture(page, "desktop-before");
  await page.keyboard.press("Tab");
  await expect(button(page, "Crosswind")).toBeFocused();
  await press("2 min");
  await expect(page.getByText(/still ahead of the wing/)).toBeVisible();
  await press("Log prediction");
  await expect(page.getByRole("alert")).toContainText("true heading");
  await input(page, "Heading °T").fill("70");
  await input(page, "Elapsed time").fill("3:20");
  await press("Log prediction");
  await expect(page.getByText("3:37.4")).toBeVisible();
  await hidden(page);
  await input(page, "NM west").fill("4");
  await input(page, "NM south").fill("4");
  await press("Divert to D");
  await page.getByLabel(/Level to test/).fill("3500");
  await input(page, "Explain the drift or your uncertainty").fill("I allowed too little time for the wind.");
  await capture(page, "desktop-estimate");
  await press("Compare my estimate");
  await expect(page.getByText("Quarry missed")).toBeVisible();
  await expect(page.locator("[data-layer=recording]")).toBeVisible();
  await expect(page.getByText("Diversion meets the shelf")).toBeVisible();
  await expect(page.getByText("1.8° right")).toBeVisible();
  await capture(page, "desktop-after");
  await press("Revise estimate");
  await expect(input(page, "Heading °T")).toHaveValue("70");
  await hidden(page);
  await press("Log prediction");
  await page.getByLabel(/Level to test/).fill("3499");
  await press("Compare my estimate");
  await expect(page.getByText("Diversion below the shelf")).toBeVisible();
  await page.getByText("First estimate").click();
  await expect(page.getByText(/at 3500 ft MSL/)).toBeVisible();
});

async function fits(page: Page) {
  await expect(page.getByText("Simulation", { exact: true })).toBeInViewport({ ratio: 1 });
  const layout = await page.locator("main").evaluate(main => ({
    viewport: window.innerWidth, width: document.documentElement.clientWidth,
    overflow: [...main.querySelectorAll("section, form, button, fieldset")].filter(n => n.scrollWidth > n.clientWidth + 1)
      .map(node => node.tagName),
    small: [...main.querySelectorAll("button, input, select, summary")].filter(n => {
      const size = n.getBoundingClientRect();
      return size.width && (size.width < 44 || size.height < 44);
    }).map(n => n.textContent),
  }));
  expect(layout).toEqual({ viewport: 320, width: 320, overflow: [], small: [] });
}

test.describe("narrow touch screen", () => {
  test.use({ viewport: { width: 320, height: 680 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });

  test("locate by touch, decide on the shelf and read the track at 320 actual CSS pixels", async ({ page }) => {
    await mountFlight(page, fixture);
    await expect(page.getByText("Left · 10×")).toBeVisible();
    await fits(page);
    await hidden(page);
    await capture(page, "phone-before");
    await button(page, "2 min").tap();
    await input(page, "Heading °T").fill("066");
    await input(page, "Elapsed time").fill("210");
    await button(page, "Log prediction").tap();
    await expect(page.getByText("3:37.4")).toBeVisible();
    await fits(page);
    await hidden(page);
    const chart = page.locator("svg");
    const box = (await chart.boundingBox())!;
    await chart.tap({ position: { x: box.width * 610 / 860, y: box.height * 335 / 565 } });
    expect(Number(await input(page, "NM west").inputValue())).toBeCloseTo(3.5, 1);
    expect(Number(await input(page, "NM south").inputValue())).toBeCloseTo(4.5, 1);
    await capture(page, "phone-mark");
    await button(page, "Divert to D").tap();
    await page.getByLabel(/Level to test/).fill("4000");
    await input(page, "Explain the drift or your uncertainty").fill("The bridge took longer than I expected.");
    await fits(page);
    await button(page, "Compare my estimate").tap();
    await expect(page.getByText("Diversion meets the shelf")).toBeVisible();
    await fits(page);
    await capture(page, "phone-after");
    await page.getByText("Diversion meets the shelf").scrollIntoViewIfNeeded();
    await button(page, "Revise estimate").scrollIntoViewIfNeeded();
    await capture(page, "phone-decision");
    await button(page, "Revise estimate").tap();
    await hidden(page);
    await button(page, "Calm").tap();
    await expect(input(page, "Heading °T")).toHaveValue("");
    await button(page, "Crosswind").tap();
    await expect(input(page, "Heading °T")).toHaveValue("066");
  });

  test("double text, short screen and unavailable 3D still permit the calm comparison", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 382 });
    await page.addInitScript(() => {
      const proto = HTMLCanvasElement.prototype;
      const get = proto.getContext;
      Object.defineProperty(proto, "getContext", { value(this: HTMLCanvasElement, kind: string) {
        return kind.startsWith("webgl") ? null : Reflect.apply(get, this, [kind]);
      } });
    });
    await mountFlight(page, fixture);
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    await button(page, "Calm").tap();
    await expect(page.getByText(/3D unavailable/)).toBeVisible();
    await page.getByText(/3D unavailable/).scrollIntoViewIfNeeded();
    await expect(page.getByText(/3D unavailable/)).toBeInViewport({ ratio: 1 });
    await capture(page, "phone-fallback");
    await fits(page);
    await hidden(page);
    await input(page, "Heading °T").fill("68.2");
    await input(page, "Elapsed time").fill("3:26");
    await button(page, "Log prediction").tap();
    await expect(page.getByText("3:26.3")).toBeVisible();
    await fits(page);
    await input(page, "NM west").fill("3.34");
    await input(page, "NM south").fill("4.14");
    await button(page, "Ask for help").tap();
    await fits(page);
    await input(page, "Explain the drift or your uncertainty").fill("I am uncertain.");
    await capture(page, "phone-zoom");
    await button(page, "Compare my estimate").tap();
    await expect(page.getByText("Quarry reached")).toBeVisible();
    await fits(page);
  });
});
