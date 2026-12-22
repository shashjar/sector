import { expect, test, type Page } from "@playwright/test";
import { notesLimit, planKey } from "../lib/practice/plan";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const stored = (page: Page) => page.evaluate((key) => localStorage.getItem(key), planKey);

async function planner(page: Page) {
  const requests: string[] = [];
  await page.route(/\/api\/|liveatc\.net/, (route) => {
    requests.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 503 });
  });
  await page.goto("/practice/plan");
  await expect(page.getByRole("link", { name: /All practice/ })).toHaveAttribute("href", "/practice");
  return requests;
}

test("turn short notes into an editable plan and save separate local versions on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const requests = await planner(page);
  await expect(button(page, "Build draft")).toBeDisabled();
  await button(page, "Use example").click();
  await button(page, "Build draft").click();
  await expect(field(page, "Maneuvers and tasks")).toHaveValue(/short-field takeoffs\ngo-arounds\nreview crosswinds/);
  await expect(field(page, "Completion standards")).toHaveValue("");
  await expect(page.getByText(/Ask your instructor what to demonstrate/).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /ACS IV.E/ })).toHaveAttribute("href", /private_airplane_acs_6\.pdf#page=31$/);
  await button(page, "Note line 1").click();
  await expect(page.getByRole("region", { name: "Original notes" }).getByRole("listitem")).toBeFocused();
  await field(page, "Lesson title").fill("Pattern lesson");
  await field(page, "Completion standards").fill("Review my go-around call with my instructor.");
  expect(await stored(page)).toBeNull();
  await button(page, "Save version").click();
  await expect(page.getByRole("status")).toContainText("Saved in this browser");
  await field(page, "Lesson title").fill("Revised pattern lesson");
  await button(page, "Save version").click();
  await expect(button(page, "Saved plans (2)")).toBeVisible();
  await page.reload();
  await button(page, "Saved plans (2)").click();
  await page.getByRole("dialog").getByRole("button", { name: /Revised pattern lesson/ }).click();
  await expect(field(page, "Completion standards")).toHaveValue(/go-around call/);
  await field(page, "Objectives").fill("Review");
  await page.getByRole("link", { name: /All practice/ }).click();
  await button(page, "Cancel").click();
  await expect(field(page, "Objectives")).toHaveValue("Review");
  await button(page, "Saved plans (2)").click();
  await page.getByRole("dialog").getByRole("button", { name: /Pattern lesson/ }).click();
  await button(page, "Replace draft").click();
  await expect(field(page, "Lesson title")).toHaveValue("Pattern lesson");
  await button(page, "Saved plans (2)").click();
  await button(page, "Remove version").first().click();
  await button(page, "Cancel").click();
  await button(page, "Remove version").first().click();
  await button(page, "Confirm removal").click();
  await button(page, "Remove version").click();
  await button(page, "Confirm removal").click();
  await button(page, "Close").click();
  expect(await stored(page)).toBeNull();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(requests).toEqual([]);
});

test("keep excluded tasks out, link to held lines, rebuild deliberately and print the full edited draft", async ({ page }) => {
  await planner(page);
  const input = field(page, "Instructor notes or syllabus");
  await input.fill("z".repeat(notesLimit + 1));
  await expect(button(page, "Build draft")).toBeDisabled();
  await input.fill("No steep turns today.\nSoft-field takeoffs\nStandards: TBD");
  await button(page, "Build draft").click();
  await expect(field(page, "Maneuvers and tasks")).toHaveValue("Soft-field takeoffs");
  await expect(page.getByText(/These criteria look unsettled/).filter({ visible: true })).toBeVisible();
  await button(page, "Check line 1").click();
  await expect(page.getByText("No steep turns today.")).toBeInViewport();
  await button(page, "Edit notes").click();
  await expect(button(page, "Rebuild draft")).toBeDisabled();
  await input.fill("Goal: Improve scanning\nManeuvers: Slow flight\nNo radio calls");
  await button(page, "Rebuild draft").click();
  await expect(field(page, "Objectives")).toHaveValue("Improve scanning");
  await expect(field(page, "Completion standards")).toHaveValue("");
  const long = "Review reference material. ".repeat(120) + "Final sentence.";
  await field(page, "Reading").fill(long);
  await page.evaluate(() => {
    window.print = () => { document.body.dataset.requestedPrint = "true"; };
  });
  await button(page, "Print plan").click();
  await expect(page.locator("body")).toHaveAttribute("data-requested-print", "true");
  await page.emulateMedia({ media: "print" });
  const paper = page.getByRole("article");
  await expect(paper).toBeVisible();
  await expect(paper).toContainText("Final sentence.");
  await expect(paper).toContainText("Study suggestion");
  await expect(paper).not.toContainText("No radio calls");
  await expect(page.getByRole("textbox")).toHaveCount(0);
  expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe("visible");
  expect(await stored(page)).toBeNull();
});

test("an unreadable saved collection leaves new drafts and stored data intact", async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, "broken"), planKey);
  await planner(page);
  await button(page, "Use example").click();
  await button(page, "Build draft").click();
  await field(page, "Objectives").fill("My draft");
  await button(page, "Save version").click();
  await expect(page.getByRole("status")).toContainText("Cannot read");
  await expect(field(page, "Objectives")).toHaveValue("My draft");
  expect(await stored(page)).toBe("broken");
});
