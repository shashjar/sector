import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const draft = (page: Page) => page.getByRole("textbox", { name: "Edit your draft" });
const typed = (page: Page) => page.getByRole("textbox", { name: "Your call" });
const scenario = (page: Page) => page.getByRole("combobox", { name: "Fictional take" });
const counts = (page: Page) => page.evaluate(() => window.draftProbe.counts);
const late = (page: Page) => page.evaluate(() => window.draftProbe.late());
const capture = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(name + ".png") });
const taxi = "Runway 27 via Alpha, cross 18 on Alpha, Bravo, N734KT.";
const full = taxi.replace("Bravo,", "Bravo, hold short of Runway 27,");
const logs = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  await mountFlight(page, "tests/flight-fixture/transcript-draft.tsx");
  await expect(typed(page)).toBeVisible();
  expect(await counts(page)).toEqual({ requests: 0, jobs: 0, players: 0, released: 0, confirmations: 0 });
  const seen: string[] = [];
  logs.set(page, seen);
  page.on("console", message => seen.push(message.type()));
});

test.afterEach(async ({ page }) => {
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await expect.poll(() => counts(page)).toMatchObject({ jobs: 0, players: 0 });
  expect(logs.get(page)).toEqual([]);
});

test("replay the omitted hold, edit without losing the original and confirm into a still unsent call", async ({ page }) => {
  await capture(page, "ready");
  await button(page, "Draft this take").press("Enter");
  await expect(draft(page)).toHaveValue(taxi);
  await expect(draft(page)).toBeFocused();
  await expect(page.getByText(/hold short/i)).toHaveCount(0);
  await button(page, "Replay take").press("Space");
  await expect(page.getByText("Mock replay · " + full)).toBeVisible();
  await expect(button(page, "Confirm draft")).toBeDisabled();
  await button(page, "Stop replay").press("Enter");
  await draft(page).fill(full);
  await late(page);
  await expect(page.getByText(taxi, { exact: true })).toBeVisible();
  await expect(draft(page)).toHaveValue(full);
  await expect(typed(page)).toHaveValue("");
  expect(await counts(page)).toMatchObject({ confirmations: 0, requests: 1 });
  await capture(page, "repair");
  await button(page, "Confirm draft").press("Enter");
  await late(page);
  await expect(typed(page)).toHaveValue(full);
  await expect(typed(page)).toBeFocused();
  await expect(page.getByText(/Unsent/)).toBeVisible();
  await expect(draft(page)).toHaveCount(0);
  expect(await counts(page)).toMatchObject({ confirmations: 1, released: 1 });
});

test("a conflicting aircraft stays visible, occupied editor and revoked profile both block confirmation", async ({ page }) => {
  await scenario(page).selectOption({ label: "Amended hold" });
  await typed(page).fill("Ground, say again");
  await button(page, "Draft this take").click();
  await expect(draft(page)).toHaveValue("Alpha, hold short of 18, N743KT.");
  await expect(page.locator("mark")).toHaveText("743");
  await expect(button(page, "Confirm draft")).toBeDisabled();
  await capture(page, "callsign");
  await expect(typed(page)).toHaveValue("Ground, say again");
  await typed(page).clear();
  await page.evaluate(() => window.draftProbe.revoke());
  await button(page, "Confirm draft").click();
  await expect(draft(page)).toHaveCount(0);
  await expect(page.getByText(/Draft unavailable/)).toBeVisible();
  await expect(typed(page)).toHaveValue("");
  expect(await counts(page)).toMatchObject({ confirmations: 0 });
});

test("no pilot draft from noise or controller replay, unsupported still has private replay and typing", async ({ page }) => {
  for (const name of ["Engine noise", "Controller playback"]) {
    await scenario(page).selectOption({ label: name });
    await button(page, "Draft this take").click();
    await expect(page.getByText(/No usable words/)).toBeVisible();
    await expect(draft(page)).toHaveCount(0);
    await expect(page.getByText(/cross runway/i)).toHaveCount(0);
  }
  await scenario(page).selectOption({ label: "Unsupported" });
  await expect(button(page, "Draft this take")).toHaveCount(0);
  await button(page, "Replay take").click();
  await expect(page.getByText("Mock replay · " + full)).toBeVisible();
  await typed(page).fill("N734KT, say again");
  await button(page, "Discard take").click();
  await expect(typed(page)).toHaveValue("N734KT, say again");
  await expect(page.getByText(/Mock replay/)).toHaveCount(0);
  expect(await counts(page)).toMatchObject({ requests: 2, players: 0, confirmations: 0 });
});

test("a late job cannot replace an identical new turn, undo a retune or outlive its deadline", async ({ page }) => {
  await scenario(page).selectOption({ label: "Delayed" });
  await button(page, "Draft this take").click();
  await expect(page.getByText(/Preparing a draft/)).toBeVisible();
  await button(page, "New take").click();
  await late(page);
  await expect(draft(page)).toHaveCount(0);
  expect(await counts(page)).toMatchObject({ jobs: 0, requests: 1 });
  await button(page, "Draft this take").click();
  await button(page, "Retune").click();
  await late(page);
  await expect(page.getByText(/121.400/)).toBeVisible();
  await expect(button(page, "Draft this take")).toHaveCount(0);
  await button(page, "New take").click();
  await button(page, "Draft this take").click();
  await expect(page.getByText(/Draft timed out/)).toBeVisible();
  await late(page);
  await expect(typed(page)).toHaveValue("");
  await expect(draft(page)).toHaveCount(0);
  expect(await counts(page)).toMatchObject({ jobs: 0, requests: 3, confirmations: 0 });
});

test("Escape and leaving the page discard edited words and stop the personal replay", async ({ page }) => {
  await button(page, "Draft this take").click();
  await draft(page).fill("My private edit");
  await draft(page).press("Escape");
  await expect(draft(page)).toHaveCount(0);
  await button(page, "New take").click();
  await button(page, "Draft this take").click();
  await expect(draft(page)).toBeVisible();
  await button(page, "Replay take").click();
  expect(await counts(page)).toMatchObject({ players: 1 });
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(page.getByText(/Private take cleared/)).toBeVisible();
  await expect(draft(page)).toHaveCount(0);
  await expect(page.getByText(/Mock replay/)).toHaveCount(0);
  expect(await counts(page)).toMatchObject({ players: 0, released: 2 });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });

  test("compare the uncertain side with mock replay, edit and confirm by touch in a short viewport", async ({ page }) => {
    expect(await page.evaluate(() => innerWidth)).toBe(320);
    await scenario(page).selectOption({ label: "Runway side" });
    await button(page, "Draft this take").tap();
    await expect(page.locator("mark")).toHaveText("left");
    await expect(draft(page)).toHaveAccessibleDescription(/Uncertain words.*left/);
    await capture(page, "side");
    await button(page, "Replay take").tap();
    await expect(page.getByText(/Mock replay.*28 right/)).toBeVisible();
    await button(page, "Stop replay").tap();
    await page.setViewportSize({ width: 320, height: 320 });
    await draft(page).fill("Hold short of Runway 28 right, N246SP.");
    await button(page, "Confirm draft").tap();
    await expect(typed(page)).toHaveValue("Hold short of Runway 28 right, N246SP.");
    await expect(typed(page)).toBeInViewport({ ratio: 1 });
    await expect(page.getByText("N246SP · Unsent")).toBeInViewport({ ratio: 1 });
    await expect(page.getByText("Simulation · No audio")).toBeInViewport();
    await capture(page, "confirmed");
    expect(await counts(page)).toMatchObject({ confirmations: 1 });
  });

  test("200% text leaves radio context, editing and discard reachable", async ({ page }) => {
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await button(page, "Draft this take").tap();
    await draft(page).fill("N".repeat(1000));
    await button(page, "Discard take").scrollIntoViewIfNeeded();
    await expect(page.getByText(/121.700/)).toBeInViewport();
    await expect(button(page, "Discard take")).toBeInViewport();
    expect(await page.evaluate(() => {
      const all = document.querySelectorAll("main, main *:not(textarea)");
      return Array.from(all).filter(el => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0).map(el => el.tagName);
    })).toEqual([]);
    await capture(page, "zoom");
    await page.setViewportSize({ width: 320, height: 320 });
    await button(page, "Confirm draft").evaluate(element => element.scrollIntoView({ block: "center" }));
    await expect(button(page, "Confirm draft")).toBeInViewport({ ratio: 1 });
    await expect(page.getByText(/121.700/)).toBeInViewport({ ratio: 1 });
    await capture(page, "zoom-short");
    await button(page, "Discard take").evaluate(element => element.scrollIntoView({ block: "center" }));
    await expect(button(page, "Discard take")).toBeInViewport({ ratio: 1 });
    await button(page, "Discard take").tap();
    await expect(typed(page)).toHaveValue("");
  });
});
