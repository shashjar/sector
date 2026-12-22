import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const button = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(name) });
const field = (page: Page, name: string) => page.getByRole("textbox", { name: new RegExp(name) });

async function start(page: Page) {
  const unexpected: string[] = [];
  await page.route("**/*", route => {
    const request = route.request();
    if (request.method() !== "GET" || /\/api\/|private-test|aviationweather|wxbrief|faa\.gov/.test(request.url())) {
      unexpected.push(request.method() + " " + new URL(request.url()).pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/practice/briefing");
  return unexpected;
}

async function fillPoint(page: Page, index: number) {
  await field(page, "What conditions").fill("Expected change " + index);
  await field(page, "What would make").fill("private-test " + index);
}

test("fictional briefing follows every point through the return, with editable responses and a private download", async ({ page }) => {
  const unexpected = await start(page);
  await button(page, "Try example").click();
  await expect(page.getByText(/Mountain obscuration outlook/)).toBeVisible();
  await button(page, "Brief departure").click();
  await page.getByText("Review five weather sources").click();
  await expect(page.getByText(/14:25Z/)).toBeVisible();
  for (let i = 0; i < 4; i++) {
    await expect(field(page, "What conditions")).toHaveValue("");
    await fillPoint(page, i);
    await button(page, i === 3 ? "Check notices" : "Next point").click();
  }
  await expect(page.getByText(/only runway is closed/)).toBeVisible();
  await expect(page.getByText(/restriction covers/)).toBeVisible();
  await field(page, "Which facilities").fill("Runway unavailable");
  await field(page, "Where do the boundaries").fill("Pass closed to this flight");
  await field(page, "What would you change").fill("Postpone for now");
  await button(page, "Review reasoning").click();
  await expect(page.getByText(/overlaps the temporary group/)).toBeVisible();
  await button(page, "Revisit return flight").click();
  await expect(field(page, "What conditions")).toHaveValue("Expected change 3");
  await fillPoint(page, 4);
  await button(page, "Check notices").click();
  await expect(field(page, "What would you change")).toHaveValue("Postpone for now");
  await button(page, "Review reasoning").click();
  const download = page.waitForEvent("download");
  await button(page, "Download study notes").click();
  const text = await readFile(await (await download).path(), "utf8");
  expect(text).toContain("FICTIONAL EXAMPLE");
  expect(text).toContain("Postpone for now");
  expect(text).toContain("private-test 4");
  expect(text).not.toContain("private-test 3");
  expect(unexpected).toEqual([]);
});

test("learner route uses only its own reports, supports unknowns and guards against losing work", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 620 });
  const unexpected = await start(page);
  await field(page, "Flight date").fill("private-test");
  await field(page, "Departure, checkpoints").fill("A\nB");
  await field(page, "Return route").fill("B to A");
  await button(page, "Gather reports").click();
  await expect(page.locator("main").getByRole("alert")).toBeVisible();
  await field(page, "Departure, checkpoints").fill("A\nClock tower\nB");
  await button(page, "Gather reports").click();
  await expect(page.getByRole("link", { name: "Open NOAA" })).toHaveCount(5);
  for (const box of await page.getByRole("textbox").all()) await box.fill("Unknown · verify private-test" + "a".repeat(150));
  await button(page, "Brief departure").click();
  await fillPoint(page, 0);
  await button(page, "Next point").click();
  await expect(page.getByRole("heading", { name: "Clock tower" })).toBeVisible();
  await page.getByText("Review five weather sources").click();
  await expect(page.locator("main")).not.toContainText("Harbor");
  expect(await page.locator("main").evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  page.once("dialog", d => d.dismiss());
  await button(page, "Start over").click();
  await button(page, "Back").click();
  await expect(field(page, "What conditions")).toHaveValue("Expected change 0");
  for (let i = 0; i < 4; i++) {
    await fillPoint(page, i);
    await button(page, i === 3 ? "Check notices" : "Next point").click();
  }
  await expect(page.getByRole("link", { name: /Search FAA NOTAMs/ })).toHaveAttribute("href", /^https:\/\/notams\.aim\.faa\.gov/);
  await expect(page.getByRole("link", { name: /Find FAA temporary/ })).toHaveAttribute("href", "https://tfr.faa.gov/");
  await expect(page.locator("main")).not.toContainText("restriction covers");
  await expect(page.getByRole("link", { name: /Search FAA NOTAMs/ })).toHaveAttribute("rel", "noreferrer");
  page.once("dialog", d => d.accept());
  await button(page, "Start over").click();
  await expect(field(page, "Flight date")).toHaveValue("");
  expect(unexpected).toEqual([]);
});

test("a saved briefing highlights entered changes only and never treats a missing item as unchanged", async ({ page }) => {
  const unexpected = await start(page);
  await button(page, "Try example").click();
  await button(page, "Brief departure").click();
  for (let i = 0; i < 4; i++) {
    await fillPoint(page, i);
    await button(page, i === 3 ? "Check notices" : "Next point").click();
  }
  await field(page, "Which facilities").fill("RWY 09 CLSD");
  await field(page, "Where do").fill("Restriction ends 21Z");
  await field(page, "What would you change").fill("Postpone");
  await button(page, "Review reasoning").click();
  const download = page.waitForEvent("download");
  await button(page, "Save briefing for comparison").click();
  const path = await (await download).path();
  await page.reload();
  const upload = page.locator('input[type="file"]');
  await upload.setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(page.locator("main").getByRole("alert")).toContainText("valid Sector");
  await upload.setInputFiles(path);
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(page.getByText(/Saved .*your time/)).toBeVisible();
  await expect(page.getByText("Fictional reports")).toBeVisible();
  await expect(page.getByText(/0 changed · 7 not compared/)).toBeVisible();
  await field(page, "New Runway closures").fill("RWY 27 CLSD");
  await field(page, "New Temporary flight restrictions").fill("Restriction ends 21Z");
  await field(page, "New METARs").fill("private-test winds increased");
  await expect(page.locator("mark").filter({ hasText: /^27$/ })).toBeVisible();
  await expect(page.getByText("2 changed · 4 not compared · 1 same text")).toBeVisible();
  await field(page, "New Runway closures").clear();
  await expect(page.getByText("1 changed · 5 not compared · 1 same text")).toBeVisible();
  expect(await page.locator("main").evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  expect(unexpected).toEqual([]);
});
