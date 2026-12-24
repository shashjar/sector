import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

test.beforeEach(async ({ page }) => {
  test.setTimeout(90_000);
  await mountFlight(page, "tests/flight-fixture/instruments.tsx");
});
const panel = (page: Page) => page.getByRole("region", { name: "Trainer A instruments" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const capture = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(name + ".png") });

test("cross-check heading in a turn, review the sample, interrupt and restore main power", async ({ page }) => {
  const gauge = (name: string) => panel(page).getByLabel(name, { exact: true });
  const press = (name: string) => button(page, name).press("Enter");
  await expect(gauge("Heading")).toHaveText("357 °M");
  await expect(gauge("Compass")).toHaveText("357 °M");
  await press("Advance 5 s");
  await expect(gauge("Heading")).toHaveText("357 °M");
  await expect(gauge("Compass")).toHaveText("018 °M");
  await expect(gauge("Turn")).toContainText("4.5°/s R");
  await expect(page.getByText(/frozen|last sample|target/i)).toHaveCount(0);
  await capture(page, "turn");
  await press("Review");
  const review = page.getByLabel("Instrument review");
  await expect(review).toContainText("Frozen for 5.00 s · Last sample at tick 0");
  await expect(review).toContainText("19.7");
  await expect(review).toContainText("With normal lag · 18.9 °M");
  await expect(button(page, "Battery switch")).toBeDisabled();
  await capture(page, "review");
  await press("Resume");
  await press("Battery switch");
  await expect(panel(page)).toContainText("Main off · Avionics off");
  await expect(gauge("Heading")).toHaveText("Unavailable");
  await expect(gauge("Engine")).toHaveText("1722 rpm");
  await expect(gauge("Altitude")).toContainText("3000 ft MSL");
  await expect(gauge("Airspeed")).toHaveText("87 kt");
  await press("Battery switch");
  await expect(panel(page)).toContainText("Main starting · Avionics starting");
  await expect(gauge("Heading")).toHaveText("Unavailable");
  await press("Advance 1 s");
  await expect(panel(page)).toContainText("Main ready · Avionics ready");
  await expect(gauge("Heading")).toHaveText("025 °M");
});

test("keyboard tunes COM 2 without changing TX, rejects invalid NAV, activates and switches source", async ({ page }) => {
  const p = panel(page);
  const press = (name: string) => button(page, name).press("Enter");
  await press("COM");
  await press("Increase COM 2 kHz");
  await press("Transfer COM 2");
  await p.getByRole("checkbox", { name: "MON 2" }).press("Space");
  await expect(p.getByLabel("COM 2 active MHz")).toHaveText("124.600");
  await expect(p.getByLabel("COM 1 routing")).toHaveText("TX · RX");
  await expect(p.getByLabel("COM 2 routing")).toHaveText("RX");
  await press("NAV");
  const cdi = p.getByLabel("Course deviation");
  await expect(cdi).toHaveText("Invalid guidance");
  const nav = p.getByLabel("NAV standby MHz");
  await nav.fill("111.525");
  await expect(button(page, "Transfer NAV")).toBeDisabled();
  await nav.press("Escape");
  await expect(nav).toHaveValue("111.500");
  await press("Transfer NAV");
  await expect(cdi).toHaveText("46% right");
  await press("Select GPS");
  await expect(cdi).toHaveText("Invalid guidance");
  await press("Add");
  await button(page, "Increase Fix").press("ArrowRight");
  await press("Add");
  await expect(p.getByLabel("Draft route")).toHaveText("DAM → QUARRY");
  await expect(p.getByLabel("Loaded route")).toHaveText("Empty");
  await press("Load");
  await expect(cdi).toHaveText("Invalid guidance");
  await press("Activate");
  await expect(cdi).toHaveText("46% right");
  await capture(page, "navigation");
  await press("Review");
  await press("Resume");
  await expect(cdi).toHaveText("46% right");
  await expect(p.getByLabel("Active leg")).toHaveText("DAM → QUARRY");
  await press("Avionics switch");
  await expect(cdi).toHaveText("No guidance");
  await expect(p).not.toContainText(/QUARRY|GPS|111.500/);
  const dark = /QUARRY|GPS|111\.500|113\.200|122\.450|124\.600|1200/;
  expect(await p.ariaSnapshot()).not.toMatch(dark);
  await press("COM");
  expect(await p.ariaSnapshot()).not.toMatch(dark);
  await press("Code");
  expect(await p.ariaSnapshot()).not.toMatch(dark);
  await press("NAV");
  const text = page.getByLabel("Text panel");
  if (!await text.isVisible()) await press("Text view");
  await expect(text).toContainText("Dark");
  expect(await text.ariaSnapshot()).not.toMatch(dark);
  await press("Avionics switch");
  await expect(cdi).toHaveText("No guidance");
  await press("Advance 1 s");
  await expect(cdi).toHaveText("49% right");
  await expect(p.getByLabel("Active leg")).toHaveText("DAM → QUARRY");
  await expect(text).toContainText("124.600 active");
  await expect(text).toContainText("DAM → QUARRY");
});

test.describe("phone", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });
  test("tune, inspect cross-track, enter a code and recover from an interrupted edit", async ({ page }) => {
    const tap = (name: string) => button(page, name).tap();
    const p = panel(page);
    await tap("Advance 5 s");
    await tap("Return to panel");
    await expect(p.getByLabel("Heading", { exact: true })).toHaveText("357 °M");
    await expect(p.getByLabel("Compass", { exact: true })).toHaveText("018 °M");
    for (const name of ["Heading", "Compass", "Turn"]) {
      await expect(p.getByLabel(name, { exact: true })).toBeInViewport({ ratio: 1 });
    }
    await expect(page.getByText("Simulation", { exact: true })).toBeInViewport({ ratio: 1 });
    await capture(page, "phone");
    await tap("COM");
    await tap("Increase COM 2 kHz");
    await tap("Transfer COM 2");
    await p.getByText("MON 2", { exact: true }).tap();
    await expect(p.getByLabel("COM 1 active MHz")).toHaveText("122.450");
    await expect(p.getByLabel("COM 2 routing")).toHaveText("RX");
    await tap("NAV");
    await tap("Select GPS");
    await tap("Add");
    await tap("Increase Fix");
    await tap("Add");
    await tap("Load");
    await expect(p.getByLabel("Course deviation")).toHaveText("Invalid guidance");
    await tap("Activate");
    await expect(p.getByLabel("Course deviation")).toHaveText("57% right");
    await p.evaluate(node => node.scrollIntoView({ block: "start" }));
    await capture(page, "phone-nav");
    await tap("Code");
    for (const digit of "46327") await tap(digit);
    await tap("Increase Mode");
    await expect(p.getByLabel("Committed code")).toHaveText("4632");
    await expect(p.getByLabel("Code entry")).toHaveText("7···");
    await tap("Avionics switch");
    await tap("Return to panel");
    await expect(p.getByLabel("Mode", { exact: true })).toHaveText("ON");
    await expect(p.getByLabel("Committed code")).toHaveCount(0);
    await tap("Avionics switch");
    await tap("Advance 1 s");
    await tap("Return to panel");
    await expect(p.getByLabel("Code entry")).toHaveText("····");
    await expect(p.getByLabel("Committed code")).toHaveText("4632");
    for (const size of ["100%", "200%"]) {
      await page.addStyleTag({ content: "html { font-size: " + size + "; }" });
      for (const name of ["Flight", "COM", "NAV", "Code"]) {
        await tap(name);
        await expect(page.getByText("Simulation", { exact: true })).toBeInViewport({ ratio: 1 });
        expect(await p.locator("*:visible").evaluateAll(nodes => nodes.filter(node =>
          node.clientWidth && node.scrollWidth > node.clientWidth + 1).map(node => node.outerHTML.slice(0, 100)))).toEqual([]);
        expect(await p.locator("button:visible").evaluateAll(nodes => nodes.every(node =>
          node.getBoundingClientRect().width >= 44 && node.getBoundingClientRect().height >= 44))).toBe(true);
      }
    }
  });
});
