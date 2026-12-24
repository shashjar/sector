import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

// Each private fixture compiles the whole seat in memory.
test.setTimeout(90_000);
const entry = "tests/flight-fixture/pattern.tsx";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const start = (page: Page) => page.getByRole("combobox", { name: "Start" });
const identify = (page: Page) => page.getByRole("combobox", { name: "I identify Runway" });
const capture = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(name + ".png") });
const ten = (n: number) => Array<string>(n).fill("10 s");

async function visibleChange(page: Page) {
  const heading = page.getByRole("heading", { name: "Go-around underway" });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport({ ratio: 1 });
  const top = await page.locator("header").evaluate(h => h.getBoundingClientRect().bottom);
  expect(await heading.evaluate(h => h.getBoundingClientRect().top)).toBeGreaterThanOrEqual(top);
}

function controls(page: Page, touch = false) {
  return async (...choices: string[]) => {
    for (const name of choices) {
      if (touch) await button(page, name).tap();
      else await button(page, name).press("Enter");
      expect(await page.locator("main").evaluate(m => m.scrollWidth - m.clientWidth)).toBeLessThanOrEqual(1);
    }
  };
}

test("fly the circuit, inspect the centerline and review first contact", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 832 });
  await mountFlight(page, entry);
  const choose = controls(page);
  await capture(page, "brief");
  await choose("Take the seat");
  await expect(page.getByRole("img", { name: /horizon/i })).toBeVisible();
  await choose("Right bank", "Left");
  await expect(page.getByRole("heading", { name: "Left downwind" })).toBeVisible();
  await capture(page, "left");
  await choose("Track", ...ten(5), "Descend", ...ten(4), "Left bank", ...ten(4));
  await expect(page.getByRole("heading", { name: "Base" })).toBeVisible();
  await capture(page, "base");
  await choose("Left bank", "10 s");
  await expect(page.getByText("Runway 27 · Cleared to land")).toBeVisible();
  await choose(...ten(3), "Forward");
  await expect(page.getByRole("img", { name: /horizon/i })).toBeVisible();
  await identify(page).selectOption("27");
  await capture(page, "decision");
  await choose("10 s", "0.5 s", "Flare");
  await expect(page.getByRole("heading", { name: "First contact on 27" })).toBeVisible();
  await choose("Review this attempt");
  await expect(page.getByText(/Ground speed 29.02 m\/s/)).toBeVisible();
  await expect(page.getByText(/Midfield at 00:35.5.*Abeam the 27 threshold at 01:03.7/)).toBeVisible();
  await expect(page.getByText("Same height, different approach")).toHaveCount(0);
  await capture(page, "contact");
  await choose("Compare approaches");
  await expect(page.getByText("Same height, different approach")).toBeVisible();
  await choose("Try again");
  await expect(identify(page)).toHaveValue("");
  await expect(page.getByText(/No landing clearance/)).toBeVisible();
  await choose("End & review");
  await expect(page.getByText("Previous attempt")).toBeVisible();
});

test("losing 3D leaves the same attempt available and held Enter cannot repeat a timed input", async ({ page }) => {
  await mountFlight(page, entry);
  const choose = controls(page);
  await start(page).selectOption("north");
  await choose("Take the seat");
  await expect(page.getByRole("img", { name: /horizon/i })).toBeVisible();
  await page.locator("canvas").dispatchEvent("webglcontextlost");
  await expect(page.getByRole("alert")).toContainText("Use Track and the instrument readings");
  await expect(page.getByText("00:00 · Paused")).toBeVisible();
  await choose("Track");
  await button(page, "Right bank").focus();
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(page.getByText("00:08 · Paused")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Right downwind" })).toBeVisible();
  await choose("End & review");
  await expect(page.getByText(/Eastbound north of the runway/)).toBeVisible();
  await choose("Choose another start");
  await start(page).selectOption("continue");
  await choose("Take the seat");
  await expect(page.getByText(/Continue · Landing unresolved/)).toBeVisible();
  await identify(page).selectOption("27");
  await choose("Track", "10 s", "10 s", "Flare", "Review this attempt");
  await expect(page.getByText(/No rollout transfer · landing authority unresolved/)).toBeVisible();
});

test.describe("touch", () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 640 }, reducedMotion: "reduce" });

  test("a withdrawal interrupts the selected interval and going around keeps the changing height", async ({ page }) => {
    await mountFlight(page, entry);
    expect(await page.evaluate(() => window.innerWidth)).toBe(320);
    const tap = controls(page, true);
    await start(page).selectOption("amendment");
    await tap("Take the seat");
    await expect(page.getByRole("img", { name: /horizon/i })).toBeVisible();
    await identify(page).selectOption("27");
    await capture(page, "phone-final");
    await tap("10 s");
    await expect(page.getByText("00:08 · Paused")).toBeVisible();
    await expect(page.getByText("Landing authority withdrawn")).toBeVisible();
    await expect(button(page, "Go around")).toBeInViewport({ ratio: 1 });
    await expect(page.locator("canvas")).toBeInViewport({ ratio: 1 });
    await capture(page, "phone-decision");
    await tap("Go around");
    await expect(page.getByText(/20.7 m high/)).toBeVisible();
    await expect(page.getByText(/Going around · Fresh instructions/)).toBeVisible();
    await capture(page, "phone-going");
    await tap("Keep pull");
    await expect(page.getByText(/28.1 m high/)).toBeVisible();
    await tap("Review this attempt");
    await expect(page.getByText(/A new circuit needs fresh/)).toBeVisible();
    await capture(page, "phone-review");
    await tap("Try again");
    await expect(identify(page)).toHaveValue("");
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await tap("Track");
    await capture(page, "phone-large");
    await tap("10 s");
    await expect(page.getByText("Landing authority withdrawn")).toBeVisible();
    await expect(page.getByText("Simulation", { exact: true })).toBeInViewport({ ratio: 1 });
    await tap("Go around");
    await visibleChange(page);
    await tap("End & review");
  });

  test("a short landscape final leaves a way to stop, go around or inspect an unsupported approach", async ({ page }) => {
    await page.setViewportSize({ width: 568, height: 320 });
    await mountFlight(page, entry);
    const tap = controls(page, true);
    await start(page).selectOption("offset");
    await tap("Take the seat");
    await expect(page.getByRole("img", { name: /horizon/i })).toBeVisible();
    await capture(page, "landscape");
    await expect(button(page, "Go around")).toBeInViewport({ ratio: 1 });
    await expect(page.locator("canvas")).toBeInViewport({ ratio: 1 });
    await tap("10 s", "10 s", "End & review");
    await expect(page.getByText(/No rollout transfer · contact sink/)).toBeVisible();
    await expect(page.getByText(/short of the threshold/)).toBeVisible();
    await tap("Try again");
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await tap("Track", "Go around");
    await visibleChange(page);
    await capture(page, "landscape-large");
    await expect(page.getByText("Simulation", { exact: true })).toBeInViewport({ ratio: 1 });
  });
});
