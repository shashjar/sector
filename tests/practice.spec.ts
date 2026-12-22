import { expect, test, type Page } from "@playwright/test";
import { buildLesson } from "../lib/practice/lesson";

const setup = { airplane: "C172", callsign: "N734SP", ramp: "Transient parking", goals: "Spacing" };
const lesson = buildLesson(setup);

async function isolatedPractice(page: Page) {
  const requests: string[] = [];
  await page.route(/\/api\/|liveatc\.net/, (route) => {
    requests.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 503 });
  });
  await page.goto("/practice/ksql");
  await expect(page.getByRole("heading", { name: "Fly the pattern" })).toBeVisible();
  return requests;
}

test("the entire scripted lesson works without receivers, weather, traffic, or AI", async ({ page }) => {
  test.setTimeout(75_000);
  const requests = await isolatedPractice(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByLabel("Instructor’s goals").fill(setup.goals);
  await button("Start practice").click();
  await expect(page.getByText(/Your goal is/)).toContainText(setup.goals);
  for (const [index, step] of lesson.entries()) {
    await expect(page.getByRole("heading", { name: step.title, exact: true })).toBeVisible();
    await expect(page.getByText("Simulation", { exact: true })).toBeInViewport();
    await expect(page.getByText(step.review)).toHaveCount(0);
    await expect(page.getByText(step.hint)).toHaveCount(0);
    if (step.id === "runway-conflict") {
      await expect(page.getByRole("img", { name: /aircraft stopped/ })).toBeVisible();
      await button("Mark for review").click();
      await button("Show hint").click();
      await expect(page.getByText(step.hint)).toBeVisible();
    }
    if (step.mode === "point") {
      await expect(button("Review answer")).toBeDisabled();
      await button("Toe brakes").click();
    } else if (step.mode === "draw") {
      await expect(button("Review answer")).toBeDisabled();
      await button("Draw northeast").click();
      await button("Clear").click();
      await expect(button("Review answer")).toBeDisabled();
      await button("Draw southeast").click();
    } else {
      await page.getByRole("textbox", { name: "Your response" }).fill("My practice response.");
    }
    await button(step.mode === "say" ? "Compare call" : "Review answer").click();
    await expect(page.getByText(step.review)).toBeVisible();
    if (step.example) await expect(page.getByText(step.example)).toBeVisible();
    if (step.mode === "draw") await expect(page.getByText(/Dashed ·/)).toBeVisible();
    if (step.mode === "point") await expect(page.getByText(/Reference ·/)).toBeVisible();
    await button(index === lesson.length - 1 ? "Finish practice" : "Continue").click();
  }
  await expect(page.getByText(/26 of 26 decisions/)).toBeVisible();
  await page.getByRole("button", { name: /Try from memory/ }).click();
  await expect(button("From memory")).toHaveAttribute("aria-pressed", "true");
  await expect(button("Show hint")).toHaveCount(0);
  await expect(page.getByText(/Go around immediately/)).toHaveCount(0);
  await button("Review answer").click();
  await expect(page.getByText(/Go around immediately/)).toBeVisible();
  await button("Try again").click();
  await expect(page.getByText(/Go around immediately/)).toHaveCount(0);
  expect(requests).toEqual([]);
});

test("personalize a selected phase, save a local instructor question, and return on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 660 });
  await isolatedPractice(page);
  const start = page.getByRole("button", { name: "Start practice" });
  await page.getByLabel("Callsign").fill("   ");
  await expect(start).toBeDisabled();
  await page.getByLabel("Callsign").fill("n123cd");
  await page.getByLabel("Airplane").fill("Piper Archer");
  await page.getByLabel("Starting ramp").fill("School parking");
  await page.getByLabel("Start at").selectOption("Taxi");
  await start.click();
  await expect(page.getByText(/School parking/)).toBeVisible();
  await expect(page.getByText(/KSQL · N123CD/)).toBeVisible();
  await page.getByLabel("Jump to step").selectOption({ label: "6. An unfamiliar route" });
  await page.getByRole("button", { name: "Compare call" }).click();
  await expect(page.getByText(/request progressive taxi/)).toBeVisible();
  const question = "When should I call Ground?";
  const open = page.getByRole("button", { name: /Question/i });
  await open.click();
  const input = page.getByLabel("One question for my instructor");
  await input.fill(question);
  await page.getByRole("button", { name: "Save question" }).click();
  await expect(page.getByText("Saved on this device.")).toBeVisible();
  await page.reload();
  await open.click();
  await expect(input).toHaveValue(question);
  await input.clear();
  await page.getByRole("button", { name: "Clear question" }).click();
  await expect(page.getByText("Question cleared.")).toBeVisible();
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("open practice from the San Carlos airport panel and leave live audio behind", async ({ page }) => {
  await page.route("**/api/**", (route) => route.fulfill({ status: 503 }));
  await page.route("https://d.liveatc.net/**", (route) => route.fulfill({ status: 404 }));
  await page.goto("/");
  const search = page.getByRole("combobox");
  await search.fill("KSQL");
  await page.getByRole("option", { name: "Tune KSQL Tower" }).click();
  await search.fill("KSQL");
  await page.getByRole("option", { name: /^Show KSQL,/ }).click();
  const panel = page.getByRole("region", { name: "KSQL airport details" });
  await panel.getByRole("link", { name: /Leaving stops audio and clears clips/ }).click();
  await expect(page.getByText("Simulation", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Return to live map" }).click();
  await expect(page.getByText("No frequency tuned")).toBeVisible();
});
