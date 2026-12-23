import { expect, test, type Page } from "@playwright/test";
import { examples } from "../lib/practice/scenarioExamples";
import { pressureKeys, pressures, scenarioKey, type Pressure } from "../lib/practice/scenarios";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const input = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const tile = (page: Page, name: string) => page.getByRole("article", { name, exact: true });
const branch = (page: Page, n: number) => page.getByRole("group", { name: "Branch " + n });
const pressure = (page: Page, key: Pressure) => page.getByRole("button", { name: new RegExp("^" + pressures[key].title) });
const stored = (page: Page) => page.evaluate((key) => localStorage.getItem(key), scenarioKey);

async function library(page: Page) {
  const requests: string[] = [];
  await page.route(/\/api\/|liveatc\.net/, (route) => {
    requests.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 503 });
  });
  await page.goto("/practice/scenarios");
  await expect(page.getByRole("heading", { name: "Judgment scenarios" })).toBeVisible();
  await expect(page.getByRole("link", { name: /All practice/ })).toHaveAttribute("href", "/practice");
  await expect(page.getByRole("link", { name: /FAA/ })).toHaveCount(2);
  return requests;
}

test("the learner sees only the briefing before reveal and only the chosen outcome after explaining", async ({ page }) => {
  const requests = await library(page);
  for (const example of examples) {
    await tile(page, example.title).getByRole("button", { name: "Practice" }).click();
    await expect(page.getByText("Scripted example · No live conditions")).toBeVisible();
    await expect(page.getByText(example.briefing, { exact: true })).toBeVisible();
    await expect(page.getByText(example.event)).toHaveCount(0);
    await expect(page.getByText(example.decision)).toHaveCount(0);
    await expect(page.getByRole("radio")).toHaveCount(0);
    // Opening a scenario moves focus to the reading pane on the next frame.
    await expect(page.locator('main [tabindex="-1"]').filter({ has: button(page, "Reveal event") })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(button(page, "Reveal event")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByText(example.event)).toBeVisible();
    await expect(page.getByText(example.decision)).toBeVisible();
    for (const path of example.branches) {
      await expect(page.getByRole("radio", { name: path.choice })).toBeVisible();
      await expect(page.getByText(path.outcome)).toHaveCount(0);
      await expect(page.getByText(path.followUp)).toHaveCount(0);
    }
    const selected = example.branches[1];
    await page.getByRole("radio", { name: selected.choice }).check();
    await input(page, "Your reasoning").fill("   ");
    await expect(button(page, "See outcome")).toBeDisabled();
    await input(page, "Your reasoning").fill("This preserves my options");
    await button(page, "See outcome").click();
    await expect(page.getByText(selected.outcome)).toBeVisible();
    await expect(page.getByText(selected.followUp)).toBeVisible();
    await expect(page.getByText(example.branches[0].outcome)).toHaveCount(0);
    await button(page, "End exercise").click();
    await page.getByRole("dialog").getByRole("button", { name: "End exercise" }).click();
    await expect(page.getByText("This preserves my options")).toHaveCount(0);
  }
  expect(await stored(page)).toBeNull();
  expect(requests).toEqual([]);
});

test("replays change only one pressure, conceal earlier answers and retain separate comparisons", async ({ page }) => {
  const requests = await library(page);
  const example = examples[0];
  await tile(page, example.title).getByRole("button", { name: "Practice" }).click();
  await button(page, "Reveal event").click();
  await page.getByRole("radio").first().check();
  await input(page, "Your reasoning").fill("My original reason");
  await button(page, "See outcome").click();
  await input(page, "Follow-up notes (optional)").fill("A question for my instructor");
  for (const [at, key] of pressureKeys.entries()) {
    await pressure(page, key).click();
    await expect(page.getByText("Scripted example · No live conditions")).toBeVisible();
    await expect(page.getByText(example.event)).toBeVisible();
    await expect(page.getByText(example.decision)).toBeVisible();
    await expect(page.getByText("My original reason")).toHaveCount(0);
    await expect(input(page, "Your reasoning")).toHaveValue("");
    await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
    for (const option of pressureKeys) {
      await expect(page.getByText(pressures[option].change)).toHaveCount(option === key ? 1 : 0);
    }
    await input(page, "Your reasoning").fill("Reason for " + key);
    await expect(button(page, "Compare decisions")).toBeDisabled();
    if (at === 0) {
      await page.getByRole("radio", { name: "Propose another plan" }).check();
      await expect(button(page, "Compare decisions")).toBeDisabled();
      await input(page, "Your alternative").fill("My own option");
      await button(page, "Back to first decision").click();
      await expect(pressure(page, key)).toContainText("Resume");
      await pressure(page, key).click();
      await expect(input(page, "Your alternative")).toHaveValue("My own option");
      await expect(input(page, "Your reasoning")).toHaveValue("Reason for " + key);
    } else await page.getByRole("radio").nth(at - 1).check();
    await button(page, "Compare decisions").click();
    const first = page.getByRole("region", { name: "First decision" });
    const replay = page.getByRole("region", { name: "Replay decision" });
    await expect(first).toContainText("My original reason");
    await expect(first).toContainText("A question for my instructor");
    await expect(first).toContainText(example.branches[0].outcome);
    await expect(replay).toContainText("Reason for " + key);
    await expect(replay).toContainText(at === 0 ? "no scripted outcome" : example.branches[at - 1].outcome);
    await expect(page.getByText(pressures[key].question, { exact: false })).toBeVisible();
    await input(page, "Comparison notes (optional)").fill("My comparison for " + key);
  }
  await pressure(page, "fatigue").click();
  await expect(input(page, "Comparison notes (optional)")).toHaveValue("My comparison for fatigue");
  await button(page, "End exercise").click();
  await button(page, "Cancel").click();
  await expect(input(page, "Comparison notes (optional)")).toHaveValue("My comparison for fatigue");
  expect(await stored(page)).toBeNull();
  expect(requests).toEqual([]);
});

test("author on a phone, try a draft privately, save, review and remove one version", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const requests = await library(page);
  const fits = async () => {
    expect(await page.evaluate(() => document.querySelector("main > div")!.scrollWidth)).toBeLessThanOrEqual(320);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(640);
  };
  await button(page, "Write a scenario").click();
  await expect(button(page, "Save scenario")).toBeDisabled();
  await expect(page.getByRole("status")).toContainText("Scenario title");
  const name = "My coastal stop";
  const event = "The phone rings. " + "x".repeat(500);
  await input(page, "Scenario title").fill(name);
  await input(page, "Opening brief").fill("Parked by the hangar");
  await input(page, "Hidden event").fill(event);
  await input(page, "Decision point").fill("How would you respond?");
  await expect(page.getByRole("status")).toContainText("“Choice” in branch 1");
  for (const n of [1, 2]) {
    await branch(page, n).getByLabel("Choice").fill("Wait");
    await branch(page, n).getByLabel("What happens next").fill("Outcome " + n);
    await branch(page, n).getByLabel("Follow-up question").fill("Question " + n);
  }
  await expect(page.getByText("Give each choice different wording.")).toBeVisible();
  await expect(button(page, "Practice draft")).toBeDisabled();
  await branch(page, 2).getByLabel("Choice").fill("Postpone");
  await button(page, "Add branch").click();
  await expect(branch(page, 3).getByLabel("Choice")).toBeFocused();
  await branch(page, 3).getByLabel("Choice").fill("Third plan");
  await button(page, "Remove branch 3").click();
  await button(page, "Cancel").click();
  await expect(branch(page, 3).getByLabel("Choice")).toHaveValue("Third plan");
  await button(page, "Remove branch 3").click();
  await button(page, "Remove branch").click();
  await page.getByRole("link", { name: /All practice/ }).click();
  await page.keyboard.press("Escape");
  await fits();
  await button(page, "Practice draft").click();
  await expect(page.getByText("Scenario draft · No live conditions")).toBeVisible();
  await expect(page.getByText(event)).toHaveCount(0);
  await button(page, "Reveal event").click();
  await expect(page.getByText(event)).toBeVisible();
  await page.getByRole("radio", { name: "Postpone" }).check();
  await input(page, "Your reasoning").fill("r".repeat(1100));
  await button(page, "See outcome").click();
  await expect(page.getByText("Outcome 2")).toBeVisible();
  await expect(page.getByText("Outcome 1")).toHaveCount(0);
  await fits();
  await button(page, "Back to draft").click();
  await button(page, "End exercise").click();
  await expect(input(page, "Hidden event")).toHaveValue(event);
  expect(await stored(page)).toBeNull();
  await button(page, "Save scenario").click();
  await expect(button(page, "Saved")).toBeDisabled();
  expect(await stored(page)).not.toContain("r".repeat(1100));
  await input(page, "Scenario title").fill("Version two");
  await button(page, "Save scenario").click();
  await page.reload();
  const savedAt = await tile(page, name).locator("time").innerText();
  await tile(page, name).getByRole("button", { name: "Practice" }).click();
  await expect(page.getByText(`Saved scenario · ${savedAt} · No live conditions`)).toBeVisible();
  await fits();
  await expect(page.getByText(event)).toHaveCount(0);
  await button(page, "Reveal event").click();
  await expect(input(page, "Your reasoning")).toHaveValue("");
  await button(page, "End exercise").click();
  await tile(page, name).getByRole("button", { name: "Delete" }).click();
  await button(page, "Delete scenario").click();
  await page.reload();
  await expect(tile(page, name)).toHaveCount(0);
  await tile(page, "Version two").getByRole("button", { name: "Delete" }).click();
  await button(page, "Delete scenario").click();
  expect(await stored(page)).toBeNull();
  expect(requests).toEqual([]);
});

test("an unreadable archive does not prevent practice or get replaced", async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, "{bad"), scenarioKey);
  await library(page);
  await expect(page.getByText(/Cannot read local scenarios/)).toBeVisible();
  await tile(page, examples[1].title).getByRole("button", { name: "Adapt" }).click();
  await expect(button(page, "Save scenario")).toBeDisabled();
  await button(page, "Practice draft").click();
  await expect(button(page, "Reveal event")).toBeVisible();
  expect(await stored(page)).toBe("{bad");
});

test("a failed save keeps the authored draft intact and permits a retry", async ({ page }) => {
  await library(page);
  await tile(page, examples[1].title).getByRole("button", { name: "Adapt" }).click();
  await input(page, "Scenario title").fill("Local unsaved scenario");
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name: string, value: string) {
      if (name !== key) return original.call(this, name, value);
      Storage.prototype.setItem = original;
      throw new DOMException("No space", "QuotaExceededError");
    };
  }, scenarioKey);
  await button(page, "Save scenario").click();
  await expect(page.getByText(/Couldn’t save this change/)).toBeVisible();
  await expect(input(page, "Scenario title")).toHaveValue("Local unsaved scenario");
  expect(await stored(page)).toBeNull();
  await button(page, "Save scenario").click();
  await expect(button(page, "Saved")).toBeDisabled();
  expect(await stored(page)).toContain("Local unsaved scenario");
});
