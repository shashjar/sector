import { expect, test, type Page } from "@playwright/test";
import { briefKeys, briefPrompts, maneuvers } from "../lib/practice/maneuvers";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const input = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });

async function deck(page: Page) {
  const requests: string[] = [];
  await page.route(/\/api\/|liveatc\.net/, (route) => {
    requests.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 503 });
  });
  await page.goto("/practice/maneuvers");
  await expect(heading(page, "Maneuver cards")).toBeVisible();
  await expect(page.getByRole("link", { name: /All practice/ })).toHaveAttribute("href", "/practice");
  return requests;
}

test("all cards withhold the change and self-check until requested and return focus to the chosen card", async ({ page }) => {
  const requests = await deck(page);
  for (const card of maneuvers) {
    const tile = button(page, card.title);
    await tile.click();
    await expect(heading(page, card.title)).toBeVisible();
    await expect(page.getByRole("img", { name: /schematic/ })).toBeVisible();
    for (const source of card.sources) {
      const link = page.getByRole("link", { name: new RegExp(source.topic) });
      await expect(link).toHaveAttribute("href", source.url);
      await expect(link).toContainText(source.edition);
    }
    await expect(page.getByText(card.brief.objective)).toHaveCount(0);
    await button(page, "Skip brief").click();
    await expect(page.getByText(card.scene, { exact: true })).toBeVisible();
    await expect(page.getByText(card.change)).toHaveCount(0);
    if (card.id === "instruments") await expect(input(page, "What should the instruments show?")).toBeVisible();
    await button(page, "Reveal change").click();
    await expect(page.getByText(card.change, { exact: true })).toBeVisible();
    await expect(page.getByText(card.recognition)).toHaveCount(0);
    await expect(page.getByText(card.correction)).toHaveCount(0);
    await button(page, "Compare").click();
    for (const text of [card.expected, card.recognition, card.correction]) {
      await expect(page.getByText(text, { exact: true })).toBeVisible();
    }
    await button(page, "Choose a card").click();
    await expect(tile).toBeFocused();
  }
  expect(requests).toEqual([]);
});

test("brief each point, respond to a pause and repeat from blank answers on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await deck(page);
  const card = maneuvers.find(({ id }) => id === "steep")!;
  await button(page, card.title).click();
  const point = page.getByLabel("Briefing point");
  const answer = (key: typeof briefKeys[number]) => input(page, "My brief · " + briefPrompts[key].title);
  for (const [i, key] of briefKeys.entries()) {
    await expect(point).toHaveValue(String(i));
    await expect(heading(page, card.title)).toBeInViewport();
    await answer(key).fill("My own " + key);
    await button(page, "Show study point").click();
    await expect(page.getByText(card.brief[key])).toBeVisible();
    await button(page, "Hide study point").click();
    await expect(page.getByText(card.brief[key])).toHaveCount(0);
    if (i < briefKeys.length - 1) await button(page, "Next point").click();
  }
  await button(page, "Previous").click();
  await expect(answer("recovery")).toHaveValue("My own recovery");
  await point.selectOption("6");
  await button(page, "Begin maneuver").click();
  const normal = input(page, "What should you see and feel?");
  await normal.fill("Steady picture");
  await button(page, "Reveal change").click();
  await page.getByRole("textbox", { name: /What changed/ }).fill("Nose is lower");
  await page.getByRole("textbox", { name: /How would you correct/ }).fill("x".repeat(1200));
  await button(page, "Back").click();
  await expect(normal).toHaveValue("Steady picture");
  await button(page, "Reveal change").click();
  await button(page, "Compare").click();
  await expect(page.getByText("You · Nose is lower")).toBeVisible();
  await page.getByText("Review all seven briefing points").click();
  await expect(page.getByText("You · My own recovery")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await button(page, "Revisit pause").click();
  await expect(page.getByRole("textbox", { name: /What changed/ })).toHaveValue("Nose is lower");
  await button(page, "Compare").click();
  await button(page, "Restart card").click();
  await button(page, "Cancel").click();
  await button(page, "Restart card").click();
  await button(page, "Clear answers").click();
  await expect(answer("objective")).toHaveValue("");
  await button(page, "Skip brief").click();
  await expect(normal).toHaveValue("");
});

test("aircraft notes belong to one card, survive a rehearsal reset and clear on reload", async ({ page }) => {
  const requests = await deck(page);
  const open = button(page, "Aircraft notes");
  const model = input(page, "Airplane and model");
  const source = input(page, "Aircraft manual, revision and page");
  await button(page, "Straight climb").press("Enter");
  await open.click();
  await model.fill("My trainer");
  await input(page, "Setup and targets to verify").fill("Check performance chart");
  await expect(page.getByText(/No source recorded/)).toBeVisible();
  await source.fill("Training handbook, example page");
  await expect(page.getByText(/No source recorded/)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await button(page, "Skip brief").click();
  await button(page, "Reveal change").click();
  await button(page, "← Cards").click();
  await button(page, "Slow flight").click();
  await open.click();
  await expect(model).toHaveValue("");
  await button(page, "Close").click();
  await button(page, "← Cards").click();
  await button(page, "Straight climb").click();
  await expect(heading(page, "Pause here")).toBeVisible();
  await button(page, "Compare").click();
  await button(page, "Restart card").click();
  await button(page, "Clear answers").click();
  await open.click();
  await expect(model).toHaveValue("My trainer");
  await button(page, "Clear notes").click();
  await button(page, "Confirm clearing").click();
  await expect(model).toHaveValue("");
  await model.fill("New trainer");
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("sector.practice.")))).toEqual([]);
  await page.reload();
  await button(page, "Straight climb").click();
  await open.click();
  await expect(model).toHaveValue("");
  expect(requests).toEqual([]);
});
