import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const chart = (page: Page) => page.locator(".maplibregl-canvas");
const reason = (page: Page) => page.getByLabel("Why this checkpoint?");
const list = (page: Page) => page.getByRole("list", { name: "Checkpoints" });
const markers = (page: Page) => page.getByRole("button", { name: /^Edit checkpoint/ });
const tileUrl = /^https:\/\/tiles\.arcgis\.com\/tiles\/[^/]+\/arcgis\/rest\/services\/VFR_Sectional\/MapServer\/tile\/\d+\/\d+\/\d+$/;
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
const unexpected = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const issues: string[] = [];
  unexpected.set(page, issues);
  page.on("pageerror", (error) => issues.push(error.message));
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "GET") {
      if (tileUrl.test(url.href)) return route.fulfill({
        contentType: "image/png", headers: { "access-control-allow-origin": "*" }, body: png,
      });
      if (url.origin === new URL(baseURL!).origin && !url.pathname.startsWith("/api/")) return route.continue();
    }
    issues.push(request.method() + " " + url.pathname);
    return route.abort();
  });
});

test.afterEach(({ page }) => expect(unexpected.get(page)).toEqual([]));

test("plots by keyboard, records each topic and returns to the chosen answer from review", async ({ page }) => {
  await page.goto("/practice/route");
  await expect(page.getByRole("link", { name: /Practice/ })).toHaveAttribute("href", "/practice");
  await expect(chart(page)).toHaveAccessibleName(/Pan with arrow keys/);
  await chart(page).press("Enter");
  await reason(page).fill("Check runway orientation against the bay.");
  await chart(page).press("ArrowRight");
  await chart(page).press("Enter");
  await expect(list(page)).toContainText("090°T");
  await expect(markers(page)).toHaveCount(2);
  await page.getByLabel("Name", { exact: true }).fill("My private landmark");
  await reason(page).fill("Confirm the bridge crossing.");
  await button(page, "Brief the route →").click();
  const topics = ["Altitudes", "Terrain clearance", "Airspace transitions", "Communication plan", "Diversion options"];
  for (const topic of topics) await page.getByLabel(topic, { exact: true }).fill("Discuss " + topic);
  await button(page, "Review notes →").click();
  const review = page.getByRole("region", { name: "Briefing review" });
  await expect(review).toContainText("My private landmark");
  await expect(review).toContainText("Check runway orientation");
  await expect(review).toContainText("Confirm the bridge");
  await expect(page.getByText("7 of 7 notes written")).toBeVisible();
  await button(page, "Terrain clearance ↗").click();
  await expect(page.getByLabel("Terrain clearance")).toBeFocused();
  await expect(page.getByLabel("Terrain clearance")).toHaveValue("Discuss Terrain clearance");
  await button(page, "Review").click();
  await button(page, "1 · KSQL ↗").click();
  await expect(reason(page)).toBeFocused();
  await expect(reason(page)).toHaveValue(/Check runway orientation/);
  await markers(page).nth(1).press("Enter");
  await expect(reason(page)).toHaveValue("Confirm the bridge crossing.");
  await expect(markers(page)).toHaveCount(2);
  const state = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href]));
  expect(state).not.toMatch(/private|landmark|Discuss|bridge/);
  await page.reload();
  await expect(button(page, "Add KSQL")).toBeEnabled();
  await expect(markers(page)).toHaveCount(0);
  await button(page, "Briefing").click();
  await expect(page.getByLabel("Terrain clearance")).toHaveValue("");
});

test("search only centers, rejects duplicate legs and allows a return to the first airport", async ({ page }) => {
  await page.goto("/practice/route");
  await button(page, "Add KSQL").click();
  const search = page.getByRole("combobox", { name: "Center on airport" });
  await search.fill("KSQL");
  await expect(page.getByRole("option", { name: /^KSQL/ }).first()).toBeVisible();
  await search.press("Enter");
  await expect(chart(page)).toBeFocused();
  await button(page, "Add KSQL").click();
  await expect(page.getByRole("region", { name: "Route chart" }).getByText(/Consecutive checkpoints/)).toBeVisible();
  await expect(markers(page)).toHaveCount(1);
  await search.fill("KSFO");
  await page.getByRole("option", { name: /^KSFO/ }).first().click();
  await expect(markers(page)).toHaveCount(1);
  await button(page, "Add KSFO").click();
  await expect(list(page)).toContainText("KSFO");
  await button(page, "Fit route").click();
  for (const marker of await markers(page).all()) await expect(marker).toBeInViewport({ ratio: 1 });
  await search.fill("KSQL");
  await page.getByRole("option", { name: /^KSQL/ }).first().click();
  await button(page, "Add KSQL").click();
  await expect(markers(page)).toHaveCount(3);
  await list(page).getByRole("button", { name: /KSFO/ }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Remove").click();
  await expect(page.getByRole("region", { name: "Route chart" }).getByText(/Consecutive checkpoints/)).toBeVisible();
  await expect(markers(page)).toHaveCount(3);
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Undo point").click();
  await expect(markers(page)).toHaveCount(2);
  await expect(page.getByRole("region", { name: "Route chart" }).getByText(/Consecutive checkpoints/)).toHaveCount(0);
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: /Practice/ }).click();
  await expect(markers(page)).toHaveCount(2);
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Start over").click();
  await expect(markers(page)).toHaveCount(0);
});

test.describe("touch controls", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 568 } });
  test("edits an existing marker, keeps explanations and fits chart and sources on small screens", async ({ page }) => {
    await page.goto("/practice/route");
    await button(page, "Add KSQL").tap();
    await chart(page).tap({ position: { x: 65, y: 118 } });
    await expect(markers(page)).toHaveCount(2);
    await markers(page).first().tap();
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue("KSQL");
    await reason(page).fill("Look for the shoreline.");
    await button(page, "Move").tap();
    await expect(button(page, "Move to center")).toBeInViewport({ ratio: 1 });
    await chart(page).press("Escape");
    await expect(button(page, "Cancel")).toHaveCount(0);
    await button(page, "Notes (2)").tap();
    await button(page, "Move").tap();
    await chart(page).tap({ position: { x: 250, y: 145 } });
    await button(page, "Notes (2)").tap();
    await expect(page.getByText(/Route changed/)).toBeVisible();
    await expect(reason(page)).toHaveValue("Look for the shoreline.");
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue("");
    await button(page, "Dismiss").tap();
    await button(page, "Chart (2)").tap();
    await expect(markers(page)).toHaveCount(2);
    for (const [width, height] of [[320, 568], [667, 320], [845, 390]]) {
      await page.setViewportSize({ width, height });
      await expect(page.getByRole("combobox")).toBeInViewport({ ratio: 1 });
      await expect(button(page, "Fit route")).toBeInViewport({ ratio: 1 });
      await expect(button(page, "Edition unverified")).toBeInViewport({ ratio: 1 });
      await button(page, "Edition unverified").tap();
      const sources = page.getByRole("region", { name: "Sectional sources" });
      await expect(sources).toBeInViewport({ ratio: 1 });
      await expect(sources).toContainText("effective date and age");
      await expect(sources.getByRole("link", { name: "FAA VFR charts" })).toHaveAttribute("href", /faa\.gov\/.*digital_products\/vfr\//);
      await expect(sources.getByRole("link", { name: "Flight Service" })).toHaveAttribute("href", "https://www.1800wxbrief.com/Website/");
      await expect(sources.getByRole("link", { name: "NOTAM Search" })).toHaveAttribute("href", "https://notams.aim.faa.gov/notamSearch/");
      expect(await sources.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await page.keyboard.press("Escape");
      await expect(sources).toBeHidden();
      expect(await page.getByRole("main").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
  });
});

test("map retries preserve work after a WebGL failure, missing tiles or lost context", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = new Proxy(original, {
      apply(target, canvas, args) {
        if (args[0].startsWith("webgl") && canvas.classList.contains("maplibregl-canvas")) return null;
        return Reflect.apply(target, canvas, args);
      },
    });
    window.addEventListener("test-enable-map", () => { HTMLCanvasElement.prototype.getContext = original; });
  });
  let offline = true;
  await page.route(tileUrl, (route) => offline ? route.fulfill({ status: 503 }) : route.fallback());
  await page.goto("/practice/route");
  await expect(button(page, "Retry map")).toBeVisible();
  await button(page, "Briefing").click();
  await page.getByLabel("Altitudes").fill("Review terrain and altitude choices.");
  await page.evaluate(() => window.dispatchEvent(new Event("test-enable-map")));
  await button(page, "Retry map").click();
  await button(page, "Add KSQL").click();
  await reason(page).fill("First point.");
  const retry = button(page, "Missing chart tiles · Retry");
  await expect(retry).toBeVisible();
  offline = false;
  await retry.click();
  await expect(markers(page)).toHaveCount(1);
  await expect(retry).toBeHidden();
  await chart(page).dispatchEvent("webglcontextlost");
  await button(page, "Retry map").click();
  await expect(markers(page)).toHaveCount(1);
  await expect(reason(page)).toHaveValue("First point.");
  await button(page, "Briefing").click();
  await expect(page.getByLabel("Altitudes")).toHaveValue("Review terrain and altitude choices.");
});

test("the GPX study file reopens alongside a track without sharing briefing notes", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/practice/route");
  await button(page, "Add KSQL").click();
  await button(page, "Notes (1)").click();
  await button(page, "Review").click();
  await expect(button(page, "Download GPX plan")).toHaveCount(0);
  await button(page, "Chart (1)").click();
  await chart(page).click({ position: { x: 240, y: 130 } });
  await button(page, "Notes (2)").click();
  await page.getByLabel("Name", { exact: true }).fill("Bay & <Bridge>");
  await reason(page).fill("Private explanation");
  await button(page, "Briefing").click();
  await page.getByLabel("Altitudes").fill("Private altitude");
  await button(page, "Review").click();
  await page.getByText("Save a plan for Flight debrief").click();
  const debrief = page.getByRole("link", { name: /Flight debrief/ });
  await expect(debrief).toHaveAttribute("href", "/practice/debrief");
  await expect(debrief).toHaveAttribute("target", "_blank");
  await expect(page.getByText(/Do not use for navigation/)).toBeVisible();
  const download = page.waitForEvent("download");
  await button(page, "Download GPX plan").click();
  const result = await download;
  expect(result.suggestedFilename()).toBe("sector-study-route.gpx");
  const body = await readFile(await result.path(), "utf-8");
  expect(body).toContain("Bay &amp; &lt;Bridge&gt;");
  expect(body).not.toMatch(/Private|<ele>|<time>/);
  await page.goto("/practice/debrief");
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({
    name: "sample.gpx", mimeType: "application/gpx+xml",
    buffer: Buffer.from('<gpx version="1.1"><trk><trkseg><trkpt lat="37.51313" lon="-122.250838"/><trkpt lat="37.52" lon="-122.24"/></trkseg></trk></gpx>'),
  });
  await expect(button(page, "Add GPX plan")).toBeVisible();
  await input.setInputFiles({ name: result.suggestedFilename(), mimeType: "application/gpx+xml", buffer: Buffer.from(body) });
  const details = page.getByRole("region", { name: "Point details" });
  await expect(details).toContainText("KSQL → Bay & <Bridge>");
  await expect(details).toContainText("0.00 NM from this leg");
});
