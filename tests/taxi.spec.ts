import { expect, test, type Page } from "@playwright/test";

// Set this for both the build and browser run. The shipped default stays closed.
const preview = process.env.SECTOR_TAXI_PREVIEW === "1";
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const route = (page: Page) => page.getByRole("list", { name: "Your route" });
const first = (page: Page) => button(page, /^Trace Alpha To Alpha west/);
const approach = [/^Trace Alpha/, /^Trace across Runway 18/, /^Trace Alpha/, /^Trace Bravo/];

async function editing(page: Page) {
  await expect(page).toHaveURL("/practice/taxi");
  await expect(page.getByText("Simulation", { exact: true })).toBeInViewport();
  await expect(page.getByText("Instructor review pending")).toBeVisible();
  await expect(page.locator("blockquote")).toHaveText("“Runway two seven, taxi via Alpha, Bravo. Cross Runway one eight at Alpha.”");
  await expect(page.locator("main")).not.toContainText(/Scripted route|First difference|matches this script|Try again/);
  await expect(page.locator("figure polyline[stroke-dasharray], figure polyline[stroke='#82ebc4']")).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Scripted route" })).toHaveCount(0);
}

async function start(page: Page) {
  await editing(page);
  await expect(first(page)).toBeVisible();
  await expect(button(page, "Undo")).toBeDisabled();
  await expect(button(page, "Mark stop here")).toHaveCount(0);
  await expect(page.locator("figure polyline, ol")).toHaveCount(0);
}

if (!preview) {
  test("direct navigation cannot open taxi practice before review", async ({ page }) => {
    const response = await page.goto("/practice/taxi");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Taxi route" })).toHaveCount(0);
  });
} else {
  const errors = new WeakMap<Page, string[]>();
  test.beforeEach(async ({ page, baseURL }) => {
    const blocked: string[] = [];
    errors.set(page, blocked);
    page.on("pageerror", error => blocked.push(error.message));
    await page.route("**/*", route => {
      const { pathname, origin } = new URL(route.request().url());
      if (origin !== new URL(baseURL!).origin || pathname.startsWith("/api/") || route.request().method() !== "GET") {
        blocked.push(pathname);
        return route.abort();
      }
      return route.continue();
    });
    await page.goto("/practice#review");
    await page.getByRole("link", { name: /Taxi route/ }).click();
    await start(page);
  });

  test.afterEach(async ({ page }) => {
    expect(errors.get(page)).toEqual([]);
    expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  });

  test("keyboard route supports editing, comparison, retry and returning after exit", async ({ page, browserName }) => {
    const tab = () => page.keyboard.press(browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab");
    await button(page, "Compare").press("Enter");
    await expect(page.getByRole("status")).toHaveText("Choose a segment from West ramp first.");
    await expect(first(page)).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.getByRole("status")).toBeEmpty();
    await expect(page.getByRole("heading", { name: /Current position Alpha west/ })).toBeFocused();
    await tab();
    await expect(button(page, /^Trace across Runway 18/)).toBeFocused();
    await page.keyboard.press("Enter");
    await tab();
    await tab();
    await expect(button(page, /^Trace Charlie/)).toBeFocused();
    await page.keyboard.press("Enter");
    await button(page, "Mark stop here").press("Space");
    await expect(button(page, /^Trace/)).toHaveCount(0);
    await tab();
    await expect(button(page, "Undo")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(route(page).getByRole("listitem")).toHaveCount(3);
    await button(page, "Reset").press("Enter");
    await expect(button(page, "Cancel")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(button(page, "Reset")).toBeFocused();
    await expect(route(page)).toContainText("Charlie before 27");
    await button(page, "Compare").press("Enter");
    await expect(page.getByRole("heading", { name: "First difference at step 3" })).toBeFocused();
    await expect(page.getByText(/turns onto Charlie/)).toBeVisible();
    await button(page, "Try again").press("Space");
    await expect(first(page)).toBeFocused();
    await start(page);

    for (const name of approach) await button(page, name).press("Enter");
    await button(page, "Mark stop here").press("Enter");
    await editing(page);
    await button(page, "Compare").press("Enter");
    await expect(page.getByRole("heading", { name: "Your line matches this script" })).toBeFocused();
    await expect(page.getByRole("list")).toHaveText([/Stop at Bravo before 27/, /Stop at Bravo before 27/]);
    await expect(page.getByText(/Discuss with your instructor/)).toBeVisible();
    await expect(page.locator('a[href^="https://www.faa.gov/"][rel="noreferrer"]')).toHaveCount(2);
    await expect(page.getByRole("link", { name: "§4-3-18 · Runway crossings", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "§2-3-5 · Holding positions", exact: true })).toBeVisible();
    await page.getByRole("link", { name: /All practice/ }).click();
    await expect(page).toHaveURL("/practice#review");
    await page.getByRole("link", { name: /Taxi route/ }).click();
    await start(page);
    await first(page).click();
    await page.goBack();
    await expect(page).toHaveURL("/practice#review");
    await page.goForward();
    await start(page);
  });

  test("short traces distinguish an unfinished route, an early marker and a missing stop", async ({ page }) => {
    for (const [steps, message] of [
      [approach.slice(0, 1), /ends before.*crossing of 18/],
      [[approach[0], /Mark stop here/], /Your stop ends the drawing/],
      [approach, /without a stop marker/],
    ] as const) {
      for (const name of steps) await button(page, name).click();
      await button(page, "Compare").click();
      await expect(page.getByText(message)).toBeVisible();
      await button(page, "Try again").click();
    }
  });

  test.describe("phone tracing", () => {
    test.use({ hasTouch: true, viewport: { width: 320, height: 600 } });
    test("every crossing is a separate tap and a stop ends the drawing", async ({ page }) => {
      const diagram = page.getByRole("img");
      async function tap(x: number, y: number) {
        const box = (await diagram.boundingBox())!;
        await diagram.tap({ position: { x: x * box.width / 480, y: y * box.height / 360 } });
      }
      async function fits() {
        expect(await page.locator("main, main > div, section, button, ol").evaluateAll(nodes =>
          nodes.every(el => el.scrollWidth <= el.clientWidth + 1))).toBe(true);
        expect(await page.locator("button:visible").evaluateAll(nodes => nodes.every(el => el.getBoundingClientRect().height >= 44))).toBe(true);
        await expect(page.getByRole("link", { name: /All practice/ })).toBeInViewport();
      }

      await tap(220, 280);
      await start(page);
      await tap(96, 280);
      await button(page, "Reset").tap();
      await button(page, "Cancel").tap();
      await expect(route(page).getByRole("listitem")).toHaveCount(1);
      await button(page, "Reset").tap();
      await button(page, "Reset route").tap();
      await start(page);

      for (const stop of [false, true]) {
        await tap(96, 280);
        await tap(220, 280);
        await expect(button(page, /^Trace Charlie/)).toBeVisible();
        await fits();
        await tap(342, 280);
        await tap(396, 222);
        await expect(route(page).getByRole("listitem")).toHaveCount(4);
        if (stop) await button(page, "Mark stop here").tap();
        await tap(396, 100);
        await expect(route(page).getByRole("listitem")).toHaveCount(5);
        await editing(page);
        await button(page, "Compare").tap();
        await expect(page.getByRole("heading", { name: stop ? /matches this script/ : /First difference at step 5/ })).toBeFocused();
        if (!stop) await expect(page.getByText(/Your line crosses 27/)).toBeVisible();
        await expect(page.getByRole("list", { name: "Scripted route" })).toContainText("Stop at Bravo before 27");
        await fits();
        await button(page, "Try again").tap();
        await start(page);
      }
    });
  });
}
