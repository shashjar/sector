import { expect, test, type Page } from "@playwright/test";
import { capture, early, enter } from "./flight-fixture/preparation";

test.skip(process.env.SECTOR_FLIGHT_PREVIEW !== "1", "Requires the flight preview build");
test.describe.configure({ timeout: 150_000 });
test.use({ serviceWorkers: "block", viewport: { width: 1380, height: 860 } });

async function compare(page: Page, name: string) {
  const summary = page.locator("summary").filter({ hasText: "Compare with the broadcast" }).first();
  await summary.press("Enter");
  for (const width of [1380, 320]) {
    await page.setViewportSize({ width, height: 860 });
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width);
    await summary.evaluate(el => el.scrollIntoView({ block: "start" }));
    await expect(page.getByText(/Destination issued/).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await capture(page, name + "-" + width);
  }
}

async function flyLeg(page: Page, baseURL: string, touch: boolean) {
  const p = await enter(page, baseURL, "cruise", touch);
  await p.act("Resume");
  await p.hit("Radios");
  await p.hit("Route");
  const dock = page.getByRole("region", { name: "Radio stack" });
  const clean = () => expect(dock).not.toContainText(/NM|BRG|Bearing|°M/);
  await p.act("Add");
  await p.act("Increase route fix");
  await p.act("Add");
  await p.act("Load");
  await expect(dock).toContainText("Loaded · DAM → QUARRY");
  await expect(dock).toContainText("Active · None");
  await clean();
  await p.act("Activate");
  await expect(dock).toContainText("Active · DAM → QUARRY");
  await expect(dock).toContainText("CDI · NAV · Flagged");
  await clean();
  await p.act("Source");
  await expect(dock).toContainText(/5\.38 NM.*BRG 065°M/);
  await p.until(400);
  await expect(dock).toContainText(/5\.22 NM.*BRG 070°M/);
  await expect(dock).toContainText("45% right");
  // Reading the continuous values is opt-in. Only source and validity
  // transitions, changes to the route and hardware actions are announced.
  const announcements = dock.getByRole("status");
  const previous = await announcements.allTextContents();
  await p.until(800);
  await expect(dock).toContainText(/5\.10 NM.*BRG 075°M/);
  await expect(dock).toContainText("90% right");
  expect(await announcements.allTextContents()).toEqual(previous);
  await expect(dock).toContainText("TX selected 1 · 122.450");
  return { p, dock, noFix: clean };
}

test("the GPS leg moves with the airplane and a draft cannot replace guidance", async ({ page, baseURL }) => {
  const { p, dock, noFix } = await flyLeg(page, baseURL!, false);
  await capture(page, "quarry");
  await page.getByRole("region", { name: "Trainer A cockpit" }).locator("canvas").first().scrollIntoViewIfNeeded();
  await p.advance(0);
  await capture(page, "quarry-seated");
  await p.hit("Pause");
  await p.advance(3000);
  await expect(p.timer).toHaveText("00:40");
  await p.hit("Text view");
  const panel = page.getByRole("region", { name: "Text panel" });
  await expect(panel).toContainText("5.10 NM to QUARRY · Bearing 075° magnetic");
  await panel.getByText(/5\.10 NM to QUARRY/).scrollIntoViewIfNeeded();
  await capture(page, "quarry-text");
  await p.hit("Resume");
  await p.act("Increase route position");
  await p.act("Increase route fix");
  await p.act("Add");
  await expect(dock).toContainText("Draft · BRIDGE → DAM → QUARRY");
  await expect(dock).toContainText("Loaded · DAM → QUARRY");
  await expect(dock).toContainText("Active · DAM → QUARRY");
  await expect(dock).toContainText("BRG 075°M");
  await p.act("Load");
  await expect(dock).toContainText("Active · None");
  await expect(dock).toContainText("Flagged");
  await noFix();
  await expect(panel).not.toContainText(/NM to QUARRY|Bearing/);
  await p.act("Increase route position");
  await p.act("Activate");
  await expect(panel).toContainText("Active leg 2 · DAM → QUARRY");
  await p.until(920);
  await expect(panel).toContainText("5.08 NM to QUARRY · Bearing 077° magnetic");
  await expect(dock).toContainText("100% right");
  await p.act("Source");
  await noFix();
  await expect(dock).toContainText("CDI · NAV · Flagged");
  await p.clean();
});

test("keyboard · plan early, hold a real turn, handle traffic, read back and call", async ({ page, baseURL }) => {
  const p = await enter(page, baseURL!, "cruise");
  await p.setup();
  await p.monitor();
  await p.until(280);
  await expect(p.log).toContainText("Altimeter 29.92");
  await p.button("Bank L").focus();
  await page.keyboard.down("a");
  await p.until(290);
  await expect(p.scan).toContainText(/BANK-1\.\d°/);
  await page.keyboard.up("a");
  await p.act("Level wings");
  // Let the lagged bank indication catch the actual recovery.
  await p.until(360);
  await expect(p.scan).toContainText(/BANK-?0\.0°/);
  await p.until(800);
  await p.monitor();
  await p.hit("Copy");
  await p.hit("Write copy");
  await p.fill(early);
  await page.getByRole("combobox", { name: "Tentative arrival" }).selectOption("27");
  await p.advance(10_000);
  await expect(p.timer).toHaveText("00:40");
  await p.act("Save and resume");
  await p.until(1080);
  await expect(p.log).toContainText("traffic near the dam");
  await capture(page, "planned");
  await p.hit("Radio");
  await p.call("Negative contact, N734KT");
  await p.until(1340);
  await expect(p.log).toContainText("no longer a factor");
  await p.until(2240);
  await expect(p.log).toContainText("contact Alder Bend Tower");
  await p.call("Contact Alder Bend Tower 119.850, Skyhawk 734KT");
  await p.until(2340);
  await p.act("Transfer COM 1");
  await p.until(2400);
  await p.call("Alder Bend Tower, Skyhawk 734KT, inbound");
  await p.until(2480);
  await p.hit("Review");
  await compare(page, "early");
  await expect(page.getByText(/matching contact readback on/)).toBeVisible();
  await expect(page.getByText(/words reached Tower/)).toBeVisible();
  await p.hit("Practice from quiet cruise");
  await expect(p.timer).toHaveText("00:42");
  await p.hit("Copy");
  await expect(page.getByText("Birds near river", { exact: true })).toBeVisible();
  await p.clean();
});

test("an interrupted copy survives the new runway and the later identifier", async ({ page, baseURL }) => {
  const p = await enter(page, baseURL!, "revision");
  await p.setup();
  await p.until(800);
  await p.monitor();
  await p.until(1080);
  await expect(p.log).toContainText("traffic near the dam");
  await expect(p.log).toContainText("Altimeter 29.92");
  await p.monitor();
  await p.hit("Copy");
  await p.hit("Write copy");
  await p.fill({ "Altimeter inHg": "29.91" });
  await p.act("Defer and resume");
  await p.until(1340);
  await p.hit("Radio");
  await p.monitor();
  await p.hit("Copy");
  await p.until(1540);
  await expect(page.getByText(/Revisit the tentative 27/)).toBeVisible();
  await expect(page.getByText(/Bravo/)).toHaveCount(0);
  await capture(page, "before-identifier");
  await p.until(1680);
  await expect(p.log).toContainText("Bravo 1801Z");
  await p.until(2000);
  await p.hit("New page");
  await expect(p.text("Altimeter inHg")).toHaveValue("");
  await p.fill({ ...early, Information: "Bravo", "Time UTC": "1801Z", Runway: "18" });
  await page.getByRole("combobox", { name: "Tentative arrival" }).selectOption("wait");
  await p.act("Save and resume");
  await capture(page, "changed");
  await p.hit("Stop");
  await compare(page, "changed");
  await expect(page.getByText(/different geometry from 18/)).toBeVisible();
  await page.locator("summary").filter({ hasText: "Earlier pages" }).press("Enter");
  await expect(page.getByText("29.91", { exact: true })).toBeVisible();
  await p.clean();
});

test.describe("phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 600 }, reducedMotion: "reduce" });
  test("touch · cross-check the live GPS leg in a narrow cockpit", async ({ page, baseURL }) => {
    const { p, dock, noFix } = await flyLeg(page, baseURL!, true);
    expect(await page.evaluate(() => window.innerWidth)).toBe(320);
    const fix = dock.getByText("BRG 075°M", { exact: true });
    const routing = dock.getByText(/TX selected 1 · 122\.450 · RX 1/);
    await fix.evaluate(node => node.scrollIntoView({ block: "center" }));
    await expect(fix).toBeInViewport({ ratio: .99 });
    await expect(routing).toBeInViewport({ ratio: .99 });
    await capture(page, "quarry-phone");
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    await fix.scrollIntoViewIfNeeded();
    await expect(fix).toBeInViewport();
    expect(await dock.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(320);
    await capture(page, "quarry-enlarged");
    await routing.scrollIntoViewIfNeeded();
    await expect(routing).toBeInViewport({ ratio: .95 });
    await p.act("Source");
    await noFix();
    await p.clean();
  });

  test("dark graphics, one receiver and a short viewport keep the pilot in control", async ({ page, baseURL }) => {
    await page.addInitScript(() => {
      const proto = HTMLCanvasElement.prototype;
      proto.getContext = new Proxy(proto.getContext, {
        apply: (get, self, args) => args[0] === "webgl2" ? null : Reflect.apply(get, self, args),
      });
    });
    const p = await enter(page, baseURL!, "single", true, true);
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    await page.setViewportSize({ width: 320, height: 390 });
    await expect(page.getByRole("region", { name: "Outside description" })).toBeVisible();
    await p.setup();
    await p.monitor();
    await p.until(800);
    await expect(p.log).not.toContainText("Birds");
    await expect(page.getByRole("region", { name: "Simulated COM radios" }).getByLabel("COM 2 routing")).toContainText("RX unavailable");
    await p.hit("Copy");
    await p.hit("Write copy");
    await p.text("Field").fill("Alder Bend");
    await p.hit("Keep draft");
    await p.hit("Resume draft");
    await expect(p.text("Field")).toHaveValue("Alder Bend");
    await p.act("Defer and resume");
    expect(await page.locator("main").evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(320);
    await capture(page, "one-receiver");
    await p.clean();
  });

  test("defer, resume the copy and keep a traffic uncertainty", async ({ page, baseURL }) => {
    const p = await enter(page, baseURL!, "traffic", true);
    expect(await page.evaluate(() => window.innerWidth)).toBe(320);
    await p.setup();
    await p.until(1080);
    await p.hit("Copy");
    await p.hit("Write copy");
    await page.getByRole("textbox", { name: /What takes priority/ }).fill("Traffic first");
    await p.act("Defer and resume");
    await p.until(1340);
    await expect(p.log).toContainText("traffic near the dam");
    await expect(page.getByText("Traffic first", { exact: true })).toBeInViewport();
    await expect(p.button("Continue copy")).toBeInViewport();
    await capture(page, "deferred");
    await p.hit("Radio");
    await p.monitor();
    await p.until(2000);
    await p.hit("Copy");
    await p.hit("Continue copy");
    await expect(page.getByRole("textbox", { name: /What takes priority/ })).toHaveValue("Traffic first");
    await p.fill(early);
    await p.act("Save and resume");
    await expect(p.timer).toHaveText("01:40");
    await capture(page, "resumed");
    await p.hit("Stop");
    await compare(page, "deferred");
    await expect(page.getByText(/no recorded arrival decision/)).toBeVisible();
    await p.clean();
  });
});
