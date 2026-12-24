import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

const fixture = "tests/flight-fixture/trafficView.tsx";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const view = (page: Page) => page.getByLabel("Seated view");
const capture = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(name + ".png") });
test.setTimeout(120_000);

async function hidden(page: Page) {
  const denied = /N743KT|N347KT|Runway 27 conflict|Protected areas|of nose|at edge|Turning off|Rolling out|Obscured by cockpit|Behind the pilot/i;
  const main = page.getByRole("main");
  await expect(main).not.toContainText(denied);
  expect(await main.ariaSnapshot()).not.toMatch(denied);
}

async function ready(page: Page) {
  await expect(view(page)).not.toContainText(/Updating view|Preparing view/);
  await expect(view(page)).not.toContainText("measurement unavailable");
}

test("compare a call, sighting and late exit without revealing any unseen aircraft", async ({ page }) => {
  await page.setViewportSize({ width: 1380, height: 980 });
  await mountFlight(page, fixture);
  const press = async (name: string) => button(page, name).press("Enter");
  const canvas = page.locator("canvas");
  await expect(canvas).toHaveCSS("opacity", "1");
  await expect(view(page)).toContainText("winged silhouette");
  await expect(page.getByText(/Skyhawk 347KT, crossing/)).toBeVisible();
  await hidden(page);
  await capture(page, "desktop-call");
  await press("Ahead");
  await press("4×");
  await ready(page);
  await capture(page, "desktop-close");
  await press("Downwind");
  await expect(page.getByText("Skyhawk 743KT, final Runway 27.")).toBeVisible();
  await press("195.35 s");
  await expect(page.getByText(/follow the Skyhawk on final/)).toBeVisible();
  await ready(page);
  await expect(view(page)).toContainText("No distinct");
  await press("Left");
  await press("32×");
  await expect(view(page)).toContainText("winged silhouette");
  await hidden(page);
  await capture(page, "desktop-sighting");
  await press("I see the caller");
  await press("Compare this view");
  await expect(page.getByText(/matched the reported aircraft/)).toBeVisible();
  await press("Interrupt the report");
  await press("172.95 s");
  await expect(page.getByText("Skyhawk 743KT, … Runway 27.")).toBeVisible();
  await expect(page.getByText("Skyhawk 743KT, turning final Runway 27.")).toBeVisible();
  await expect(page.getByText("Skyhawk 743KT, final Runway 27.")).toHaveCount(0);
  await hidden(page);
  await press("Final");
  await press("Ahead");
  await press("32×");
  await ready(page);
  await press("Possible contact");
  await press("Go around");
  await hidden(page);
  await press("Compare this view");
  await expect(page.getByText("Runway 27 conflict")).toBeVisible();
  await expect(page.getByText("Heard 184.15 s ago · Skyhawk 743KT, turning final Runway 27.")).toBeVisible();
  await expect(page.getByText(/Rolling out/)).toBeVisible();
  await capture(page, "desktop-conflict");
  await press("Compare earlier exit at Delta");
  await ready(page);
  await hidden(page);
  await press("No contact");
  await press("Unsure");
  await press("Compare this view");
  await expect(page.getByText("Protected areas")).toBeVisible();
  await expect(page.getByText(/Off the runway/)).toBeVisible();
  await expect(page.getByText("Runway 27 conflict")).toHaveCount(0);
});

async function fits(page: Page) {
  await expect(page.getByText("Simulation", { exact: true })).toBeInViewport({ ratio: 1 });
  const layout = await page.getByRole("main").evaluate(main => ({
    viewport: window.innerWidth, width: document.documentElement.clientWidth,
    overflow: [...main.querySelectorAll("section, button, fieldset, details")].filter(n => n.scrollWidth > n.clientWidth + 1)
      .map(node => node.tagName),
    small: [...main.querySelectorAll("button, summary")].filter(n => {
      const b = n.getBoundingClientRect();
      return b.width && (b.height < 44 || b.width < 44);
    }).map(n => n.textContent),
  }));
  expect(layout).toEqual({ viewport: 320, width: 320, overflow: [], small: [] });
}

test("a larger view cannot turn an earlier guess into a matching sighting", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await mountFlight(page, fixture);
  const press = async (name: string) => button(page, name).press("Enter");
  for (const name of ["Downwind", "195.35 s", "Left", "16×"]) await press(name);
  await expect(view(page)).toContainText("indistinct mark");
  await press("I see the caller");
  const compare = button(page, "Compare this view");
  await expect(compare).toBeEnabled();
  await page.setViewportSize({ width: 1380, height: 980 });
  await expect(view(page)).toContainText("winged silhouette");
  await expect(button(page, "I see the caller")).toHaveAttribute("aria-pressed", "false");
  await expect(compare).toBeDisabled();
  await press("I see the caller");
  await press("Compare this view");
  const finding = page.getByText(/matched the reported aircraft/);
  await expect(finding).toBeVisible();
  await page.setViewportSize({ width: 320, height: 680 });
  await expect(view(page)).toContainText("indistinct mark");
  await expect(finding).toBeVisible();
});

test("a head adjustment changes the sightline, including after WebGL loss", async ({ page }) => {
  await page.setViewportSize({ width: 1380, height: 980 });
  await mountFlight(page, fixture);
  const canvas = page.locator("canvas");
  await expect(view(page)).toContainText("winged silhouette");
  for (const name of ["Overflight", "278.85 s", "Low", "32×", "Seat"]) await button(page, name).press("Enter");
  const height = page.getByLabel("Height");
  await expect(view(page)).toContainText("No distinct shape");
  await height.press("End");
  await expect(view(page)).toContainText("winged silhouette");
  await hidden(page);
  await canvas.evaluate((node: HTMLCanvasElement) => node.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
  await expect(view(page)).toContainText("3D unavailable");
  await expect(view(page)).toContainText("winged silhouette");
  await height.press("Home");
  await expect(view(page)).toContainText("No distinct shape");
  await canvas.press("ArrowRight");
  await expect(view(page)).toContainText("0.5° right");
  await canvas.press("Home");
  await expect(view(page)).toContainText("Ahead, 15° down · 1×");
  await ready(page);
  await hidden(page);
});

test.describe("phone", () => {
  test.use({ viewport: { width: 320, height: 680 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });

  test("track a shape through a cockpit obstruction with accessible touch controls", async ({ page }) => {
    await mountFlight(page, fixture);
    const tap = (name: string) => button(page, name).tap();
    await expect(view(page)).toContainText("winged silhouette");
    await fits(page);
    await capture(page, "phone-call");
    await tap("Overflight");
    await tap("Low");
    await tap("32×");
    await tap("271.70 s");
    await ready(page);
    await expect(view(page)).toContainText("winged silhouette");
    await hidden(page);
    await capture(page, "phone-sighting");
    await tap("278.85 s");
    await ready(page);
    await expect(view(page)).toContainText("No distinct shape");
    await hidden(page);
    await tap("No contact");
    await tap("Compare this view");
    await expect(page.getByText("Obscured by cockpit structure.")).toBeVisible();
    await expect(page.getByText("Runway 27 · N743KT")).toBeVisible();
    await fits(page);
    await capture(page, "phone-hidden");
    await tap("Final");
    await tap("Ahead");
    await tap("32×");
    await ready(page);
    await hidden(page);
    await tap("Possible contact");
    await tap("Go around");
    await tap("Compare this view");
    await expect(page.getByText("Heard 169.55 s ago · Skyhawk 743KT, final Runway 27.")).toBeVisible();
    await page.getByText("Runway 27 conflict").scrollIntoViewIfNeeded();
    await fits(page);
    await capture(page, "phone-conflict");
  });

  test("no WebGL, double text and a short window retain the same scan", async ({ page }) => {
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
    await expect(view(page)).toContainText("3D unavailable");
    await expect(view(page)).toContainText("winged silhouette");
    await hidden(page);
    await fits(page);
    await button(page, "Overflight").tap();
    await button(page, "342.50 s").tap();
    await ready(page);
    await hidden(page);
    await button(page, "No contact").tap();
    await button(page, "Compare this view").tap();
    await expect(page.getByText(/Behind the pilot/)).toBeVisible();
    await fits(page);
  });
});
