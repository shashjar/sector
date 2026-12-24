import { expect, test as base, type Page } from "@playwright/test";
import { isolated } from "./flight-fixture/isolation";

const test = base.extend({
  page: async ({ page, baseURL }, run) => {
    const clean = await isolated(page, baseURL!);
    await page.goto("/practice/flight");
    await expect(page.getByRole("radio", { name: "First call" })).toBeChecked();
    await run(page);
    await clean();
  },
});

test.skip(process.env.SECTOR_FLIGHT_PREVIEW !== "1", "Requires the flight preview build");

const paper = (page: Page) => page.getByRole("dialog", { name: "Loading and fuel" });
const brief = (page: Page) => page.getByRole("dialog", { name: "West ramp preflight" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) => paper(page).getByRole("heading", { name, exact: true });
const estimate = (page: Page, name: string) => paper(page).getByRole("textbox", { name, exact: true });
const open = "Loading and fuel · Paper exercise";
const note = "Watch the aiming point on final.";

async function capture(page: Page, name: string) {
  await page.screenshot({ path: test.info().outputPath(name + ".png") });
}

async function fits(page: Page) {
  const sheet = paper(page);
  await expect(sheet.getByText("Simulation · P1")).toBeInViewport({ ratio: 0.99 });
  const problems = await sheet.evaluate(dialog => {
    const elements = [...dialog.querySelectorAll("div, section, table, dl, dd, dt, h1, h2, p, td, th, label, select, summary, button")];
    return elements.filter(el => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1).map(el => el.tagName);
  });
  expect(problems).toEqual([]);
}

async function start(page: Page, touch = false) {
  if (touch) {
    await page.getByText("Ramp to hold", { exact: true }).tap();
    await button(page, "Include preflight").tap();
  } else {
    await page.getByRole("radio", { name: "Ramp to hold" }).press("Space");
    await button(page, "Include preflight").press("Enter");
  }
  await expect(brief(page).getByRole("textbox")).toHaveCount(4);
  await brief(page).getByRole("textbox").first().fill(note);
}

test("defer, resume and compare a changed load without posting figures to the flight", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 832 });
  const press = (name: string) => button(page, name).press("Enter");
  await start(page);
  await brief(page).getByRole("textbox").last().focus();
  await page.keyboard.press("Tab");
  await expect(button(page, open)).toBeFocused();
  await page.keyboard.press("Enter");
  const sheet = paper(page);
  await expect(heading(page, "Load at West ramp")).toBeFocused();
  await expect(sheet).not.toContainText(/1131|1179|1\.185|61 L at shutdown/);
  await fits(page);
  await capture(page, "west-ramp");
  await page.keyboard.press("Tab");
  const usable = estimate(page, "Usable at ramp · L");
  await expect(usable).toBeFocused();
  await page.keyboard.insertText("76");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(button(page, open)).toBeFocused();
  await expect(brief(page).getByRole("textbox").first()).toHaveValue(note);
  await press("Full review");
  await expect(brief(page).getByText(/No usable fuel check/)).toBeVisible();
  await press(open);
  await expect(usable).toHaveValue("76");
  await usable.press("Enter");
  for (const [name, value] of [
    ["Ramp mass · kg", "975"], ["Ramp moment · kg·m", "1131"],
    ["Center of gravity · m aft", "1.16"], ["Usable at shutdown · L", "52"],
    ["Set aside as reserve · L", "9"],
  ]) {
    await expect(estimate(page, name)).toBeFocused();
    await page.keyboard.insertText(value);
    await page.keyboard.press("Enter");
  }
  await expect(button(page, "Compare estimates")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(heading(page, "Compare your estimates")).toBeFocused();
  const figures = sheet.getByRole("region", { name: "Your estimates and the calculation" });
  const parking = figures.locator("div").filter({ has: page.getByText("Usable at shutdown", { exact: false }) });
  await expect(parking).toContainText("52");
  await expect(parking).toContainText("61.0");
  await expect(sheet).toContainText("52 L matches the amount outside the reserve");
  await expect(sheet).toContainText("1131 kg·m ÷ 975 kg = 1.160 m");
  await expect(sheet).toContainText("61 L at shutdown");
  await expect(sheet).toContainText("includes the 9 L set aside");
  await expect(sheet).not.toContainText("1179");
  await capture(page, "first-comparison");
  await press("Add a 20 kg kit");
  await expect(heading(page, "Another 20 kg aft")).toBeFocused();
  await expect(sheet).not.toContainText("outside the reserve");
  await expect(sheet).not.toContainText(/1131|1179|1\.185/);
  await expect(sheet.getByRole("textbox")).toHaveCount(6);
  for (const field of await sheet.getByRole("textbox").all()) await expect(field).toHaveValue("");
  await expect(sheet).toContainText("8 to 28 kg");
  await press("Compare estimates");
  await expect(sheet.getByRole("alert")).toContainText("Try at least one estimate");
  await expect(usable).toBeFocused();
  const cg = estimate(page, "Center of gravity · m aft");
  await cg.fill("1,185");
  await press("Compare estimates");
  await expect(cg).toBeFocused();
  await expect(cg).toHaveAttribute("aria-invalid", "true");
  await expect(sheet.getByRole("alert")).toContainText("decimal point");
  await expect(sheet).not.toContainText("1179");
  await cg.fill("1.185");
  await press("Compare estimates");
  await expect(figures).toContainText("Unknown");
  await expect(sheet).toContainText("1179 kg·m ÷ 995 kg ≈ 1.185 m");
  await expect(sheet).toContainText("1179.075");
  await expect(sheet).toContainText("ahead of that mark");
  await capture(page, "rounding");
  await press("Try again");
  await expect(cg).toHaveValue("");
  await expect(figures).toHaveCount(0);
  await press("Back to brief");
  await expect(button(page, open)).toBeFocused();
  await expect(brief(page).getByRole("textbox").first()).toHaveValue(note);
  await expect(brief(page).getByText(/Usable fuel, loading and performance unknown/)).toBeVisible();
  await press("Decide now");
  await expect(brief(page).getByText(/Fuel, loading and performance remain unverified/)).toBeVisible();
});

test("preserve the plan and distinguish missing, conflicting and depleted records", async ({ page }) => {
  const press = (name: string) => button(page, name).press("Enter");
  await start(page);
  await press(open);
  const sheet = paper(page);
  await estimate(page, "Usable at ramp · L").fill("0");
  await press("Compare estimates");
  await press("Add a 20 kg kit");
  await estimate(page, "Ramp mass · kg").fill("990");
  await press("Compare estimates");
  await press("Check fuel and runway");
  await expect(heading(page, "Check the records")).toBeFocused();
  await capture(page, "records");
  const meter = sheet.getByLabel("Counter record");
  const status = sheet.getByRole("status", { name: "Fuel comparison" });
  await expect(status).toContainText("1 L more than planned");
  await expect(status).toContainText("60 L usable");
  await meter.selectOption("zero");
  await expect(status).toContainText("Observed burn · 0 L");
  await expect(status).toContainText("conflicts");
  await meter.selectOption("atReserve");
  await expect(status).toContainText("equals the 9 L paper reserve");
  await expect(status).not.toContainText(/short of|above/);
  await meter.selectOption("belowReserve");
  await expect(status).toContainText("1 L short of the paper reserve");
  await meter.selectOption("dry");
  await expect(status).toContainText("Calculated remainder · 0 L");
  await expect(status).toContainText("depleted");
  for (const [id, message] of [["blank", "No observation"], ["missing", "Confirm the counter unit"], ["excess", "conflicts"]]) {
    await meter.selectOption(id);
    await expect(status).toContainText(message);
    await expect(status).not.toContainText(/Calculated remainder|Observed burn/);
  }
  const condition = sheet.getByLabel("Field note");
  const result = sheet.getByRole("status", { name: "Field comparison" });
  await condition.selectOption("both");
  await expect(result).toContainText("rises 1500 ft");
  await expect(result).toContainText("600 m shorter");
  for (const id of ["wet", "units", "high"]) {
    await condition.selectOption(id);
    await expect(result).toContainText("Comparison withheld");
    await expect(result).not.toContainText(/rises|shorter/);
  }
  await expect(sheet).toContainText("No approved loading envelope or performance curves");
  await press("Back to comparison");
  await expect(sheet).toContainText("990");
  await press("Restart with 8 kg");
  await expect(heading(page, "Load at West ramp")).toBeFocused();
  await expect(estimate(page, "Ramp mass · kg")).toHaveValue("");
  await page.reload();
  await expect(paper(page)).toHaveCount(0);
  await expect(page.getByRole("radio", { name: "First call" })).toBeChecked();
});

test.describe("paper on a phone", () => {
  test.use({ hasTouch: true, isMobile: true, reducedMotion: "reduce", viewport: { width: 320, height: 640 } });

  for (const text of [100, 200]) {
    test(`size ${text}% keeps the form, record and return path reachable after rotation`, async ({ page }) => {
      expect(await page.evaluate(() => innerWidth)).toBe(320);
      await page.evaluate(async scale => {
        document.documentElement.style.fontSize = scale + "%";
        await document.fonts.ready;
      }, text);
      const tap = (name: string) => button(page, name).tap();
      await start(page, true);
      await tap(open);
      const sheet = paper(page);
      await expect(heading(page, "Load at West ramp")).toBeFocused();
      await fits(page);
      await capture(page, "manifest");
      const mass = estimate(page, "Ramp mass · kg");
      await mass.fill("975 kg");
      await tap("Compare estimates");
      await expect(mass).toBeFocused();
      await page.setViewportSize({ width: 320, height: 380 });
      await expect(sheet.getByRole("alert")).toBeInViewport({ ratio: 0.99 });
      await expect(mass).toBeInViewport({ ratio: 0.99 });
      await mass.clear();
      await page.setViewportSize({ width: 320, height: 640 });
      await mass.tap();
      await page.setViewportSize({ width: 320, height: 380 });
      await page.keyboard.insertText("975");
      await expect(mass).toBeInViewport({ ratio: 0.99 });
      await fits(page);
      await capture(page, "keyboard");
      await page.setViewportSize({ width: 320, height: 640 });
      await tap("Compare estimates");
      await expect(heading(page, "Compare your estimates")).toBeFocused();
      await fits(page);
      await tap("Add a 20 kg kit");
      await expect(mass).toHaveValue("");
      await mass.tap();
      await page.keyboard.insertText("995");
      await tap("Compare estimates");
      await sheet.getByRole("region", { name: "Center of gravity ruler" }).scrollIntoViewIfNeeded();
      await fits(page);
      await capture(page, "mark");
      await tap("Check fuel and runway");
      await expect(heading(page, "Check the records")).toBeFocused();
      await fits(page);
      await sheet.getByLabel("Counter record").selectOption("blank");
      await sheet.getByLabel("Field note").selectOption("wet");
      await expect(sheet.getByRole("status", { name: "Field comparison" })).toContainText("withheld");
      for (const [width, height] of [[667, 320], [768, 1024], [320, 640]]) {
        await page.setViewportSize({ width, height });
        await fits(page);
        await expect(button(page, "Back to brief")).toBeInViewport({ ratio: 0.99 });
      }
      await tap("Back to brief");
      await expect(button(page, open)).toBeFocused();
      await expect(brief(page).getByRole("textbox").first()).toHaveValue(note);
      await tap(open);
      await expect(sheet.getByLabel("Field note")).toHaveValue("wet");
      await expect(sheet.getByLabel("Counter record")).toHaveValue("blank");
      await page.keyboard.press("Escape");
      await expect(brief(page)).toBeVisible();
      await tap("Inspect left wheel");
      await expect(brief(page).getByRole("heading", { name: "Inspect the left wheel" })).toBeFocused();
      await expect(sheet).toHaveCount(0);
    });
  }
});
