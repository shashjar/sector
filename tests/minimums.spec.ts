import { expect, test, type Page } from "@playwright/test";

const input = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const choose = (page: Page) => page.getByRole("combobox", { name: "Simulated scenario" });
const notes = (page: Page) => page.getByRole("region", { name: "Points to review" });

async function start(page: Page) {
  const requests: string[] = [];
  await page.route(/\/api\/|liveatc\.net/, (route) => {
    requests.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 503 });
  });
  await page.goto("/practice/minimums");
  await expect(page.getByRole("heading", { name: "Compare your minimums" })).toBeVisible();
  await expect(page.getByRole("link", { name: /All practice/ })).toHaveAttribute("href", "/practice");
  await expect(page.getByRole("link", { name: /Personal Minimums Checklist/ })).toHaveAttribute("href", /^https:\/\/www\.faa\.gov\//);
  return requests;
}

test("personal and instructor values stay independent across reports and restorations", async ({ page }) => {
  const requests = await start(page);
  const mine = input(page, "My limit ceiling (ft AGL)");
  const theirs = input(page, "Instructor ceiling (ft AGL)");
  const observed = input(page, "Scenario ceiling (ft AGL)");
  await expect(observed).toHaveValue("4200");
  for (const field of await page.getByRole("textbox", { name: /^(My limit|Instructor) / }).all()) {
    await expect(field).toHaveValue("");
    await expect(field).toHaveAccessibleDescription("Limit unknown");
  }
  await mine.fill("3000");
  await theirs.fill("4200");
  await expect(mine).toHaveAccessibleDescription("1200 ft above");
  await expect(theirs).toHaveAccessibleDescription("At limit");
  await expect(notes(page)).toContainText("Exactly at a limit · ceiling (instructor)");
  await choose(page).selectOption("lower");
  await expect(observed).toHaveValue("2100");
  await expect(mine).toHaveAccessibleDescription(/Outside\s*900 ft below/);
  await expect(theirs).toHaveAccessibleDescription(/Outside\s*2100 ft below/);
  await observed.fill("3700");
  await expect(notes(page)).toContainText("Outside a limit · ceiling (instructor)");
  await choose(page).selectOption("missing");
  await expect(observed).toHaveValue("");
  await expect(mine).toHaveAccessibleDescription("Report unknown");
  await choose(page).selectOption("lower");
  await expect(observed).toHaveValue("3700");
  await button(page, "Restore example values").click();
  await expect(observed).toHaveValue("2100");
  await expect(mine).toHaveValue("3000");
  await expect(theirs).toHaveValue("4200");
  expect(requests).toEqual([]);
});

test("a phone handles fractional visibility, missing values and incompatible winds without guessing", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const requests = await start(page);
  await choose(page).selectOption("custom");
  const wind = input(page, "Scenario peak wind (kt)");
  const component = input(page, "Scenario peak crosswind (kt)");
  const visibility = input(page, "Scenario visibility (SM)");
  const limit = input(page, "My limit visibility (SM)");
  const instructor = input(page, "Instructor peak crosswind (kt)");
  await limit.fill("2.5");
  await expect(limit).toHaveAccessibleDescription("Report unknown");
  await visibility.fill("P6SM");
  await expect(visibility).toHaveAttribute("aria-invalid", "true");
  await expect(visibility).toHaveAccessibleDescription(/Leave uncertain/);
  await expect(limit).toHaveAccessibleDescription("Invalid report");
  await visibility.fill("1 1/2");
  await expect(visibility).toHaveAccessibleDescription("1.5 SM");
  await expect(limit).toHaveAccessibleDescription(/Outside\s*1 SM below/);
  await wind.fill("10");
  await component.fill("11");
  await instructor.fill("8");
  await expect(page.getByRole("alert").filter({ hasText: /Verify both/ })).toBeVisible();
  await expect(wind).toHaveAttribute("aria-invalid", "true");
  await expect(component).toHaveAttribute("aria-invalid", "true");
  await expect(instructor).toHaveAccessibleDescription(/Check winds/);
  await component.fill("0");
  await expect(wind).toHaveAttribute("aria-invalid", "false");
  await expect(instructor).toHaveAccessibleDescription("8 kt below");
  await expect(page.getByText(/Verify both/)).toHaveCount(0);
  await expect(notes(page)).toContainText(/visibility \(mine\)/);
  const fitsScreen = async () => {
    const size = await page.evaluate(() => ({
      paneWidth: document.querySelector("main > div")!.scrollWidth,
      pageHeight: document.documentElement.scrollHeight,
    }));
    expect(size.paneWidth).toBeLessThanOrEqual(320);
    expect(size.pageHeight).toBeLessThanOrEqual(640);
  };
  await fitsScreen();
  await button(page, "Discuss scenario").click();
  await expect(page.getByRole("heading", { name: "Discuss the lesson" })).toBeInViewport();
  await page.getByText("Review scenario and limits").click();
  const recap = page.getByRole("region", { name: "Compare limits" });
  await expect(recap.getByRole("textbox")).toHaveCount(0);
  await expect(recap).toContainText("1.5 SM");
  await expect(recap).toContainText("8 kt below");
  await expect(recap).toContainText("Unknown");
  await input(page, "Stay on the ground").fill("x".repeat(1000));
  await fitsScreen();
  await button(page, "Edit values").click();
  await expect(choose(page)).toHaveValue("custom");
  await expect(component).toHaveValue("0");
  expect(requests).toEqual([]);
});

test("discussion notes are temporary, separate for each scenario and flagged after a change", async ({ page }) => {
  const requests = await start(page);
  await input(page, "My limit peak wind (kt)").fill("15");
  await choose(page).selectOption("wind");
  await button(page, "Discuss").press("Enter");
  await expect(page.getByText(/IMSAFE/)).toBeVisible();
  const warnings = page.getByText(/Values changed since you wrote/);
  const delay = input(page, "Delay");
  await delay.fill("Check for the next report");
  await input(page, "Change the lesson").fill("Ask about ground review");
  await input(page, "Stay on the ground").fill("Need updated information");
  await expect(page.getByText(/Which limits came from/)).toHaveCount(0);
  await button(page, "Show discussion guide").click();
  await expect(page.getByText(/Which limits came from/)).toBeVisible();
  await button(page, "Back to comparisons").click();
  await choose(page).selectOption("initial");
  await button(page, "Discuss scenario").click();
  await expect(delay).toHaveValue("");
  await expect(page.getByText(/Which limits came from/)).toHaveCount(0);
  await button(page, "Edit values").click();
  await input(page, "My limit peak wind (kt)").fill("14");
  await choose(page).selectOption("wind");
  await button(page, "Discuss").click();
  await expect(warnings).toHaveCount(3);
  await expect(delay).toHaveValue("Check for the next report");
  await expect(delay).toHaveAccessibleDescription(/Revisit your answer/);
  await delay.fill("Reassess at the next report");
  await expect(warnings).toHaveCount(2);
  expect(await page.evaluate(() => [localStorage, sessionStorage].flatMap((storage) =>
    Object.keys(storage).filter((key) => key.startsWith("sector.practice.")),
  ))).toEqual([]);
  await page.reload();
  await expect(input(page, "My limit peak wind (kt)")).toHaveValue("");
  await choose(page).selectOption("wind");
  await button(page, "Discuss").click();
  await expect(delay).toHaveValue("");
  expect(requests).toEqual([]);
});
