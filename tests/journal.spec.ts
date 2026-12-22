import { expect, test, type Page } from "@playwright/test";
import { journalFieldLimit, journalKey } from "../lib/practice/journal";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog", { name: "Practice journal" });
const briefing = (page: Page) => page.getByRole("region", { name: "From your practice journal" });
const read = (page: Page) => page.evaluate((key) => localStorage.getItem(key), journalKey);

async function setup(page: Page) {
  const requests: string[] = [];
  await page.route(/\/api\/|liveatc\.net/, (route) => {
    requests.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 503 });
  });
  await page.goto("/practice/ksql");
  await expect(page.getByRole("heading", { name: "Fly the pattern" })).toBeVisible();
  return requests;
}

test("keep a draft through practice and bring only unfinished items into the next lesson", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const requests = await setup(page);
  await button(page, "Journal").click();
  const modal = dialog(page);
  await expect(button(page, "Save entry")).toBeDisabled();
  const well = modal.getByLabel("What went well?");
  const long = "x".repeat(journalFieldLimit);
  await well.fill(long);
  await modal.getByLabel("What surprised me?").fill("My readback got shorter");
  await modal.getByLabel("What to repeat").fill("Practice calls\n\n " + long);
  await button(page, "Close").click();
  expect(await read(page)).toBeNull();
  await button(page, "Start practice").click();
  await button(page, "Debrief").click();
  await button(page, "Write journal entry").click();
  await expect(well).toHaveValue(long);
  await button(page, "Save entry").click();
  await expect(modal.getByText("Entry saved.")).toBeVisible();
  await expect(modal.getByText("My readback got shorter")).toBeVisible();
  await expect(modal.getByRole("checkbox")).toHaveCount(2);
  expect(await modal.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await read(page)).not.toContain("N734SP");
  await page.keyboard.press("Escape");
  await button(page, "Set up another practice").click();
  const brief = briefing(page);
  await expect(brief.getByRole("checkbox")).toHaveCount(2);
  await brief.getByRole("checkbox", { name: "Practice calls" }).click();
  await expect(brief.getByRole("checkbox")).toHaveCount(1);
  await page.reload();
  await expect(brief.getByRole("checkbox")).toHaveCount(1);
  expect(await brief.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await button(page, "Start practice").click();
  await expect(page.getByRole("heading", { name: "Make a plan" })).toBeVisible();
  await expect(brief.getByRole("checkbox")).toHaveCount(1);
  await button(page, "Journal").click();
  await expect(well).toHaveValue("");
  await button(page, "Saved (1)").click();
  const item = modal.getByRole("checkbox", { name: "Practice calls" });
  await expect(item).toBeChecked();
  await item.uncheck();
  await button(page, "Close").click();
  await expect(brief.getByRole("checkbox")).toHaveCount(2);
  await brief.getByRole("checkbox", { name: "Practice calls" }).click();
  await brief.getByRole("checkbox").click();
  await expect(brief).toHaveCount(0);
  await page.reload();
  await button(page, "Journal").click();
  await button(page, "Saved (1)").click();
  await expect(modal.getByRole("checkbox", { checked: true })).toHaveCount(2);
  await button(page, "Remove entry").click();
  await button(page, "Cancel").click();
  await button(page, "Remove entry").click();
  await button(page, "Confirm removal").click();
  await expect(modal.getByText("Entry removed.")).toBeVisible();
  expect(await read(page)).toBeNull();
  await button(page, "Close").click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(requests).toEqual([]);
});

test("merge saved changes from another open lesson and remove only the chosen entry", async ({ page, context }) => {
  await setup(page);
  const other = await context.newPage();
  await setup(other);
  await button(page, "Journal").click();
  await dialog(page).getByLabel("What to repeat").fill("Sketch");
  await button(other, "Journal").click();
  await dialog(other).getByLabel("What to repeat").fill("Readback");
  await button(other, "Save entry").click();
  await expect(button(page, "Saved (1)")).toBeVisible();
  await button(page, "Save entry").click();
  await expect(dialog(page).getByRole("article")).toHaveCount(2);
  await dialog(page).getByRole("article").filter({ hasText: "Readback" }).getByRole("button", { name: "Remove entry" }).click();
  await button(page, "Confirm removal").click();
  await expect(dialog(other).getByRole("article")).toHaveCount(1);
  await button(other, "Close").click();
  await expect(briefing(other).getByRole("checkbox", { name: "Sketch" })).toBeVisible();
  await other.close();
});

test("an unreadable journal cannot be overwritten and draft text can be copied", async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, "broken"), journalKey);
  await setup(page);
  await button(page, "Journal").click();
  const modal = dialog(page);
  await modal.getByLabel("What went well?").fill("Readbacks");
  await button(page, "Save entry").click();
  await expect(modal.getByRole("alert")).toContainText("Cannot read");
  await expect(modal.getByLabel("What went well?")).toHaveValue("Readbacks");
  expect(await read(page)).toBe("broken");
});

test("failed writes preserve completed notes and roll back checkboxes", async ({ page }) => {
  await setup(page);
  await button(page, "Journal").click();
  await dialog(page).getByLabel("What to repeat").fill("Practice calls");
  await button(page, "Save entry").click();
  await button(page, "Close").click();
  const prior = await read(page);
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException("full", "QuotaExceededError");
      original.call(this, name, value);
    };
  }, journalKey);
  await briefing(page).getByRole("checkbox").click();
  await expect(briefing(page).getByRole("alert")).toContainText("Change not saved");
  await expect(briefing(page).getByRole("checkbox")).not.toBeChecked();
  await button(page, "Journal").click();
  await dialog(page).getByLabel("What went well?").fill("Sketches");
  await button(page, "Save entry").click();
  await expect(dialog(page).getByRole("alert")).toContainText("Change not saved");
  await expect(dialog(page).getByLabel("What went well?")).toHaveValue("Sketches");
  expect(await read(page)).toBe(prior);
});
